
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/collections/collection-activity-capture.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Captures successful collection and collaboration operations and writes
 *   corresponding events to the collection activity timeline.
 *
 * DETAILED EXPLANATION:
 *   This middleware runs before the collection routers. It observes successful
 *   JSON responses, identifies supported collection operations, and records
 *   their activity before sending the original response.
 *
 *   Activity recording is deliberately best-effort: an activity-table failure
 *   must never turn a successful collection operation into a failed request.
 *
 * PRIVACY:
 *   - Never records mark titles, descriptions, coordinates, or trail data.
 *   - Only records event types and safe collaborator usernames where relevant.
 *   - The activity endpoint independently enforces collection visibility.
 */

import type {
  Request,
  RequestHandler,
  Response,
} from "express";

import { query } from "../../db/database";
import {
  recordCollectionActivity,
  type CollectionActivityInput,
} from "./collection-activity";

type JsonBody = Record<string, unknown>;

const UUID_PATTERN =
  "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

function isObject(value: unknown): value is JsonBody {
  return typeof value === "object" && value !== null;
}

function getCollectionId(body: unknown): string | null {
  if (!isObject(body) || !isObject(body.collection)) {
    return null;
  }

  return typeof body.collection.id === "string"
    ? body.collection.id
    : null;
}

function getResponseUsername(body: unknown): string | null {
  if (!isObject(body) || !isObject(body.member)) {
    return null;
  }

  return typeof body.member.username === "string"
    ? body.member.username
    : null;
}

async function identifyActivity(
  req: Request,
  body: unknown,
): Promise<CollectionActivityInput | null> {
  if (req.method === "GET" || req.method === "HEAD") {
    return null;
  }

  const pathname = new URL(
    req.originalUrl,
    "http://localhost",
  ).pathname.replace(
    /^\/api\/v1\/collections(?=\/|$)/,
    "",
  ) || "/";

  const actorId = req.auth?.userId ?? null;

  if (!actorId) {
    return null;
  }

  if (
    req.method === "POST" &&
    pathname === "/"
  ) {
    const collectionId = getCollectionId(body);

    if (!collectionId) {
      return null;
    }

    return {
      collectionId,
      actorId,
      eventType: "collection_created",
    };
  }

  const collectionMatch = pathname.match(
    new RegExp(`^/(${UUID_PATTERN})$`, "i"),
  );

  if (
    req.method === "PATCH" &&
    collectionMatch
  ) {
    return {
      collectionId: collectionMatch[1]!,
      actorId,
      eventType: "collection_updated",
    };
  }

  const addMarkMatch = pathname.match(
    new RegExp(`^/(${UUID_PATTERN})/marks$`, "i"),
  );

  if (
    req.method === "POST" &&
    addMarkMatch &&
    isObject(body) &&
    body.added === true
  ) {
    return {
      collectionId: addMarkMatch[1]!,
      actorId,
      eventType: "mark_added",
    };
  }

  const removeMarkMatch = pathname.match(
    new RegExp(
      `^/(${UUID_PATTERN})/marks/(${UUID_PATTERN})$`,
      "i",
    ),
  );

  if (
    req.method === "DELETE" &&
    removeMarkMatch &&
    isObject(body) &&
    body.removed === true
  ) {
    return {
      collectionId: removeMarkMatch[1]!,
      actorId,
      eventType: "mark_removed",
    };
  }

  const inviteMatch = pathname.match(
    new RegExp(
      `^/collaboration/(${UUID_PATTERN})/invitations$`,
      "i",
    ),
  );

  if (
    req.method === "POST" &&
    inviteMatch
  ) {
    const username = getResponseUsername(body);

    return {
      collectionId: inviteMatch[1]!,
      actorId,
      eventType: "collaborator_invited",
      ...(username ? { details: { username } } : {}),
    };
  }

  const removeCollaboratorMatch = pathname.match(
    new RegExp(
      `^/collaboration/(${UUID_PATTERN})/collaborators/(${UUID_PATTERN})$`,
      "i",
    ),
  );

  if (
    req.method === "DELETE" &&
    removeCollaboratorMatch &&
    isObject(body) &&
    body.removed === true
  ) {
    return {
      collectionId: removeCollaboratorMatch[1]!,
      actorId,
      eventType: "collaborator_removed",
    };
  }

  const invitationResponseMatch = pathname.match(
    new RegExp(
      `^/collaboration/invitations/(${UUID_PATTERN})/respond$`,
      "i",
    ),
  );

  if (
    req.method === "POST" &&
    invitationResponseMatch &&
    isObject(body) &&
    (body.status === "accepted" || body.status === "declined")
  ) {
    const invitationId = invitationResponseMatch[1]!;

    const invitation = await query<{ collection_id: string }>(
      `SELECT collection_id
         FROM collection_collaborators
        WHERE id = $1::uuid
        LIMIT 1`,
      [invitationId],
    );

    const collectionId = invitation.rows[0]?.collection_id;

    if (!collectionId) {
      return null;
    }

    return {
      collectionId,
      actorId,
      eventType:
        body.status === "accepted"
          ? "invitation_accepted"
          : "invitation_declined",
    };
  }

  return null;
}

/**
 * Observes JSON responses from collection routes.
 *
 * The original response is sent whether activity recording succeeds or fails.
 */
export const collectionActivityCapture: RequestHandler = (
  req,
  res,
  next,
) => {
  const originalJson = res.json.bind(res);
  let responseSent = false;

  const sendOriginalResponse = (body: unknown): void => {
    if (responseSent) {
      return;
    }

    responseSent = true;
    originalJson(body);
  };

  res.json = ((body?: unknown) => {
    if (res.statusCode < 200 || res.statusCode >= 300) {
      sendOriginalResponse(body);
      return res;
    }

    void identifyActivity(req, body)
      .then(async (activity) => {
        if (activity) {
          await recordCollectionActivity(activity);
        }
      })
      .catch(() => {
        // Activity capture must not break the original operation.
      })
      .then(() => {
        sendOriginalResponse(body);
      });

    return res;
  }) as Response["json"];

  next();
};

// File: server/src/modules/collections/collection-activity-capture.ts
// End of file
