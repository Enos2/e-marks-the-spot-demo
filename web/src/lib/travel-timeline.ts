
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-timeline.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Organises a member's own travel memories into a searchable,
 *   chronological timeline.
 *
 * DETAILED EXPLANATION:
 *   - Filters memories by text, category, transport and year.
 *   - Groups memories by calendar month.
 *   - Sorts months and visits newest first.
 *   - Calculates timeline summary statistics.
 *   - Formats visit dates for readable timeline headings.
 *
 * PRIVACY:
 *   Only processes PublicMark records returned by the authenticated
 *   marks endpoint. It does not request or derive hidden coordinates.
 */

import type {
  Category,
  PublicMark,
  TransportMode,
} from "./endpoints";

export interface TravelTimelineFilters {
  query: string;
  category: Category | "all";
  transport: TransportMode | "all";
  year: string;
}

export interface TravelTimelineMonthGroup {
  key: string;
  year: number;
  month: number;
  label: string;
  items: PublicMark[];
}

export interface TravelTimelineSummary {
  total: number;
  years: number;
  categories: number;
  transportModes: number;
  firstVisit: string | null;
  lastVisit: string | null;
}

export const DEFAULT_TRAVEL_TIMELINE_FILTERS: TravelTimelineFilters = {
  query: "",
  category: "all",
  transport: "all",
  year: "all",
};

export const TRAVEL_TIMELINE_CATEGORIES: Array<{
  value: Category;
  label: string;
}> = [
  { value: "nature", label: "Nature" },
  { value: "adventure", label: "Adventure" },
  { value: "food", label: "Food" },
  { value: "city", label: "City" },
  { value: "culture", label: "Culture" },
  { value: "event", label: "Event" },
  { value: "general", label: "General" },
];

export const TRAVEL_TIMELINE_TRANSPORTS: Array<{
  value: TransportMode;
  label: string;
}> = [
  { value: "walking", label: "Walking" },
  { value: "running", label: "Running" },
  { value: "cycling", label: "Cycling" },
  { value: "motorbike", label: "Motorbike" },
  { value: "car", label: "Car" },
  { value: "matatu", label: "Matatu" },
  { value: "bus", label: "Bus" },
  { value: "train", label: "Train" },
  { value: "boat", label: "Boat" },
  { value: "flight", label: "Flight" },
  { value: "other", label: "Other" },
];

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1,
  ).padStart(2, "0")}`;
}

function searchableText(mark: PublicMark): string {
  return [
    mark.title,
    mark.description ?? "",
    mark.placeName ?? "",
    mark.category,
    mark.transportMode ?? "",
    ...mark.tags,
  ]
    .join(" ")
    .toLocaleLowerCase();
}

export function filterTimelineMarks(
  marks: PublicMark[],
  filters: TravelTimelineFilters,
): PublicMark[] {
  const query = filters.query.trim().toLocaleLowerCase();

  return marks
    .filter((mark) => {
      if (
        filters.category !== "all" &&
        mark.category !== filters.category
      ) {
        return false;
      }

      if (
        filters.transport !== "all" &&
        mark.transportMode !== filters.transport
      ) {
        return false;
      }

      if (filters.year !== "all") {
        const year = new Date(mark.visitedAt).getFullYear();

        if (String(year) !== filters.year) {
          return false;
        }
      }

      if (query && !searchableText(mark).includes(query)) {
        return false;
      }

      return Number.isFinite(
        new Date(mark.visitedAt).getTime(),
      );
    })
    .sort(
      (a, b) =>
        new Date(b.visitedAt).getTime() -
        new Date(a.visitedAt).getTime(),
    );
}

export function groupTimelineMarks(
  marks: PublicMark[],
): TravelTimelineMonthGroup[] {
  const groups = new Map<string, TravelTimelineMonthGroup>();

  for (const mark of marks) {
    const date = new Date(mark.visitedAt);

    if (!Number.isFinite(date.getTime())) {
      continue;
    }

    const key = monthKey(date);
    let group = groups.get(key);

    if (!group) {
      group = {
        key,
        year: date.getFullYear(),
        month: date.getMonth(),
        label: date.toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        }),
        items: [],
      };

      groups.set(key, group);
    }

    group.items.push(mark);
  }

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      items: [...group.items].sort(
        (a, b) =>
          new Date(b.visitedAt).getTime() -
          new Date(a.visitedAt).getTime(),
      ),
    }))
    .sort((a, b) => {
      if (a.year !== b.year) {
        return b.year - a.year;
      }

      return b.month - a.month;
    });
}

export function getTimelineYears(
  marks: PublicMark[],
): number[] {
  return Array.from(
    new Set(
      marks
        .map((mark) => new Date(mark.visitedAt))
        .filter((date) => Number.isFinite(date.getTime()))
        .map((date) => date.getFullYear()),
    ),
  ).sort((a, b) => b - a);
}

export function getTimelineSummary(
  marks: PublicMark[],
): TravelTimelineSummary {
  const valid = marks
    .filter((mark) =>
      Number.isFinite(new Date(mark.visitedAt).getTime()),
    )
    .sort(
      (a, b) =>
        new Date(a.visitedAt).getTime() -
        new Date(b.visitedAt).getTime(),
    );

  const years = new Set(
    valid.map((mark) =>
      new Date(mark.visitedAt).getFullYear(),
    ),
  );

  const categories = new Set(
    valid.map((mark) => mark.category),
  );

  const transportModes = new Set(
    valid
      .map((mark) => mark.transportMode)
      .filter((mode): mode is TransportMode => mode !== null),
  );

  return {
    total: valid.length,
    years: years.size,
    categories: categories.size,
    transportModes: transportModes.size,
    firstVisit: valid[0]?.visitedAt ?? null,
    lastVisit: valid[valid.length - 1]?.visitedAt ?? null,
  };
}

export function formatTimelineDate(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatTimelineShortDate(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

// File: web/src/lib/travel-timeline.ts
// End of file
