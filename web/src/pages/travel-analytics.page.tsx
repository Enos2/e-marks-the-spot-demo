/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-analytics.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Personal Travel Analytics dashboard at /travel-analytics.
 *
 * DETAILED EXPLANATION:
 *   - Loads the signed-in member's mark statistics.
 *   - Displays total memories and recorded trail distance.
 *   - Displays first and most recent visit dates.
 *   - Displays monthly activity, categories and privacy distribution.
 *   - Displays popular tags and the busiest month.
 *   - Links to the Travel Calendar, Timeline and Export Center.
 *
 * PRIVACY:
 *   Uses marksApi.statsMe(), which is authenticated and scoped to the
 *   signed-in member by the server.
 *   No public statistics or other members' data are requested.
 */

import { Link } from "react-router-dom";

import {
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import TravelAnalyticsPanel from "../components/TravelAnalyticsPanel";

import { marksApi } from "../lib/endpoints";

import {
  formatDate,
} from "../lib/format";

import {
  buildTravelAnalytics,
  formatAnalyticsDistance,
  formatAnalyticsNumber,
} from "../lib/travel-analytics";

import { useAsync } from "../lib/hooks";

import type { PageRoute } from "../lib/page-registry";

import "../styles/travel-analytics.css";

export const route: PageRoute = {
  path: "/travel-analytics",
  access: "auth",
  title: "Travel Analytics",
  nav: {
    label: "Travel Analytics",
    order: 49,
  },
};

function AnalyticsStat({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: string;
}) {
  return (
    <article className="travel-analytics-stat">
      <span
        className="travel-analytics-stat-icon"
        aria-hidden="true"
      >
        {icon}
      </span>

      <span className="travel-analytics-stat-label">
        {label}
      </span>

      <strong>{value}</strong>

      <small>{detail}</small>
    </article>
  );
}

export default function TravelAnalyticsPage() {
  const stats = useAsync(
    () => marksApi.statsMe(),
    [],
  );

  const data = stats.data
    ? buildTravelAnalytics(stats.data)
    : null;

  const hasMemories = Boolean(
    data && data.totalMarks > 0,
  );

  return (
    <div className="stack travel-analytics-page">
      <PageHeader
        title="Travel Analytics"
        subtitle="Understand your exploration habits, recorded memories and travel activity."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={stats.reload}
            disabled={stats.loading}
          >
            {stats.loading ? "Refreshing..." : "Refresh"}
          </button>
        }
      />

      {stats.error ? (
        <Notice kind="error">
          {stats.error}
        </Notice>
      ) : null}

      {stats.loading && !stats.data ? (
        <Spinner label="Calculating your travel statistics..." />
      ) : null}

      {data ? (
        <>
          {!hasMemories ? (
            <EmptyState
              icon="📊"
              title="Your travel analytics will start here"
            >
              Record your first memory to begin building your personal
              exploration statistics.
            </EmptyState>
          ) : null}

          <section className="travel-analytics-overview">
            <div className="travel-analytics-overview-copy">
              <span className="travel-analytics-eyebrow">
                YOUR EXPLORATION FOOTPRINT
              </span>

              <h2>
                {hasMemories
                  ? "Every recorded place tells part of your story."
                  : "Your next adventure starts with a memory."}
              </h2>

              <p>
                {hasMemories
                  ? `You have recorded ${formatAnalyticsNumber(data.totalMarks)} memories. Here is a breakdown of your personal exploration activity.`
                  : "As you save places, your activity will appear in this dashboard."}
              </p>
            </div>

            <div className="travel-analytics-overview-count">
              <strong>
                {formatAnalyticsNumber(data.totalMarks)}
              </strong>
              <span>total memories</span>
            </div>
          </section>

          <section className="travel-analytics-stat-grid">
            <AnalyticsStat
              label="Memories"
              value={formatAnalyticsNumber(data.totalMarks)}
              detail="All active memories"
              icon="📍"
            />

            <AnalyticsStat
              label="Trail distance"
              value={formatAnalyticsDistance(data.trailDistanceM)}
              detail="Recorded footstep trails"
              icon="🥾"
            />

            <AnalyticsStat
              label="Active months"
              value={String(data.activeMonths)}
              detail="Months with recorded activity"
              icon="📅"
            />

            <AnalyticsStat
              label="Monthly average"
              value={formatAnalyticsNumber(data.averageMonthlyMarks)}
              detail="Memories per active month"
              icon="📈"
            />
          </section>

          <section className="travel-analytics-date-grid">
            <article className="travel-analytics-date-card">
              <span>First recorded visit</span>
              <strong>
                {data.firstVisit
                  ? formatDate(data.firstVisit)
                  : "Not available"}
              </strong>
            </article>

            <article className="travel-analytics-date-card">
              <span>Most recent recorded visit</span>
              <strong>
                {data.lastVisit
                  ? formatDate(data.lastVisit)
                  : "Not available"}
              </strong>
            </article>

            <article className="travel-analytics-date-card">
              <span>Busiest month</span>
              <strong>
                {data.busiestMonth
                  ? `${data.busiestMonth.label} · ${data.busiestMonth.value} memories`
                  : "No activity yet"}
              </strong>
            </article>
          </section>

          {hasMemories ? (
            <TravelAnalyticsPanel data={data} />
          ) : null}

          <section className="travel-analytics-next-actions">
            <div>
              <h2>Explore your travel history</h2>
              <p>
                Open your calendar, browse memories chronologically
                or download a copy of your travel records.
              </p>
            </div>

            <div className="travel-analytics-links">
              <Link
                to="/travel-calendar"
                className="btn btn-secondary"
              >
                Travel Calendar
              </Link>

              <Link
                to="/travel-timeline"
                className="btn btn-secondary"
              >
                Travel Timeline
              </Link>

              <Link
                to="/travel-export"
                className="btn btn-primary"
              >
                Export memories
              </Link>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

// File: web/src/pages/travel-analytics.page.tsx
// End of file