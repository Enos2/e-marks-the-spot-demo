
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/trip-safety-monitor.page.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Active monitoring dashboard for trip safety plans.
 *
 * DETAILED EXPLANATION:
 *   - Monitors upcoming, overdue and completed check-ins.
 *   - Issues browser notifications 15 minutes before check-ins.
 *   - Displays overdue check-ins and live countdowns.
 *   - Generates emergency summaries for quick copying.
 *   - Maintains a per-trip pre-departure checklist.
 *   - Reads the same local safety-plan store as the Trip Safety page.
 *
 * LIMITATIONS:
 *   Browser notifications require permission and this page to remain open.
 *   This version does not provide background push notifications.
 *   Checklist progress is stored locally in this browser.
 *
 * SECURITY:
 *   Emergency summaries are copied only when the user requests it.
 *   No automatic messages, calls or location sharing are performed.
 */

import { useEffect, useMemo, useState } from "react";

import {
  readTripSafetyStore,
  type TripSafetyPlan,
} from "../lib/trip-safety";

import { readTravelItineraries } from "../lib/travel-planner";
import type { PageRoute } from "../lib/page-registry";

import "../styles/trip-safety-monitor.css";

export const route: PageRoute = {
  path: "/trip-safety-monitor",
  access: "auth",
  title: "Trip Safety Monitor",
  nav: {
    label: "Safety Monitor",
    order: 58,
  },
};

const REMINDER_MINUTES = 15;
const REMINDER_STORAGE_KEY = "emarks.trip-safety.reminders.v1";
const CHECKLIST_STORAGE_KEY = "emarks.trip-safety.checklist.v1";

const CHECKLIST_ITEMS = [
  { id: "contacts", label: "Emergency contacts are recorded" },
  { id: "numbers", label: "Local emergency numbers are verified" },
  { id: "meeting", label: "Emergency meeting point is agreed" },
  { id: "accommodation", label: "Accommodation address is recorded" },
  { id: "transport", label: "Transport arrangements are confirmed" },
  { id: "documents", label: "Travel documents are prepared" },
  { id: "offline", label: "Offline itinerary backup is available" },
  { id: "battery", label: "Phone and power bank are charged" },
  { id: "shared", label: "Itinerary has been shared with a trusted person" },
] as const;

type ChecklistItemId = typeof CHECKLIST_ITEMS[number]["id"];
type ChecklistStore = Record<string, Record<string, boolean>>;

interface MonitorCheckIn {
  plan: TripSafetyPlan;
  checkIn: TripSafetyPlan["checkIns"][number];
}

function readReminderHistory(): string[] {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(REMINDER_STORAGE_KEY) ?? "[]",
    );

    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function saveReminderHistory(ids: string[]) {
  try {
    window.localStorage.setItem(
      REMINDER_STORAGE_KEY,
      JSON.stringify(ids.slice(-500)),
    );
  } catch {
    // Reminder delivery must not break the monitoring dashboard.
  }
}

function readChecklist(): ChecklistStore {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(CHECKLIST_STORAGE_KEY) ?? "{}",
    );

    if (
      typeof value !== "object" ||
      value === null ||
      Array.isArray(value)
    ) {
      return {};
    }

    return value as ChecklistStore;
  } catch {
    return {};
  }
}

function saveChecklist(value: ChecklistStore) {
  try {
    window.localStorage.setItem(
      CHECKLIST_STORAGE_KEY,
      JSON.stringify(value),
    );
  } catch {
    // The page remains usable even when browser storage is unavailable.
  }
}

function getPlanTitle(
  plan: TripSafetyPlan,
  itineraries: ReturnType<typeof readTravelItineraries>,
): string {
  return itineraries.find(
    (item) => item.id === plan.itineraryId,
  )?.title ?? "Saved trip";
}

