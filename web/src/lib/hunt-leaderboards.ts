
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/hunt-leaderboards.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Loads hunt leaderboards and calculates combined player rankings across
 *   the current user's owned and joined treasure hunts.
 *
 * DETAILED EXPLANATION:
 *   - Loads owned and joined hunts using the existing paginated API.
 *   - Removes duplicate hunts before requesting leaderboard data.
 *   - Loads active and ended hunt leaderboards with bounded concurrency.
 *   - Aggregates points, checkpoint finds, first-place finishes and podiums.
 *   - Keeps individual hunt rankings available for the dashboard.
 *   - Isolates individual leaderboard failures so one failed hunt does not
 *     prevent the other rankings from loading.
 *
 * PRIVACY:
 *   Uses only the authenticated user's accessible hunt memberships and
 *   leaderboard data returned by the server.
 *   Does not request checkpoint coordinates or private location data.
 */

import {
  huntsApi,
  type HuntSummary,
  type LeaderboardEntry,
} from "./endpoints";

export interface HuntLeaderboard {
  hunt: HuntSummary;
  entries: LeaderboardEntry[];
  total: number;
  error: string | null;
}

export interface OverallPlayerRanking {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  points: number;
  checkpointsFound: number;
  huntsRanked: number;
  firstPlaceFinishes: number;
  podiumFinishes: number;
  bestRank: number;
  isMe: boolean;
}

export interface HuntLeaderboardHub {
  hunts: HuntLeaderboard[];
  overall: OverallPlayerRanking[];
  totalHunts: number;
  loadedHunts: number;
  failedHunts: number;
  totalPlayers: number;
  totalPoints: number;
  totalFinds: number;
}

const MAX_HUNT_PAGES = 10;
const HUNT_PAGE_SIZE = 100;
const LEADERBOARD_CONCURRENCY = 4;

async function loadHunts(
  role: "owner" | "player",
): Promise<HuntSummary[]> {
  const results: HuntSummary[] = [];
  let cursor: string | undefined;

  for (let pageNumber = 0; pageNumber < MAX_HUNT_PAGES; pageNumber += 1) {
    const page = await huntsApi.mine({
      limit: HUNT_PAGE_SIZE,
      role,
      ...(cursor ? { cursor } : {}),
    });

    results.push(...page.items);

    if (!page.nextCursor) {
      break;
    }

    cursor = page.nextCursor;
  }

  return results;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;

      if (index >= items.length) {
        return;
      }

      results[index] = await mapper(items[index]);
    }
  }

  const workerCount = Math.min(
    Math.max(1, concurrency),
    items.length,
  );

  await Promise.all(
    Array.from({ length: workerCount }, () => worker()),
  );

  return results;
}

function aggregateRankings(
  leaderboards: HuntLeaderboard[],
): OverallPlayerRanking[] {
  const players = new Map<string, OverallPlayerRanking>();

  for (const leaderboard of leaderboards) {
    if (leaderboard.error) {
      continue;
    }

    for (const entry of leaderboard.entries) {
      const current = players.get(entry.id) ?? {
        id: entry.id,
        username: entry.username,
        displayName: entry.displayName,
        avatarUrl: entry.avatarUrl,
        points: 0,
        checkpointsFound: 0,
        huntsRanked: 0,
        firstPlaceFinishes: 0,
        podiumFinishes: 0,
        bestRank: Number.MAX_SAFE_INTEGER,
        isMe: false,
      };

      current.points += entry.points;
      current.checkpointsFound += entry.found;
      current.huntsRanked += 1;
      current.bestRank = Math.min(current.bestRank, entry.rank);
      current.firstPlaceFinishes += entry.rank === 1 ? 1 : 0;
      current.podiumFinishes += entry.rank <= 3 ? 1 : 0;
      current.isMe = current.isMe || entry.isMe;

      players.set(entry.id, current);
    }
  }

  return Array.from(players.values()).sort((a, b) => {
    if (b.points !== a.points) {
      return b.points - a.points;
    }

    if (b.firstPlaceFinishes !== a.firstPlaceFinishes) {
      return b.firstPlaceFinishes - a.firstPlaceFinishes;
    }

    if (b.checkpointsFound !== a.checkpointsFound) {
      return b.checkpointsFound - a.checkpointsFound;
    }

    return a.displayName.localeCompare(b.displayName);
  });
}

export async function loadHuntLeaderboardHub(): Promise<HuntLeaderboardHub> {
  const [ownedHunts, joinedHunts] = await Promise.all([
    loadHunts("owner"),
    loadHunts("player"),
  ]);

  const uniqueHunts = new Map<string, HuntSummary>();

  for (const hunt of [...ownedHunts, ...joinedHunts]) {
    uniqueHunts.set(hunt.id, hunt);
  }

  const eligibleHunts = Array.from(uniqueHunts.values())
    .filter((hunt) => hunt.status === "active" || hunt.status === "ended")
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "active" ? -1 : 1;
      }

      return a.title.localeCompare(b.title);
    });

  const leaderboards = await mapWithConcurrency(
    eligibleHunts,
    LEADERBOARD_CONCURRENCY,
    async (hunt): Promise<HuntLeaderboard> => {
      try {
        const result = await huntsApi.leaderboard(hunt.id);

        return {
          hunt,
          entries: result.items,
          total: result.total,
          error: null,
        };
      } catch (error) {
        return {
          hunt,
          entries: [],
          total: 0,
          error:
            error instanceof Error
              ? error.message
              : "Leaderboard could not be loaded.",
        };
      }
    },
  );

  const overall = aggregateRankings(leaderboards);
  const loadedHunts = leaderboards.filter(
    (item) => item.error === null,
  );

  return {
    hunts: leaderboards,
    overall,
    totalHunts: eligibleHunts.length,
    loadedHunts: loadedHunts.length,
    failedHunts: leaderboards.length - loadedHunts.length,
    totalPlayers: overall.length,
    totalPoints: overall.reduce(
      (total, player) => total + player.points,
      0,
    ),
    totalFinds: overall.reduce(
      (total, player) => total + player.checkpointsFound,
      0,
    ),
  };
}

// File: web/src/lib/hunt-leaderboards.ts
// End of file
