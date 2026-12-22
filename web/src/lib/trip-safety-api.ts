
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/trip-safety-api.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Synchronize private trip safety plans with the authenticated API.
 *
 * DETAILED EXPLANATION:
 *   - Lists, creates, updates and deletes account-owned safety plans.
 *   - Migrates existing browser plans without duplicating itineraries.
 *   - Resolves plan identity conflicts using the server's canonical ID.
 *   - Keeps the newest updatedAt version when reconciling records.
 *   - Does not delete server records during automatic synchronization.
 *
 * SECURITY:
 *   All requests require the authenticated account session.
 *   The server remains responsible for ownership enforcement.
 */

import { apiRequest } from "./api";
import type {
  TripSafetyPlan,
  TripSafetyStore,
} from "./trip-safety";

interface TripSafetyListResponse {
  plans: TripSafetyPlan[];
}

interface TripSafetyPlanResponse {
  plan: TripSafetyPlan;
}

function timestamp(value: string | undefined): number {
  const parsed = value ? Date.parse(value) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

function newestPlan(
  first: TripSafetyPlan,
  second: TripSafetyPlan,
): TripSafetyPlan {
  return timestamp(first.updatedAt) >= timestamp(second.updatedAt)
    ? first
    : second;
}

function mergePlans(
  localPlans: TripSafetyPlan[],
  remotePlans: TripSafetyPlan[],
): TripSafetyPlan[] {
  const merged = new Map<string, TripSafetyPlan>();

  for (const plan of remotePlans) {
    merged.set(plan.id, plan);
  }

  for (const plan of localPlans) {
    const existing = merged.get(plan.id);
    merged.set(
      plan.id,
      existing ? newestPlan(existing, plan) : plan,
    );
  }

  return [...merged.values()].sort(
    (a, b) => timestamp(b.updatedAt) - timestamp(a.updatedAt),
  );
}

export const tripSafetyApi = {
  list(): Promise<TripSafetyListResponse> {
    return apiRequest<TripSafetyListResponse>(
      "/trip-safety",
      { auth: true },
    );
  },

  create(plan: TripSafetyPlan): Promise<TripSafetyPlanResponse> {
    return apiRequest<TripSafetyPlanResponse>(
      "/trip-safety",
      {
        method: "POST",
        body: { plan },
        auth: true,
      },
    );
  },

  update(plan: TripSafetyPlan): Promise<TripSafetyPlanResponse> {
    return apiRequest<TripSafetyPlanResponse>(
      `/trip-safety/${encodeURIComponent(plan.id)}`,
      {
        method: "PUT",
        body: { plan },
        auth: true,
      },
    );
  },

  remove(id: string): Promise<void> {
    return apiRequest<void>(
      `/trip-safety/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        auth: true,
      },
    );
  },
};

/**
 * Migrate browser plans to the account.
 *
 * The server's one-plan-per-itinerary constraint is respected.
 * If a local plan has a different ID from an existing server plan
 * for the same itinerary, the server ID becomes canonical.
 */
export async function migrateLocalTripSafetyPlans(
  localStore: TripSafetyStore,
): Promise<TripSafetyPlan[]> {
  let remotePlans = (await tripSafetyApi.list()).plans;

  for (const localPlan of localStore.plans) {
    const sameId = remotePlans.find(
      (plan) => plan.id === localPlan.id,
    );

    if (sameId) {
      if (timestamp(localPlan.updatedAt) > timestamp(sameId.updatedAt)) {
        const updated = await tripSafetyApi.update({
          ...localPlan,
          id: sameId.id,
          itineraryId: sameId.itineraryId,
          createdAt: sameId.createdAt,
        });

        remotePlans = remotePlans.map((plan) =>
          plan.id === sameId.id ? updated.plan : plan,
        );
      }

      continue;
    }

    const sameItinerary = remotePlans.find(
      (plan) => plan.itineraryId === localPlan.itineraryId,
    );

    if (sameItinerary) {
      if (
        timestamp(localPlan.updatedAt) >
        timestamp(sameItinerary.updatedAt)
      ) {
        const updated = await tripSafetyApi.update({
          ...localPlan,
          id: sameItinerary.id,
          itineraryId: sameItinerary.itineraryId,
          createdAt: sameItinerary.createdAt,
        });

        remotePlans = remotePlans.map((plan) =>
          plan.id === sameItinerary.id ? updated.plan : plan,
        );
      }

      continue;
    }

    try {
      const created = await tripSafetyApi.create(localPlan);
      remotePlans = [created.plan, ...remotePlans];
    } catch (error) {
      // A concurrent request may have created this itinerary's plan.
      const refreshed = (await tripSafetyApi.list()).plans;
      const conflict = refreshed.find(
        (plan) => plan.itineraryId === localPlan.itineraryId,
      );

      if (!conflict) throw error;

      remotePlans = refreshed;

      if (
        timestamp(localPlan.updatedAt) >
        timestamp(conflict.updatedAt)
      ) {
        const updated = await tripSafetyApi.update({
          ...localPlan,
          id: conflict.id,
          itineraryId: conflict.itineraryId,
          createdAt: conflict.createdAt,
        });

        remotePlans = remotePlans.map((plan) =>
          plan.id === conflict.id ? updated.plan : plan,
        );
      }
    }
  }

  return mergePlans(localStore.plans, remotePlans);
}

/**
 * Push locally changed plans to the server and return the reconciled list.
 * Automatic sync intentionally never deletes remote records.
 */
export async function synchronizeTripSafetyPlans(
  localPlans: TripSafetyPlan[],
): Promise<TripSafetyPlan[]> {
  let remotePlans = (await tripSafetyApi.list()).plans;

  for (const localPlan of localPlans) {
    const remoteById = remotePlans.find(
      (plan) => plan.id === localPlan.id,
    );

    if (remoteById) {
      if (
        timestamp(localPlan.updatedAt) >
        timestamp(remoteById.updatedAt)
      ) {
        const updated = await tripSafetyApi.update(localPlan);

        remotePlans = remotePlans.map((plan) =>
          plan.id === localPlan.id ? updated.plan : plan,
        );
      }

      continue;
    }

    const remoteByItinerary = remotePlans.find(
      (plan) => plan.itineraryId === localPlan.itineraryId,
    );

    if (remoteByItinerary) {
      if (
        timestamp(localPlan.updatedAt) >
        timestamp(remoteByItinerary.updatedAt)
      ) {
        const updated = await tripSafetyApi.update({
          ...localPlan,
          id: remoteByItinerary.id,
          itineraryId: remoteByItinerary.itineraryId,
          createdAt: remoteByItinerary.createdAt,
        });

        remotePlans = remotePlans.map((plan) =>
          plan.id === remoteByItinerary.id ? updated.plan : plan,
        );
      }

      continue;
    }

    try {
      const created = await tripSafetyApi.create(localPlan);
      remotePlans = [created.plan, ...remotePlans];
    } catch {
      // Reconcile a possible concurrent create on the next sync cycle.
      remotePlans = (await tripSafetyApi.list()).plans;
    }
  }

  return mergePlans(localPlans, remotePlans);
}

// File: web/src/lib/trip-safety-api.ts
// End of file
