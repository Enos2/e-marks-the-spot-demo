
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-packing.ts
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Packing lists and trip preparation data management.
 *
 * DETAILED EXPLANATION:
 *   - Stores multiple packing lists linked to saved itineraries.
 *   - Supports categorized preset and custom checklist items.
 *   - Tracks completed items and calculates readiness.
 *   - Provides safe browser-storage normalization.
 *   - Supports JSON backup and restore.
 *
 * STORAGE:
 *   Browser-local storage only. No server synchronization.
 */

export type PackingCategory =
  | "clothing"
  | "documents"
  | "electronics"
  | "toiletries"
  | "health"
  | "travel"
  | "other";

export interface PackingItem {
  id: string;
  name: string;
  category: PackingCategory;
  completed: boolean;
  essential: boolean;
  createdAt: string;
}

export interface TravelPackingList {
  id: string;
  name: string;
  itineraryId: string | null;
  destination: string;
  departureDate: string | null;
  notes: string;
  items: PackingItem[];
  createdAt: string;
  updatedAt: string;
}

export interface TravelPackingStore {
  version: 1;
  lists: TravelPackingList[];
}

export const PACKING_CATEGORIES: {
  value: PackingCategory;
  label: string;
  icon: string;
}[] = [
  { value: "clothing", label: "Clothing", icon: "👕" },
  { value: "documents", label: "Documents", icon: "📄" },
  { value: "electronics", label: "Electronics", icon: "🔌" },
  { value: "toiletries", label: "Toiletries", icon: "🧴" },
  { value: "health", label: "Health", icon: "🩺" },
  { value: "travel", label: "Travel essentials", icon: "🎒" },
  { value: "other", label: "Other", icon: "📦" },
];

export const PACKING_PRESETS: Omit<
  PackingItem,
  "id" | "completed" | "createdAt"
>[] = [
  { name: "Identification document", category: "documents", essential: true },
  { name: "Passport (if required)", category: "documents", essential: true },
  { name: "Travel tickets or booking confirmation", category: "documents", essential: true },
  { name: "Accommodation confirmation", category: "documents", essential: true },
  { name: "Emergency contact details", category: "documents", essential: true },
  { name: "Phone", category: "electronics", essential: true },
  { name: "Phone charger", category: "electronics", essential: true },
  { name: "Power bank", category: "electronics", essential: false },
  { name: "Headphones", category: "electronics", essential: false },
  { name: "Everyday clothes", category: "clothing", essential: true },
  { name: "Comfortable shoes", category: "clothing", essential: true },
  { name: "Weather-appropriate jacket", category: "clothing", essential: false },
  { name: "Sleepwear", category: "clothing", essential: false },
  { name: "Toothbrush and toothpaste", category: "toiletries", essential: true },
  { name: "Personal hygiene products", category: "toiletries", essential: true },
  { name: "Sunscreen", category: "health", essential: false },
  { name: "Personal medication", category: "health", essential: true },
  { name: "Basic first-aid supplies", category: "health", essential: false },
  { name: "Wallet and payment cards", category: "travel", essential: true },
  { name: "Water bottle", category: "travel", essential: false },
  { name: "Day bag", category: "travel", essential: false },
  { name: "Travel insurance details (if applicable)", category: "documents", essential: false },
];

const STORAGE_KEY = "emarks.travel-packing.v1";
const MAX_LISTS = 100;
const MAX_ITEMS = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clean(value: unknown, max = 160): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function isCategory(value: unknown): value is PackingCategory {
  return PACKING_CATEGORIES.some((item) => item.value === value);
}

