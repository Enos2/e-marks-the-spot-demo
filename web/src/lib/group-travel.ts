
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/group-travel.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Group trip coordination, participant records, responsibilities,
 *   packing tasks and shared planning notes.
 *
 * DETAILED EXPLANATION:
 *   - Stores group trips in versioned browser-local storage.
 *   - Supports participants and responsibility assignments.
 *   - Supports task creation, assignment and completion.
 *   - Supports trip notes and JSON backup/import.
 *   - Validates imported and stored data before accepting it.
 *
 * STORAGE:
 *   Browser-local only. This module does not synchronize accounts.
 */

import {
  readTravelItineraries,
  type TravelItinerary,
} from "./travel-planner";

export type GroupTaskCategory =
  | "packing"
  | "booking"
  | "transport"
  | "food"
  | "documents"
  | "activities"
  | "other";

export interface GroupParticipant {
  id: string;
  name: string;
  contact: string;
  responsibility: string;
  createdAt: string;
}

export interface GroupTask {
  id: string;
  title: string;
  description: string;
  category: GroupTaskCategory;
  assignedTo: string | null;
  dueDate: string | null;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GroupNote {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

export interface GroupTrip {
  id: string;
  title: string;
  destination: string;
  itineraryId: string | null;
  startDate: string | null;
  endDate: string | null;
  description: string;
  participants: GroupParticipant[];
  tasks: GroupTask[];
  notes: GroupNote[];
  createdAt: string;
  updatedAt: string;
}

export interface GroupTravelStore {
  version: 1;
  trips: GroupTrip[];
}

const STORAGE_KEY = "emarks.group-travel.v1";

const TASK_CATEGORIES: GroupTaskCategory[] = [
  "packing",
  "booking",
  "transport",
  "food",
  "documents",
  "activities",
  "other",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanString(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : value;
}

function createId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `group-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function validCategory(value: unknown): value is GroupTaskCategory {
  return typeof value === "string" &&
    TASK_CATEGORIES.includes(value as GroupTaskCategory);
}

function normalizeParticipant(value: unknown): GroupParticipant | null {
  if (!isRecord(value)) return null;

  const id = cleanString(value.id, 100);
  const name = cleanString(value.name, 100);

  if (!id || !name) return null;

  return {
    id,
    name,
    contact: cleanString(value.contact, 160),
    responsibility: cleanString(value.responsibility, 160),
    createdAt: cleanString(value.createdAt, 60) || new Date().toISOString(),
  };
}

function normalizeTask(value: unknown): GroupTask | null {
  if (!isRecord(value)) return null;

  const id = cleanString(value.id, 100);
  const title = cleanString(value.title, 160);

  if (!id || !title || !validCategory(value.category)) return null;

  return {
    id,
    title,
    description: cleanString(value.description, 1500),
    category: value.category,
    assignedTo: typeof value.assignedTo === "string"
      ? cleanString(value.assignedTo, 100) || null
      : null,
    dueDate: cleanDate(value.dueDate),
    completed: value.completed === true,
    createdAt: cleanString(value.createdAt, 60) || new Date().toISOString(),
    updatedAt: cleanString(value.updatedAt, 60) || new Date().toISOString(),
  };
}

function normalizeNote(value: unknown): GroupNote | null {
  if (!isRecord(value)) return null;

  const id = cleanString(value.id, 100);
  const content = cleanString(value.content, 3000);

  if (!id || !content) return null;

  return {
    id,
    author: cleanString(value.author, 100) || "Trip participant",
    content,
    createdAt: cleanString(value.createdAt, 60) || new Date().toISOString(),
  };
}

function normalizeTrip(value: unknown): GroupTrip | null {
  if (!isRecord(value)) return null;

  const id = cleanString(value.id, 100);
  const title = cleanString(value.title, 160);
  const destination = cleanString(value.destination, 160);

  if (!id || !title || !destination) return null;

  const participants = Array.isArray(value.participants)
    ? value.participants
        .map(normalizeParticipant)
        .filter((item): item is GroupParticipant => item !== null)
        .slice(0, 100)
    : [];

  const participantIds = new Set(participants.map((item) => item.id));

  const tasks = Array.isArray(value.tasks)
    ? value.tasks
        .map(normalizeTask)
        .filter((item): item is GroupTask => item !== null)
        .map((task) => ({
          ...task,
          assignedTo: task.assignedTo && participantIds.has(task.assignedTo)
            ? task.assignedTo
            : null,
        }))
        .slice(0, 500)
    : [];

  const notes = Array.isArray(value.notes)
    ? value.notes
        .map(normalizeNote)
        .filter((item): item is GroupNote => item !== null)
        .slice(0, 500)
    : [];

  const startDate = cleanDate(value.startDate);
  const endDate = cleanDate(value.endDate);

  return {
    id,
    title,
    destination,
    itineraryId: typeof value.itineraryId === "string"
      ? cleanString(value.itineraryId, 100) || null
      : null,
    startDate,
    endDate,
    description: cleanString(value.description, 3000),
    participants,
    tasks,
    notes,
    createdAt: cleanString(value.createdAt, 60) || new Date().toISOString(),
    updatedAt: cleanString(value.updatedAt, 60) || new Date().toISOString(),
  };
}

export function readGroupTravelStore(): GroupTravelStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 1, trips: [] };

    const parsed: unknown = JSON.parse(raw);

    if (!isRecord(parsed) || !Array.isArray(parsed.trips)) {
      return { version: 1, trips: [] };
    }

    return {
      version: 1,
      trips: parsed.trips
        .map(normalizeTrip)
        .filter((trip): trip is GroupTrip => trip !== null)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    };
  } catch {
    return { version: 1, trips: [] };
  }
}

export function writeGroupTravelStore(store: GroupTravelStore): boolean {
  try {
    const safeTrips = store.trips
      .map(normalizeTrip)
      .filter((trip): trip is GroupTrip => trip !== null);

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, trips: safeTrips }),
    );

    return true;
  } catch {
    return false;
  }
}

function updateTrip(
  trips: GroupTrip[],
  tripId: string,
  transform: (trip: GroupTrip) => GroupTrip,
): GroupTrip[] {
  const now = new Date().toISOString();

  return trips.map((trip) => {
    if (trip.id !== tripId) return trip;

    return {
      ...transform(trip),
      updatedAt: now,
    };
  });
}

export function createGroupTrip(input: {
  title: string;
  destination: string;
  itineraryId: string | null;
  startDate: string | null;
  endDate: string | null;
  description: string;
}): GroupTrip {
  const now = new Date().toISOString();

  return {
    id: createId(),
    title: cleanString(input.title, 160),
    destination: cleanString(input.destination, 160),
    itineraryId: input.itineraryId,
    startDate: cleanDate(input.startDate),
    endDate: cleanDate(input.endDate),
    description: cleanString(input.description, 3000),
    participants: [],
    tasks: [],
    notes: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function addGroupParticipant(
  trips: GroupTrip[],
  tripId: string,
  input: {
    name: string;
    contact: string;
    responsibility: string;
  },
): GroupTrip[] {
  const name = cleanString(input.name, 100);
  if (!name) return trips;

  const participant: GroupParticipant = {
    id: createId(),
    name,
    contact: cleanString(input.contact, 160),
    responsibility: cleanString(input.responsibility, 160),
    createdAt: new Date().toISOString(),
  };

  return updateTrip(trips, tripId, (trip) => ({
    ...trip,
    participants: [...trip.participants, participant],
  }));
}

export function removeGroupParticipant(
  trips: GroupTrip[],
  tripId: string,
  participantId: string,
): GroupTrip[] {
  return updateTrip(trips, tripId, (trip) => ({
    ...trip,
    participants: trip.participants.filter((person) => person.id !== participantId),
    tasks: trip.tasks.map((task) => ({
      ...task,
      assignedTo: task.assignedTo === participantId ? null : task.assignedTo,
    })),
  }));
}

export function addGroupTask(
  trips: GroupTrip[],
  tripId: string,
  input: {
    title: string;
    description: string;
    category: GroupTaskCategory;
    assignedTo: string | null;
    dueDate: string | null;
  },
): GroupTrip[] {
  const title = cleanString(input.title, 160);
  if (!title || !validCategory(input.category)) return trips;

  const now = new Date().toISOString();

  const task: GroupTask = {
    id: createId(),
    title,
    description: cleanString(input.description, 1500),
    category: input.category,
    assignedTo: input.assignedTo,
    dueDate: cleanDate(input.dueDate),
    completed: false,
    createdAt: now,
    updatedAt: now,
  };

  return updateTrip(trips, tripId, (trip) => ({
    ...trip,
    tasks: [...trip.tasks, task],
  }));
}

export function updateGroupTask(
  trips: GroupTrip[],
  tripId: string,
  taskId: string,
  changes: Partial<Pick<GroupTask, "completed" | "assignedTo" | "dueDate">>,
): GroupTrip[] {
  return updateTrip(trips, tripId, (trip) => ({
    ...trip,
    tasks: trip.tasks.map((task) =>
      task.id === taskId
        ? { ...task, ...changes, updatedAt: new Date().toISOString() }
        : task
    ),
  }));
}

export function deleteGroupTask(
  trips: GroupTrip[],
  tripId: string,
  taskId: string,
): GroupTrip[] {
  return updateTrip(trips, tripId, (trip) => ({
    ...trip,
    tasks: trip.tasks.filter((task) => task.id !== taskId),
  }));
}

export function addGroupNote(
  trips: GroupTrip[],
  tripId: string,
  author: string,
  content: string,
): GroupTrip[] {
  const cleanContent = cleanString(content, 3000);
  if (!cleanContent) return trips;

  const note: GroupNote = {
    id: createId(),
    author: cleanString(author, 100) || "Trip participant",
    content: cleanContent,
    createdAt: new Date().toISOString(),
  };

  return updateTrip(trips, tripId, (trip) => ({
    ...trip,
    notes: [note, ...trip.notes],
  }));
}

export function deleteGroupNote(
  trips: GroupTrip[],
  tripId: string,
  noteId: string,
): GroupTrip[] {
  return updateTrip(trips, tripId, (trip) => ({
    ...trip,
    notes: trip.notes.filter((note) => note.id !== noteId),
  }));
}

export function deleteGroupTrip(
  trips: GroupTrip[],
  tripId: string,
): GroupTrip[] {
  return trips.filter((trip) => trip.id !== tripId);
}

export function filterGroupTrips(
  trips: GroupTrip[],
  query: string,
): GroupTrip[] {
  const search = query.trim().toLowerCase();

  if (!search) return trips;

  return trips.filter((trip) => [
    trip.title,
    trip.destination,
    trip.description,
    ...trip.participants.map((person) => person.name),
    ...trip.tasks.map((task) => task.title),
  ].join(" ").toLowerCase().includes(search));
}

export function exportGroupTrips(trips: GroupTrip[]): string {
  return JSON.stringify({
    application: "E Marks the Spot",
    exportType: "group-travel",
    version: 1,
    exportedAt: new Date().toISOString(),
    trips,
  }, null, 2);
}

export function importGroupTrips(raw: string): {
  trips: GroupTrip[];
  error: string | null;
} {
  try {
    const parsed: unknown = JSON.parse(raw);

    if (!isRecord(parsed) || parsed.exportType !== "group-travel") {
      return { trips: [], error: "This is not a group-travel backup." };
    }

    if (!Array.isArray(parsed.trips)) {
      return { trips: [], error: "The backup does not contain a valid trip list." };
    }

    const trips = parsed.trips
      .map(normalizeTrip)
      .filter((trip): trip is GroupTrip => trip !== null);

    if (trips.length === 0 && parsed.trips.length > 0) {
      return { trips: [], error: "No valid group trips were found in this backup." };
    }

    return { trips, error: null };
  } catch {
    return { trips: [], error: "The selected file is not valid JSON." };
  }
}

export function getLinkedItinerary(
  trip: GroupTrip,
): TravelItinerary | null {
  if (!trip.itineraryId) return null;

  return readTravelItineraries().find(
    (item) => item.id === trip.itineraryId,
  ) ?? null;
}

export function formatGroupDate(value: string | null): string {
  if (!value) return "Not scheduled";

  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Not scheduled";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

// File: web/src/lib/group-travel.ts
// End of file
