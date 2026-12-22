
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/trip-safety.ts
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Manage trip-specific emergency contacts and safety plans.
 *
 * DETAILED EXPLANATION:
 *   - Stores emergency contacts linked to saved itineraries.
 *   - Stores check-in schedules, meeting points and safety notes.
 *   - Validates and normalizes browser-stored records.
 *   - Supports creating, updating and deleting safety plans.
 *   - Exports a JSON backup.
 *
 * SECURITY:
 *   - Browser-local storage only; no automatic location sharing.
 *   - Users should not store passwords, financial credentials or
 *     unnecessary sensitive personal information.
 */

import type { TravelItinerary } from "./travel-planner";

export interface TripEmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  email: string;
  notes: string;
  createdAt: string;
}

export interface TripCheckIn {
  id: string;
  title: string;
  scheduledAt: string;
  method: "call" | "message" | "app" | "in-person";
  contactId: string | null;
  completed: boolean;
  notes: string;
  createdAt: string;
}

export interface TripSafetyPlan {
  id: string;
  itineraryId: string;
  emergencyMeetingPoint: string;
  accommodationAddress: string;
  localEmergencyNumbers: string;
  medicalNotes: string;
  safetyNotes: string;
  contacts: TripEmergencyContact[];
  checkIns: TripCheckIn[];
  createdAt: string;
  updatedAt: string;
}

export interface TripSafetyStore {
  version: 1;
  plans: TripSafetyPlan[];
}

export interface TripSafetyExport {
  application: string;
  exportType: string;
  version: number;
  exportedAt: string;
  plans: TripSafetyPlan[];
}

const STORAGE_KEY = "emarks.trip-safety.v1";
const MAX_PLANS = 100;
const MAX_CONTACTS = 30;
const MAX_CHECK_INS = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value);
}

function clean(value: unknown, max = 500): string {
  return typeof value === "string"
    ? value.trim().slice(0, max)
    : "";
}