function createId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `packing-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeItem(value: unknown): PackingItem | null {
  if (!isRecord(value)) return null;

  const id = clean(value.id, 100);
  const name = clean(value.name, 160);

  if (!id || !name || !isCategory(value.category)) return null;

  return {
    id,
    name,
    category: value.category,
    completed: value.completed === true,
    essential: value.essential === true,
    createdAt: clean(value.createdAt, 60) || new Date().toISOString(),
  };
}

function normalizeList(value: unknown): TravelPackingList | null {
  if (!isRecord(value)) return null;

  const id = clean(value.id, 100);
  const name = clean(value.name, 120);
  const destination = clean(value.destination, 160);

  if (!id || !name || !destination) return null;

  const items = Array.isArray(value.items)
    ? value.items
        .map(normalizeItem)
        .filter((item): item is PackingItem => item !== null)
        .slice(0, MAX_ITEMS)
    : [];

  const itineraryId = value.itineraryId === null
    ? null
    : clean(value.itineraryId, 100) || null;

  const departureDate = value.departureDate === null
    ? null
    : clean(value.departureDate, 10) || null;

  return {
    id,
    name,
    itineraryId,
    destination,
    departureDate,
    notes: clean(value.notes, 3000),
    items,
    createdAt: clean(value.createdAt, 60) || new Date().toISOString(),
    updatedAt: clean(value.updatedAt, 60) || new Date().toISOString(),
  };
}

export function readTravelPackingStore(): TravelPackingStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) return { version: 1, lists: [] };

    const parsed: unknown = JSON.parse(raw);

    if (!isRecord(parsed) || !Array.isArray(parsed.lists)) {
      return { version: 1, lists: [] };
    }

    return {
      version: 1,
      lists: parsed.lists
        .map(normalizeList)
        .filter((item): item is TravelPackingList => item !== null)
        .slice(0, MAX_LISTS),
    };
  } catch {
    return { version: 1, lists: [] };
  }
}

export function writeTravelPackingStore(
  store: TravelPackingStore,
): boolean {
  try {
    const safeLists = store.lists
      .map(normalizeList)
      .filter((item): item is TravelPackingList => item !== null)
      .slice(0, MAX_LISTS);

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, lists: safeLists }),
    );

    return true;
  } catch {
    return false;
  }
}

export function createPackingList(input: {
  name: string;
  destination: string;
  itineraryId: string | null;
  departureDate: string | null;
}): TravelPackingList {
  const now = new Date().toISOString();

  return {
    id: createId(),
    name: clean(input.name, 120),
    destination: clean(input.destination, 160),
    itineraryId: input.itineraryId,
    departureDate: input.departureDate,
    notes: "",
    items: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createPackingItem(input: {
  name: string;
  category: PackingCategory;
  essential: boolean;
}): PackingItem {
  return {
    id: createId(),
    name: clean(input.name, 160),
    category: input.category,
    essential: input.essential,
    completed: false,
    createdAt: new Date().toISOString(),
  };
}

export function addPackingItem(
  lists: TravelPackingList[],
  listId: string,
  item: PackingItem,
): TravelPackingList[] {
  return lists.map((list) => list.id === listId
    ? {
        ...list,
        items: [...list.items, item].slice(0, MAX_ITEMS),
        updatedAt: new Date().toISOString(),
      }
    : list);
}

export function togglePackingItem(
  lists: TravelPackingList[],
  listId: string,
  itemId: string,
): TravelPackingList[] {
  return lists.map((list) => list.id === listId
    ? {
        ...list,
        items: list.items.map((item) => item.id === itemId
          ? { ...item, completed: !item.completed }
          : item),
        updatedAt: new Date().toISOString(),
      }
    : list);
}

export function deletePackingItem(
  lists: TravelPackingList[],
  listId: string,
  itemId: string,
): TravelPackingList[] {
  return lists.map((list) => list.id === listId
    ? {
        ...list,
        items: list.items.filter((item) => item.id !== itemId),
        updatedAt: new Date().toISOString(),
      }
    : list);
}

export function deletePackingList(
  lists: TravelPackingList[],
  listId: string,
): TravelPackingList[] {
  return lists.filter((list) => list.id !== listId);
}

export function updatePackingListNotes(
  lists: TravelPackingList[],
  listId: string,
  notes: string,
): TravelPackingList[] {
  return lists.map((list) => list.id === listId
    ? {
        ...list,
        notes: clean(notes, 3000),
        updatedAt: new Date().toISOString(),
      }
    : list);
}

export function getPackingProgress(list: TravelPackingList) {
  const total = list.items.length;
  const completed = list.items.filter((item) => item.completed).length;
  const essential = list.items.filter((item) => item.essential);
  const essentialCompleted = essential.filter((item) => item.completed).length;

  return {
    total,
    completed,
    remaining: total - completed,
    percentage: total === 0 ? 0 : Math.round((completed / total) * 100),
    essentialTotal: essential.length,
    essentialCompleted,
    essentialRemaining: essential.length - essentialCompleted,
    ready: total > 0 && completed === total && essentialCompleted === essential.length,
  };
}

export function exportTravelPackingJson(
  lists: TravelPackingList[],
): string {
  return JSON.stringify({
    application: "E Marks the Spot",
    exportType: "travel-packing-lists",
    version: 1,
    exportedAt: new Date().toISOString(),
    lists,
  }, null, 2);
}

// File: web/src/lib/travel-packing.ts
// End of file
