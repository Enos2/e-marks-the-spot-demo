
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/hunt-organizer.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Data loading and calculations for the Hunt Organizer Dashboard.
 *
 * DETAILED EXPLANATION:
 *   - Loads hunts created by the signed-in member.
 *   - Loads participant rosters for those hunts with bounded concurrency.
 *   - Calculates pending approvals, active players and hunt status totals.
 *   - Keeps individual hunt failures separate from the main dashboard.
 *
 * SECURITY:
 *   - Uses existing authenticated hunt endpoints.
 *   - Does not expose checkpoint coordinates or player location.
 *   - The backend remains responsible for every organizer permission.
 */

import {
  huntsApi,
  type HuntMember,
  type HuntSummary,
} from "./endpoints";

export interface OrganizerHunt {
  hunt: HuntSummary;
  members: HuntMember[];
  membersError: string | null;
}

export interface OrganizerOverview {
  hunts: OrganizerHunt[];
  errors: string[];
}

function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The information could not be loaded.";
}

async function loadAllOwnedHunts(): Promise<HuntSummary[]> {
  const items: HuntSummary[] = [];
  let cursor: string | undefined;

  for (let pageNumber = 0; pageNumber < 10; pageNumber += 1) {
    const page = await huntsApi.mine({
      limit: 100,
      role: "owner",
      ...(cursor ? { cursor } : {}),
    });

    items.push(...page.items);

    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }

  return items;
}

async function withConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;

      if (index >= items.length) return;

      results[index] = await worker(items[index]);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runWorker(),
  );

  await Promise.all(workers);
  return results;
}

export async function loadOrganizerOverview(): Promise<OrganizerOverview> {
  const errors: string[] = [];
  const hunts = await loadAllOwnedHunts();

  const results = await withConcurrency(
    hunts,
    4,
    async (hunt): Promise<OrganizerHunt> => {
      try {
        const result = await huntsApi.members(hunt.id);

        return {
          hunt,
          members: result.items,
          membersError: null,
        };
      } catch (error) {
        const message = messageOf(error);
        errors.push(`${hunt.title}: ${message}`);

        return {
          hunt,
          members: [],
          membersError: message,
        };
      }
    },
  );

  return {
    hunts: results,
    errors,
  };
}

export function organizerStats(hunts: OrganizerHunt[]) {
  const allMembers = hunts.flatMap((item) => item.members);

  return {
    totalHunts: hunts.length,
    drafts: hunts.filter((item) => item.hunt.status === "draft").length,
    activeHunts: hunts.filter((item) => item.hunt.status === "active").length,
    endedHunts: hunts.filter((item) => item.hunt.status === "ended").length,
    activePlayers: allMembers.filter(
      (member) =>
        member.status === "active" && member.role === "player",
    ).length,
    pendingApprovals: allMembers.filter(
      (member) => member.status === "requested",
    ).length,
  };
}

export function formatOrganizerDate(value: string | null): string {
  if (!value) return "Not scheduled";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function huntStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    draft: "Draft",
    active: "Live",
    ended: "Ended",
  };

  return labels[status] ?? status;
}

export function memberRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    owner: "Creator",
    organizer: "Organiser",
    player: "Player",
  };

  return labels[role] ?? role;
}

// File: web/src/lib/hunt-organizer.ts
// End of file
