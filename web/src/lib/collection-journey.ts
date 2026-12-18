
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/collection-journey.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Loads collection data and calculates chronological journey insights.
 *
 * DETAILED EXPLANATION:
 *   - Loads all collections owned by the authenticated member.
 *   - Loads every accessible mark in a selected collection using cursor pagination.
 *   - Calculates visit totals, unique visit days and trail statistics.
 *   - Calculates transport-mode and category breakdowns.
 *   - Sorts visits chronologically without exposing location coordinates.
 *
 * PRIVACY:
 *   All mark data comes from the existing collection marks endpoint.
 *   The server remains responsible for collection and mark visibility.
 *   This module never requests or displays private coordinates separately.
 */

import {
  collectionsApi,
  type Collection,
} from "./collections-api";

import type {
  Category,
  PublicMark,
  TransportMode,
} from "./endpoints";

export interface JourneyBreakdownItem<T extends string> {
  key: T;
  count: number;
  percentage: number;
}

export interface CollectionJourneySummary {
  collectionId: string;
  totalVisits: number;
  uniqueVisitDays: number;
  totalTrailDistanceM: number;
  totalTrailDurationS: number;
  firstVisitAt: string | null;
  latestVisitAt: string | null;
  transportBreakdown: JourneyBreakdownItem<TransportMode | "unspecified">[];
  categoryBreakdown: JourneyBreakdownItem<Category>[];
  marks: PublicMark[];
}

const PAGE_SIZE = 100;
const MAX_COLLECTION_PAGES = 10;
const MAX_MARK_PAGES = 25;

export async function loadMyJourneyCollections(): Promise<Collection[]> {
  const collections: Collection[] = [];
  let cursor: string | undefined;

  for (let pageNumber = 0; pageNumber < MAX_COLLECTION_PAGES; pageNumber += 1) {
    const page = await collectionsApi.mine({
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });

    collections.push(...page.items);

    if (!page.nextCursor) {
      return collections;
    }

    cursor = page.nextCursor;
  }

  throw new Error(
    "Your collection list is larger than the supported page limit. Please try again.",
  );
}

export async function loadCollectionJourney(
  collectionId: string,
): Promise<CollectionJourneySummary> {
  const marks: PublicMark[] = [];
  let cursor: string | undefined;

  for (let pageNumber = 0; pageNumber < MAX_MARK_PAGES; pageNumber += 1) {
    const page = await collectionsApi.marks(collectionId, {
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });

    marks.push(...page.items);

    if (!page.nextCursor) {
      return buildCollectionJourney(collectionId, marks);
    }

    cursor = page.nextCursor;
  }

  throw new Error(
    "This collection contains more marks than the journey workspace can currently load.",
  );
}

function buildBreakdown<T extends string>(
  values: Array<T | null>,
  fallback?: T,
): JourneyBreakdownItem<T>[] {
  const counts = new Map<T, number>();

  for (const value of values) {
    if (value === null) {
      if (fallback !== undefined) {
        counts.set(fallback, (counts.get(fallback) ?? 0) + 1);
      }

      continue;
    }

    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  const total = values.length;

  return [...counts.entries()]
    .map(([key, count]) => ({
      key,
      count,
      percentage: total > 0
        ? Math.round((count / total) * 100)
        : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

function countUniqueVisitDays(marks: PublicMark[]): number {
  const days = new Set<string>();

  for (const mark of marks) {
    const date = new Date(mark.visitedAt);

    if (Number.isNaN(date.getTime())) {
      continue;
    }

    const localDay = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");

    days.add(localDay);
  }

  return days.size;
}

export function buildCollectionJourney(
  collectionId: string,
  sourceMarks: PublicMark[],
): CollectionJourneySummary {
  const marks = [...sourceMarks].sort((a, b) => {
    const first = new Date(a.visitedAt).getTime();
    const second = new Date(b.visitedAt).getTime();

    return second - first;
  });

  const validDates = marks
    .map((mark) => mark.visitedAt)
    .filter((value) => !Number.isNaN(new Date(value).getTime()))
    .sort(
      (a, b) =>
        new Date(a).getTime() - new Date(b).getTime(),
    );

  const totalTrailDistanceM = marks.reduce(
    (total, mark) =>
      total + Math.max(0, mark.trail.distanceM ?? 0),
    0,
  );

  const totalTrailDurationS = marks.reduce(
    (total, mark) =>
      total + Math.max(0, mark.trail.durationS ?? 0),
    0,
  );

  return {
    collectionId,
    totalVisits: marks.length,
    uniqueVisitDays: countUniqueVisitDays(marks),
    totalTrailDistanceM,
    totalTrailDurationS,
    firstVisitAt: validDates[0] ?? null,
    latestVisitAt: validDates[validDates.length - 1] ?? null,
    transportBreakdown: buildBreakdown<TransportMode | "unspecified">(
      marks.map((mark) => mark.transportMode),
      "unspecified",
    ),
    categoryBreakdown: buildBreakdown<Category>(
      marks.map((mark) => mark.category),
    ),
    marks,
  };
}

// File: web/src/lib/collection-journey.ts
// End of file
