
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/collection-journeys.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Provides a dedicated workspace for exploring collection journeys.
 *
 * DETAILED EXPLANATION:
 *   - Lists the authenticated member's collections.
 *   - Lets the member select a collection.
 *   - Loads its complete accessible mark history.
 *   - Displays journey statistics and transport breakdowns.
 *   - Displays visits in reverse chronological order.
 *   - Links back to the original collection.
 *
 * PRIVACY:
 *   - Requires an authenticated session.
 *   - Uses existing collection API visibility enforcement.
 *   - Does not render coordinates, exact pins or private trail points.
 */

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router-dom";

import {
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import { describeError } from "../lib/api";

import {
  loadCollectionJourney,
  loadMyJourneyCollections,
  type CollectionJourneySummary,
} from "../lib/collection-journey";

import type { Collection } from "../lib/collections-api";

import type {
  Category,
  TransportMode,
} from "../lib/endpoints";

import { formatDateTime } from "../lib/format";

import type { PageRoute } from "../lib/page-registry";

import "../styles/collection-journeys.css";

export const route: PageRoute = {
  path: "/collection-journeys",
  access: "auth",
  title: "Journey Insights",
  nav: {
    label: "Journeys",
    order: 37,
  },
};

type BreakdownKey = TransportMode | "unspecified";

const TRANSPORT_LABELS: Record<BreakdownKey, string> = {
  walking: "Walking",
  running: "Running",
  cycling: "Cycling",
  motorbike: "Motorbike",
  car: "Car",
  matatu: "Matatu",
  bus: "Bus",
  train: "Train",
  boat: "Boat",
  flight: "Flight",
  other: "Other",
  unspecified: "Not specified",
};

const CATEGORY_LABELS: Record<Category, string> = {
  nature: "Nature",
  adventure: "Adventure",
  food: "Food",
  city: "City",
  culture: "Culture",
  event: "Event",
  general: "General",
};

function formatDistance(distanceM: number): string {
  if (distanceM >= 1000) {
    return `${(distanceM / 1000).toFixed(2)} km`;
  }

  return `${Math.round(distanceM)} m`;
}

function formatDuration(durationS: number): string {
  if (durationS <= 0) {
    return "Not available";
  }

  const hours = Math.floor(durationS / 3600);
  const minutes = Math.floor((durationS % 3600) / 60);

  if (hours > 0) {
    return minutes > 0
      ? `${hours} hr ${minutes} min`
      : `${hours} hr`;
  }

  if (minutes > 0) {
    return `${minutes} min`;
  }

  return `${durationS} sec`;
}

function SummaryCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <article className="journey-summary-card">
      <span className="journey-summary-label">
        {label}
      </span>

      <strong className="journey-summary-value">
        {value}
      </strong>

      {detail ? (
        <span className="journey-summary-detail">
          {detail}
        </span>
      ) : null}
    </article>
  );
}

