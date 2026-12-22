
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-organizer.ts
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Local data model and persistence for travel bookings and documents.
 *
 * DETAILED EXPLANATION:
 *   - Stores booking records and travel-document metadata.
 *   - Links records to saved itineraries.
 *   - Validates and normalizes browser storage data.
 *   - Calculates document expiry warnings.
 *   - Supports JSON export and record deletion.
 *
 * SECURITY:
 *   Do not store document scans, passwords, full payment-card numbers,
 *   access tokens or other sensitive credentials in this feature.
 *
 * STORAGE:
 *   Browser-local storage only. No server synchronization.
 */

export type TravelBookingType =
  | "flight"
  | "train"
  | "bus"
  | "accommodation"
  | "car"
  | "activity"
  | "other";

export type TravelBookingStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "completed";

export type TravelDocumentType =
  | "passport"
  | "visa"
  | "identity"
  | "insurance"
  | "ticket"
  | "permit"
  | "other";

export interface TravelBooking {
  id: string;
  itineraryId: string | null;
  type: TravelBookingType;
  provider: string;
  title: string;
  reference: string;
  contact: string;
  location: string;
  startDate: string | null;
  endDate: string | null;
  amount: number | null;
  currency: "KES" | "USD" | "GBP" | "EUR";
  status: TravelBookingStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TravelDocument {
  id: string;
  itineraryId: string | null;
  type: TravelDocumentType;
  name: string;
  holder: string;
  issuingCountry: string;
  reference: string;
  issueDate: string | null;
  expiryDate: string | null;
  reminderDays: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TravelOrganizerStore {
  version: 1;
  bookings: TravelBooking[];
  documents: TravelDocument[];
}

export const BOOKING_TYPES: {
  value: TravelBookingType;
  label: string;
  icon: string;
}[] = [
  { value: "flight", label: "Flight", icon: "✈️" },
  { value: "train", label: "Train", icon: "🚆" },
  { value: "bus", label: "Bus", icon: "🚌" },
  { value: "accommodation", label: "Accommodation", icon: "🏨" },
  { value: "car", label: "Car hire", icon: "🚗" },
  { value: "activity", label: "Activity", icon: "🎟️" },
  { value: "other", label: "Other", icon: "📌" },
];

export const DOCUMENT_TYPES: {
  value: TravelDocumentType;
  label: string;
  icon: string;
}[] = [
  { value: "passport", label: "Passport", icon: "🛂" },
  { value: "visa", label: "Visa", icon: "🛃" },
  { value: "identity", label: "Identity document", icon: "🪪" },
  { value: "insurance", label: "Travel insurance", icon: "🛡️" },
  { value: "ticket", label: "Travel ticket", icon: "🎫" },
  { value: "permit", label: "Permit", icon: "📑" },
  { value: "other", label: "Other", icon: "📄" },
];

const STORAGE_KEY = "emarks.travel-organizer.v1";
const MAX_RECORDS = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clean(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00`);

  return Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
    ? null
    : value;
}

function createId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `travel-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isBookingType(value: unknown): value is TravelBookingType {
  return BOOKING_TYPES.some((item) => item.value === value);
}

function isBookingStatus(value: unknown): value is TravelBookingStatus {
  return value === "pending" ||
    value === "confirmed" ||
    value === "cancelled" ||
    value === "completed";
}

function isDocumentType(value: unknown): value is TravelDocumentType {
  return DOCUMENT_TYPES.some((item) => item.value === value);
}

function isCurrency(
  value: unknown,
): value is TravelBooking["currency"] {
  return value === "KES" ||
    value === "USD" ||
    value === "GBP" ||
    value === "EUR";
}

function normalizeBooking(value: unknown): TravelBooking | null {
  if (!isRecord(value)) return null;

  const id = clean(value.id, 100);
  const provider = clean(value.provider);
  const title = clean(value.title);

  if (!id || !provider || !title || !isBookingType(value.type)) {
    return null;
  }

  const amount = value.amount === null || value.amount === ""
    ? null
    : Number(value.amount);

  if (
    amount !== null &&
    (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000_000_000)
  ) {
    return null;
  }

  const currency = isCurrency(value.currency) ? value.currency : "KES";

  return {
    id,
    itineraryId: clean(value.itineraryId, 100) || null,
    type: value.type,
    provider,
    title,
    reference: clean(value.reference, 120),
    contact: clean(value.contact, 180),
    location: clean(value.location, 200),
    startDate: validDate(value.startDate),
    endDate: validDate(value.endDate),
    amount,
    currency,
    status: isBookingStatus(value.status) ? value.status : "pending",
    notes: clean(value.notes, 3000),
    createdAt: clean(value.createdAt, 60) || new Date().toISOString(),
    updatedAt: clean(value.updatedAt, 60) || new Date().toISOString(),
  };
}

function normalizeDocument(value: unknown): TravelDocument | null {
  if (!isRecord(value)) return null;

  const id = clean(value.id, 100);
  const name = clean(value.name, 160);

  if (!id || !name || !isDocumentType(value.type)) return null;

  const reminder = Number(value.reminderDays);
  const reminderDays = Number.isInteger(reminder)
    ? Math.min(365, Math.max(0, reminder))
    : 30;

  return {
    id,
    itineraryId: clean(value.itineraryId, 100) || null,
    type: value.type,
    name,
    holder: clean(value.holder, 160),
    issuingCountry: clean(value.issuingCountry, 100),
    reference: clean(value.reference, 120),
    issueDate: validDate(value.issueDate),
    expiryDate: validDate(value.expiryDate),
    reminderDays,
    notes: clean(value.notes, 3000),
    createdAt: clean(value.createdAt, 60) || new Date().toISOString(),
    updatedAt: clean(value.updatedAt, 60) || new Date().toISOString(),
  };
}

export function readTravelOrganizerStore(): TravelOrganizerStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return { version: 1, bookings: [], documents: [] };
    }

    const parsed: unknown = JSON.parse(raw);

    if (!isRecord(parsed)) {
      return { version: 1, bookings: [], documents: [] };
    }

    return {
      version: 1,
      bookings: Array.isArray(parsed.bookings)
        ? parsed.bookings
            .map(normalizeBooking)
            .filter((item): item is TravelBooking => item !== null)
            .slice(0, MAX_RECORDS)
        : [],
      documents: Array.isArray(parsed.documents)
        ? parsed.documents
            .map(normalizeDocument)
            .filter((item): item is TravelDocument => item !== null)
            .slice(0, MAX_RECORDS)
        : [],
    };
  } catch {
    return { version: 1, bookings: [], documents: [] };
  }
}

