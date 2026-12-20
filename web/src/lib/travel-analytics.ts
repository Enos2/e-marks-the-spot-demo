/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-analytics.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Transforms the authenticated member's mark statistics into structured
 *   data for the Travel Analytics dashboard.
 *
 * DETAILED EXPLANATION:
 *   - Builds a continuous twelve-month activity series.
 *   - Calculates category and visibility percentages.
 *   - Prepares the most frequently used tags.
 *   - Calculates total trail distance and visit date summaries.
 *   - Keeps all analytics calculations outside the React page.
 *
 * PRIVACY:
 *   Uses only the signed-in member's MarkStats response.
 *   Does not request or expose another member's statistics.
 *   Does not retrieve or reconstruct hidden location coordinates.
 */

import type { MarkStats } from "./endpoints";

export interface TravelAnalyticsPoint {
  key: string;
  label: string;
  value: number;
  percentage: number;
}

export interface TravelAnalyticsData {
  monthly: TravelAnalyticsPoint[];
  categories: TravelAnalyticsPoint[];
  visibility: TravelAnalyticsPoint[];
  tags: TravelAnalyticsPoint[];
  busiestMonth: TravelAnalyticsPoint | null;
  activeMonths: number;
  averageMonthlyMarks: number;
  totalMarks: number;
  trailDistanceM: number;
  trailDistanceKm: number;
  firstVisit: string | null;
  lastVisit: string | null;
}

const VISIBILITY_LABELS: Record<string, string> = {
  private: "Private",
  friends: "Friends",
  public: "Public",
};

const VISIBILITY_ORDER = [
  "private",
  "friends",
  "public",
] as const;

function percentage(value: number, total: number): number {
  if (total <= 0) return 0;

  return Math.round((value / total) * 100);
}

function monthKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");

  return `${year}-${month}`;
}

function monthLabel(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
  }).format(date);
}

function createMonthlySeries(
  stats: MarkStats,
  now: Date,
): TravelAnalyticsPoint[] {
  const values = new Map(
    stats.perMonth.map((item) => [
      item.month,
      Number(item.n) || 0,
    ]),
  );

  const months: TravelAnalyticsPoint[] = [];

  for (let offset = 11; offset >= 0; offset -= 1) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - offset,
      1,
    );

    const key = monthKey(date);

    months.push({
      key,
      label: monthLabel(date),
      value: values.get(key) ?? 0,
      percentage: 0,
    });
  }

  const maximum = Math.max(
    1,
    ...months.map((month) => month.value),
  );

  return months.map((month) => ({
    ...month,
    percentage: Math.round(
      (month.value / maximum) * 100,
    ),
  }));
}

function createCategorySeries(
  stats: MarkStats,
): TravelAnalyticsPoint[] {
  const total = stats.totals.marks;

  return [...stats.byCategory]
    .map((item) => ({
      key: item.category,
      label: item.category,
      value: Number(item.n) || 0,
      percentage: percentage(
        Number(item.n) || 0,
        total,
      ),
    }))
    .sort((a, b) => b.value - a.value);
}

function createVisibilitySeries(
  stats: MarkStats,
): TravelAnalyticsPoint[] {
  const total = stats.totals.marks;

  return VISIBILITY_ORDER.map((key) => {
    const value = Number(stats.totals[key]) || 0;

    return {
      key,
      label: VISIBILITY_LABELS[key],
      value,
      percentage: percentage(value, total),
    };
  });
}

function createTagSeries(
  stats: MarkStats,
): TravelAnalyticsPoint[] {
  const maximum = Math.max(
    1,
    ...stats.topTags.map((item) => Number(item.n) || 0),
  );

  return stats.topTags
    .map((item) => {
      const value = Number(item.n) || 0;

      return {
        key: item.tag,
        label: item.tag,
        value,
        percentage: Math.round(
          (value / maximum) * 100,
        ),
      };
    })
    .sort((a, b) => b.value - a.value);
}

export function buildTravelAnalytics(
  stats: MarkStats,
  now = new Date(),
): TravelAnalyticsData {
  const monthly = createMonthlySeries(stats, now);

  const activeMonths = monthly.filter(
    (month) => month.value > 0,
  ).length;

  const totalMonthlyMarks = monthly.reduce(
    (sum, month) => sum + month.value,
    0,
  );

  const busiestMonth = [...monthly]
    .sort((a, b) => b.value - a.value)[0] ?? null;

  const trailDistanceM = Math.max(
    0,
    Number(stats.totals.trailDistanceM) || 0,
  );

  return {
    monthly,
    categories: createCategorySeries(stats),
    visibility: createVisibilitySeries(stats),
    tags: createTagSeries(stats),
    busiestMonth:
      busiestMonth && busiestMonth.value > 0
        ? busiestMonth
        : null,
    activeMonths,
    averageMonthlyMarks:
      activeMonths > 0
        ? Number(
            (totalMonthlyMarks / activeMonths).toFixed(1),
          )
        : 0,
    totalMarks: Number(stats.totals.marks) || 0,
    trailDistanceM,
    trailDistanceKm: trailDistanceM / 1000,
    firstVisit: stats.totals.firstVisit,
    lastVisit: stats.totals.lastVisit,
  };
}

export function formatAnalyticsNumber(
  value: number,
): string {
  return Math.round(value).toLocaleString();
}

export function formatAnalyticsDistance(
  meters: number,
): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }

  return `${(meters / 1000).toFixed(
    meters < 10_000 ? 1 : 0,
  )} km`;
}

// File: web/src/lib/travel-analytics.ts
// End of file