function Breakdown({
  title,
  items,
  labelFor,
}: {
  title: string;
  items: Array<{
    key: string;
    count: number;
    percentage: number;
  }>;
  labelFor: (key: string) => string;
}) {
  return (
    <section className="journey-panel">
      <h2>{title}</h2>

      {items.length === 0 ? (
        <p className="muted small">
          No information available yet.
        </p>
      ) : (
        <div className="journey-breakdown-list">
          {items.map((item) => (
            <div
              className="journey-breakdown-item"
              key={item.key}
            >
              <div className="journey-breakdown-heading">
                <span>{labelFor(item.key)}</span>

                <strong>
                  {item.count}
                </strong>
              </div>

              <div
                className="journey-progress-track"
                role="progressbar"
                aria-label={`${labelFor(item.key)} visits`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={item.percentage}
              >
                <span
                  className="journey-progress-value"
                  style={{
                    width: `${item.percentage}%`,
                  }}
                />
              </div>

              <span className="muted small">
                {item.percentage}% of visits
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function JourneyTimeline({
  journey,
}: {
  journey: CollectionJourneySummary;
}) {
  if (journey.marks.length === 0) {
    return (
      <EmptyState
        icon="📍"
        title="No visits in this collection yet"
      >
        Add marks to this collection to start building its journey timeline.
      </EmptyState>
    );
  }

  return (
    <section className="journey-panel">
      <div className="journey-section-heading">
        <div>
          <h2>Visit timeline</h2>
          <p className="muted small">
            Your recorded visits, newest first.
          </p>
        </div>

        <span className="badge">
          {journey.marks.length} visits
        </span>
      </div>

      <div className="journey-timeline">
        {journey.marks.map((mark) => (
          <article
            className="journey-visit"
            key={mark.id}
          >
            <span
              className="journey-visit-marker"
              aria-hidden="true"
            >
              📍
            </span>

            <div className="journey-visit-content">
              <div className="journey-visit-heading">
                <h3>{mark.title}</h3>

                <time dateTime={mark.visitedAt}>
                  {formatDateTime(mark.visitedAt)}
                </time>
              </div>

              <p className="journey-visit-place">
                {mark.placeName || "Place not specified"}
              </p>

              {mark.description ? (
                <p className="journey-visit-description">
                  {mark.description}
                </p>
              ) : null}

              <div className="journey-visit-tags">
                <span className="journey-tag">
                  {CATEGORY_LABELS[mark.category]}
                </span>

                <span className="journey-tag">
                  {mark.transportMode
                    ? TRANSPORT_LABELS[mark.transportMode]
                    : "Transport not specified"}
                </span>

                {mark.trail.distanceM !== null &&
                mark.trail.distanceM > 0 ? (
                  <span className="journey-tag">
                    Trail: {formatDistance(mark.trail.distanceM)}
                  </span>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default function CollectionJourneysPage() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [journey, setJourney] =
    useState<CollectionJourneySummary | null>(null);

  const [loadingCollections, setLoadingCollections] = useState(true);
  const [loadingJourney, setLoadingJourney] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadCollections() {
      setLoadingCollections(true);
      setError(null);

      try {
        const result = await loadMyJourneyCollections();

        if (!active) return;

        setCollections(result);
        setSelectedId(result[0]?.id ?? "");
      } catch (err) {
        if (active) {
          setError(describeError(err));
        }
      } finally {
        if (active) {
          setLoadingCollections(false);
        }
      }
    }

    void loadCollections();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setJourney(null);
      return;
    }

    let active = true;

    async function loadJourney() {
      setLoadingJourney(true);
      setError(null);
      setJourney(null);

      try {
        const result = await loadCollectionJourney(selectedId);

        if (active) {
          setJourney(result);
        }
      } catch (err) {
        if (active) {
          setError(describeError(err));
        }
      } finally {
        if (active) {
          setLoadingJourney(false);
        }
      }
    }

    void loadJourney();

    return () => {
      active = false;
    };
  }, [selectedId]);

  const selectedCollection = useMemo(
    () => collections.find(
      (collection) => collection.id === selectedId,
    ) ?? null,
    [collections, selectedId],
  );

  if (loadingCollections) {
    return (
      <Spinner label="Loading your collections..." />
    );
  }

  return (
    <div className="stack collection-journeys-page">
      <PageHeader
        title="Journey Insights"
        subtitle="Explore the places and experiences saved in your collections."
      />

      {error ? (
        <Notice kind="error">
          {error}
        </Notice>
      ) : null}

      {collections.length === 0 ? (
        <EmptyState
          icon="🧭"
          title="No collections to explore"
          action={
            <Link
              to="/collections"
              className="btn btn-primary"
            >
              Open collections
            </Link>
          }
        >
          Create a collection and add your visited places to build a journey.
        </EmptyState>
      ) : (
        <>
          <section className="journey-selector journey-panel">
            <div>
              <label htmlFor="journey-collection">
                Select a collection
              </label>

              <p className="muted small">
                Choose which collection you want to explore.
              </p>
            </div>

            <select
              id="journey-collection"
              value={selectedId}
              onChange={(event) =>
                setSelectedId(event.target.value)
              }
            >
              {collections.map((collection) => (
                <option
                  key={collection.id}
                  value={collection.id}
                >
                  {collection.title}
                </option>
              ))}
            </select>

            {selectedCollection ? (
              <Link
                className="btn btn-secondary"
                to={`/collections/${selectedCollection.id}`}
              >
                Open collection
              </Link>
            ) : null}
          </section>

          {loadingJourney ? (
            <Spinner label="Building your journey..." />
          ) : null}

          {!loadingJourney && journey ? (
            <>
              <section className="journey-summary-grid">
                <SummaryCard
                  label="Total visits"
                  value={String(journey.totalVisits)}
                  detail="Accessible marks in this collection"
                />

                <SummaryCard
                  label="Visit days"
                  value={String(journey.uniqueVisitDays)}
                  detail="Distinct calendar days"
                />

                <SummaryCard
                  label="Recorded trail distance"
                  value={formatDistance(journey.totalTrailDistanceM)}
                  detail="Combined available trail distances"
                />

                <SummaryCard
                  label="Recorded trail time"
                  value={formatDuration(journey.totalTrailDurationS)}
                  detail="Combined available trail durations"
                />
              </section>

              <section className="journey-date-range journey-panel">
                <div>
                  <span className="muted small">
                    First recorded visit
                  </span>

                  <strong>
                    {journey.firstVisitAt
                      ? formatDateTime(journey.firstVisitAt)
                      : "Not available"}
                  </strong>
                </div>

                <div>
                  <span className="muted small">
                    Most recent visit
                  </span>

                  <strong>
                    {journey.latestVisitAt
                      ? formatDateTime(journey.latestVisitAt)
                      : "Not available"}
                  </strong>
                </div>
              </section>

              <div className="journey-breakdowns">
                <Breakdown
                  title="Transport breakdown"
                  items={journey.transportBreakdown}
                  labelFor={(key) =>
                    TRANSPORT_LABELS[key as BreakdownKey] ?? key
                  }
                />

                <Breakdown
                  title="Visit categories"
                  items={journey.categoryBreakdown}
                  labelFor={(key) =>
                    CATEGORY_LABELS[key as Category] ?? key
                  }
                />
              </div>

              <JourneyTimeline journey={journey} />
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

// File: web/src/pages/collection-journeys.page.tsx
// End of file
