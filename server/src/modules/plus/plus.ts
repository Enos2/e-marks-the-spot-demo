
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/plus/plus.ts
 * STATUS: UPDATED FILE - adds a live entitlement and collection usage endpoint.
 *
 * PURPOSE:
 *   Exposes Plus-only features and the signed-in member's current plan usage.
 *
 * DETAILED EXPLANATION:
 *   GET /entitlements:
 *     - Returns the member's current Free or Plus entitlements.
 *     - Reports the number of collections they own.
 *     - Reports the total mark associations across their collections.
 *     - Reports the largest number of marks in any one collection.
 *     - Does not expose another member's data.
 *
 *   GET /insights?days=60|90:
 *     - Plus-only extended creator insights.
 *     - Returns counts about the signed-in member's own marks.
 *
 * SECURITY:
 *   Both routes require authentication. The usage query is always scoped
 *   to the authenticated user's ID and never accepts a user ID from input.
 *
 * CONNECTS TO:
 *   lib/entitlements.ts, db/database.ts,
 *   middleware/security-middleware.ts, modules/insights/insights.ts.
 */

import { Router, type Request } from "express";
import { z } from "zod";
import { query } from "../../db/database";
import { getEntitlements, requirePlus } from "../../lib/entitlements";
import {
  asyncHandler,
  requireAuth,
  validate,
} from "../../middleware/security-middleware";
import { buildOverview } from "../insights/insights";

export const plusRouter = Router();

const getQuery = <T>(req: Request): T =>
  req.query as unknown as T;

const daysQuery = z.object({
  days: z.coerce
    .number()
    .int()
    .refine(
      (value) => [60, 90].includes(value),
      "days must be 60 or 90",
    )
    .default(90),
});

interface CollectionUsageRow {
  collections_used: number;
  mark_associations: number;
  largest_collection_mark_count: number;
}

/**
 * Returns the current member's plan limits and actual collection usage.
 *
 * The subqueries are scoped to the authenticated owner. Collaborator
 * contributions do not change the ownership usage reported here.
 */
plusRouter.get(
  "/entitlements",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [entitlements, usageResult] = await Promise.all([
      getEntitlements(userId),
      query<CollectionUsageRow>(
        `SELECT
           (
             SELECT count(*)::int
               FROM collections c
              WHERE c.owner_id = $1::uuid
           ) AS collections_used,

           (
             SELECT count(*)::int
               FROM collection_marks cm
               JOIN collections c
                 ON c.id = cm.collection_id
              WHERE c.owner_id = $1::uuid
           ) AS mark_associations,

           COALESCE(
             (
               SELECT max(collection_counts.mark_count)::int
                 FROM (
                   SELECT count(*)::int AS mark_count
                     FROM collection_marks cm
                     JOIN collections c
                       ON c.id = cm.collection_id
                    WHERE c.owner_id = $1::uuid
                    GROUP BY c.id
                 ) collection_counts
             ),
             0
           ) AS largest_collection_mark_count`,
        [userId],
      ),
    ]);

    const usage = usageResult.rows[0];

    res.json({
      entitlements: {
        plus: entitlements.plus,
        plusUntil: entitlements.plusUntil,
        insightsMaxDays: entitlements.insightsMaxDays,
        csvExport: entitlements.csvExport,
        collectionsMax: entitlements.collectionsMax,
        collectionMarksMax: entitlements.collectionMarksMax,
      },
      usage: {
        collectionsUsed: usage?.collections_used ?? 0,
        markAssociations: usage?.mark_associations ?? 0,
        largestCollectionMarkCount:
          usage?.largest_collection_mark_count ?? 0,
        collectionsRemaining: Math.max(
          0,
          entitlements.collectionsMax -
            (usage?.collections_used ?? 0),
        ),
        marksRemainingInLargestCollection: Math.max(
          0,
          entitlements.collectionMarksMax -
            (usage?.largest_collection_mark_count ?? 0),
        ),
      },
    });
  }),
);

plusRouter.get(
  "/insights",
  requireAuth,
  requirePlus,
  validate(daysQuery, "query"),
  asyncHandler(async (req, res) => {
    const { days } = getQuery<z.infer<typeof daysQuery>>(req);

    res.json(
      await buildOverview(req.auth!.userId, days),
    );
  }),
);

// File: server/src/modules/plus/plus.ts
// End of file
