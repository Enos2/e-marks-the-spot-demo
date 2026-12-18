
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/collections/collection-entitlement-guard.ts
 * STATUS: NEW FILE - enforces Free and Plus collection capacity limits.
 *
 * PURPOSE:
 *   Enforces collection limits at the API boundary. The limits come from
 *   the central entitlement service, not from client-side assumptions.
 *
 * DETAILED EXPLANATION:
 *   - Free: 50 collections, 500 marks per collection.
 *   - Plus: 200 collections, 2,000 marks per collection.
 *   - Collection creation is checked against the signed-in owner's plan.
 *   - Adding marks to an owned collection uses the owner's plan.
 *   - Adding marks as a collaborator uses the collection owner's plan,
 *     not the collaborator's plan.
 *   - Existing marks do not count as new additions.
 *   - Removing marks and reading collections are never restricted.
 *   - Invalid or missing resources are left to the normal route handlers,
 *     which retain their existing validation and 404 behavior.
 *
 * SECURITY:
 *   This guard runs before the collection routes. It authenticates only
 *   matching write requests and leaves all other requests untouched.
 *
 * CONNECTS TO:
 *   lib/entitlements.ts, middleware/security-middleware.ts,
 *   db/database.ts, modules/collections/collections.ts via app.ts.
 *
 * AI NOTE:
 *   Keep the entitlement lookup on the server. Never trust a limit sent
 *   by the browser or mobile application.
 */

import type { Request, RequestHandler } from "express";
import { query } from "../../db/database";
import { getEntitlements } from "../../lib/entitlements";
import {
  HttpError,
  requireAuth,
} from "../../middleware/security-middleware";