function createId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `trip-safety-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function validMethod(
  value: unknown,
): value is TripCheckIn["method"] {
  return value === "call" ||
    value === "message" ||
    value === "app" ||
    value === "in-person";
}

function normalizeContact(value: unknown): TripEmergencyContact | null {
  if (!isRecord(value)) return null;

  const id = clean(value.id, 100);
  const name = clean(value.name, 120);

  if (!id || !name) return null;

  return {
    id,
    name,
    relationship: clean(value.relationship, 80),
    phone: clean(value.phone, 50),
    email: clean(value.email, 160),
    notes: clean(value.notes, 500),
    createdAt: clean(value.createdAt, 60) || new Date().toISOString(),
  };
}

function normalizeCheckIn(value: unknown): TripCheckIn | null {
  if (!isRecord(value)) return null;

  const id = clean(value.id, 100);
  const title = clean(value.title, 120);
  const scheduledAt = clean(value.scheduledAt, 40);

  if (!id || !title || !scheduledAt || !validMethod(value.method)) {
    return null;
  }

  return {
    id,
    title,
    scheduledAt,
    method: value.method,
    contactId: clean(value.contactId, 100) || null,
    completed: value.completed === true,
    notes: clean(value.notes, 500),
    createdAt: clean(value.createdAt, 60) || new Date().toISOString(),
  };
}

function normalizePlan(value: unknown): TripSafetyPlan | null {
  if (!isRecord(value)) return null;

  const id = clean(value.id, 100);
  const itineraryId = clean(value.itineraryId, 100);

  if (!id || !itineraryId) return null;

  const contacts = Array.isArray(value.contacts)
    ? value.contacts
        .map(normalizeContact)
        .filter((item): item is TripEmergencyContact => item !== null)
        .slice(0, MAX_CONTACTS)
    : [];

  const checkIns = Array.isArray(value.checkIns)
    ? value.checkIns
        .map(normalizeCheckIn)
        .filter((item): item is TripCheckIn => item !== null)
        .slice(0, MAX_CHECK_INS)
    : [];

  return {
    id,
    itineraryId,
    emergencyMeetingPoint: clean(value.emergencyMeetingPoint, 300),
    accommodationAddress: clean(value.accommodationAddress, 300),
    localEmergencyNumbers: clean(value.localEmergencyNumbers, 500),
    medicalNotes: clean(value.medicalNotes, 1000),
    safetyNotes: clean(value.safetyNotes, 3000),
    contacts,
    checkIns,
    createdAt: clean(value.createdAt, 60) || new Date().toISOString(),
    updatedAt: clean(value.updatedAt, 60) || new Date().toISOString(),
  };
}

export function readTripSafetyStore(): TripSafetyStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) return { version: 1, plans: [] };

    const parsed: unknown = JSON.parse(raw);

    if (!isRecord(parsed) || !Array.isArray(parsed.plans)) {
      return { version: 1, plans: [] };
    }

    return {
      version: 1,
      plans: parsed.plans
        .map(normalizePlan)
        .filter((item): item is TripSafetyPlan => item !== null)
        .slice(0, MAX_PLANS),
    };
  } catch {
    return { version: 1, plans: [] };
  }
}

export function writeTripSafetyStore(
  store: TripSafetyStore,
): boolean {
  try {
    const plans = store.plans
      .map(normalizePlan)
      .filter((item): item is TripSafetyPlan => item !== null)
      .slice(0, MAX_PLANS);

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, plans }),
    );

    return true;
  } catch {
    return false;
  }
}

export function createTripSafetyPlan(
  itinerary: TravelItinerary,
): TripSafetyPlan {
  const now = new Date().toISOString();

  return {
    id: createId(),
    itineraryId: itinerary.id,
    emergencyMeetingPoint: "",
    accommodationAddress: "",
    localEmergencyNumbers: "",
    medicalNotes: "",
    safetyNotes: "",
    contacts: [],
    checkIns: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function updateTripSafetyPlan(
  plans: TripSafetyPlan[],
  planId: string,
  changes: Partial<Pick<
    TripSafetyPlan,
    | "emergencyMeetingPoint"
    | "accommodationAddress"
    | "localEmergencyNumbers"
    | "medicalNotes"
    | "safetyNotes"
  >>,
): TripSafetyPlan[] {
  const now = new Date().toISOString();

  return plans.map((plan) => plan.id === planId
    ? {
        ...plan,
        ...changes,
        emergencyMeetingPoint: changes.emergencyMeetingPoint === undefined
          ? plan.emergencyMeetingPoint
          : clean(changes.emergencyMeetingPoint, 300),
        accommodationAddress: changes.accommodationAddress === undefined
          ? plan.accommodationAddress
          : clean(changes.accommodationAddress, 300),
        localEmergencyNumbers: changes.localEmergencyNumbers === undefined
          ? plan.localEmergencyNumbers
          : clean(changes.localEmergencyNumbers, 500),
        medicalNotes: changes.medicalNotes === undefined
          ? plan.medicalNotes
          : clean(changes.medicalNotes, 1000),
        safetyNotes: changes.safetyNotes === undefined
          ? plan.safetyNotes
          : clean(changes.safetyNotes, 3000),
        updatedAt: now,
      }
    : plan);
}

export function addTripSafetyContact(
  plans: TripSafetyPlan[],
  planId: string,
  input: Omit<TripEmergencyContact, "id" | "createdAt">,
): TripSafetyPlan[] {
  const now = new Date().toISOString();

  return plans.map((plan) => {
    if (plan.id !== planId || plan.contacts.length >= MAX_CONTACTS) {
      return plan;
    }

    const contact: TripEmergencyContact = {
      ...input,
      id: createId(),
      createdAt: now,
    };

    return {
      ...plan,
      contacts: [...plan.contacts, contact],
      updatedAt: now,
    };
  });
}

export function deleteTripSafetyContact(
  plans: TripSafetyPlan[],
  planId: string,
  contactId: string,
): TripSafetyPlan[] {
  const now = new Date().toISOString();

  return plans.map((plan) => plan.id === planId
    ? {
        ...plan,
        contacts: plan.contacts.filter((item) => item.id !== contactId),
        checkIns: plan.checkIns.map((item) =>
          item.contactId === contactId
            ? { ...item, contactId: null }
            : item,
        ),
        updatedAt: now,
      }
    : plan);
}

export function addTripCheckIn(
  plans: TripSafetyPlan[],
  planId: string,
  input: Omit<TripCheckIn, "id" | "createdAt" | "completed">,
): TripSafetyPlan[] {
  const now = new Date().toISOString();

  return plans.map((plan) => {
    if (plan.id !== planId || plan.checkIns.length >= MAX_CHECK_INS) {
      return plan;
    }

    return {
      ...plan,
      checkIns: [
        ...plan.checkIns,
        {
          ...input,
          id: createId(),
          completed: false,
          createdAt: now,
        },
      ].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
      updatedAt: now,
    };
  });
}

export function toggleTripCheckIn(
  plans: TripSafetyPlan[],
  planId: string,
  checkInId: string,
): TripSafetyPlan[] {
  const now = new Date().toISOString();

  return plans.map((plan) => plan.id === planId
    ? {
        ...plan,
        checkIns: plan.checkIns.map((item) =>
          item.id === checkInId
            ? { ...item, completed: !item.completed }
            : item,
        ),
        updatedAt: now,
      }
    : plan);
}

export function deleteTripCheckIn(
  plans: TripSafetyPlan[],
  planId: string,
  checkInId: string,
): TripSafetyPlan[] {
  const now = new Date().toISOString();

  return plans.map((plan) => plan.id === planId
    ? {
        ...plan,
        checkIns: plan.checkIns.filter((item) => item.id !== checkInId),
        updatedAt: now,
      }
    : plan);
}

export function deleteTripSafetyPlan(
  plans: TripSafetyPlan[],
  planId: string,
): TripSafetyPlan[] {
  return plans.filter((plan) => plan.id !== planId);
}

export function exportTripSafetyJson(
  plans: TripSafetyPlan[],
): string {
  const output: TripSafetyExport = {
    application: "E Marks the Spot",
    exportType: "trip-safety-plans",
    version: 1,
    exportedAt: new Date().toISOString(),
    plans,
  };

  return JSON.stringify(output, null, 2);
}

export function getTripSafetyCompletion(plan: TripSafetyPlan): {
  contacts: number;
  completedCheckIns: number;
  totalCheckIns: number;
  hasMeetingPoint: boolean;
  hasEmergencyNumbers: boolean;
  score: number;
} {
  const checks = [
    plan.contacts.length > 0,
    plan.emergencyMeetingPoint.trim().length > 0,
    plan.localEmergencyNumbers.trim().length > 0,
    plan.accommodationAddress.trim().length > 0,
  ];

  const configured = checks.filter(Boolean).length;
  const checkInScore = plan.checkIns.length > 0
    ? plan.checkIns.filter((item) => item.completed).length /
      plan.checkIns.length
    : 0;

  const score = Math.round(
    ((configured + checkInScore) / (checks.length + 1)) * 100,
  );

  return {
    contacts: plan.contacts.length,
    completedCheckIns: plan.checkIns.filter((item) => item.completed).length,
    totalCheckIns: plan.checkIns.length,
    hasMeetingPoint: Boolean(plan.emergencyMeetingPoint.trim()),
    hasEmergencyNumbers: Boolean(plan.localEmergencyNumbers.trim()),
    score,
  };
}

// File: web/src/lib/trip-safety.ts
// End of file