export function writeTravelOrganizerStore(
  store: TravelOrganizerStore,
): boolean {
  try {
    const bookings = store.bookings
      .map(normalizeBooking)
      .filter((item): item is TravelBooking => item !== null)
      .slice(0, MAX_RECORDS);

    const documents = store.documents
      .map(normalizeDocument)
      .filter((item): item is TravelDocument => item !== null)
      .slice(0, MAX_RECORDS);

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, bookings, documents }),
    );

    return true;
  } catch {
    return false;
  }
}

export function createTravelBooking(
  input: Omit<TravelBooking, "id" | "createdAt" | "updatedAt">,
): TravelBooking {
  const now = new Date().toISOString();

  return {
    ...input,
    id: createId(),
    createdAt: now,
    updatedAt: now,
  };
}

export function createTravelDocument(
  input: Omit<TravelDocument, "id" | "createdAt" | "updatedAt">,
): TravelDocument {
  const now = new Date().toISOString();

  return {
    ...input,
    id: createId(),
    createdAt: now,
    updatedAt: now,
  };
}

export function deleteTravelBooking(
  bookings: TravelBooking[],
  id: string,
): TravelBooking[] {
  return bookings.filter((item) => item.id !== id);
}

export function deleteTravelDocument(
  documents: TravelDocument[],
  id: string,
): TravelDocument[] {
  return documents.filter((item) => item.id !== id);
}

export function updateTravelBookingStatus(
  bookings: TravelBooking[],
  id: string,
  status: TravelBookingStatus,
): TravelBooking[] {
  return bookings.map((item) => item.id === id
    ? { ...item, status, updatedAt: new Date().toISOString() }
    : item);
}

export function getDocumentExpiry(
  document: TravelDocument,
  today = new Date(),
): {
  label: string;
  severity: "expired" | "warning" | "ok" | "unknown";
  daysRemaining: number | null;
} {
  if (!document.expiryDate) {
    return { label: "No expiry date", severity: "unknown", daysRemaining: null };
  }

  const expiry = new Date(`${document.expiryDate}T00:00:00`);
  const current = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const daysRemaining = Math.ceil(
    (expiry.getTime() - current.getTime()) / 86_400_000,
  );

  if (daysRemaining < 0) {
    return {
      label: `Expired ${Math.abs(daysRemaining)} day(s) ago`,
      severity: "expired",
      daysRemaining,
    };
  }

  if (daysRemaining <= document.reminderDays) {
    return {
      label: daysRemaining === 0
        ? "Expires today"
        : `Expires in ${daysRemaining} day(s)`,
      severity: "warning",
      daysRemaining,
    };
  }

  return {
    label: `Valid for ${daysRemaining} more day(s)`,
    severity: "ok",
    daysRemaining,
  };
}

export function exportTravelOrganizerJson(
  store: TravelOrganizerStore,
): string {
  return JSON.stringify({
    application: "E Marks the Spot",
    exportType: "travel-bookings-and-documents",
    version: 1,
    exportedAt: new Date().toISOString(),
    bookings: store.bookings,
    documents: store.documents,
  }, null, 2);
}

// File: web/src/lib/travel-organizer.ts
// End of file
