/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/trip-emergency-card.page.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Generate a printable emergency reference card from a saved trip safety plan.
 *
 * DETAILED EXPLANATION:
 *   - Selects a saved trip safety plan.
 *   - Displays emergency numbers, accommodation and meeting point.
 *   - Displays emergency contacts and check-in schedules.
 *   - Provides print and Save as PDF through the browser.
 *   - Automatically uses the itinerary title and destination.
 *
 * STORAGE:
 *   Reads existing browser-local trip safety and itinerary records.
 *   Does not upload or share emergency information.
 */

import { useMemo, useState } from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import { readTravelItineraries } from "../lib/travel-planner";
import {
  readTripSafetyStore,
  type TripSafetyPlan,
} from "../lib/trip-safety";

import type { PageRoute } from "../lib/page-registry";

import "../styles/trip-emergency-card.css";

export const route: PageRoute = {
  path: "/trip-emergency-card",
  access: "auth",
  title: "Emergency Card",
  nav: {
    label: "Emergency Card",
    order: 59,
  },
};

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function EmergencyField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  if (!value.trim()) return null;

  return (
    <div className="trip-emergency-field">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function EmergencyCard({
  plan,
  tripTitle,
  destination,
}: {
  plan: TripSafetyPlan;
  tripTitle: string;
  destination: string;
}) {
  const sortedCheckIns = [...plan.checkIns].sort(
    (a, b) => a.scheduledAt.localeCompare(b.scheduledAt),
  );

  return (
    <article className="trip-emergency-print-area">
      <header className="trip-emergency-card-header">
        <div>
          <span className="trip-emergency-brand">
            E MARKS THE SPOT · TRAVEL SAFETY
          </span>
          <h2>My Trip Emergency Card</h2>
          <p>Keep this information accessible during your trip.</p>
        </div>

        <div className="trip-emergency-alert-symbol" aria-hidden="true">
          !
        </div>
      </header>

      <section className="trip-emergency-trip">
        <span>TRIP DETAILS</span>
        <h3>{tripTitle}</h3>
        <p>{destination}</p>
      </section>

      <section className="trip-emergency-section">
        <h3>Emergency information</h3>

        <div className="trip-emergency-fields">
          <EmergencyField
            label="Local emergency numbers"
            value={plan.localEmergencyNumbers}
          />

          <EmergencyField
            label="Emergency meeting point"
            value={plan.emergencyMeetingPoint}
          />

          <EmergencyField
            label="Accommodation address"
            value={plan.accommodationAddress}
          />
        </div>

        {!plan.localEmergencyNumbers &&
        !plan.emergencyMeetingPoint &&
        !plan.accommodationAddress ? (
          <p className="trip-emergency-empty">
            No emergency location information has been recorded yet.
          </p>
        ) : null}
      </section>

      <section className="trip-emergency-section">
        <h3>Emergency contacts</h3>

        {plan.contacts.length === 0 ? (
          <p className="trip-emergency-empty">
            No emergency contacts have been added.
          </p>
        ) : (
          <div className="trip-emergency-contact-list">
            {plan.contacts.map((contact) => (
              <article
                className="trip-emergency-contact"
                key={contact.id}
              >
                <div>
                  <strong>{contact.name}</strong>
                  <span>
                    {contact.relationship || "Emergency contact"}
                  </span>
                </div>

                <div className="trip-emergency-contact-details">
                  {contact.phone ? (
                    <a href={`tel:${contact.phone}`}>
                      {contact.phone}
                    </a>
                  ) : null}

                  {contact.email ? (
                    <a href={`mailto:${contact.email}`}>
                      {contact.email}
                    </a>
                  ) : null}

                  {contact.notes ? (
                    <span>{contact.notes}</span>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {plan.medicalNotes.trim() ? (
        <section className="trip-emergency-section">
          <h3>Medical and accessibility notes</h3>
          <p className="trip-emergency-notes">
            {plan.medicalNotes}
          </p>
        </section>
      ) : null}

      {plan.safetyNotes.trim() ? (
        <section className="trip-emergency-section">
          <h3>Additional safety instructions</h3>
          <p className="trip-emergency-notes">
            {plan.safetyNotes}
          </p>
        </section>
      ) : null}

      <section className="trip-emergency-section">
        <h3>Check-in schedule</h3>

        {sortedCheckIns.length === 0 ? (
          <p className="trip-emergency-empty">
            No check-ins have been scheduled.
          </p>
        ) : (
          <div className="trip-emergency-checkins">
            {sortedCheckIns.map((checkIn) => {
              const contact = plan.contacts.find(
                (item) => item.id === checkIn.contactId,
              );

              return (
                <div
                  className="trip-emergency-checkin"
                  key={checkIn.id}
                >
                  <div>
                    <strong>{checkIn.title}</strong>
                    <span>{formatDate(checkIn.scheduledAt)}</span>
                    <span>
                      Method: {checkIn.method.replace("-", " ")}
                    </span>
                    {contact ? (
                      <span>Contact: {contact.name}</span>
                    ) : null}
                  </div>

                  <span
                    className={
                      checkIn.completed
                        ? "trip-emergency-status is-complete"
                        : "trip-emergency-status"
                    }
                  >
                    {checkIn.completed ? "Completed" : "Pending"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <footer className="trip-emergency-footer">
        <strong>Important</strong>
        <p>
          Keep a copy available offline. Verify local emergency numbers
          with official sources before travelling. This card is a personal
          reference and does not contact emergency services.
        </p>
        <span>
          Generated from your saved trip safety plan · {new Date().toLocaleDateString()}
        </span>
      </footer>
    </article>
  );
}

export default function TripEmergencyCardPage() {
  const [plans] = useState(() => readTripSafetyStore().plans);
  const [itineraries] = useState(() => readTravelItineraries());
  const [selectedId, setSelectedId] = useState(
    () => readTripSafetyStore().plans[0]?.id ?? "",
  );

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === selectedId) ?? null,
    [plans, selectedId],
  );

  const selectedItinerary = selectedPlan
    ? itineraries.find(
        (item) => item.id === selectedPlan.itineraryId,
      )
    : null;

  function printCard() {
    window.print();
  }

  return (
    <div className="page trip-emergency-page">
      <PageHeader
        title="Trip Emergency Card"
        subtitle="A printable emergency reference for your saved trips."
        actions={
          selectedPlan ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={printCard}
            >
              Print / Save as PDF
            </button>
          ) : undefined
        }
      />

      <Notice kind="info">
        Your emergency card uses information saved in this browser.
        It is not automatically sent to your contacts or emergency services.
      </Notice>

      {plans.length === 0 ? (
        <EmptyState
          icon="🛡️"
          title="No trip safety plans yet"
        >
          Create a trip safety plan before generating an emergency card.
          <p>
            <a href="/trip-safety">Open Trip Safety</a>
          </p>
        </EmptyState>
      ) : (
        <>
          <section className="card trip-emergency-selector no-print">
            <label className="field">
              <span>Select a trip</span>
              <select
                value={selectedId}
                onChange={(event) => setSelectedId(event.target.value)}
              >
                {plans.map((plan) => {
                  const itinerary = itineraries.find(
                    (item) => item.id === plan.itineraryId,
                  );

                  return (
                    <option key={plan.id} value={plan.id}>
                      {itinerary
                        ? `${itinerary.title} — ${itinerary.place}`
                        : `Trip safety plan ${plan.id.slice(0, 8)}`}
                    </option>
                  );
                })}
              </select>
            </label>

            <p>
              Select a trip, review the information, then print the card
              or choose Save as PDF in your browser's print dialog.
            </p>
          </section>

          {selectedPlan ? (
            <EmergencyCard
              plan={selectedPlan}
              tripTitle={selectedItinerary?.title ?? "Saved trip"}
              destination={selectedItinerary?.place ?? "Destination not available"}
            />
          ) : (
            <EmptyState
              icon="📄"
              title="Select a safety plan"
            >
              Choose a trip safety plan to display its emergency card.
            </EmptyState>
          )}
        </>
      )}
    </div>
  );
}

// File: web/src/pages/trip-emergency-card.page.tsx
// End of file