function getCountdown(value: string, now: number): string {
  const difference = new Date(value).getTime() - now;

  if (!Number.isFinite(difference)) return "Invalid date";

  const absoluteMinutes = Math.floor(
    Math.abs(difference) / 60_000,
  );

  const days = Math.floor(absoluteMinutes / 1440);
  const hours = Math.floor((absoluteMinutes % 1440) / 60);
  const minutes = absoluteMinutes % 60;

  const formatted = [
    days ? `${days}d` : "",
    hours ? `${hours}h` : "",
    `${minutes}m`,
  ].filter(Boolean).join(" ");

  if (difference < 0) return `${formatted} overdue`;
  if (difference < 60_000) return "Due now";

  return `In ${formatted}`;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getEmergencySummary(
  plan: TripSafetyPlan,
  title: string,
): string {
  const contacts = plan.contacts.length
    ? plan.contacts.map((contact, index) => [
        `${index + 1}. ${contact.name}`,
        contact.relationship
          ? `Relationship: ${contact.relationship}`
          : "",
        contact.phone ? `Phone: ${contact.phone}` : "",
        contact.email ? `Email: ${contact.email}` : "",
        contact.notes ? `Notes: ${contact.notes}` : "",
      ].filter(Boolean).join("\n")).join("\n\n")
    : "No emergency contacts recorded.";

  return [
    "E MARKS THE SPOT — TRIP EMERGENCY SUMMARY",
    "",
    `Trip: ${title}`,
    "",
    "EMERGENCY MEETING POINT",
    plan.emergencyMeetingPoint || "Not recorded",
    "",
    "ACCOMMODATION",
    plan.accommodationAddress || "Not recorded",
    "",
    "LOCAL EMERGENCY NUMBERS",
    plan.localEmergencyNumbers || "Not recorded",
    "",
    "EMERGENCY CONTACTS",
    contacts,
    "",
    "MEDICAL / ACCESSIBILITY NOTES",
    plan.medicalNotes || "Not recorded",
    "",
    "ADDITIONAL SAFETY NOTES",
    plan.safetyNotes || "Not recorded",
    "",
    `Prepared: ${new Date().toLocaleString()}`,
    "",
    "Verify all emergency details before relying on them.",
  ].join("\n");
}

function CheckInCard({
  item,
  now,
  title,
}: {
  item: MonitorCheckIn;
  now: number;
  title: string;
}) {
  const difference =
    new Date(item.checkIn.scheduledAt).getTime() - now;

  const status = item.checkIn.completed
    ? "completed"
    : difference < 0
      ? "overdue"
      : difference <= REMINDER_MINUTES * 60_000
        ? "due-soon"
        : "upcoming";

  return (
    <article className={`monitor-checkin monitor-${status}`}>
      <div className="monitor-checkin-top">
        <div>
          <span className={`monitor-status monitor-status-${status}`}>
            {status.replace("-", " ")}
          </span>
          <h3>{item.checkIn.title}</h3>
          <p>{title}</p>
        </div>

        <strong className="monitor-countdown">
          {item.checkIn.completed
            ? "Completed"
            : getCountdown(item.checkIn.scheduledAt, now)}
        </strong>
      </div>

      <div className="monitor-checkin-details">
        <span>{formatDate(item.checkIn.scheduledAt)}</span>
        <span>Method: {item.checkIn.method.replace("-", " ")}</span>
        {item.checkIn.notes ? <span>{item.checkIn.notes}</span> : null}
      </div>
    </article>
  );
}

export default function TripSafetyMonitorPage() {
  const itineraries = useMemo(() => readTravelItineraries(), []);

  const [plans, setPlans] = useState<TripSafetyPlan[]>(
    () => readTripSafetyStore().plans,
  );

  const [now, setNow] = useState(() => Date.now());
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );

  const [checklist, setChecklist] = useState<ChecklistStore>(
    readChecklist,
  );

  const [notice, setNotice] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState("all");

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
      setPlans(readTripSafetyStore().plans);
    }, 30_000);

    return () => window.clearInterval(interval);
  }, []);

  const checkIns = useMemo<MonitorCheckIn[]>(
    () => plans.flatMap((plan) =>
      plan.checkIns.map((checkIn) => ({
        plan,
        checkIn,
      })),
    ),
    [plans],
  );

  const visibleCheckIns = useMemo(
    () => selectedPlanId === "all"
      ? checkIns
      : checkIns.filter(
          (item) => item.plan.id === selectedPlanId,
        ),
    [checkIns, selectedPlanId],
  );

  const overdue = visibleCheckIns.filter((item) =>
    !item.checkIn.completed &&
    new Date(item.checkIn.scheduledAt).getTime() < now,
  );

  const upcoming = visibleCheckIns.filter((item) => {
    const difference =
      new Date(item.checkIn.scheduledAt).getTime() - now;

    return !item.checkIn.completed && difference >= 0;
  });

  const completed = visibleCheckIns.filter(
    (item) => item.checkIn.completed,
  );

  useEffect(() => {
    if (permission !== "granted") return;

    const notified = new Set(readReminderHistory());
    let changed = false;

    for (const item of checkIns) {
      if (item.checkIn.completed) continue;

      const id = `${item.plan.id}:${item.checkIn.id}`;

      if (notified.has(id)) continue;

      const scheduled = new Date(
        item.checkIn.scheduledAt,
      ).getTime();

      const difference = scheduled - now;

      if (
        !Number.isFinite(scheduled) ||
        difference > REMINDER_MINUTES * 60_000
      ) {
        continue;
      }

      const title = getPlanTitle(item.plan, itineraries);
      const isOverdue = difference < 0;

      try {
        const notification = new Notification(
          isOverdue
            ? "Trip check-in is overdue"
            : "Trip check-in reminder",
          {
            body: `${item.checkIn.title} — ${title}. ${
              isOverdue
                ? "Your scheduled check-in time has passed."
                : "Your check-in is due soon."
            }`,
            tag: id,
          },
        );

        notification.onclick = () => {
          window.focus();
          notification.close();
        };

        notified.add(id);
        changed = true;
      } catch {
        // Browser notification failures do not stop monitoring.
      }
    }

    if (changed) saveReminderHistory([...notified]);
  }, [checkIns, now, permission, itineraries]);

  function updateChecklist(
    planId: string,
    itemId: ChecklistItemId,
    checked: boolean,
  ) {
    setChecklist((current) => {
      const next = {
        ...current,
        [planId]: {
          ...(current[planId] ?? {}),
          [itemId]: checked,
        },
      };

      saveChecklist(next);
      return next;
    });
  }

  async function enableNotifications() {
    if (typeof Notification === "undefined") {
      setNotice("This browser does not support notifications.");
      return;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      setNotice(
        result === "granted"
          ? "Check-in notifications enabled. Keep this page open to receive reminders."
          : "Notification permission was not granted. You can still monitor check-ins here.",
      );
    } catch {
      setNotice("Could not request notification permission.");
    }
  }

  async function copyEmergencySummary(plan: TripSafetyPlan) {
    const title = getPlanTitle(plan, itineraries);
    const summary = getEmergencySummary(plan, title);

    try {
      await navigator.clipboard.writeText(summary);
      setNotice(`Emergency summary for "${title}" copied.`);
    } catch {
      setNotice(
        "Clipboard access failed. Open this trip's safety plan and copy its details manually.",
      );
    }
  }

  const totalChecklistItems = CHECKLIST_ITEMS.length;

  return (
    <main className="stack trip-safety-monitor-page">
      <header className="monitor-page-header">
        <div>
          <span className="monitor-eyebrow">E MARKS THE SPOT</span>
          <h1>Trip Safety Monitor</h1>
          <p>
            Monitor scheduled check-ins and prepare your emergency information.
          </p>
        </div>

        <a className="btn btn-secondary" href="/trip-safety">
          Manage safety plans
        </a>
      </header>

      {notice ? (
        <div className="monitor-notice" role="status">
          {notice}
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      ) : null}

      <section className="monitor-notification-panel">
        <div>
          <strong>Check-in notifications</strong>
          <p>
            {permission === "granted"
              ? "Browser notifications are enabled."
              : permission === "denied"
                ? "Notifications are blocked by your browser."
                : permission === "unsupported"
                  ? "This browser does not support notifications."
                  : "Enable reminders for check-ins due within 15 minutes."}
          </p>
        </div>

        {permission !== "granted" &&
        permission !== "unsupported" &&
        permission !== "denied" ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={enableNotifications}
          >
            Enable notifications
          </button>
        ) : null}
      </section>

      <section className="monitor-stat-grid">
        <article className="monitor-stat monitor-stat-danger">
          <span>Overdue</span>
          <strong>{overdue.length}</strong>
        </article>

        <article className="monitor-stat monitor-stat-warning">
          <span>Upcoming</span>
          <strong>{upcoming.length}</strong>
        </article>

        <article className="monitor-stat monitor-stat-success">
          <span>Completed</span>
          <strong>{completed.length}</strong>
        </article>

        <article className="monitor-stat">
          <span>Safety plans</span>
          <strong>{plans.length}</strong>
        </article>
      </section>

      <section className="monitor-section">
        <div className="monitor-section-heading">
          <div>
            <h2>Check-in activity</h2>
            <p>Review outstanding and completed check-ins.</p>
          </div>

          <select
            aria-label="Filter by trip"
            value={selectedPlanId}
            onChange={(event) => setSelectedPlanId(event.target.value)}
          >
            <option value="all">All trips</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {getPlanTitle(plan, itineraries)}
              </option>
            ))}
          </select>
        </div>

        {overdue.length > 0 ? (
          <div className="monitor-alert monitor-alert-danger">
            <strong>Attention required</strong>
            <p>
              {overdue.length} check-in(s) have passed their scheduled time.
              Contact the relevant person through your agreed arrangements.
            </p>
          </div>
        ) : null}

        <div className="monitor-subsection">
          <h3>Overdue check-ins</h3>
          {overdue.length ? (
            overdue
              .sort((a, b) =>
                a.checkIn.scheduledAt.localeCompare(
                  b.checkIn.scheduledAt,
                ),
              )
              .map((item) => (
                <CheckInCard
                  key={`${item.plan.id}:${item.checkIn.id}`}
                  item={item}
                  now={now}
                  title={getPlanTitle(item.plan, itineraries)}
                />
              ))
          ) : (
            <p className="monitor-empty">No overdue check-ins.</p>
          )}
        </div>

        <div className="monitor-subsection">
          <h3>Upcoming check-ins</h3>
          {upcoming.length ? (
            upcoming
              .sort((a, b) =>
                a.checkIn.scheduledAt.localeCompare(
                  b.checkIn.scheduledAt,
                ),
              )
              .map((item) => (
                <CheckInCard
                  key={`${item.plan.id}:${item.checkIn.id}`}
                  item={item}
                  now={now}
                  title={getPlanTitle(item.plan, itineraries)}
                />
              ))
          ) : (
            <p className="monitor-empty">No upcoming check-ins.</p>
          )}
        </div>

        <div className="monitor-subsection">
          <h3>Completed check-ins</h3>
          {completed.length ? (
            completed
              .sort((a, b) =>
                b.checkIn.scheduledAt.localeCompare(
                  a.checkIn.scheduledAt,
                ),
              )
              .map((item) => (
                <CheckInCard
                  key={`${item.plan.id}:${item.checkIn.id}`}
                  item={item}
                  now={now}
                  title={getPlanTitle(item.plan, itineraries)}
                />
              ))
          ) : (
            <p className="monitor-empty">
              Completed check-ins will appear here.
            </p>
          )}
        </div>
      </section>

      <section className="monitor-section">
        <div className="monitor-section-heading">
          <div>
            <h2>Pre-departure checklist</h2>
            <p>
              Complete these preparations before starting each trip.
            </p>
          </div>
        </div>

        {plans.length === 0 ? (
          <p className="monitor-empty">
            Create a trip safety plan to use the checklist.
          </p>
        ) : (
          plans.map((plan) => {
            const values = checklist[plan.id] ?? {};
            const completedCount = CHECKLIST_ITEMS.filter(
              (item) => values[item.id] === true,
            ).length;

            const percentage = Math.round(
              (completedCount / totalChecklistItems) * 100,
            );

            return (
              <article className="monitor-checklist-card" key={plan.id}>
                <div className="monitor-checklist-header">
                  <div>
                    <h3>{getPlanTitle(plan, itineraries)}</h3>
                    <p>
                      {completedCount} of {totalChecklistItems} completed
                    </p>
                  </div>
                  <strong>{percentage}%</strong>
                </div>

                <div className="monitor-progress">
                  <span style={{ width: `${percentage}%` }} />
                </div>

                <div className="monitor-checklist-items">
                  {CHECKLIST_ITEMS.map((item) => (
                    <label key={item.id}>
                      <input
                        type="checkbox"
                        checked={values[item.id] === true}
                        onChange={(event) => updateChecklist(
                          plan.id,
                          item.id,
                          event.target.checked,
                        )}
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </article>
            );
          })
        )}
      </section>

      <section className="monitor-section">
        <div className="monitor-section-heading">
          <div>
            <h2>Emergency information</h2>
            <p>
              Copy a compact emergency summary when you need it.
            </p>
          </div>
        </div>

        {plans.length === 0 ? (
          <p className="monitor-empty">
            No safety plans are available yet.
          </p>
        ) : (
          <div className="monitor-emergency-list">
            {plans.map((plan) => (
              <article key={plan.id}>
                <div>
                  <strong>{getPlanTitle(plan, itineraries)}</strong>
                  <span>
                    {plan.contacts.length} contact(s) ·{" "}
                    {plan.checkIns.length} check-in(s)
                  </span>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void copyEmergencySummary(plan)}
                >
                  Copy emergency summary
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="monitor-footer">
        Last refreshed: {new Date(now).toLocaleTimeString()}
        <span>
          Keep this page open for browser reminders. This monitor does not
          contact emergency services or verify whether a traveller is safe.
        </span>
      </footer>
    </main>
  );
}

// File: web/src/pages/trip-safety-monitor.page.tsx
// End of file
