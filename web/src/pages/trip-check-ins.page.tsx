/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/trip-check-ins.page.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Provide a dedicated workspace for managing scheduled trip check-ins.
 *
 * DETAILED EXPLANATION:
 *   - Combines check-ins from all saved trip safety plans.
 *   - Filters pending, overdue and completed check-ins.
 *   - Allows a traveller to complete or reopen a check-in.
 *   - Persists changes to browser storage immediately.
 *   - Synchronizes changes with the authenticated trip safety API.
 *   - Retains local changes if account synchronization fails.
 *
 * SECURITY:
 *   Uses the existing authenticated trip safety API.
 *   Does not send messages, make calls or share location.
 */

import { useMemo, useState } from "react";

import {
  readTripSafetyStore,
  toggleTripCheckIn,
  writeTripSafetyStore,
  type TripSafetyPlan,
} from "../lib/trip-safety";

import { synchronizeTripSafetyPlans } from "../lib/trip-safety-api";
import { readTravelItineraries } from "../lib/travel-planner";
import type { PageRoute } from "../lib/page-registry";

import "../styles/trip-check-ins.css";

export const route: PageRoute = {
  path: "/trip-check-ins",
  access: "auth",
  title: "Trip Check-ins",
  nav: {
    label: "Check-ins",
    order: 60,
  },
};

type CheckInStatus = "all" | "pending" | "overdue" | "completed";

interface CheckInItem {
  plan: TripSafetyPlan;
  checkIn: TripSafetyPlan["checkIns"][number];
  tripTitle: string;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getStatus(
  item: CheckInItem,
  now: number,
): Exclude<CheckInStatus, "all"> {
  if (item.checkIn.completed) return "completed";

  const scheduled = new Date(
    item.checkIn.scheduledAt,
  ).getTime();

  if (!Number.isFinite(scheduled)) return "pending";

  return scheduled < now ? "overdue" : "pending";
}

function getTripTitle(
  plan: TripSafetyPlan,
  itineraries: ReturnType<typeof readTravelItineraries>,
): string {
  const itinerary = itineraries.find(
    (item) => item.id === plan.itineraryId,
  );

  return itinerary
    ? `${itinerary.title} · ${itinerary.place}`
    : "Saved trip";
}

export default function TripCheckInsPage() {
  const itineraries = useMemo(
    () => readTravelItineraries(),
    [],
  );

  const [plans, setPlans] = useState<TripSafetyPlan[]>(
    () => readTripSafetyStore().plans,
  );

  const [filter, setFilter] = useState<CheckInStatus>("all");
  const [now, setNow] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [syncError, setSyncError] = useState(false);

  const items = useMemo<CheckInItem[]>(
    () => plans.flatMap((plan) =>
      plan.checkIns.map((checkIn) => ({
        plan,
        checkIn,
        tripTitle: getTripTitle(plan, itineraries),
      })),
    ),
    [plans, itineraries],
  );

  const sortedItems = useMemo(
    () => [...items].sort((a, b) => {
      if (a.checkIn.completed !== b.checkIn.completed) {
        return a.checkIn.completed ? 1 : -1;
      }

      return a.checkIn.scheduledAt.localeCompare(
        b.checkIn.scheduledAt,
      );
    }),
    [items],
  );

  const visibleItems = sortedItems.filter((item) => {
    if (filter === "all") return true;

    return getStatus(item, now) === filter;
  });

  const counts = {
    pending: items.filter(
      (item) => getStatus(item, now) === "pending",
    ).length,
    overdue: items.filter(
      (item) => getStatus(item, now) === "overdue",
    ).length,
    completed: items.filter(
      (item) => item.checkIn.completed,
    ).length,
  };

  async function handleToggle(item: CheckInItem) {
    const actionId = `${item.plan.id}:${item.checkIn.id}`;

    if (busyId) return;

    setBusyId(actionId);
    setNotice("");
    setSyncError(false);

    const nextPlans = toggleTripCheckIn(
      plans,
      item.plan.id,
      item.checkIn.id,
    );

    const saved = writeTripSafetyStore({
      version: 1,
      plans: nextPlans,
    });

    setPlans(nextPlans);

    if (!saved) {
      setNotice(
        "The change is visible, but browser storage could not save it. Check available browser storage.",
      );
      setSyncError(true);
      setBusyId(null);
      return;
    }

    try {
      const synchronized = await synchronizeTripSafetyPlans(
        nextPlans,
      );

      writeTripSafetyStore({
        version: 1,
        plans: synchronized,
      });

      setPlans(synchronized);

      setNotice(
        item.checkIn.completed
          ? `"${item.checkIn.title}" reopened and synchronized.`
          : `"${item.checkIn.title}" marked completed and synchronized.`,
      );
    } catch {
      setNotice(
        "Your change is saved in this browser, but account synchronization failed. It will remain in your local copy.",
      );
      setSyncError(true);
    } finally {
      setBusyId(null);
    }
  }

  function refreshFromBrowser() {
    setPlans(readTripSafetyStore().plans);
    setNow(Date.now());
    setNotice("Check-in information refreshed from browser storage.");
    setSyncError(false);
  }

  return (
    <main className="trip-check-ins-page">
      <header className="trip-check-ins-header">
        <div>
          <span className="trip-check-ins-eyebrow">
            E MARKS THE SPOT · TRAVEL SAFETY
          </span>
          <h1>Trip Check-in Manager</h1>
          <p>
            Keep track of your scheduled check-ins and record
            when you have safely checked in.
          </p>
        </div>

        <div className="trip-check-ins-header-actions">
          <a className="btn btn-secondary" href="/trip-safety-monitor">
            Safety monitor
          </a>
          <a className="btn btn-secondary" href="/trip-safety">
            Safety plans
          </a>
        </div>
      </header>

      {notice ? (
        <div
          className={`trip-check-ins-notice ${
            syncError ? "is-warning" : "is-success"
          }`}
          role="status"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss message"
          >
            ×
          </button>
        </div>
      ) : null}

      <section className="trip-check-ins-stats">
        <button
          type="button"
          className={`trip-check-ins-stat ${
            filter === "pending" ? "is-selected" : ""
          }`}
          onClick={() => setFilter("pending")}
        >
          <span>Pending</span>
          <strong>{counts.pending}</strong>
        </button>

        <button
          type="button"
          className={`trip-check-ins-stat is-overdue ${
            filter === "overdue" ? "is-selected" : ""
          }`}
          onClick={() => setFilter("overdue")}
        >
          <span>Overdue</span>
          <strong>{counts.overdue}</strong>
        </button>

        <button
          type="button"
          className={`trip-check-ins-stat is-completed ${
            filter === "completed" ? "is-selected" : ""
          }`}
          onClick={() => setFilter("completed")}
        >
          <span>Completed</span>
          <strong>{counts.completed}</strong>
        </button>

        <button
          type="button"
          className={`trip-check-ins-stat ${
            filter === "all" ? "is-selected" : ""
          }`}
          onClick={() => setFilter("all")}
        >
          <span>Total check-ins</span>
          <strong>{items.length}</strong>
        </button>
      </section>

      <section className="trip-check-ins-toolbar">
        <div>
          <h2>Scheduled check-ins</h2>
          <p>
            Completing a check-in records your confirmation.
            It does not automatically notify your contacts.
          </p>
        </div>

        <div className="trip-check-ins-controls">
          <label>
            <span>Show</span>
            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as CheckInStatus)
              }
            >
              <option value="all">All check-ins</option>
              <option value="pending">Pending</option>
              <option value="overdue">Overdue</option>
              <option value="completed">Completed</option>
            </select>
          </label>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={refreshFromBrowser}
          >
            Refresh
          </button>
        </div>
      </section>

