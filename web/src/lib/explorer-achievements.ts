
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/explorer-achievements.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Defines Explorer achievements and calculates progress from existing
 *   mark statistics and treasure hunt participation.
 *
 * DETAILED EXPLANATION:
 *   - Loads the signed-in user's mark statistics.
 *   - Loads owned and joined hunts using existing pagination.
 *   - Calculates achievement progress without inventing server records.
 *   - Groups achievements into Memories, Exploration, Community and Hunts.
 *   - Supports locked, in-progress and unlocked achievements.
 *
 * PRIVACY:
 *   Uses authenticated, user-scoped API responses only.
 *   Does not access hidden coordinates, private mark content or other
 *   users' private activity.
 */

import {
  huntsApi,
  marksApi,
  type HuntSummary,
  type MarkStats,
} from "./endpoints";

export type AchievementCategory =
  | "memories"
  | "exploration"
  | "community"
  | "hunts";

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: string;
  target: number;
  unit: string;
  calculate: (context: AchievementContext) => number;
}

export interface AchievementContext {
  stats: MarkStats;
  ownedHunts: HuntSummary[];
  joinedHunts: HuntSummary[];
}

export interface ExplorerAchievement extends AchievementDefinition {
  progress: number;
  unlocked: boolean;
  percentage: number;
  remaining: number;
}

export interface ExplorerAchievementSummary {
  achievements: ExplorerAchievement[];
  total: number;
  unlocked: number;
  inProgress: number;
  locked: number;
  percentage: number;
  categories: Record<
    AchievementCategory,
    {
      total: number;
      unlocked: number;
      percentage: number;
    }
  >;
  context: {
    marks: number;
    publicMarks: number;
    trailDistanceKm: number;
    likesReceived: number;
    categoriesExplored: number;
    ownedHunts: number;
    joinedHunts: number;
    activeHunts: number;
    endedHunts: number;
  };
}

const MAX_PAGES = 10;
const PAGE_SIZE = 100;

async function loadHunts(
  role: "owner" | "player",
): Promise<HuntSummary[]> {
  const hunts: HuntSummary[] = [];
  let cursor: string | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await huntsApi.mine({
      limit: PAGE_SIZE,
      role,
      ...(cursor ? { cursor } : {}),
    });

    hunts.push(...result.items);

    if (!result.nextCursor) {
      break;
    }

    cursor = result.nextCursor;
  }

  return hunts;
}

function uniqueHunts(hunts: HuntSummary[]): HuntSummary[] {
  return Array.from(
    new Map(hunts.map((hunt) => [hunt.id, hunt])).values(),
  );
}

const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: "first-memory",
    title: "First Memory",
    description: "Create your first location memory.",
    category: "memories",
    icon: "📍",
    target: 1,
    unit: "memory",
    calculate: ({ stats }) => stats.totals.marks,
  },
  {
    id: "memory-collector",
    title: "Memory Collector",
    description: "Record ten memorable places.",
    category: "memories",
    icon: "📚",
    target: 10,
    unit: "memories",
    calculate: ({ stats }) => stats.totals.marks,
  },
  {
    id: "memory-keeper",
    title: "Memory Keeper",
    description: "Build a collection of fifty memories.",
    category: "memories",
    icon: "🏅",
    target: 50,
    unit: "memories",
    calculate: ({ stats }) => stats.totals.marks,
  },
  {
    id: "memory-legend",
    title: "Memory Legend",
    description: "Record one hundred memorable places.",
    category: "memories",
    icon: "🏆",
    target: 100,
    unit: "memories",
    calculate: ({ stats }) => stats.totals.marks,
  },
  {
    id: "first-public-memory",
    title: "Open Explorer",
    description: "Share your first public memory.",
    category: "memories",
    icon: "🌍",
    target: 1,
    unit: "public memory",
    calculate: ({ stats }) => stats.totals.public,
  },
  {
    id: "public-storyteller",
    title: "Public Storyteller",
    description: "Share ten public memories.",
    category: "memories",
    icon: "📣",
    target: 10,
    unit: "public memories",
    calculate: ({ stats }) => stats.totals.public,
  },
  {
    id: "category-curious",
    title: "Curious Explorer",
    description: "Explore three different place categories.",
    category: "exploration",
    icon: "🧭",
    target: 3,
    unit: "categories",
    calculate: ({ stats }) => stats.byCategory.filter((item) => item.n > 0).length,
  },
  {
    id: "category-master",
    title: "Category Explorer",
    description: "Explore five different place categories.",
    category: "exploration",
    icon: "🗺️",
    target: 5,
    unit: "categories",
    calculate: ({ stats }) => stats.byCategory.filter((item) => item.n > 0).length,
  },
  {
    id: "trail-starter",
    title: "Trail Starter",
    description: "Record at least one kilometre of trails.",
    category: "exploration",
    icon: "🥾",
    target: 1,
    unit: "km",
    calculate: ({ stats }) => stats.totals.trailDistanceM / 1000,
  },
  {
    id: "trail-blazer",
    title: "Trail Blazer",
    description: "Record ten kilometres of trails.",
    category: "exploration",
    icon: "⛰️",
    target: 10,
    unit: "km",
    calculate: ({ stats }) => stats.totals.trailDistanceM / 1000,
  },
  {
    id: "long-distance-explorer",
    title: "Long Distance Explorer",
    description: "Record one hundred kilometres of trails.",
    category: "exploration",
    icon: "🚩",
    target: 100,
    unit: "km",
    calculate: ({ stats }) => stats.totals.trailDistanceM / 1000,
  },
  {
    id: "first-appreciation",
    title: "First Appreciation",
    description: "Receive your first like on a memory.",
    category: "community",
    icon: "❤️",
    target: 1,
    unit: "like",
    calculate: ({ stats }) => stats.totals.likesReceived,
  },
  {
    id: "community-favourite",
    title: "Community Favourite",
    description: "Receive one hundred likes on your memories.",
    category: "community",
    icon: "💖",
    target: 100,
    unit: "likes",
    calculate: ({ stats }) => stats.totals.likesReceived,
  },
  {
    id: "first-hunt",
    title: "Treasure Seeker",
    description: "Join your first treasure hunt.",
    category: "hunts",
    icon: "🗝️",
    target: 1,
    unit: "hunt",
    calculate: ({ joinedHunts }) => joinedHunts.length,
  },
  {
    id: "hunt-regular",
    title: "Hunt Regular",
    description: "Join five different treasure hunts.",
    category: "hunts",
    icon: "🧩",
    target: 5,
    unit: "hunts",
    calculate: ({ joinedHunts }) => joinedHunts.length,
  },
  {
    id: "hunt-creator",
    title: "Hunt Creator",
    description: "Create your first treasure hunt.",
    category: "hunts",
    icon: "🧠",
    target: 1,
    unit: "created hunt",
    calculate: ({ ownedHunts }) => ownedHunts.length,
  },
  {
    id: "hunt-organiser",
    title: "Hunt Organiser",
    description: "Create five treasure hunts.",
    category: "hunts",
    icon: "🎯",
    target: 5,
    unit: "created hunts",
    calculate: ({ ownedHunts }) => ownedHunts.length,
  },
  {
    id: "active-organiser",
    title: "Active Organiser",
    description: "Have three active hunts that you created.",
    category: "hunts",
    icon: "🚀",
    target: 3,
    unit: "active hunts",
    calculate: ({ ownedHunts }) =>
      ownedHunts.filter((hunt) => hunt.status === "active").length,
  },
  {
    id: "completed-organiser",
    title: "Season Finisher",
    description: "Finish organising three hunts.",
    category: "hunts",
    icon: "🏁",
    target: 3,
    unit: "ended hunts",
    calculate: ({ ownedHunts }) =>
      ownedHunts.filter((hunt) => hunt.status === "ended").length,
  },
];

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  memories: "Memories",
  exploration: "Exploration",
  community: "Community",
  hunts: "Treasure Hunts",
};

