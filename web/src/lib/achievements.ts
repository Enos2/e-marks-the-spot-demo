
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/achievements.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Defines and calculates travel achievements from authenticated account
 *   statistics returned by the existing marks statistics endpoint.
 *
 * DETAILED EXPLANATION:
 *   - Calculates mark creation milestones.
 *   - Calculates category exploration milestones.
 *   - Calculates public sharing and community engagement milestones.
 *   - Calculates trail-distance milestones.
 *   - Returns earned, locked and in-progress achievements.
 *   - Calculates progress towards the next achievement level.
 *
 * PRIVACY:
 *   Uses the current user's own aggregate statistics only.
 *   Does not expose private marks, exact coordinates or other users' data.
 */

import type { MarkStats } from "./endpoints";

export type AchievementCategory =
  | "exploration"
  | "discovery"
  | "sharing"
  | "community"
  | "journey";

export type AchievementTier =
  | "bronze"
  | "silver"
  | "gold"
  | "platinum";

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  icon: string;
  target: number;
  unit: string;
  calculate: (stats: MarkStats) => number;
}

export interface AchievementProgress {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  icon: string;
  target: number;
  unit: string;
  current: number;
  progress: number;
  earned: boolean;
  remaining: number;
}

export interface AchievementSummary {
  total: number;
  earned: number;
  locked: number;
  completion: number;
  byCategory: Record<AchievementCategory, {
    total: number;
    earned: number;
  }>;
  byTier: Record<AchievementTier, {
    total: number;
    earned: number;
  }>;
}

const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: "first-memory",
    title: "First Footprint",
    description: "Record your first visited place.",
    category: "exploration",
    tier: "bronze",
    icon: "👣",
    target: 1,
    unit: "mark",
    calculate: (stats) => stats.totals.marks,
  },
  {
    id: "explorer-10",
    title: "Curious Explorer",
    description: "Record 10 visited places.",
    category: "exploration",
    tier: "bronze",
    icon: "🧭",
    target: 10,
    unit: "marks",
    calculate: (stats) => stats.totals.marks,
  },
  {
    id: "explorer-25",
    title: "Pathfinder",
    description: "Record 25 visited places.",
    category: "exploration",
    tier: "silver",
    icon: "🥾",
    target: 25,
    unit: "marks",
    calculate: (stats) => stats.totals.marks,
  },
  {
    id: "explorer-50",
    title: "Seasoned Traveller",
    description: "Record 50 visited places.",
    category: "exploration",
    tier: "gold",
    icon: "🌍",
    target: 50,
    unit: "marks",
    calculate: (stats) => stats.totals.marks,
  },
  {
    id: "explorer-100",
    title: "Legendary Explorer",
    description: "Record 100 visited places.",
    category: "exploration",
    tier: "platinum",
    icon: "🏆",
    target: 100,
    unit: "marks",
    calculate: (stats) => stats.totals.marks,
  },
  {
    id: "category-3",
    title: "Variety Seeker",
    description: "Explore at least three different mark categories.",
    category: "discovery",
    tier: "bronze",
    icon: "🎨",
    target: 3,
    unit: "categories",
    calculate: (stats) => stats.byCategory.filter((item) => item.n > 0).length,
  },
  {
    id: "category-5",
    title: "Well-Rounded Explorer",
    description: "Explore at least five different mark categories.",
    category: "discovery",
    tier: "silver",
    icon: "🗺️",
    target: 5,
    unit: "categories",
    calculate: (stats) => stats.byCategory.filter((item) => item.n > 0).length,
  },
  {
    id: "category-all",
    title: "Master of Discovery",
    description: "Explore every available mark category.",
    category: "discovery",
    tier: "platinum",
    icon: "🌈",
    target: 7,
    unit: "categories",
    calculate: (stats) => stats.byCategory.filter((item) => item.n > 0).length,
  },
  {
    id: "public-1",
    title: "Open Explorer",
    description: "Share your first public memory.",
    category: "sharing",
    tier: "bronze",
    icon: "🌐",
    target: 1,
    unit: "public marks",
    calculate: (stats) => stats.totals.public,
  },
  {
    id: "public-10",
    title: "Storyteller",
    description: "Share 10 public memories.",
    category: "sharing",
    tier: "silver",
    icon: "📖",
    target: 10,
    unit: "public marks",
    calculate: (stats) => stats.totals.public,
  },
  {
    id: "public-25",
    title: "World Connector",
    description: "Share 25 public memories.",
    category: "sharing",
    tier: "gold",
    icon: "🤝",
    target: 25,
    unit: "public marks",
    calculate: (stats) => stats.totals.public,
  },
  {
    id: "trail-1",
    title: "Trail Starter",
    description: "Record one kilometre of travelled trails.",
    category: "journey",
    tier: "bronze",
    icon: "🚶",
    target: 1,
    unit: "km",
    calculate: (stats) => stats.totals.trailDistanceM / 1000,
  },
  {
    id: "trail-10",
    title: "Trailblazer",
    description: "Record 10 kilometres of travelled trails.",
    category: "journey",
    tier: "silver",
    icon: "🥾",
    target: 10,
    unit: "km",
    calculate: (stats) => stats.totals.trailDistanceM / 1000,
  },
  {
    id: "trail-50",
    title: "Long-Distance Explorer",
    description: "Record 50 kilometres of travelled trails.",
    category: "journey",
    tier: "gold",
    icon: "🏔️",
    target: 50,
    unit: "km",
    calculate: (stats) => stats.totals.trailDistanceM / 1000,
  },
  {
    id: "trail-100",
    title: "Path Legend",
    description: "Record 100 kilometres of travelled trails.",
    category: "journey",
    tier: "platinum",
    icon: "🚩",
    target: 100,
    unit: "km",
    calculate: (stats) => stats.totals.trailDistanceM / 1000,
  },
  {
    id: "community-10",
    title: "Getting Noticed",
    description: "Receive 10 likes on your memories.",
    category: "community",
    tier: "bronze",
    icon: "❤️",
    target: 10,
    unit: "likes",
    calculate: (stats) => stats.totals.likesReceived,
  },
  {
    id: "community-50",
    title: "Community Favourite",
    description: "Receive 50 likes on your memories.",
    category: "community",
    tier: "silver",
    icon: "💛",
    target: 50,
    unit: "likes",
    calculate: (stats) => stats.totals.likesReceived,
  },
  {
    id: "community-100",
    title: "Loved by Explorers",
    description: "Receive 100 likes on your memories.",
    category: "community",
    tier: "gold",
    icon: "💎",
    target: 100,
    unit: "likes",
    calculate: (stats) => stats.totals.likesReceived,
  },
  {
    id: "conversation-10",
    title: "Conversation Starter",
    description: "Receive 10 comments on your memories.",
    category: "community",
    tier: "bronze",
    icon: "💬",
    target: 10,
    unit: "comments",
    calculate: (stats) => stats.totals.commentsReceived,
  },
  {
    id: "conversation-50",
    title: "Inspiring Storyteller",
    description: "Receive 50 comments on your memories.",
    category: "community",
    tier: "gold",
    icon: "🗣️",
    target: 50,
    unit: "comments",
    calculate: (stats) => stats.totals.commentsReceived,
  },
];

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  exploration: "Exploration",
  discovery: "Discovery",
  sharing: "Sharing",
  community: "Community",
  journey: "Journeys",
};

