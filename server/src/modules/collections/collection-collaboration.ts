
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/collections/collection-collaboration.ts
 * STATUS: UPDATED - hardened collaborative collection invitations and membership.
 *
 * PURPOSE:
 *   Handles collection invitations and collaborator management.
 *
 * ROUTES:
 *   GET    /invitations
 *   POST   /:id/invitations
 *   GET    /:id/collaborators
 *   DELETE /:id/collaborators/:userId
 *   POST   /invitations/:invitationId/respond
 *
 * SECURITY:
 *   - Only active collection owners can invite or remove collaborators.
 *   - Only active invitation recipients can accept invitations.
 *   - Moderated collections cannot receive new invitations.
 *   - Blocks prevent invitations and collaboration.
 *   - Collaborators cannot manage other collaborators.
 */

import { Router, type Request } from "express";
import { z } from "zod";
import { query } from "../../db/database";
import {
  HttpError,
  asyncHandler,
  requireAuth,
  validate,
  writeLimiter,
} from "../../middleware/security-middleware";
import { sanitizeUserText } from "../../security/security-core";

export const collectionCollaborationRouter = Router();

const getParams = <T>(req: Request): T =>
  req.params as unknown as T;

const getBody = <T>(req: Request): T =>
  req.body as unknown as T;

const collectionParams = z.object({
  id: z.string().uuid(),
});

const collaboratorParams = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
});

const invitationParams = z.object({
  invitationId: z.string().uuid(),
});

const inviteSchema = z.object({
  username: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_]+$/),
}).strict();

const respondSchema = z.object({
  action: z.enum(["accept", "decline"]),
}).strict();

/**
 * Ensures the requester owns an active, normally moderated collection.
 */
async function assertCollectionOwner(
  collectionId: string,
  userId: string,
  requireEditable = false,
) {
  const result = await query<{
    owner_status: string;
    moderation_status: string;
  }>(
    `SELECT
       u.status AS owner_status,
       c.moderation_status
     FROM collections c
     JOIN users u ON u.id = c.owner_id
     WHERE c.id = $1::uuid
       AND c.owner_id = $2::uuid
     LIMIT 1`,
    [collectionId, userId],
  );

  const collection = result.rows[0];

  if (!collection) {
    throw new HttpError(404, "Collection not found.", "not_found");
  }

  if (collection.owner_status !== "active") {
    throw new HttpError(403, "Your account cannot manage this collection.", "forbidden");
  }

  if (requireEditable && collection.moderation_status !== "ok") {
    throw new HttpError(403, "This collection cannot currently be edited.", "forbidden");
  }
}

/**
 * Prevents collaboration across a block relationship.
 */
async function assertNoBlockBetween(userA: string, userB: string) {
  const result = await query(
    `SELECT 1
       FROM blocks
      WHERE (blocker_id = $1::uuid AND blocked_id = $2::uuid)
         OR (blocker_id = $2::uuid AND blocked_id = $1::uuid)
      LIMIT 1`,
    [userA, userB],
  );

  if (result.rowCount) {
    throw new HttpError(404, "Member not found.", "not_found");
  }
}

/* ------------------------------------------------------------------ */
/* Incoming invitations                                                 */
/* ------------------------------------------------------------------ */