export const achievementCategoryLabels = CATEGORY_LABELS;

export async function loadExplorerAchievements(): Promise<ExplorerAchievementSummary> {
  const [stats, ownedHunts, joinedHunts] = await Promise.all([
    marksApi.statsMe(),
    loadHunts("owner"),
    loadHunts("player"),
  ]);

  const owned = uniqueHunts(ownedHunts);
  const joined = uniqueHunts(
    joinedHunts.filter((hunt) => !owned.some((ownedHunt) => ownedHunt.id === hunt.id)),
  );

  const context: AchievementContext = {
    stats,
    ownedHunts: owned,
    joinedHunts: joined,
  };

  const achievements = ACHIEVEMENTS.map((definition) => {
    const rawProgress = definition.calculate(context);
    const progress = Math.max(
      0,
      Number.isFinite(rawProgress) ? rawProgress : 0,
    );

    const unlocked = progress >= definition.target;

    return {
      ...definition,
      progress: Math.min(progress, definition.target),
      unlocked,
      percentage: Math.min(
        100,
        Math.round((progress / definition.target) * 100),
      ),
      remaining: Math.max(0, definition.target - progress),
    };
  });

  const categories = Object.fromEntries(
    (Object.keys(CATEGORY_LABELS) as AchievementCategory[]).map((category) => {
      const items = achievements.filter(
        (achievement) => achievement.category === category,
      );
      const unlocked = items.filter((item) => item.unlocked).length;

      return [
        category,
        {
          total: items.length,
          unlocked,
          percentage: items.length
            ? Math.round((unlocked / items.length) * 100)
            : 0,
        },
      ];
    }),
  ) as ExplorerAchievementSummary["categories"];

  const unlocked = achievements.filter((item) => item.unlocked).length;

  return {
    achievements,
    total: achievements.length,
    unlocked,
    inProgress: achievements.filter(
      (item) => !item.unlocked && item.progress > 0,
    ).length,
    locked: achievements.filter(
      (item) => !item.unlocked && item.progress === 0,
    ).length,
    percentage: Math.round((unlocked / achievements.length) * 100),
    categories,
    context: {
      marks: stats.totals.marks,
      publicMarks: stats.totals.public,
      trailDistanceKm: stats.totals.trailDistanceM / 1000,
      likesReceived: stats.totals.likesReceived,
      categoriesExplored: stats.byCategory.filter((item) => item.n > 0).length,
      ownedHunts: owned.length,
      joinedHunts: joined.length,
      activeHunts: owned.filter((hunt) => hunt.status === "active").length,
      endedHunts: owned.filter((hunt) => hunt.status === "ended").length,
    },
  };
}

// File: web/src/lib/explorer-achievements.ts
// End of file