interface CollectionCapacityRow {
  id: string;
  owner_id: string;
  mark_count: number;
  contains_mark: boolean;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function requestBody(req: Request): Record<string, unknown> {
  if (
    typeof req.body !== "object" ||
    req.body === null ||
    Array.isArray(req.body)
  ) {
    return {};
  }

  return req.body as Record<string, unknown>;
}

function rejectLimit(message: string): never {
  throw new HttpError(409, message, "limit_reached");
}

async function checkCollectionCreation(
  ownerId: string,
): Promise<void> {
  const entitlements = await getEntitlements(ownerId);

  const result = await query<{ count: number }>(
    `SELECT count(*)::int AS count
       FROM collections
      WHERE owner_id = $1::uuid`,
    [ownerId],
  );

  const count = result.rows[0]?.count ?? 0;

  if (count >= entitlements.collectionsMax) {
    rejectLimit(
      entitlements.plus
        ? `Your Plus plan allows up to ${entitlements.collectionsMax} collections.`
        : `Free accounts can have up to ${entitlements.collectionsMax} collections. Upgrade to Plus for up to 200.`,
    );
  }
}

async function checkOwnedCollectionAdditions(
  ownerId: string,
  collectionIds: string[],
  markId: string,
): Promise<void> {
  if (collectionIds.length === 0) return;

  const entitlements = await getEntitlements(ownerId);

  const result = await query<CollectionCapacityRow>(
    `SELECT
       c.id,
       c.owner_id,
       count(cm.mark_id)::int AS mark_count,
       COALESCE(bool_or(cm.mark_id = $3::uuid), FALSE)
         AS contains_mark
     FROM collections c
     LEFT JOIN collection_marks cm
       ON cm.collection_id = c.id
     WHERE c.owner_id = $1::uuid
       AND c.id = ANY($2::uuid[])
     GROUP BY c.id, c.owner_id`,
    [ownerId, collectionIds, markId],
  );

  for (const collection of result.rows) {
    if (
      collection.mark_count >= entitlements.collectionMarksMax &&
      !collection.contains_mark
    ) {
      rejectLimit(
        entitlements.plus
          ? `A Plus collection can hold up to ${entitlements.collectionMarksMax} marks.`
          : `Free collections can hold up to ${entitlements.collectionMarksMax} marks. Upgrade to Plus for up to 2,000.`,
      );
    }
  }
}

async function checkCollectionAdd(
  collectionId: string,
  markId: string,
): Promise<void> {
  const collectionResult = await query<{
    owner_id: string;
    mark_count: number;
    contains_mark: boolean;
  }>(
    `SELECT
       c.owner_id,
       count(cm.mark_id)::int AS mark_count,
       COALESCE(bool_or(cm.mark_id = $2::uuid), FALSE)
         AS contains_mark
     FROM collections c
     LEFT JOIN collection_marks cm
       ON cm.collection_id = c.id
     WHERE c.id = $1::uuid
     GROUP BY c.id, c.owner_id`,
    [collectionId, markId],
  );

  const collection = collectionResult.rows[0];

  // The collection route will return its normal 404 if it does not exist.
  if (!collection) return;

  // The collection owner's plan controls its capacity, including when
  // an accepted collaborator is the person adding the mark.
  const entitlements = await getEntitlements(collection.owner_id);

  if (
    collection.mark_count >= entitlements.collectionMarksMax &&
    !collection.contains_mark
  ) {
    rejectLimit(
      entitlements.plus
        ? `A Plus collection can hold up to ${entitlements.collectionMarksMax} marks.`
        : `Free collections can hold up to ${entitlements.collectionMarksMax} marks. Upgrade to Plus for up to 2,000.`,
    );
  }
}

async function enforceCollectionWrite(
  req: Request,
): Promise<void> {
  const ownerId = req.auth!.userId;
  const path = req.path;
  const body = requestBody(req);

  // POST /api/v1/collections
  if (path === "/" || path === "") {
    await checkCollectionCreation(ownerId);
    return;
  }

  // POST /api/v1/collections/by-mark/:markId
  const byMarkMatch = path.match(
    /^\/by-mark\/([^/]+)\/?$/,
  );

  if (byMarkMatch) {
    const markId = byMarkMatch[1];

    if (!isUuid(markId)) return;

    const rawAdd = Array.isArray(body.add)
      ? body.add
      : [];

    const collectionIds = [
      ...new Set(rawAdd.filter(isUuid)),
    ];

    await checkOwnedCollectionAdditions(
      ownerId,
      collectionIds,
      markId,
    );

    return;
  }

  // POST /api/v1/collections/:id/marks
  const collectionMatch = path.match(
    /^\/([^/]+)\/marks\/?$/,
  );

  if (collectionMatch) {
    const collectionId = collectionMatch[1];
    const markId = body.markId;

    if (!isUuid(collectionId) || !isUuid(markId)) {
      return;
    }

    await checkCollectionAdd(collectionId, markId);
  }
}

/**
 * Runs only for collection writes that can increase capacity.
 *
 * requireAuth is deliberately invoked here because this middleware is
 * mounted before the collection router's own route-level authentication.
 * The route handlers retain their existing requireAuth checks.
 */
export const collectionEntitlementGuard: RequestHandler = (
  req,
  res,
  next,
) => {
  if (req.method !== "POST") {
    next();
    return;
  }

  const path = req.path;

  const isCollectionCreation =
    path === "/" || path === "";

  const isBulkCollectionAdd =
    /^\/by-mark\/[^/]+\/?$/.test(path);

  const isSingleCollectionAdd =
    /^\/[^/]+\/marks\/?$/.test(path);

  if (
    !isCollectionCreation &&
    !isBulkCollectionAdd &&
    !isSingleCollectionAdd
  ) {
    next();
    return;
  }

  requireAuth(req, res, (authError?: unknown) => {
    if (authError) {
      next(authError);
      return;
    }

    enforceCollectionWrite(req).then(
      () => next(),
      (error: unknown) => next(error),
    );
  });
};

// File: server/src/modules/collections/collection-entitlement-guard.ts
// End of file
