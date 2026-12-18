
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/hunt-progress.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   A personal dashboard for progress across joined treasure hunts.
 *
 * DETAILED EXPLANATION:
 *   - Shows total participation, points and checkpoint completion.
 *   - Separates active hunts, ended hunts and pending join requests.
 *   - Displays progress for each hunt.
 *   - Supports filtering and searching the hunt history.
 *   - Links directly to each hunt.
 *
 * PRIVACY:
 *   - Authenticated route.
 *   - Displays only the current member's own progress.
 *   - Does not expose other players' private progress or checkpoint locations.
 */

import {
  useCallback,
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
  loadHuntProgress,
  summarizeHuntProgress,
  type HuntProgressEntry,
} from "../lib/hunt-progress";

import { formatDateTime } from "../lib/format";

import type { PageRoute } from "../lib/page-registry";

import "../styles/hunt-progress.css";

export const route: PageRoute = {
  path: "/hunt-progress",
  access: "auth",
  title: "Hunt Progress",
  nav: {
    label: "Hunt Progress",
    order: 41,
  },
};

type HuntFilter =
  | "all"
  | "active"
  | "ended"
  | "pending";

const FILTERS: Array<{
  id: HuntFilter;
  label: string;
}> = [
  { id: "all", label: "All hunts" },
  { id: "active", label: "Active" },
  { id: "ended", label: "Ended" },
  { id: "pending", label: "Pending requests" },
];

function matchesFilter(
  entry: HuntProgressEntry,
  filter: HuntFilter,
): boolean {
  if (filter === "pending") {
    return entry.hunt.me.status === "requested";
  }

  if (entry.hunt.me.status !== "active") {
    return filter === "all";
  }

  if (filter === "active") {
    return entry.hunt.status === "active";
  }

  if (filter === "ended") {
    return entry.hunt.status === "ended";
  }

  return true;
}

function statusLabel(entry: HuntProgressEntry): string {
  if (entry.hunt.me.status === "requested") {
    return "Request pending";
  }

  if (entry.hunt.status === "draft") {
    return "Not started";
  }

  if (entry.hunt.status === "ended") {
    return "Ended";
  }

  return "Live";
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: number | string;
  detail: string;
}) {
  return (
    <article className="hunt-progress-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function HuntProgressCard({
  entry,
}: {
  entry: HuntProgressEntry;
}) {
  const { hunt, progress, progressError } = entry;

  const percentage =
    progress && progress.total > 0
      ? Math.min(
          100,
          Math.round(
            (progress.found / progress.total) * 100,
          ),
        )
      : 0;

  return (
    <article className="hunt-progress-card">
      <div className="hunt-progress-card-head">
        <div className="hunt-progress-card-title">
          <div className="hunt-progress-status">
            <span
              className={`hunt-status-dot hunt-status-${hunt.status}`}
              aria-hidden="true"
            />

            <span>{statusLabel(entry)}</span>
          </div>

          <h2>{hunt.title}</h2>

          <p>
            Organised by {hunt.owner.displayName}
          </p>
        </div>

        <span className="hunt-progress-role">
          {hunt.me.role === "organizer"
            ? "Organiser"
            : "Player"}
        </span>
      </div>

      {hunt.description ? (
        <p className="hunt-progress-description">
          {hunt.description}
        </p>
      ) : null}

      <div className="hunt-progress-meta">
        <span>
          {hunt.counts.players.toLocaleString()} players
        </span>

        <span>
          {hunt.counts.checkpoints.toLocaleString()} checkpoints
        </span>

        {hunt.startsAt ? (
          <span>
            Starts {formatDateTime(hunt.startsAt)}
          </span>
        ) : null}
      </div>

      {progressError ? (
        <Notice kind="warn">
          Progress could not be loaded for this hunt. Open the hunt to try again.
        </Notice>
      ) : null}

      {progress ? (
        <div className="hunt-progress-result">
          <div className="hunt-progress-numbers">
            <div>
              <strong>
                {progress.found} / {progress.total}
              </strong>
              <span>Checkpoints found</span>
            </div>

            <div>
              <strong>
                {progress.points.toLocaleString()}
              </strong>
              <span>Points earned</span>
            </div>

            <div>
              <strong>{percentage}%</strong>
              <span>Completion</span>
            </div>
          </div>

          <div
            className="hunt-progress-track"
            role="progressbar"
            aria-label={`${hunt.title} completion`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percentage}
          >
            <span
              style={{ width: `${percentage}%` }}
            />
          </div>

          {progress.completed ? (
            <span className="hunt-progress-complete">
              <span aria-hidden="true">✓</span>
              Hunt completed
            </span>
          ) : null}
        </div>
      ) : null}

      {!progress && !progressError ? (
        <p className="hunt-progress-unavailable">
          Personal checkpoint progress becomes available when the hunt starts.
        </p>
      ) : null}

      <div className="hunt-progress-card-footer">
        <Link
          to={`/hunts/${hunt.id}`}
          className="btn btn-secondary"
        >
          Open hunt
        </Link>
      </div>
    </article>
  );
}