const TIER_ORDER: AchievementTier[] = [
  "bronze",
  "silver",
  "gold",
  "platinum",
];

function safeValue(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function calculateProgress(
  definition: AchievementDefinition,
  stats: MarkStats,
): AchievementProgress {
  const current = safeValue(definition.calculate(stats));
  const earned = current >= definition.target;

  return {
    id: definition.id,
    title: definition.title,
    description: definition.description,
    category: definition.category,
    tier: definition.tier,
    icon: definition.icon,
    target: definition.target,
    unit: definition.unit,
    current,
    progress: Math.min(
      100,
      Math.round((current / definition.target) * 100),
    ),
    earned,
    remaining: Math.max(0, definition.target - current),
  };
}

export function calculateAchievements(
  stats: MarkStats,
): AchievementProgress[] {
  return ACHIEVEMENTS.map((definition) =>
    calculateProgress(definition, stats),
  );
}

export function summarizeAchievements(
  achievements: AchievementProgress[],
): AchievementSummary {
  const categories: AchievementCategory[] = [
    "exploration",
    "discovery",
    "sharing",
    "community",
    "journey",
  ];

  const byCategory = Object.fromEntries(
    categories.map((category) => {
      const matching = achievements.filter(
        (item) => item.category === category,
      );

      return [
        category,
        {
          total: matching.length,
          earned: matching.filter((item) => item.earned).length,
        },
      ];
    }),
  ) as AchievementSummary["byCategory"];

  const byTier = Object.fromEntries(
    TIER_ORDER.map((tier) => {
      const matching = achievements.filter(
        (item) => item.tier === tier,
      );

      return [
        tier,
        {
          total: matching.length,
          earned: matching.filter((item) => item.earned).length,
        },
      ];
    }),
  ) as AchievementSummary["byTier"];

  const earned = achievements.filter(
    (item) => item.earned,
  ).length;

  return {
    total: achievements.length,
    earned,
    locked: achievements.length - earned,
    completion: achievements.length
      ? Math.round((earned / achievements.length) * 100)
      : 0,
    byCategory,
    byTier,
  };
}

export function achievementCategoryLabel(
  category: AchievementCategory,
): string {
  return CATEGORY_LABELS[category];
}

export function nextAchievements(
  achievements: AchievementProgress[],
  limit = 4,
): AchievementProgress[] {
  return achievements
    .filter((item) => !item.earned)
    .sort((a, b) => {
      if (b.progress !== a.progress) {
        return b.progress - a.progress;
      }

      return a.remaining - b.remaining;
    })
    .slice(0, limit);
}

export function earnedAchievements(
  achievements: AchievementProgress[],
): AchievementProgress[] {
  return achievements.filter((item) => item.earned);
}

// File: web/src/lib/achievements.ts
// End of file
