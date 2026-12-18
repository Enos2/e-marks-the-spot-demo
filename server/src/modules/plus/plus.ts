
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/plus/plus.ts
 * STATUS: UPDATED FILE - provides Plus entitlements, collection-level capacity management and extended insights.
 *
 * PURPOSE:
 *   Provides authenticated membership information, plan usage,
 *   individual collection capacity information and Plus insights.
 *
 * DETAILED EXPLANATION:
 *   GET /entitlements:
 *     Returns current plan limits and aggregate collection usage.
 *
 *   GET /collections:
 *     Returns every collection owned by the authenticated member.
 *     Includes mark count, capacity limit, remaining capacity,
 *     usage percentage and moderation status.
 *
 *   GET /insights:
 *     Returns extended creator insights for Plus members.
 *
 * SECURITY:
 *   - All endpoints require authentication.
 *   - Collection queries are restricted to the authenticated owner.
 *   - Collaborator access does not expose another owner's collections.
 *   - Free members can access their own capacity information.
 *   - Plus-only insights remain protected by requirePlus.
 *
 * CONNECTS TO:
 *   lib/entitlements.ts
 *   db/database.ts
 *   middleware/security-middleware.ts
 *   modules/insights/insights.ts
 */

import { Router, type Request } from "express";
import { z } from "zod";

import { query } from "../../db/database";
import {
  getEntitlements,
  requirePlus,
} from "../../lib/entitlements";

import {
  asyncHandler,
  requireAuth,
  validate,
} from "../../middleware/security-middleware";

import { buildOverview } from "../insights/insights";

export const plusRouter = Router();

/* ------------------------------------------------------------------ */
/* Request helpers                                                      */
/* ------------------------------------------------------------------ */

const getQuery = <T>(req: Request): T =>
  req.query as unknown as T;

/* ------------------------------------------------------------------ */
/* Validation                                                           */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Database types                                                       */
/* ------------------------------------------------------------------ */

interface CollectionUsageRow {
  collections_used: number;
  mark_associations: number;
  largest_collection_mark_count: number;
}

interface CollectionCapacityRow {
  id: string;
  title: string;
  visibility: string;
  moderation_status: string;
  created_at: Date;
  updated_at: Date;
  mark_count: number;
}

/* ------------------------------------------------------------------ */
/* Aggregate membership usage                                          */
/* ------------------------------------------------------------------ */

plusRouter.get(
  "/entitlements",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [
      entitlements,
      usageResult,
    ] = await Promise.all([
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

    const collectionsUsed =
      usage?.collections_used ?? 0;

    const markAssociations =
      usage?.mark_associations ?? 0;

    const largestCollectionMarkCount =
      usage?.largest_collection_mark_count ?? 0;

    res.json({
      entitlements: {
        plus: entitlements.plus,
        plusUntil: entitlements.plusUntil,
        insightsMaxDays:
          entitlements.insightsMaxDays,
        csvExport: entitlements.csvExport,
        collectionsMax:
          entitlements.collectionsMax,
        collectionMarksMax:
          entitlements.collectionMarksMax,
      },

      usage: {
        collectionsUsed,
        markAssociations,
        largestCollectionMarkCount,

        collectionsRemaining: Math.max(
          0,
          entitlements.collectionsMax -
            collectionsUsed,
        ),

        marksRemainingInLargestCollection:
          Math.max(
            0,
            entitlements.collectionMarksMax -
              largestCollectionMarkCount,
          ),
      },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Individual collection capacity                                      */
/* ------------------------------------------------------------------ */

/**
 * Returns capacity information for all collections owned by
 * the authenticated member.
 *
 * This endpoint deliberately does not require Plus:
 * Free members need to see their current limits too.
 *
 * The database query counts collection-mark associations,
 * not just publicly visible marks. Capacity is an ownership
 * and storage limit, not a public visibility calculation.
 */

plusRouter.get(
  "/collections",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;

    const [
      entitlements,
      result,
    ] = await Promise.all([
      getEntitlements(userId),

      query<CollectionCapacityRow>(
        `SELECT
           c.id,
           c.title,
           c.visibility,
           c.moderation_status,
           c.created_at,
           c.updated_at,
           count(cm.mark_id)::int AS mark_count

         FROM collections c

         LEFT JOIN collection_marks cm
           ON cm.collection_id = c.id

         WHERE c.owner_id = $1::uuid

         GROUP BY c.id

         ORDER BY
           count(cm.mark_id) DESC,
           c.updated_at DESC,
           c.id ASC`,
        [userId],
      ),
    ]);

    const markLimit =
      entitlements.collectionMarksMax;

    const collections = result.rows.map(
      (row) => {
        const markCount =
          Number(row.mark_count ?? 0);

        const usagePercent =
          markLimit > 0
            ? Math.round(
                (markCount / markLimit) * 100,
              )
            : 0;

        return {
          id: row.id,
          title: row.title,
          visibility: row.visibility,
          moderationStatus:
            row.moderation_status,

          markCount,
          markLimit,

          remaining: Math.max(
            0,
            markLimit - markCount,
          ),

          usagePercent,

          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      },
    );

    const totalMarkAssociations =
      collections.reduce(
        (total, collection) =>
          total + collection.markCount,
        0,
      );

    const collectionsAtOrAbove80 =
      collections.filter(
        (collection) =>
          collection.usagePercent >= 80,
      ).length;

    const collectionsOverLimit =
      collections.filter(
        (collection) =>
          collection.markCount >
          collection.markLimit,
      ).length;

    res.json({
      entitlements: {
        plus: entitlements.plus,

        collectionsMax:
          entitlements.collectionsMax,

        collectionMarksMax:
          entitlements.collectionMarksMax,
      },

      summary: {
        collectionsUsed:
          collections.length,

        totalMarkAssociations,

        collectionsAtOrAbove80,

        collectionsOverLimit,
      },

      collections,
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Extended creator insights                                            */
/* ------------------------------------------------------------------ */

plusRouter.get(
  "/insights",
  requireAuth,
  requirePlus,
  validate(daysQuery, "query"),

  asyncHandler(async (req, res) => {
    const { days } =
      getQuery<z.infer<typeof daysQuery>>(req);

    res.json(
      await buildOverview(
        req.auth!.userId,
        days,
      ),
    );
  }),
);

// File: server/src/modules/plus/plus.ts
// End of file
