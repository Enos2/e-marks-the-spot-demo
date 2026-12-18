
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/collections/collection-transfer.ts
 * STATUS: NEW FILE - adds secure collection backup restoration.
 *
 * PURPOSE:
 *   Restores collections from user-owned JSON backups without replacing
 *   or modifying existing collections.
 *
 * DETAILED EXPLANATION:
 *   POST /transfer/import:
 *     - Creates one collection from a backup entry.
 *     - Imports only active marks owned by the authenticated member.
 *     - Skips mark IDs that do not belong to the importing member.
 *     - Enforces the member's current collection and mark limits.
 *     - Uses a database transaction so partial collections are not created.
 *     - Defaults restored collections to private visibility.
 *
 * SECURITY:
 *   - Requires authentication.
 *   - Never trusts owner IDs supplied by backup files.
 *   - Never imports another member's marks.
 *   - Uses parameterised SQL.
 *   - Uses server-side entitlements.
 *
 * CONNECTS TO:
 *   db/database.ts
 *   lib/entitlements.ts
 *   security/security-core.ts
 *   middleware/security-middleware.ts
 *   app.ts
 */

import { Router } from "express";
import { z } from "zod";

import {
  withTransaction,
} from "../../db/database";

import {
  getEntitlements,
} from "../../lib/entitlements";

import {
  sanitizeUserText,
} from "../../security/security-core";

import {
  HttpError,
  asyncHandler,
  requireAuth,
  validate,
  writeLimiter,
} from "../../middleware/security-middleware";

export const collectionTransferRouter = Router();

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

const importSchema = z.object({
  title: z.string().trim().min(1).max(80),

  description: z.string().trim().max(500).nullable().optional(),

  markIds: z.array(z.string().uuid()).max(2000).default([]),

  visibility: z.enum([
    "private",
    "friends",
    "public",
  ]).default("private"),
}).strict().transform((value) => ({
  ...value,
  markIds: [...new Set(value.markIds)],
}));

/* ------------------------------------------------------------------ */
/* Import one collection                                               */
/* ------------------------------------------------------------------ */

collectionTransferRouter.post(
  "/import",
  requireAuth,
  writeLimiter,
  validate(importSchema),
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const body = req.body as z.infer<
      typeof importSchema
    >;

    const entitlements =
      await getEntitlements(userId);

    const title =
      sanitizeUserText(body.title, 80);

    if (!title) {
      throw new HttpError(
        400,
        "The collection title is invalid.",
        "validation",
      );
    }

    const description = body.description
      ? sanitizeUserText(body.description, 500) || null
      : null;

    const result = await withTransaction(
      async (client) => {
        /*
         * Serialise imports for this account while checking
         * the collection allowance.
         */
        const member = await client.query(
          `SELECT id
             FROM users
            WHERE id = $1::uuid
            FOR UPDATE`,
          [userId],
        );

        if (!member.rowCount) {
          throw new HttpError(
            404,
            "Account not found.",
            "not_found",
          );
        }

        const countResult = await client.query<{
          collection_count: number;
        }>(
          `SELECT count(*)::int AS collection_count
             FROM collections
            WHERE owner_id = $1::uuid`,
          [userId],
        );

        const currentCollections =
          countResult.rows[0]?.collection_count ?? 0;

        if (
          currentCollections >=
          entitlements.collectionsMax
        ) {
          throw new HttpError(
            409,
            `Your current plan allows up to ${entitlements.collectionsMax} collections. Free accounts can upgrade to Plus for additional capacity.`,
            "limit_reached",
          );
        }

        /*
         * Only restore marks that:
         * - belong to this member;
         * - have not been deleted;
         * - have not been removed or hidden by moderation.
         *
         * The backup cannot transfer ownership of marks.
         */
        let eligibleMarkIds: string[] = [];

        if (body.markIds.length > 0) {
          const eligible = await client.query<{
            id: string;
          }>(
            `SELECT m.id
               FROM unnest($2::uuid[])
                    WITH ORDINALITY AS requested(id, position)
               JOIN marks m
                 ON m.id = requested.id
              WHERE m.owner_id = $1::uuid
                AND m.deleted_at IS NULL
                AND m.moderation_status = 'ok'
              ORDER BY requested.position`,
            [
              userId,
              body.markIds,
            ],
          );

          eligibleMarkIds =
            eligible.rows.map((row) => row.id);
        }

        if (
          eligibleMarkIds.length >
          entitlements.collectionMarksMax
        ) {
          throw new HttpError(
            409,
            `This backup contains ${eligibleMarkIds.length} eligible marks. Your current plan allows up to ${entitlements.collectionMarksMax} marks per collection. Remove some marks from the backup or upgrade your plan.`,
            "limit_reached",
          );
        }

        const inserted = await client.query<{
          id: string;
        }>(
          `INSERT INTO collections
             (
               owner_id,
               title,
               description,
               visibility
             )
           VALUES ($1::uuid, $2, $3, $4)
           RETURNING id`,
          [
            userId,
            title,
            description,
            body.visibility,
          ],
        );

        const collectionId =
          inserted.rows[0]!.id;

        if (eligibleMarkIds.length > 0) {
          await client.query(
            `INSERT INTO collection_marks
               (
                 collection_id,
                 mark_id
               )
             SELECT
               $1::uuid,
               restored.mark_id
               FROM unnest($2::uuid[])
                    WITH ORDINALITY
                    AS restored(mark_id, position)
             ON CONFLICT DO NOTHING`,
            [
              collectionId,
              eligibleMarkIds,
            ],
          );
        }

        return {
          collectionId,
          importedMarks: eligibleMarkIds.length,
          skippedMarks:
            body.markIds.length -
            eligibleMarkIds.length,
        };
      },
    );

    res.status(201).json({
      restored: true,
      ...result,
    });
  }),
);

// File: server/src/modules/collections/collection-transfer.ts
// End of file
