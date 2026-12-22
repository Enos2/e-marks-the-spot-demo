
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/trip-safety.page.tsx
 * STATUS: UPDATED FILE
 *
 * PURPOSE:
 *   Trip safety dashboard with local backup and account synchronization.
 *
 * DETAILED EXPLANATION:
 *   - Creates one safety plan for each saved itinerary.
 *   - Manages emergency information, contacts and scheduled check-ins.
 *   - Migrates existing browser plans into the signed-in account.
 *   - Synchronizes changes with the authenticated Trip Safety API.
 *   - Retains a browser copy and supports JSON backup export.
 *   - Prevents deletion from appearing successful when cloud deletion fails.
 *
 * SECURITY:
 *   - The server enforces account ownership.
 *   - Browser storage is a local convenience copy, not the cloud authority.
 *   - No automatic location sharing, emergency calling or messaging occurs.
 */

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import { readTravelItineraries } from "../lib/travel-planner";

import {
  addTripCheckIn,
  addTripSafetyContact,
  createTripSafetyPlan,
  deleteTripCheckIn,
  deleteTripSafetyContact,
  deleteTripSafetyPlan,
  exportTripSafetyJson,
  getTripSafetyCompletion,
  readTripSafetyStore,
  toggleTripCheckIn,
  updateTripSafetyPlan,
  writeTripSafetyStore,
  type TripSafetyPlan,
  type TripSafetyStore,
} from "../lib/trip-safety";

import {
  migrateLocalTripSafetyPlans,
  synchronizeTripSafetyPlans,
  tripSafetyApi,
} from "../lib/trip-safety-api";

import type { PageRoute } from "../lib/page-registry";

import "../styles/trip-safety.css";

export const route: PageRoute = {
  path: "/trip-safety",
  access: "auth",
  title: "Trip Safety",
  nav: {
    label: "Trip Safety",
    order: 57,
  },
};

type CheckInMethod = "call" | "message" | "app" | "in-person";

