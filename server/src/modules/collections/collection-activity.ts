/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/collections/collection-activity.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Provides the collection activity timeline and a reusable event recorder.
 *
 * FEATURES:
 *   - Records collection activity events.
 *   - Returns paginated activity history.
 *   - Identifies the member responsible for each event.
 *   - Enforces collection visibility and collaboration permissions.
 *   - Prevents blocked members from accessing activity.
 *
 * PRIVACY:
 *   - Activity never grants access to a collection.
 *   - Activity never grants access to private marks.
 *   - No coordinates or hidden location information are returned.
 *   - Collection access is checked independently on every request.
 */

import { Router, type Request } from "express";
import { z } from "zod";
import { query } from "../../db/database";
import {
  HttpError,
  asyncHandler,
  requireAuth,
  validate,
} from "../../middleware/security-middleware";
import {
  applyCursor,
  buildPage,
  decodeCursor,
  pageQuerySchema,
} from "../../lib/pagination";

export const collectionActivityRouter = Router({
  mergeParams: true,
});

const getParams = <T>(req: Request): T =>
  req.params as unknown as T;

const getQuery = <T>(req: Request): T =>
  req.query as unknown as T;

const activityParams = z.object({
  id: z.string().uuid(),
});

const activityTypes = [
  "collection_created",
  "collection_updated",
  "mark_added",
  "mark_removed",
  "collaborator_invited",
  "invitation_accepted",
  "invitation_declined",
  "collaborator_removed",
] as const;

export type CollectionActivityType =
  (typeof activityTypes)[number];

export interface CollectionActivityInput {
  collectionId: string;
  actorId: string | null;
  eventType: CollectionActivityType;
  details?: Record<string, string | number | boolean | null>;
}

/**
 * Records one collection activity event.
 *
 * Call this from the business operation that caused the event.
 * The function deliberately accepts no coordinates or mark content.
 */
export async function recordCollectionActivity(
  input: CollectionActivityInput,
): Promise<void> {
  const safeDetails: Record<string, string | number | boolean | null> = {};

  for (const [key, value] of Object.entries(input.details ?? {})) {
    if (
      !/^(username|displayName|markTitle|collectionTitle)$/.test(key)
    ) {
      continue;
    }

    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null
    ) {
      safeDetails[key] =
        typeof value === "string"
          ? value.slice(0, 120)
          : value;
    }
  }

  await query(
    `INSERT INTO collection_activity (
       collection_id,
       actor_id,
       event_type,
       details
     )
     SELECT
       c.id,
       $2::uuid,
       $3,
       $4::jsonb
     FROM collections c
     WHERE c.id = $1::uuid`,
    [
      input.collectionId,
      input.actorId,
      input.eventType,
      JSON.stringify(safeDetails),
    ],
  );
}

/**
 * Checks whether a member may view a collection's activity.
 *
 * Access follows collection visibility:
 * - Owner access.
 * - Accepted collaborator access.
 * - Public visibility.
 * - Mutual accepted follows for friends-only collections.
 *
 * Blocks override all non-owner access.
 */
async function assertCanViewActivity(
  collectionId: string,
  viewerId: string,
): Promise<void> {
  const result = await query(
    `SELECT 1
       FROM collections c
       JOIN users owner ON owner.id = c.owner_id
      WHERE c.id = $1::uuid
        AND owner.status = 'active'
        AND (
          c.owner_id = $2::uuid
          OR (
            c.moderation_status = 'ok'
            AND NOT EXISTS (
              SELECT 1
                FROM blocks b
               WHERE (
                 b.blocker_id = $2::uuid
                 AND b.blocked_id = c.owner_id
               )
               OR (
                 b.blocker_id = c.owner_id
                 AND b.blocked_id = $2::uuid
               )
            )
            AND (
              c.visibility = 'public'
              OR EXISTS (
                SELECT 1
                  FROM collection_collaborators cc
                 WHERE cc.collection_id = c.id
                   AND cc.user_id = $2::uuid
                   AND cc.status = 'accepted'
              )
              OR (
                c.visibility = 'friends'
                AND EXISTS (
                  SELECT 1
                    FROM follows f1
                    JOIN follows f2
                      ON f2.follower_id = f1.followee_id
                     AND f2.followee_id = f1.follower_id
                   WHERE f1.follower_id = $2::uuid
                     AND f1.followee_id = c.owner_id
                     AND f1.status = 'accepted'
                     AND f2.status = 'accepted'
                )
              )
            )
          )
        )
      LIMIT 1`,
    [collectionId, viewerId],
  );

  if (!result.rowCount) {
    throw new HttpError(
      404,
      "Collection not found.",
      "not_found",
    );
  }
}

/**
 * GET /:id/activity
 *
 * Returns a paginated activity timeline.
 */
collectionActivityRouter.get(
  "/",
  requireAuth,
  validate(activityParams, "params"),
  validate(pageQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const viewerId = req.auth!.userId;
    const { id } = getParams<z.infer<typeof activityParams>>(req);
    const pagination = getQuery<z.infer<typeof pageQuerySchema>>(req);

    await assertCanViewActivity(id, viewerId);

    const params: unknown[] = [id];

    const cursorSql = applyCursor(
      decodeCursor(pagination.cursor),
      params,
      "a.created_at",
      "a.id",
    );

    params.push(pagination.limit + 1);

    const result = await query<{
      id: string;
      cursor_t: string;
      event_type: CollectionActivityType;
      details: Record<string, unknown>;
      created_at: Date;
      actor_id: string | null;
      actor_username: string | null;
      actor_display_name: string | null;
      actor_avatar_url: string | null;
    }>(
      `SELECT
         a.id,
         a.created_at::text AS cursor_t,
         a.event_type,
         a.details,
         a.created_at,
         a.actor_id,
         u.username AS actor_username,
         u.display_name AS actor_display_name,
         u.avatar_url AS actor_avatar_url
       FROM collection_activity a
       LEFT JOIN users u
         ON u.id = a.actor_id
        AND u.status = 'active'
       WHERE a.collection_id = $1::uuid
       ${cursorSql}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT $${params.length}`,
      params,
    );

    const page = buildPage(result.rows, pagination.limit);

    res.json({
      items: page.items.map((row) => ({
        id: row.id,
        type: row.event_type,
        actor: row.actor_id && row.actor_username
          ? {
              id: row.actor_id,
              username: row.actor_username,
              displayName: row.actor_display_name,
              avatarUrl: row.actor_avatar_url,
            }
          : null,
        details: row.details,
        createdAt: row.created_at,
      })),
      nextCursor: page.nextCursor,
    });
  }),
);

// File: server/src/modules/collections/collection-activity.ts
// End of file