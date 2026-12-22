
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-readiness.page.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Pre-departure readiness dashboard for saved travel itineraries.
 *
 * DETAILED EXPLANATION:
 *   - Combines existing travel planner, organizer, packing and budget data.
 *   - Displays readiness scores and outstanding preparation issues.
 *   - Provides links to the relevant management pages.
 *   - Allows refreshing the aggregated readiness assessment.
 *
 * STORAGE:
 *   Does not create or modify travel records.
 */

import { useMemo, useState } from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import {
  buildTravelReadinessOverview,
  readinessSeverityLabel,
  type ReadinessSeverity,
  type TravelTripReadiness,
} from "../lib/travel-readiness";

import type { PageRoute } from "../lib/page-registry";

import "../styles/travel-readiness.css";

export const route: PageRoute = {
  path: "/travel-readiness",
  access: "auth",
  title: "Travel Readiness",
  nav: {
    label: "Travel Readiness",
    order: 56,
  },
};

function formatGeneratedAt(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Unavailable";

  return date.toLocaleString();
}

function scoreClass(score: number): string {
  if (score >= 80) return "is-good";
  if (score >= 50) return "is-medium";
  return "is-low";
}

function severityClass(severity: ReadinessSeverity): string {
  return `travel-readiness-status is-${severity}`;
}

function TripReadinessCard({
  trip,
}: {
  trip: TravelTripReadiness;
}) {
  const [expanded, setExpanded] = useState(!trip.ready);

  return (
    <article className="card travel-readiness-trip">
      <div className="travel-readiness-trip-header">
        <div className="travel-readiness-trip-title">
          <span className="travel-readiness-eyebrow">
            {trip.itinerary.status.toUpperCase()}
          </span>
          <h2>{trip.itinerary.title}</h2>
          <p>
            📍 {trip.itinerary.place}
            {trip.itinerary.startDate
              ? ` · Starts ${new Date(`${trip.itinerary.startDate}T00:00:00`).toLocaleDateString()}`
              : " · No start date"}
          </p>
        </div>

        <div className={`travel-readiness-score ${scoreClass(trip.score)}`}>
          <strong>{trip.score}%</strong>
          <span>Readiness</span>
        </div>
      </div>

      <div className="travel-readiness-progress">
        <span style={{ width: `${trip.score}%` }} />
      </div>

      <div className="travel-readiness-metrics">
        <div>
          <strong>{trip.confirmedBookings}/{trip.bookingCount}</strong>
          <span>Confirmed bookings</span>
        </div>
        <div>
          <strong>{trip.validDocuments}/{trip.documentCount}</strong>
          <span>Valid documents</span>
        </div>
        <div>
          <strong>{trip.packedItems}/{trip.packingItems}</strong>
          <span>Packed items</span>
        </div>
        <div>
          <strong>{trip.essentialMissing}</strong>
          <span>Missing essentials</span>
        </div>
      </div>

      <div className="travel-readiness-checks">
        <div className="travel-readiness-check-heading">
          <div>
            <h3>Preparation checks</h3>
            <p>
              {trip.ready
                ? "All configured preparation checks are complete."
                : `${trip.issueCount} configured check(s) need attention.`}
            </p>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setExpanded((current) => !current)}
            aria-expanded={expanded}
          >
            {expanded ? "Hide details" : "View details"}
          </button>
        </div>

        {expanded ? (
          <div className="travel-readiness-check-list">
            {trip.checks.map((check) => (
              <div className="travel-readiness-check" key={check.id}>
                <span
                  className={severityClass(check.severity)}
                  aria-label={readinessSeverityLabel(check.severity)}
                >
                  {check.severity === "success"
                    ? "✓"
                    : check.severity === "danger"
                      ? "!"
                      : check.severity === "warning"
                        ? "!"
                        : "—"}
                </span>

                <div>
                  <strong>{check.label}</strong>
                  <p>{check.detail}</p>
                </div>

                <span className="travel-readiness-check-label">
                  {readinessSeverityLabel(check.severity)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {trip.budgets.length > 0 ? (
        <div className="travel-readiness-budget-list">
          <h3>Budget position</h3>

          {trip.budgets.map((budget) => (
            <div className="travel-readiness-budget" key={budget.id}>
              <div>
                <strong>{budget.name}</strong>
                <span>
                  {budget.currency} {budget.spent.toLocaleString()} spent of{" "}
                  {budget.currency} {budget.limit.toLocaleString()}
                </span>
              </div>

              <span className={budget.remaining < 0 ? "is-over-budget" : ""}>
                {budget.remaining < 0 ? "Over budget" : `${budget.currency} ${budget.remaining.toLocaleString()} left`}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="travel-readiness-actions">
        <a className="btn btn-secondary btn-sm" href="/travel-planner">
          Open itinerary
        </a>
        <a className="btn btn-secondary btn-sm" href="/travel-organizer">
          Manage bookings & documents
        </a>
        <a className="btn btn-secondary btn-sm" href="/travel-packing">
          Open packing lists
        </a>
        <a className="btn btn-secondary btn-sm" href="/travel-budget">
          Manage budget
        </a>
      </div>
    </article>
  );
}

export default function TravelReadinessPage() {
  const [refreshKey, setRefreshKey] = useState(0);

  const overview = useMemo(
    () => buildTravelReadinessOverview(),
    [refreshKey],
  );

  return (
    <div className="stack travel-readiness-page">
      <PageHeader
        title="Travel Readiness"
        subtitle="Check what is prepared and what still needs attention before departure."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setRefreshKey((current) => current + 1)}
          >
            Refresh assessment
          </button>
        }
      />

      <Notice kind="info">
        Readiness is calculated from records already saved in your travel
        planner, organizer, packing lists and budgets. It does not verify
        bookings with providers or confirm official entry requirements.
      </Notice>

      <section className="travel-readiness-overview">
        <article>
          <span>Saved trips</span>
          <strong>{overview.totalTrips}</strong>
        </article>
        <article>
          <span>Ready trips</span>
          <strong>{overview.readyTrips}</strong>
        </article>
        <article>
          <span>Trips needing attention</span>
          <strong>{overview.tripsNeedingAttention}</strong>
        </article>
        <article>
          <span>Expired documents</span>
          <strong>{overview.expiredDocuments}</strong>
        </article>
        <article>
          <span>Pending bookings</span>
          <strong>{overview.pendingBookings}</strong>
        </article>
        <article>
          <span>Missing essentials</span>
          <strong>{overview.missingEssentials}</strong>
        </article>
      </section>

      <div className="travel-readiness-generated">
        Assessment refreshed: {formatGeneratedAt(overview.generatedAt)}
      </div>

      {overview.trips.length === 0 ? (
        <EmptyState
          icon="🧭"
          title="No saved itineraries yet"
          action={
            <a className="btn btn-primary" href="/travel-planner">
              Create an itinerary
            </a>
          }
        >
          Create a saved itinerary first. Its bookings, documents, packing
          lists and budget can then be assessed here.
        </EmptyState>
      ) : (
        <section className="travel-readiness-trip-list">
          <div className="travel-readiness-section-heading">
            <div>
              <h2>Trip assessments</h2>
              <p>
                Trips needing attention appear before trips that are ready.
              </p>
            </div>
            <span>{overview.trips.length} trip(s)</span>
          </div>

          {overview.trips.map((trip) => (
            <TripReadinessCard key={trip.itinerary.id} trip={trip} />
          ))}
        </section>
      )}
    </div>
  );
}

// File: web/src/pages/travel-readiness.page.tsx
// End of file