export default function HuntProgressPage() {
  const [entries, setEntries] = useState<HuntProgressEntry[]>([]);
  const [filter, setFilter] = useState<HuntFilter>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await loadHuntProgress();
      setEntries(result);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const summary = useMemo(
    () => summarizeHuntProgress(entries),
    [entries],
  );

  const visibleEntries = useMemo(() => {
    const term = search.trim().toLowerCase();

    return entries.filter((entry) => {
      if (!matchesFilter(entry, filter)) {
        return false;
      }

      if (!term) {
        return true;
      }

      return (
        entry.hunt.title.toLowerCase().includes(term) ||
        entry.hunt.owner.displayName.toLowerCase().includes(term)
      );
    });
  }, [entries, filter, search]);

  return (
    <div className="stack hunt-progress-page">
      <PageHeader
        title="Hunt Progress"
        subtitle="Track your checkpoint discoveries and points across the treasure hunts you have joined."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refresh()}
            disabled={loading}
          >
            Refresh
          </button>
        }
      />

      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : null}

      {loading && entries.length === 0 ? (
        <Spinner label="Loading your hunt progress..." />
      ) : null}

      {!loading && entries.length === 0 && !error ? (
        <EmptyState
          icon="🧭"
          title="No hunt activity yet"
        >
          Join a treasure hunt to start tracking your discoveries and points here.
          <div className="hunt-progress-empty-action">
            <Link to="/hunts" className="btn btn-primary">
              Discover hunts
            </Link>
          </div>
        </EmptyState>
      ) : null}

      {entries.length > 0 ? (
        <>
          <section className="hunt-progress-summary">
            <StatCard
              label="Hunts joined"
              value={summary.joinedHunts}
              detail="Active memberships"
            />

            <StatCard
              label="Active hunts"
              value={summary.activeHunts}
              detail="Currently running"
            />

            <StatCard
              label="Completed"
              value={summary.completedHunts}
              detail="Hunts fully completed"
            />

            <StatCard
              label="Total points"
              value={summary.totalPoints.toLocaleString()}
              detail="Points earned"
            />

            <StatCard
              label="Checkpoints"
              value={`${summary.checkpointsFound} / ${summary.checkpointsAvailable}`}
              detail="Found across your hunts"
            />

            <StatCard
              label="Completion rate"
              value={`${summary.completionRate}%`}
              detail="Across loaded progress"
            />

            <StatCard
              label="Ended hunts"
              value={summary.endedHunts}
              detail="Finished events"
            />

            <StatCard
              label="Pending requests"
              value={summary.pendingRequests}
              detail="Awaiting organiser approval"
            />
          </section>

          <section className="hunt-progress-toolbar">
            <div>
              <h2>Your hunt history</h2>
              <p className="muted small">
                Search by hunt title or organiser.
              </p>
            </div>

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search hunts..."
              aria-label="Search hunts"
            />

            <div className="hunt-progress-filters">
              {FILTERS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={
                    filter === item.id
                      ? "hunt-progress-filter active"
                      : "hunt-progress-filter"
                  }
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {visibleEntries.length === 0 ? (
            <EmptyState
              icon="🔎"
              title="No matching hunts"
            >
              Try another filter or search term.
            </EmptyState>
          ) : (
            <section className="hunt-progress-list">
              {visibleEntries.map((entry) => (
                <HuntProgressCard
                  key={entry.hunt.id}
                  entry={entry}
                />
              ))}
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}

// File: web/src/pages/hunt-progress.page.tsx
// End of file