      {plans.length === 0 ? (
        <section className="trip-check-ins-empty">
          <span aria-hidden="true">🛡️</span>
          <h2>No trip safety plans found</h2>
          <p>
            Create a safety plan and schedule check-ins before
            managing them here.
          </p>
          <a className="btn btn-primary" href="/trip-safety">
            Create a safety plan
          </a>
        </section>
      ) : visibleItems.length === 0 ? (
        <section className="trip-check-ins-empty">
          <span aria-hidden="true">✓</span>
          <h2>No check-ins in this category</h2>
          <p>
            There are no {filter === "all" ? "" : `${filter} `}
            check-ins to display.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setFilter("all")}
          >
            Show all check-ins
          </button>
        </section>
      ) : (
        <section className="trip-check-ins-list">
          {visibleItems.map((item) => {
            const status = getStatus(item, now);
            const actionId = `${item.plan.id}:${item.checkIn.id}`;
            const busy = busyId === actionId;

            return (
              <article
                className={`trip-check-in-card is-${status}`}
                key={actionId}
              >
                <div className="trip-check-in-main">
                  <div className="trip-check-in-title-row">
                    <span
                      className={`trip-check-in-status is-${status}`}
                    >
                      {status}
                    </span>
                    <span className="trip-check-in-trip">
                      {item.tripTitle}
                    </span>
                  </div>

                  <h3>{item.checkIn.title}</h3>

                  <div className="trip-check-in-details">
                    <span>
                      <strong>Scheduled:</strong>{" "}
                      {formatDate(item.checkIn.scheduledAt)}
                    </span>
                    <span>
                      <strong>Method:</strong>{" "}
                      {item.checkIn.method.replace("-", " ")}
                    </span>
                    {item.checkIn.notes ? (
                      <span>
                        <strong>Notes:</strong> {item.checkIn.notes}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="trip-check-in-actions">
                  <button
                    type="button"
                    className={
                      item.checkIn.completed
                        ? "btn btn-secondary"
                        : "btn btn-primary"
                    }
                    onClick={() => void handleToggle(item)}
                    disabled={Boolean(busyId)}
                  >
                    {busy
                      ? "Saving..."
                      : item.checkIn.completed
                        ? "Reopen check-in"
                        : "Mark completed"}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <footer className="trip-check-ins-footer">
        <span>
          Last refreshed: {new Date(now).toLocaleTimeString()}
        </span>
        <span>
          Check-in status is a personal record, not proof of safety.
          If someone misses a check-in, follow your agreed contact
          and emergency arrangements.
        </span>
      </footer>
    </main>
  );
}

// File: web/src/pages/trip-check-ins.page.tsx
// End of file