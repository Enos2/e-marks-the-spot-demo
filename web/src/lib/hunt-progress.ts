
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/hunt-progress.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Loads and summarizes the signed-in member's treasure-hunt progress.
 *
 * DETAILED EXPLANATION:
 *   - Loads hunts where the member participates as a player or organizer.
 *   - Retrieves personal progress from the existing hunt play endpoint.
 *   - Uses bounded concurrency to avoid flooding the server.
 *   - Keeps pending join requests separate from active participation.
 *   - Continues the dashboard when an individual hunt's progress cannot load.
 *
 * PRIVACY AND SECURITY:
 *   - Uses authenticated endpoints.
 *   - Requests only the signed-in member's own hunt progress.
 *   - Never retrieves checkpoint coordinates for this dashboard.
 *   - The server remains responsible for membership authorization.
 */

import {
  huntsApi,
  type HuntSummary,
  type PlayState,
} from "./endpoints";

export interface HuntProgressEntry {
  hunt: HuntSummary;
  progress: PlayState["progress"] | null;
  progressError: boolean;
}

export interface HuntProgressSummary {
  joinedHunts: number;
  pendingRequests: number;
  activeHunts: number;
  endedHunts: number;
  completedHunts: number;
  totalPoints: number;
  checkpointsFound: number;
  checkpointsAvailable: number;
  completionRate: number;
}

const PAGE_SIZE = 100;
const MAX_HUNT_PAGES = 20;
const LOOKUP_CONCURRENCY = 4;

export async function loadHuntProgress(): Promise<HuntProgressEntry[]> {
  const hunts: HuntSummary[] = [];
  let cursor: string | undefined;

  for (
    let pageNumber = 0;
    pageNumber < MAX_HUNT_PAGES;
    pageNumber += 1
  ) {
    const page = await huntsApi.mine({
      limit: PAGE_SIZE,
      role: "player",
      ...(cursor ? { cursor } : {}),
    });

    hunts.push(...page.items);

    if (!page.nextCursor) {
      break;
    }

    cursor = page.nextCursor;

    if (pageNumber === MAX_HUNT_PAGES - 1) {
      throw new Error(
        "Your hunt history is too large to load in one dashboard. Please try again later.",
      );
    }
  }

  const entries: HuntProgressEntry[] = new Array(hunts.length);

  for (
    let start = 0;
    start < hunts.length;
    start += LOOKUP_CONCURRENCY
  ) {
    const batch = hunts.slice(
      start,
      start + LOOKUP_CONCURRENCY,
    );

    const results = await Promise.all(
      batch.map(async (hunt): Promise<HuntProgressEntry> => {
        if (
          hunt.me.status !== "active" ||
          hunt.status === "draft"
        ) {
          return {
            hunt,
            progress: null,
            progressError: false,
          };
        }

        try {
          const result = await huntsApi.play(hunt.id);

          return {
            hunt,
            progress: result.progress,
            progressError: false,
          };
        } catch {
          return {
            hunt,
            progress: null,
            progressError: true,
          };
        }
      }),
    );

    results.forEach((entry, index) => {
      entries[start + index] = entry;
    });
  }

  return entries;
}

export function summarizeHuntProgress(
  entries: HuntProgressEntry[],
): HuntProgressSummary {
  const summary: HuntProgressSummary = {
    joinedHunts: 0,
    pendingRequests: 0,
    activeHunts: 0,
    endedHunts: 0,
    completedHunts: 0,
    totalPoints: 0,
    checkpointsFound: 0,
    checkpointsAvailable: 0,
    completionRate: 0,
  };

  for (const entry of entries) {
    const { hunt, progress } = entry;

    if (hunt.me.status === "requested") {
      summary.pendingRequests += 1;
      continue;
    }

    if (hunt.me.status !== "active") {
      continue;
    }

    summary.joinedHunts += 1;

    if (hunt.status === "active") {
      summary.activeHunts += 1;
    }

    if (hunt.status === "ended") {
      summary.endedHunts += 1;
    }

    if (!progress) {
      continue;
    }

    summary.totalPoints += progress.points;
    summary.checkpointsFound += progress.found;
    summary.checkpointsAvailable += progress.total;

    if (progress.completed) {
      summary.completedHunts += 1;
    }
  }

  summary.completionRate =
    summary.checkpointsAvailable > 0
      ? Math.round(
          (summary.checkpointsFound /
            summary.checkpointsAvailable) *
            100,
        )
      : 0;

  return summary;
}

// File: web/src/lib/hunt-progress.ts
// End of file
