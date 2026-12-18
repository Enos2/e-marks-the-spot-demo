
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-calendar.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Loads and organises the signed-in user's memories for the Travel Calendar.
 *
 * DETAILED EXPLANATION:
 *   - Loads the user's own marks using the authenticated marks endpoint.
 *   - Follows pagination up to a safe maximum.
 *   - Groups marks by their visited calendar date.
 *   - Calculates month-level activity and yearly summaries.
 *   - Keeps date handling in one reusable module.
 *
 * PRIVACY:
 *   Uses marksApi.mine, not public search or nearby endpoints.
 *   Does not expose coordinates or construct map locations.
 */

import {
  marksApi,
  type PublicMark,
} from "./endpoints";

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

export interface CalendarDay {
  dateKey: string;
  date: Date;
  marks: PublicMark[];
  count: number;
}

export interface CalendarMonthSummary {
  year: number;
  month: number;
  totalMarks: number;
  activeDays: number;
  busiestDay: CalendarDay | null;
  categories: Record<string, number>;
}

export interface TravelCalendarData {
  marks: PublicMark[];
  byDay: Map<string, PublicMark[]>;
  years: number[];
  totalMarks: number;
  firstVisit: string | null;
  lastVisit: string | null;
}

export function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function parseVisitDate(value: string): Date | null {
  if (!value) return null;

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
  );
}

export function formatCalendarDate(value: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(value);
}

export function formatCalendarMonth(value: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(value);
}

export async function loadTravelCalendar(): Promise<TravelCalendarData> {
  const marks: PublicMark[] = [];
  let cursor: string | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await marksApi.mine({
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });

    marks.push(...result.items);

    if (!result.nextCursor) {
      break;
    }

    cursor = result.nextCursor;
  }

  const byDay = new Map<string, PublicMark[]>();

  for (const mark of marks) {
    const visited = parseVisitDate(mark.visitedAt);

    if (!visited) continue;

    const key = dateKey(visited);
    const existing = byDay.get(key) ?? [];

    existing.push(mark);
    byDay.set(key, existing);
  }

  for (const items of byDay.values()) {
    items.sort(
      (a, b) =>
        new Date(b.visitedAt).getTime() -
        new Date(a.visitedAt).getTime(),
    );
  }

  const years = Array.from(
    new Set(
      Array.from(byDay.keys()).map((key) =>
        Number(key.slice(0, 4)),
      ),
    ),
  ).sort((a, b) => b - a);

  const sortedDates = Array.from(byDay.keys()).sort();

  return {
    marks,
    byDay,
    years,
    totalMarks: marks.length,
    firstVisit: sortedDates[0] ?? null,
    lastVisit: sortedDates[sortedDates.length - 1] ?? null,
  };
}

export function getCalendarMonthSummary(
  data: TravelCalendarData,
  year: number,
  month: number,
): CalendarMonthSummary {
  const categories: Record<string, number> = {};
  const days: CalendarDay[] = [];

  let totalMarks = 0;

  for (const [key, marks] of data.byDay.entries()) {
    const date = parseVisitDate(key);

    if (
      !date ||
      date.getFullYear() !== year ||
      date.getMonth() !== month
    ) {
      continue;
    }

    totalMarks += marks.length;

    for (const mark of marks) {
      categories[mark.category] =
        (categories[mark.category] ?? 0) + 1;
    }

    days.push({
      dateKey: key,
      date,
      marks,
      count: marks.length,
    });
  }

  days.sort((a, b) => b.count - a.count);

  return {
    year,
    month,
    totalMarks,
    activeDays: days.length,
    busiestDay: days[0] ?? null,
    categories,
  };
}

export function getMonthCalendarDates(
  year: number,
  month: number,
): Array<Date | null> {
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Convert Sunday-first JavaScript indexing to Monday-first calendar.
  const leadingEmptyDays = (firstDay.getDay() + 6) % 7;
  const totalCells = Math.ceil(
    (leadingEmptyDays + daysInMonth) / 7,
  ) * 7;

  return Array.from({ length: totalCells }, (_, index) => {
    const dayNumber = index - leadingEmptyDays + 1;

    if (dayNumber < 1 || dayNumber > daysInMonth) {
      return null;
    }

    return new Date(year, month, dayNumber);
  });
}

// File: web/src/lib/travel-calendar.ts
// End of file
