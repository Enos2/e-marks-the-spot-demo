
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/trip-safety-backup.ts
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Validate and restore exported trip safety backups.
 *
 * DETAILED EXPLANATION:
 *   - Validates the backup envelope and supported version.
 *   - Rejects malformed backup files.
 *   - Merges plans by itinerary rather than duplicating them.
 *   - Keeps the newest version when the same itinerary exists twice.
 *   - Uses the existing storage normalizer before saving imported records.
 *
 * SECURITY:
 *   - Imported data is treated as untrusted input.
 *   - No network requests are made.
 *   - Existing plans are not automatically deleted.
 */

import {
  readTripSafetyStore,
  writeTripSafetyStore,
  type TripSafetyPlan,
  type TripSafetyStore,
} from "./trip-safety";

const BACKUP_APPLICATION = "E Marks the Spot";
const BACKUP_TYPE = "trip-safety-plans";
const BACKUP_VERSION = 1;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_PLANS = 100;

export interface TripSafetyRestoreResult {
  added: number;
  updated: number;
  skipped: number;
  total: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value);
}

function validPlan(value: unknown): value is TripSafetyPlan {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    value.id.trim().length > 0 &&
    typeof value.itineraryId === "string" &&
    value.itineraryId.trim().length > 0
  );
}

function timestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function planIsNewer(
  imported: TripSafetyPlan,
  existing: TripSafetyPlan,
): boolean {
  return timestamp(imported.updatedAt) >
    timestamp(existing.updatedAt);
}

export function restoreTripSafetyBackup(
  raw: string,
): TripSafetyRestoreResult {
  if (new TextEncoder().encode(raw).byteLength > MAX_IMPORT_BYTES) {
    throw new Error("The backup file is larger than the 5 MB limit.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }

  if (!isRecord(parsed)) {
    throw new Error("The backup file has an invalid structure.");
  }

  if (
    parsed.application !== BACKUP_APPLICATION ||
    parsed.exportType !== BACKUP_TYPE
  ) {
    throw new Error(
      "This file is not an E Marks the Spot trip safety backup.",
    );
  }

  if (parsed.version !== BACKUP_VERSION) {
    throw new Error(
      "This backup version is not supported by this application.",
    );
  }

  if (!Array.isArray(parsed.plans)) {
    throw new Error("The backup does not contain a valid plans list.");
  }

  if (parsed.plans.length > MAX_PLANS) {
    throw new Error("The backup contains more than 100 trip plans.");
  }

  const importedPlans = parsed.plans.filter(validPlan);

  if (importedPlans.length === 0) {
    throw new Error("No valid trip safety plans were found in this backup.");
  }

  const current: TripSafetyStore = readTripSafetyStore();
  const merged = new Map<string, TripSafetyPlan>();

  for (const plan of current.plans) {
    merged.set(plan.itineraryId, plan);
  }

  let added = 0;
  let updated = 0;
  let skipped = parsed.plans.length - importedPlans.length;

  for (const imported of importedPlans) {
    const existing = merged.get(imported.itineraryId);

    if (!existing) {
      merged.set(imported.itineraryId, imported);
      added += 1;
      continue;
    }

    if (planIsNewer(imported, existing)) {
      merged.set(imported.itineraryId, imported);
      updated += 1;
    } else {
      skipped += 1;
    }
  }

  const plans = Array.from(merged.values()).slice(0, MAX_PLANS);

  if (plans.length < merged.size) {
    skipped += merged.size - plans.length;
  }

  const saved = writeTripSafetyStore({
    version: 1,
    plans,
  });

  if (!saved) {
    throw new Error(
      "Could not save the restored plans. Check browser storage space.",
    );
  }

  return {
    added,
    updated,
    skipped,
    total: readTripSafetyStore().plans.length,
  };
}

// File: web/src/lib/trip-safety-backup.ts
// End of file
