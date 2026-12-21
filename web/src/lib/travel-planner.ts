
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-planner.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Data model and browser-local persistence for saved travel itineraries.
 *
 * DETAILED EXPLANATION:
 *   - Defines the itinerary record and planning status types.
 *   - Validates records loaded from browser storage.
 *   - Provides safe create, update, delete and export helpers.
 *   - Uses a versioned storage key to support future format changes.
 *
 * STORAGE:
 *   Itineraries are stored in this browser only. They are not uploaded
 *   to the server and do not synchronize between devices.
 */

export type ItineraryStatus = "idea" | "planned" | "completed";

export interface TravelItinerary {
  id: string;
  title: string;
  place: string;
  days: number;
  budget: "low" | "medium" | "high";
  interests: string[];
  plan: string;
  notes: string;
  status: ItineraryStatus;
  startDate: string | null;
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "emarks.travel-itineraries.v1";

const STATUSES: ItineraryStatus[] = [
  "idea",
  "planned",
  "completed",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStatus(value: unknown): value is ItineraryStatus {
  return typeof value === "string" &&
    STATUSES.includes(value as ItineraryStatus);
}

function cleanString(value: unknown, maxLength: number): string {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

function cleanInterests(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 10);
}

function isBudget(
  value: unknown,
): value is TravelItinerary["budget"] {
  return value === "low" ||
    value === "medium" ||
    value === "high";
}

function normalizeItinerary(
  value: unknown,
): TravelItinerary | null {
  if (!isRecord(value)) return null;

  const id = cleanString(value.id, 100);
  const place = cleanString(value.place, 160);
  const title = cleanString(value.title, 120);

  if (!id || !place || !title) return null;
  if (!isBudget(value.budget)) return null;
  if (!isStatus(value.status)) return null;

  const days = Number(value.days);

  if (!Number.isInteger(days) || days < 1 || days > 30) {
    return null;
  }

  const createdAt = cleanString(value.createdAt, 60);
  const updatedAt = cleanString(value.updatedAt, 60);

  if (!createdAt || !updatedAt) return null;

  const startDate = value.startDate === null
    ? null
    : cleanString(value.startDate, 10) || null;

  return {
    id,
    title,
    place,
    days,
    budget: value.budget,
    interests: cleanInterests(value.interests),
    plan: cleanString(value.plan, 30000),
    notes: cleanString(value.notes, 5000),
    status: value.status,
    startDate,
    createdAt,
    updatedAt,
  };
}

export function readTravelItineraries(): TravelItinerary[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(normalizeItinerary)
      .filter((item): item is TravelItinerary => item !== null)
      .sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      );
  } catch {
    return [];
  }
}

export function writeTravelItineraries(
  itineraries: TravelItinerary[],
): boolean {
  try {
    const safeItems = itineraries
      .map(normalizeItinerary)
      .filter((item): item is TravelItinerary => item !== null);

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(safeItems),
    );

    return true;
  } catch {
    return false;
  }
}

function createId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `trip-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createTravelItinerary(
  input: Omit<
    TravelItinerary,
    "id" | "createdAt" | "updatedAt"
  >,
): TravelItinerary {
  const now = new Date().toISOString();

  return {
    ...input,
    id: createId(),
    createdAt: now,
    updatedAt: now,
  };
}

export function updateTravelItinerary(
  itineraries: TravelItinerary[],
  id: string,
  changes: Partial<
    Pick<
      TravelItinerary,
      "title" | "notes" | "status" | "startDate"
    >
  >,
): TravelItinerary[] {
  const now = new Date().toISOString();

  return itineraries.map((item) => {
    if (item.id !== id) return item;

    return {
      ...item,
      ...changes,
      title: changes.title === undefined
        ? item.title
        : cleanString(changes.title, 120),
      notes: changes.notes === undefined
        ? item.notes
        : cleanString(changes.notes, 5000),
      updatedAt: now,
    };
  });
}

export function deleteTravelItinerary(
  itineraries: TravelItinerary[],
  id: string,
): TravelItinerary[] {
  return itineraries.filter((item) => item.id !== id);
}

export function filterTravelItineraries(
  itineraries: TravelItinerary[],
  query: string,
  status: ItineraryStatus | "all",
): TravelItinerary[] {
  const normalizedQuery = query.trim().toLowerCase();

  return itineraries.filter((item) => {
    if (status !== "all" && item.status !== status) {
      return false;
    }

    if (!normalizedQuery) return true;

    const searchable = [
      item.title,
      item.place,
      item.plan,
      item.notes,
      ...item.interests,
    ].join(" ").toLowerCase();

    return searchable.includes(normalizedQuery);
  });
}

export function exportTravelItineraries(
  itineraries: TravelItinerary[],
): string {
  return JSON.stringify(
    {
      application: "E Marks the Spot",
      exportType: "travel-itineraries",
      version: 1,
      exportedAt: new Date().toISOString(),
      itineraries,
    },
    null,
    2,
  );
}

export function getItineraryStatusLabel(
  status: ItineraryStatus,
): string {
  switch (status) {
    case "idea":
      return "Idea";
    case "planned":
      return "Planned";
    case "completed":
      return "Completed";
  }
}

export function formatItineraryDate(
  value: string | null,
): string {
  if (!value) return "Not scheduled";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return "Not scheduled";
  }

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

// File: web/src/lib/travel-planner.ts
// End of file