collectionCollaborationRouter.get(
  "/invitations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const me = req.auth!.userId;

    const result = await query<{
      id: string;
      collection_id: string;
      collection_title: string;
      owner_id: string;
      owner_username: string;
      owner_display_name: string;
      owner_avatar_url: string | null;
      invited_at: Date;
    }>(
      `SELECT
         cc.id,
         cc.collection_id,
         c.title AS collection_title,
         u.id AS owner_id,
         u.username AS owner_username,
         u.display_name AS owner_display_name,
         u.avatar_url AS owner_avatar_url,
         cc.invited_at
       FROM collection_collaborators cc
       JOIN collections c ON c.id = cc.collection_id
       JOIN users u ON u.id = c.owner_id
       WHERE cc.user_id = $1::uuid
         AND cc.status = 'pending'
         AND u.status = 'active'
         AND c.moderation_status = 'ok'
         AND NOT EXISTS (
           SELECT 1
             FROM blocks b
            WHERE (b.blocker_id = $1::uuid AND b.blocked_id = c.owner_id)
               OR (b.blocker_id = c.owner_id AND b.blocked_id = $1::uuid)
         )
       ORDER BY cc.invited_at DESC
       LIMIT 100`,
      [me],
    );

    res.json({
      invitations: result.rows.map((row) => ({
        id: row.id,
        collection: {
          id: row.collection_id,
          title: row.collection_title,
        },
        owner: {
          id: row.owner_id,
          username: row.owner_username,
          displayName: row.owner_display_name,
          avatarUrl: row.owner_avatar_url,
        },
        invitedAt: row.invited_at,
      })),
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Invite a member                                                      */
/* ------------------------------------------------------------------ */

collectionCollaborationRouter.post(
  "/:id/invitations",
  requireAuth,
  writeLimiter,
  validate(collectionParams, "params"),
  validate(inviteSchema),
  asyncHandler(async (req, res) => {
    const me = req.auth!.userId;
    const { id } = getParams<z.infer<typeof collectionParams>>(req);
    const { username } = getBody<z.infer<typeof inviteSchema>>(req);

    await assertCollectionOwner(id, me, true);

    const member = await query<{
      id: string;
      username: string;
      display_name: string;
      avatar_url: string | null;
      status: string;
    }>(
      `SELECT id, username, display_name, avatar_url, status
         FROM users
        WHERE username = $1
        LIMIT 1`,
      [sanitizeUserText(username, 30)],
    );

    const invitee = member.rows[0];

    if (!invitee || invitee.status !== "active") {
      throw new HttpError(404, "Active member not found.", "not_found");
    }

    if (invitee.id === me) {
      throw new HttpError(400, "You already own this collection.", "bad_request");
    }

    await assertNoBlockBetween(me, invitee.id);

    const existing = await query<{ status: string }>(
      `SELECT status
         FROM collection_collaborators
        WHERE collection_id = $1::uuid
          AND user_id = $2::uuid`,
      [id, invitee.id],
    );

    if (existing.rows[0]?.status === "accepted") {
      throw new HttpError(409, "This member is already a collaborator.", "already_exists");
    }

    if (existing.rows[0]?.status === "pending") {
      throw new HttpError(409, "An invitation is already pending.", "already_exists");
    }

    const result = await query<{ id: string; invited_at: Date }>(
      `INSERT INTO collection_collaborators
         (collection_id, user_id, invited_by, status, invited_at, responded_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'pending', now(), NULL)
       ON CONFLICT (collection_id, user_id)
       DO UPDATE SET
         invited_by = EXCLUDED.invited_by,
         status = 'pending',
         invited_at = now(),
         responded_at = NULL
       RETURNING id, invited_at`,
      [id, invitee.id, me],
    );

    res.status(201).json({
      invitation: {
        id: result.rows[0]!.id,
        status: "pending",
        invitedAt: result.rows[0]!.invited_at,
      },
      member: {
        id: invitee.id,
        username: invitee.username,
        displayName: invitee.display_name,
        avatarUrl: invitee.avatar_url,
      },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* List collaborators                                                   */
/* ------------------------------------------------------------------ */

collectionCollaborationRouter.get(
  "/:id/collaborators",
  requireAuth,
  validate(collectionParams, "params"),
  asyncHandler(async (req, res) => {
    const me = req.auth!.userId;
    const { id } = getParams<z.infer<typeof collectionParams>>(req);

    await assertCollectionOwner(id, me);

    const result = await query<{
      id: string;
      username: string;
      display_name: string;
      avatar_url: string | null;
      status: string;
      invited_at: Date;
      responded_at: Date | null;
    }>(
      `SELECT
         u.id,
         u.username,
         u.display_name,
         u.avatar_url,
         cc.status,
         cc.invited_at,
         cc.responded_at
       FROM collection_collaborators cc
       JOIN users u ON u.id = cc.user_id
       WHERE cc.collection_id = $1::uuid
       ORDER BY
         CASE WHEN cc.status = 'accepted' THEN 0 ELSE 1 END,
         cc.invited_at DESC`,
      [id],
    );

    res.json({
      collaborators: result.rows.map((row) => ({
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        status: row.status,
        invitedAt: row.invited_at,
        respondedAt: row.responded_at,
      })),
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Remove a collaborator                                                */
/* ------------------------------------------------------------------ */

collectionCollaborationRouter.delete(
  "/:id/collaborators/:userId",
  requireAuth,
  writeLimiter,
  validate(collaboratorParams, "params"),
  asyncHandler(async (req, res) => {
    const me = req.auth!.userId;
    const { id, userId } = getParams<z.infer<typeof collaboratorParams>>(req);

    await assertCollectionOwner(id, me);

    if (userId === me) {
      throw new HttpError(
        400,
        "The collection owner cannot remove themselves as a collaborator.",
        "bad_request",
      );
    }

    const result = await query(
      `DELETE FROM collection_collaborators
        WHERE collection_id = $1::uuid
          AND user_id = $2::uuid`,
      [id, userId],
    );

    if (!result.rowCount) {
      throw new HttpError(404, "Collaborator not found.", "not_found");
    }

    res.json({ removed: true });
  }),
);

/* ------------------------------------------------------------------ */
/* Accept or decline an invitation                                       */
/* ------------------------------------------------------------------ */

collectionCollaborationRouter.post(
  "/invitations/:invitationId/respond",
  requireAuth,
  writeLimiter,
  validate(invitationParams, "params"),
  validate(respondSchema),
  asyncHandler(async (req, res) => {
    const me = req.auth!.userId;
    const { invitationId } = getParams<z.infer<typeof invitationParams>>(req);
    const { action } = getBody<z.infer<typeof respondSchema>>(req);

    const result = await query<{
      id: string;
      collection_id: string;
      owner_id: string;
      owner_status: string;
      invitee_status: string;
      moderation_status: string;
    }>(
      `SELECT
         cc.id,
         cc.collection_id,
         c.owner_id,
         owner.status AS owner_status,
         invitee.status AS invitee_status,
         c.moderation_status
       FROM collection_collaborators cc
       JOIN collections c ON c.id = cc.collection_id
       JOIN users owner ON owner.id = c.owner_id
       JOIN users invitee ON invitee.id = cc.user_id
       WHERE cc.id = $1::uuid
         AND cc.user_id = $2::uuid
         AND cc.status = 'pending'`,
      [invitationId, me],
    );

    const invitation = result.rows[0];

    if (!invitation) {
      throw new HttpError(404, "Pending invitation not found.", "not_found");
    }

    if (action === "accept") {
      if (
        invitation.owner_status !== "active" ||
        invitation.invitee_status !== "active" ||
        invitation.moderation_status !== "ok"
      ) {
        throw new HttpError(
          404,
          "This invitation is no longer available.",
          "not_found",
        );
      }

      await assertNoBlockBetween(me, invitation.owner_id);
    }

    const updated = await query(
      `UPDATE collection_collaborators
          SET status = $3,
              responded_at = now()
        WHERE id = $1::uuid
          AND user_id = $2::uuid
          AND status = 'pending'`,
      [
        invitationId,
        me,
        action === "accept" ? "accepted" : "declined",
      ],
    );

    if (!updated.rowCount) {
      throw new HttpError(
        409,
        "This invitation has already been answered.",
        "already_responded",
      );
    }

    res.json({
      invitationId,
      status: action === "accept" ? "accepted" : "declined",
    });
  }),
);

// File: server/src/modules/collections/collection-collaboration.ts