function downloadBackup(content: string) {
  const blob = new Blob(
    [content],
    { type: "application/json;charset=utf-8" },
  );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10);

  anchor.href = url;
  anchor.download = `e-marks-trip-safety-${date}.json`;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function TripSafetyPlanCard({
  plan,
  itineraryTitle,
  onDelete,
  onUpdate,
  onAddContact,
  onDeleteContact,
  onAddCheckIn,
  onToggleCheckIn,
  onDeleteCheckIn,
}: {
  plan: TripSafetyPlan;
  itineraryTitle: string;
  onDelete: (id: string) => void;
  onUpdate: (
    id: string,
    changes: Parameters<typeof updateTripSafetyPlan>[2],
  ) => void;
  onAddContact: (
    id: string,
    input: {
      name: string;
      relationship: string;
      phone: string;
      email: string;
      notes: string;
    },
  ) => void;
  onDeleteContact: (planId: string, contactId: string) => void;
  onAddCheckIn: (
    id: string,
    input: {
      title: string;
      scheduledAt: string;
      method: CheckInMethod;
      contactId: string | null;
      notes: string;
    },
  ) => void;
  onToggleCheckIn: (planId: string, checkInId: string) => void;
  onDeleteCheckIn: (planId: string, checkInId: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [contactName, setContactName] = useState("");
  const [contactRelationship, setContactRelationship] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactNotes, setContactNotes] = useState("");

  const [checkInTitle, setCheckInTitle] = useState("");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkInMethod, setCheckInMethod] =
    useState<CheckInMethod>("message");
  const [checkInContact, setCheckInContact] = useState("");
  const [checkInNotes, setCheckInNotes] = useState("");

  const completion = getTripSafetyCompletion(plan);

  function submitContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contactName.trim()) return;

    onAddContact(plan.id, {
      name: contactName.trim(),
      relationship: contactRelationship.trim(),
      phone: contactPhone.trim(),
      email: contactEmail.trim(),
      notes: contactNotes.trim(),
    });

    setContactName("");
    setContactRelationship("");
    setContactPhone("");
    setContactEmail("");
    setContactNotes("");
  }

  function submitCheckIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checkInTitle.trim() || !checkInDate) return;

    const scheduledAt = new Date(checkInDate);

    if (Number.isNaN(scheduledAt.getTime())) return;

    onAddCheckIn(plan.id, {
      title: checkInTitle.trim(),
      scheduledAt: scheduledAt.toISOString(),
      method: checkInMethod,
      contactId: checkInContact || null,
      notes: checkInNotes.trim(),
    });

    setCheckInTitle("");
    setCheckInDate("");
    setCheckInContact("");
    setCheckInNotes("");
  }

  return (
    <article className="card trip-safety-plan">
      <header className="trip-safety-plan-header">
        <div>
          <span className="trip-safety-eyebrow">TRIP SAFETY PLAN</span>
          <h2>{itineraryTitle || plan.itineraryId}</h2>
          <p>
            {plan.contacts.length} emergency contact(s) ·{" "}
            {plan.checkIns.length} check-in(s)
          </p>
        </div>

        <div className="trip-safety-score">
          <strong>{completion.score}%</strong>
          <span>Prepared</span>
        </div>
      </header>

      <div className="trip-safety-progress">
        <span style={{ width: `${completion.score}%` }} />
      </div>

      <div className="trip-safety-plan-actions">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
        >
          {expanded ? "Collapse plan" : "Expand plan"}
        </button>

        <button
          type="button"
          className="btn btn-danger btn-sm"
          onClick={() => onDelete(plan.id)}
        >
          Delete plan
        </button>
      </div>

      {expanded ? (
        <>
          <section className="trip-safety-section">
            <div>
              <h3>Emergency information</h3>
              <p>Record information you may need during the trip.</p>
            </div>

            <div className="trip-safety-fields">
              <label className="field">
                <span>Emergency meeting point</span>
                <input
                  value={plan.emergencyMeetingPoint}
                  maxLength={300}
                  onChange={(event) => onUpdate(plan.id, {
                    emergencyMeetingPoint: event.target.value,
                  })}
                  placeholder="Agreed meeting point"
                />
              </label>

              <label className="field">
                <span>Accommodation address</span>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={plan.accommodationAddress}
                  onChange={(event) => onUpdate(plan.id, {
                    accommodationAddress: event.target.value,
                  })}
                  placeholder="Hotel or accommodation address"
                />
              </label>

              <label className="field">
                <span>Local emergency numbers</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={plan.localEmergencyNumbers}
                  onChange={(event) => onUpdate(plan.id, {
                    localEmergencyNumbers: event.target.value,
                  })}
                  placeholder="Enter verified local emergency numbers"
                />
              </label>

              <label className="field">
                <span>Medical or accessibility notes</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={plan.medicalNotes}
                  onChange={(event) => onUpdate(plan.id, {
                    medicalNotes: event.target.value,
                  })}
                  placeholder="Optional information relevant to assistance"
                />
              </label>

              <label className="field">
                <span>Other safety notes</span>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={plan.safetyNotes}
                  onChange={(event) => onUpdate(plan.id, {
                    safetyNotes: event.target.value,
                  })}
                  placeholder="Transport arrangements, local guidance, backup plans..."
                />
              </label>
            </div>
          </section>

          <section className="trip-safety-section">
            <div>
              <h3>Emergency contacts</h3>
              <p>
                People who should know about your trip or be contacted if needed.
              </p>
            </div>

            {plan.contacts.length === 0 ? (
              <p className="trip-safety-empty">
                No emergency contacts have been added.
              </p>
            ) : (
              <div className="trip-safety-contact-list">
                {plan.contacts.map((contact) => (
                  <article className="trip-safety-contact" key={contact.id}>
                    <div>
                      <strong>{contact.name}</strong>
                      <span>
                        {contact.relationship || "Emergency contact"}
                      </span>
                      {contact.phone ? <span>{contact.phone}</span> : null}
                      {contact.email ? <span>{contact.email}</span> : null}
                      {contact.notes ? <p>{contact.notes}</p> : null}
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onDeleteContact(plan.id, contact.id)}
                    >
                      Remove
                    </button>
                  </article>
                ))}
              </div>
            )}

            <form className="trip-safety-form" onSubmit={submitContact}>
              <h4>Add emergency contact</h4>

              <div className="trip-safety-fields">
                <label className="field">
                  <span>Name</span>
                  <input
                    value={contactName}
                    maxLength={120}
                    onChange={(event) => setContactName(event.target.value)}
                    required
                  />
                </label>

                <label className="field">
                  <span>Relationship</span>
                  <input
                    value={contactRelationship}
                    maxLength={80}
                    onChange={(event) => setContactRelationship(event.target.value)}
                    placeholder="Friend, family, colleague..."
                  />
                </label>

                <label className="field">
                  <span>Phone</span>
                  <input
                    type="tel"
                    value={contactPhone}
                    maxLength={50}
                    onChange={(event) => setContactPhone(event.target.value)}
                  />
                </label>

                <label className="field">
                  <span>Email</span>
                  <input
                    type="email"
                    value={contactEmail}
                    maxLength={160}
                    onChange={(event) => setContactEmail(event.target.value)}
                  />
                </label>

                <label className="field">
                  <span>Notes</span>
                  <input
                    value={contactNotes}
                    maxLength={500}
                    onChange={(event) => setContactNotes(event.target.value)}
                    placeholder="Optional contact instructions"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={!contactName.trim() || plan.contacts.length >= 30}
              >
                Add contact
              </button>
            </form>
          </section>

          <section className="trip-safety-section">
            <div>
              <h3>Check-in schedule</h3>
              <p>Record when and how you intend to check in with someone.</p>
            </div>

            {plan.checkIns.length === 0 ? (
              <p className="trip-safety-empty">
                No check-ins have been scheduled.
              </p>
            ) : (
              <div className="trip-safety-checkin-list">
                {plan.checkIns.map((checkIn) => {
                  const linkedContact = plan.contacts.find(
                    (contact) => contact.id === checkIn.contactId,
                  );

                  return (
                    <article
                      className={`trip-safety-checkin ${checkIn.completed ? "is-complete" : ""}`}
                      key={checkIn.id}
                    >
                      <label className="trip-safety-checkin-main">
                        <input
                          type="checkbox"
                          checked={checkIn.completed}
                          onChange={() => onToggleCheckIn(plan.id, checkIn.id)}
                        />
                        <span>
                          <strong>{checkIn.title}</strong>
                          <span>{formatDate(checkIn.scheduledAt)}</span>
                          <span>
                            Method: {checkIn.method.replace("-", " ")}
                          </span>
                          {linkedContact ? (
                            <span>Contact: {linkedContact.name}</span>
                          ) : null}
                          {checkIn.notes ? <span>{checkIn.notes}</span> : null}
                        </span>
                      </label>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onDeleteCheckIn(plan.id, checkIn.id)}
                      >
                        Remove
                      </button>
                    </article>
                  );
                })}
              </div>
            )}

            <form className="trip-safety-form" onSubmit={submitCheckIn}>
              <h4>Schedule a check-in</h4>

              <div className="trip-safety-fields">
                <label className="field">
                  <span>Check-in title</span>
                  <input
                    value={checkInTitle}
                    maxLength={120}
                    onChange={(event) => setCheckInTitle(event.target.value)}
                    placeholder="Arrived at accommodation"
                    required
                  />
                </label>

                <label className="field">
                  <span>Date and time</span>
                  <input
                    type="datetime-local"
                    value={checkInDate}
                    onChange={(event) => setCheckInDate(event.target.value)}
                    required
                  />
                </label>

                <label className="field">
                  <span>Check-in method</span>
                  <select
                    value={checkInMethod}
                    onChange={(event) => setCheckInMethod(
                      event.target.value as CheckInMethod,
                    )}
                  >
                    <option value="message">Message</option>
                    <option value="call">Phone call</option>
                    <option value="app">App</option>
                    <option value="in-person">In person</option>
                  </select>
                </label>

                <label className="field">
                  <span>Contact</span>
                  <select
                    value={checkInContact}
                    onChange={(event) => setCheckInContact(event.target.value)}
                  >
                    <option value="">No linked contact</option>
                    {plan.contacts.map((contact) => (
                      <option key={contact.id} value={contact.id}>
                        {contact.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Notes</span>
                  <input
                    value={checkInNotes}
                    maxLength={500}
                    onChange={(event) => setCheckInNotes(event.target.value)}
                  />
                </label>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  !checkInTitle.trim() ||
                  !checkInDate ||
                  plan.checkIns.length >= 200
                }
              >
                Add check-in
              </button>
            </form>
          </section>
        </>
      ) : null}
    </article>
  );
}

