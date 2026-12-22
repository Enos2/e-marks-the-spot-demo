
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-readiness.ts
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Aggregate existing travel planning data into a pre-departure
 *   readiness assessment for each saved itinerary.
 *
 * DETAILED EXPLANATION:
 *   - Reads existing itinerary, booking, document, packing and budget data.
 *   - Calculates booking confirmation and document expiry status.
 *   - Identifies missing essential packing items.
 *   - Calculates budget utilization without mixing currencies.
 *   - Produces actionable readiness checks and an overall score.
 *
 * STORAGE:
 *   Read-only aggregation. Existing feature stores remain the source
 *   of truth; this module creates no additional storage records.
 */

import {
  getDocumentExpiry,
  readTravelOrganizerStore,
} from "./travel-organizer";

import {
  getTravelBudgetSnapshot,
  readTravelBudgetStore,
} from "./travel-budget";

import {
  readTravelItineraries,
  type TravelItinerary,
} from "./travel-planner";

import {
  readTravelPackingStore,
  type TravelPackingList,
} from "./travel-packing";

export type ReadinessSeverity =
  | "success"
  | "warning"
  | "danger"
  | "neutral";

export interface ReadinessCheck {
  id: string;
  label: string;
  detail: string;
  severity: ReadinessSeverity;
  configured: boolean;
  complete: boolean;
}

export interface ReadinessBudget {
  id: string;
  name: string;
  currency: string;
  limit: number;
  spent: number;
  remaining: number;
  percentage: number;
}

export interface TravelTripReadiness {
  itinerary: TravelItinerary;
  score: number;
  checks: ReadinessCheck[];
  bookingCount: number;
  confirmedBookings: number;
  pendingBookings: number;
  cancelledBookings: number;
  documentCount: number;
  expiredDocuments: number;
  expiringDocuments: number;
  validDocuments: number;
  packingLists: TravelPackingList[];
  packingItems: number;
  packedItems: number;
  essentialMissing: number;
  budgets: ReadinessBudget[];
  budgetWarnings: number;
  issueCount: number;
  ready: boolean;
}

export interface TravelReadinessOverview {
  trips: TravelTripReadiness[];
  totalTrips: number;
  readyTrips: number;
  tripsNeedingAttention: number;
  expiredDocuments: number;
  pendingBookings: number;
  missingEssentials: number;
  generatedAt: string;
}

function calculatePercentage(
  complete: number,
  total: number,
): number {
  if (total <= 0) return 0;

  return Math.round((complete / total) * 100);
}

function createCheck(input: ReadinessCheck): ReadinessCheck {
  return input;
}

function calculateTrip(
  itinerary: TravelItinerary,
  bookings: ReturnType<typeof readTravelOrganizerStore>["bookings"],
  documents: ReturnType<typeof readTravelOrganizerStore>["documents"],
  packingLists: TravelPackingList[],
  budgets: ReturnType<typeof readTravelBudgetStore>["budgets"],
  expenses: ReturnType<typeof readTravelBudgetStore>["expenses"],
): TravelTripReadiness {
  const tripBookings = bookings.filter(
    (booking) => booking.itineraryId === itinerary.id,
  );

  const activeBookings = tripBookings.filter(
    (booking) => booking.status !== "cancelled",
  );

  const confirmedBookings = activeBookings.filter(
    (booking) => booking.status === "confirmed" ||
      booking.status === "completed",
  ).length;

  const pendingBookings = activeBookings.filter(
    (booking) => booking.status === "pending",
  ).length;

  const cancelledBookings = tripBookings.filter(
    (booking) => booking.status === "cancelled",
  ).length;

  const tripDocuments = documents.filter(
    (document) => document.itineraryId === itinerary.id,
  );

  const documentStatuses = tripDocuments.map((document) => ({
    document,
    expiry: getDocumentExpiry(document),
  }));

  const expiredDocuments = documentStatuses.filter(
    (item) => item.expiry.severity === "expired",
  ).length;

  const expiringDocuments = documentStatuses.filter(
    (item) => item.expiry.severity === "warning",
  ).length;

  const validDocuments = documentStatuses.filter(
    (item) => item.expiry.severity === "ok",
  ).length;

  const tripPackingLists = packingLists.filter(
    (list) => list.itineraryId === itinerary.id,
  );

  const packingItems = tripPackingLists.reduce(
    (sum, list) => sum + list.items.length,
    0,
  );

  const packedItems = tripPackingLists.reduce(
    (sum, list) => sum + list.items.filter(
      (item) => item.completed,
    ).length,
    0,
  );

  const essentialMissing = tripPackingLists.reduce(
    (sum, list) => sum + list.items.filter(
      (item) => item.essential && !item.completed,
    ).length,
    0,
  );

  const tripBudgets = budgets
    .filter((budget) => budget.itineraryId === itinerary.id)
    .map((budget) => {
      const snapshot = getTravelBudgetSnapshot(budget, expenses);

      return {
        id: budget.id,
        name: budget.name,
        currency: budget.currency,
        limit: snapshot.budget.limit,
        spent: snapshot.spent,
        remaining: snapshot.remaining,
        percentage: snapshot.percentage,
      };
    });

  const budgetWarnings = tripBudgets.filter(
    (budget) => budget.remaining < 0 || budget.percentage >= 90,
  ).length;

  const checks: ReadinessCheck[] = [];

  const itineraryPlanned = itinerary.status === "planned" ||
    itinerary.status === "completed";

  checks.push(createCheck({
    id: "itinerary",
    label: "Trip itinerary",
    detail: itineraryPlanned
      ? `Trip status: ${itinerary.status}.`
      : "This itinerary is still marked as an idea.",
    severity: itineraryPlanned ? "success" : "warning",
    configured: true,
    complete: itineraryPlanned,
  }));

  const bookingConfigured = tripBookings.length > 0;
  const bookingsComplete = bookingConfigured &&
    pendingBookings === 0 &&
    cancelledBookings === 0 &&
    confirmedBookings === activeBookings.length;

  checks.push(createCheck({
    id: "bookings",
    label: "Bookings",
    detail: !bookingConfigured
      ? "No booking records are linked to this trip."
      : `${confirmedBookings} confirmed, ${pendingBookings} pending and ${cancelledBookings} cancelled.`,
    severity: !bookingConfigured
      ? "neutral"
      : bookingsComplete
        ? "success"
        : "warning",
    configured: bookingConfigured,
    complete: bookingsComplete,
  }));

  const documentsConfigured = tripDocuments.length > 0;
  const documentsComplete = documentsConfigured &&
    expiredDocuments === 0 &&
    expiringDocuments === 0 &&
    documentStatuses.every(
      (item) => item.expiry.severity === "ok",
    );

  checks.push(createCheck({
    id: "documents",
    label: "Travel documents",
    detail: !documentsConfigured
      ? "No document records are linked to this trip."
      : `${validDocuments} valid, ${expiringDocuments} nearing expiry and ${expiredDocuments} expired.`,
    severity: !documentsConfigured
      ? "neutral"
      : expiredDocuments > 0
        ? "danger"
        : expiringDocuments > 0
          ? "warning"
          : "success",
    configured: documentsConfigured,
    complete: documentsComplete,
  }));

  const packingConfigured = tripPackingLists.length > 0;
  const packingComplete = packingConfigured &&
    packingItems > 0 &&
    packedItems === packingItems &&
    essentialMissing === 0;

  checks.push(createCheck({
    id: "packing",
    label: "Packing",
    detail: !packingConfigured
      ? "No packing list is linked to this trip."
      : `${packedItems} of ${packingItems} items packed; ${essentialMissing} essential items outstanding.`,
    severity: !packingConfigured
      ? "neutral"
      : essentialMissing > 0
        ? "warning"
        : packingComplete
          ? "success"
          : "warning",
    configured: packingConfigured,
    complete: packingComplete,
  }));

  const budgetConfigured = tripBudgets.length > 0;
  const budgetComplete = budgetConfigured && budgetWarnings === 0;

  checks.push(createCheck({
    id: "budget",
    label: "Travel budget",
    detail: !budgetConfigured
      ? "No budget is linked to this trip."
      : budgetWarnings > 0
        ? `${budgetWarnings} budget(s) are at least 90% used or over budget.`
        : `${tripBudgets.length} budget(s) are within their recorded limits.`,
    severity: !budgetConfigured
      ? "neutral"
      : budgetWarnings > 0
        ? "warning"
        : "success",
    configured: budgetConfigured,
    complete: budgetComplete,
  }));

  const configuredChecks = checks.filter(
    (check) => check.configured,
  );

  const score = configuredChecks.length > 0
    ? calculatePercentage(
        configuredChecks.filter((check) => check.complete).length,
        configuredChecks.length,
      )
    : 0;

  const issueCount = checks.filter(
    (check) => check.configured && !check.complete,
  ).length;

  return {
    itinerary,
    score,
    checks,
    bookingCount: tripBookings.length,
    confirmedBookings,
    pendingBookings,
    cancelledBookings,
    documentCount: tripDocuments.length,
    expiredDocuments,
    expiringDocuments,
    validDocuments,
    packingLists: tripPackingLists,
    packingItems,
    packedItems,
    essentialMissing,
    budgets: tripBudgets,
    budgetWarnings,
    issueCount,
    ready: configuredChecks.length > 0 && issueCount === 0,
  };
}

export function buildTravelReadinessOverview(): TravelReadinessOverview {
  const itineraries = readTravelItineraries();
  const organizer = readTravelOrganizerStore();
  const packing = readTravelPackingStore();
  const budget = readTravelBudgetStore();

  const trips = itineraries
    .map((itinerary) => calculateTrip(
      itinerary,
      organizer.bookings,
      organizer.documents,
      packing.lists,
      budget.budgets,
      budget.expenses,
    ))
    .sort((a, b) => {
      if (a.ready !== b.ready) return a.ready ? 1 : -1;

      return a.score - b.score;
    });

  return {
    trips,
    totalTrips: trips.length,
    readyTrips: trips.filter((trip) => trip.ready).length,
    tripsNeedingAttention: trips.filter((trip) => !trip.ready).length,
    expiredDocuments: trips.reduce(
      (sum, trip) => sum + trip.expiredDocuments,
      0,
    ),
    pendingBookings: trips.reduce(
      (sum, trip) => sum + trip.pendingBookings,
      0,
    ),
    missingEssentials: trips.reduce(
      (sum, trip) => sum + trip.essentialMissing,
      0,
    ),
    generatedAt: new Date().toISOString(),
  };
}

export function readinessSeverityLabel(
  severity: ReadinessSeverity,
): string {
  switch (severity) {
    case "success":
      return "Complete";
    case "warning":
      return "Needs attention";
    case "danger":
      return "Critical";
    case "neutral":
      return "Not configured";
  }
}

// File: web/src/lib/travel-readiness.ts
// End of file