export default function TripSafetyPage() {
  const itineraries = useMemo(() => readTravelItineraries(), []);

  const [store, setStore] = useState<TripSafetyStore>(
    () => readTripSafetyStore(),
  );

  const [storageAvailable, setStorageAvailable] = useState(true);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudAvailable, setCloudAvailable] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncLabel, setSyncLabel] = useState("Connecting to your account...");
  const [notice, setNotice] = useState<string | null>(null);

  /*
   * Load the account copy first, then migrate browser-only plans.
   * Local data remains available if the API cannot be reached.
   */
  useEffect(() => {
    let active = true;

    async function initializeCloudSync() {
      const localStore = readTripSafetyStore();

      try {
        const plans = await migrateLocalTripSafetyPlans(localStore);

        if (!active) return;

        const nextStore: TripSafetyStore = {
          version: 1,
          plans,
        };

        writeTripSafetyStore(nextStore);
        setStore(nextStore);
        setCloudAvailable(true);
        setSyncLabel("Account sync connected");
      } catch {
        if (!active) return;

        setCloudAvailable(false);
        setSyncLabel("Local backup mode — account sync unavailable");
        setNotice(
          "Your browser copy is available, but the server could not be reached. Changes will remain local until account sync is restored.",
        );
      } finally {
        if (active) setCloudReady(true);
      }
    }

    void initializeCloudSync();

    return () => {
      active = false;
    };
  }, []);

  /*
   * Always retain the local browser copy.
   */
  useEffect(() => {
    setStorageAvailable(writeTripSafetyStore(store));
  }, [store]);

  /*
   * Debounce account writes while the user is editing fields.
   */
  useEffect(() => {
    if (!cloudReady || !cloudAvailable) return;

    const timeout = window.setTimeout(async () => {
      setSyncing(true);

      try {
        const plans = await synchronizeTripSafetyPlans(store.plans);

        setStore((current) => {
          const localById = new Map(
            current.plans.map((plan) => [plan.id, plan]),
          );

          const reconciled = plans.map((remotePlan) => {
            const localPlan = localById.get(remotePlan.id);

            if (
              localPlan &&
              Date.parse(localPlan.updatedAt) >
                Date.parse(remotePlan.updatedAt)
            ) {
              return localPlan;
            }

            return remotePlan;
          });

          return {
            ...current,
            plans: reconciled,
          };
        });

        setSyncLabel("All changes synchronized");
      } catch {
        setSyncLabel("Sync paused — local copy retained");
        setNotice(
          "The latest changes could not be synchronized. Your browser copy has been retained; try again when the connection is restored.",
        );
      } finally {
        setSyncing(false);
      }
    }, 900);

    return () => window.clearTimeout(timeout);
  }, [store.plans, cloudReady, cloudAvailable]);

  const plansByTrip = useMemo(
    () => new Map(store.plans.map((plan) => [plan.itineraryId, plan])),
    [store.plans],
  );

  const tripsWithoutPlans = itineraries.filter(
    (itinerary) => !plansByTrip.has(itinerary.id),
  );

  function createPlan(itineraryId: string) {
    const itinerary = itineraries.find(
      (item) => item.id === itineraryId,
    );

    if (!itinerary) return;

    if (store.plans.length >= 100) {
      setNotice("You have reached the 100 safety plan limit.");
      return;
    }

    setStore((current) => ({
      ...current,
      plans: [
        createTripSafetyPlan(itinerary),
        ...current.plans,
      ],
    }));

    setNotice(`Safety plan created for ${itinerary.title}.`);
  }

  function handleUpdate(
    id: string,
    changes: Parameters<typeof updateTripSafetyPlan>[2],
  ) {
    setStore((current) => ({
      ...current,
      plans: updateTripSafetyPlan(current.plans, id, changes),
    }));
  }

  function handleAddContact(
    id: string,
    input: {
      name: string;
      relationship: string;
      phone: string;
      email: string;
      notes: string;
    },
  ) {
    setStore((current) => ({
      ...current,
      plans: addTripSafetyContact(current.plans, id, input),
    }));
  }

  function handleAddCheckIn(
    id: string,
    input: {
      title: string;
      scheduledAt: string;
      method: CheckInMethod;
      contactId: string | null;
      notes: string;
    },
  ) {
    setStore((current) => ({
      ...current,
      plans: addTripCheckIn(current.plans, id, input),
    }));
  }

  async function handleDeletePlan(id: string) {
    if (!window.confirm("Delete this entire trip safety plan?")) return;

    if (!cloudAvailable) {
      setNotice(
        "Deletion is unavailable while account sync is disconnected. Reconnect before deleting this plan so the account copy is also removed.",
      );
      return;
    }

    try {
      await tripSafetyApi.remove(id);

      setStore((current) => ({
        ...current,
        plans: deleteTripSafetyPlan(current.plans, id),
      }));

      setNotice("Trip safety plan deleted from your account.");
    } catch {
      setNotice(
        "The plan could not be deleted from your account. It has been kept locally.",
      );
    }
  }

  function handleExport() {
    try {
      downloadBackup(exportTripSafetyJson(store.plans));
      setNotice("Trip safety backup downloaded.");
    } catch {
      setNotice("Could not export the trip safety backup.");
    }
  }

  function handleRetrySync() {
    setCloudReady(false);
    setCloudAvailable(false);
    setSyncLabel("Reconnecting to your account...");
    setNotice(null);

    void (async () => {
      try {
        const plans = await migrateLocalTripSafetyPlans(
          readTripSafetyStore(),
        );

        const nextStore: TripSafetyStore = {
          version: 1,
          plans,
        };

        writeTripSafetyStore(nextStore);
        setStore(nextStore);
        setCloudAvailable(true);
        setSyncLabel("Account sync connected");
      } catch {
        setSyncLabel("Local backup mode — account sync unavailable");
        setNotice("Could not reconnect. Your browser copy remains available.");
      } finally {
        setCloudReady(true);
      }
    })();
  }

  return (
    <div className="stack trip-safety-page">
      <PageHeader
        title="Trip Safety & Emergency Planning"
        subtitle="Prepare emergency contacts, check-ins and important safety information before travelling."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExport}
            disabled={store.plans.length === 0}
          >
            Export backup
          </button>
        }
      />

      <Notice kind="info">
        This is a personal planning tool, not an emergency response service.
        It does not automatically call contacts, send check-in reminders,
        transmit your location or contact emergency services. Verify local
        emergency numbers before travelling.
      </Notice>

      <section className="trip-safety-privacy">
        <strong>Keep your safety plan private</strong>
        <p>
          When account sync is connected, plans are stored against your
          signed-in account and remain available across supported devices.
          A browser copy is also retained. They are not shared with your
          contacts. Avoid recording passwords, payment details or unnecessary
          sensitive information.
        </p>
      </section>

      <section className="trip-safety-sync-status">
        <div>
          <strong>{syncLabel}</strong>
          <span>
            {syncing
              ? "Saving your latest changes..."
              : cloudAvailable
                ? "Your account and browser copies are available."
                : "Your browser copy remains available."}
          </span>
        </div>

        {!cloudAvailable ? (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRetrySync}
            disabled={!cloudReady}
          >
            Retry connection
          </button>
        ) : null}
      </section>

      {notice ? <Notice kind="ok">{notice}</Notice> : null}

      {!storageAvailable ? (
        <Notice kind="warn">
          Browser storage is unavailable or full. Export your data and avoid
          relying on unsaved local changes.
        </Notice>
      ) : null}

      {!cloudReady ? (
        <Notice kind="info">
          Checking your account and migrating any existing browser plans...
        </Notice>
      ) : null}

      <section className="trip-safety-summary">
        <article>
          <span>Saved itineraries</span>
          <strong>{itineraries.length}</strong>
        </article>
        <article>
          <span>Safety plans</span>
          <strong>{store.plans.length}</strong>
        </article>
        <article>
          <span>Emergency contacts</span>
          <strong>
            {store.plans.reduce(
              (sum, plan) => sum + plan.contacts.length,
              0,
            )}
          </strong>
        </article>
        <article>
          <span>Scheduled check-ins</span>
          <strong>
            {store.plans.reduce(
              (sum, plan) => sum + plan.checkIns.length,
              0,
            )}
          </strong>
        </article>
      </section>

      <section className="trip-safety-create">
        <div>
          <h2>Create a trip safety plan</h2>
          <p>Choose one of your saved itineraries to get started.</p>
        </div>

        {itineraries.length === 0 ? (
          <EmptyState icon="🧭" title="No saved itineraries">
            Create a trip in Travel Planner before adding its safety plan.
            <a className="btn btn-primary" href="/travel-planner">
              Open Travel Planner
            </a>
          </EmptyState>
        ) : tripsWithoutPlans.length === 0 ? (
          <p className="trip-safety-empty">
            Every saved itinerary already has a safety plan.
          </p>
        ) : (
          <div className="trip-safety-trip-picker">
            {tripsWithoutPlans.map((itinerary) => (
              <article key={itinerary.id}>
                <div>
                  <strong>{itinerary.title}</strong>
                  <span>{itinerary.place}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => createPlan(itinerary.id)}
                >
                  Create plan
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="trip-safety-plans">
        <div className="trip-safety-section-heading">
          <div>
            <h2>Your trip safety plans</h2>
            <p>Review and update your preparations at any time.</p>
          </div>
          <span>{store.plans.length} plan(s)</span>
        </div>

        {store.plans.length === 0 ? (
          <EmptyState icon="🛡️" title="No safety plans yet">
            Create a plan for a saved itinerary to begin preparing.
          </EmptyState>
        ) : (
          store.plans.map((plan) => {
            const itinerary = itineraries.find(
              (item) => item.id === plan.itineraryId,
            );

            return (
              <TripSafetyPlanCard
                key={plan.id}
                plan={plan}
                itineraryTitle={itinerary?.title ?? plan.itineraryId}
                onDelete={handleDeletePlan}
                onUpdate={handleUpdate}
                onAddContact={handleAddContact}
                onDeleteContact={(planId, contactId) => {
                  setStore((current) => ({
                    ...current,
                    plans: deleteTripSafetyContact(
                      current.plans,
                      planId,
                      contactId,
                    ),
                  }));
                }}
                onAddCheckIn={handleAddCheckIn}
                onToggleCheckIn={(planId, checkInId) => {
                  setStore((current) => ({
                    ...current,
                    plans: toggleTripCheckIn(
                      current.plans,
                      planId,
                      checkInId,
                    ),
                  }));
                }}
                onDeleteCheckIn={(planId, checkInId) => {
                  setStore((current) => ({
                    ...current,
                    plans: deleteTripCheckIn(
                      current.plans,
                      planId,
                      checkInId,
                    ),
                  }));
                }}
              />
            );
          })
        )}
      </section>
    </div>
  );
}

// File: web/src/pages/trip-safety.page.tsx
// End of file
