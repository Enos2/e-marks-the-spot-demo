
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-timeline.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Provides a chronological travel history for authenticated members.
 *
 * DETAILED EXPLANATION:
 *   - Loads the member's own marks through marksApi.mine.
 *   - Handles paginated results.
 *   - Supports keyword, category, transport and year filters.
 *   - Groups results into chronological month sections.
 *   - Displays summary statistics and empty/loading/error states.
 *
 * SECURITY:
 *   Uses the authenticated owner-scoped marks endpoint.
 *   Does not independently fetch exact location information.
 *   Uses MarkCard for established memory presentation.
 */

import { useEffect, useMemo, useState } from "react";

import TravelTimelineMonth from "../components/TravelTimelineMonth";

import {
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import { describeError } from "../lib/api";

import {
  marksApi,
  type Category,
  type PublicMark,
  type TransportMode,
} from "../lib/endpoints";

import {
  DEFAULT_TRAVEL_TIMELINE_FILTERS,
  TRAVEL_TIMELINE_CATEGORIES,
  TRAVEL_TIMELINE_TRANSPORTS,
  filterTimelineMarks,
  getTimelineSummary,
  getTimelineYears,
  groupTimelineMarks,
  type TravelTimelineFilters,
} from "../lib/travel-timeline";

import type { PageRoute } from "../lib/page-registry";

import "../styles/travel-timeline.css";

export const route: PageRoute = {
  path: "/travel-timeline",
  access: "auth",
  title: "Travel Timeline",
  nav: {
    label: "Travel Timeline",
    order: 48,
  },
};

export default function TravelTimelinePage() {
  const [marks, setMarks] = useState<PublicMark[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<TravelTimelineFilters>({
    ...DEFAULT_TRAVEL_TIMELINE_FILTERS,
  });

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadTimeline() {
      setLoading(true);
      setError(null);

      try {
        const all: PublicMark[] = [];
        let cursor: string | undefined;
        let pages = 0;

        do {
          const page = await marksApi.mine({
            limit: 100,
            ...(cursor ? { cursor } : {}),
          });

          all.push(...page.items);
          cursor = page.nextCursor ?? undefined;
          pages += 1;
        } while (cursor && pages < 100);

        if (!cancelled) {
          setMarks(all);
        }

        if (cursor && !cancelled) {
          setError(
            "Your account contains more than 10,000 memories. The timeline currently displays the first 10,000.",
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(describeError(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadTimeline();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filteredMarks = useMemo(
    () => filterTimelineMarks(marks, filters),
    [marks, filters],
  );

  const groups = useMemo(
    () => groupTimelineMarks(filteredMarks),
    [filteredMarks],
  );

  const summary = useMemo(
    () => getTimelineSummary(filteredMarks),
    [filteredMarks],
  );

  const years = useMemo(
    () => getTimelineYears(marks),
    [marks],
  );

  function updateFilter<K extends keyof TravelTimelineFilters>(
    key: K,
    value: TravelTimelineFilters[K],
  ) {
    setFilters((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function resetFilters() {
    setFilters({
      ...DEFAULT_TRAVEL_TIMELINE_FILTERS,
    });
  }

  function refresh() {
    setReloadKey((current) => current + 1);
  }

  return (
    <div className="stack travel-timeline-page">
      <PageHeader
        title="Travel Timeline"
        subtitle="Follow your journey through the places, experiences and memories you have recorded."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        }
      />

      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : null}

      {loading && marks.length === 0 ? (
        <Spinner label="Building your travel timeline..." />
      ) : null}

      {!loading || marks.length > 0 ? (
        <>
          <section className="travel-timeline-summary">
            <article className="card travel-timeline-stat">
              <span className="muted small">Memories shown</span>
              <strong>{summary.total.toLocaleString()}</strong>
            </article>

            <article className="card travel-timeline-stat">
              <span className="muted small">Years explored</span>
              <strong>{summary.years.toLocaleString()}</strong>
            </article>

            <article className="card travel-timeline-stat">
              <span className="muted small">Categories</span>
              <strong>{summary.categories.toLocaleString()}</strong>
            </article>

            <article className="card travel-timeline-stat">
              <span className="muted small">Transport modes</span>
              <strong>{summary.transportModes.toLocaleString()}</strong>
            </article>
          </section>

          <section className="card stack">
            <div className="travel-timeline-filter-heading">
              <div>
                <h2>Find a memory</h2>
                <p className="muted small">
                  Search your history and narrow it down.
                </p>
              </div>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={resetFilters}
              >
                Reset
              </button>
            </div>

            <div className="travel-timeline-filters">
              <div className="field travel-timeline-search">
                <label htmlFor="timeline-query">
                  Search memories
                </label>
                <input
                  id="timeline-query"
                  type="search"
                  placeholder="Search title, place, description or tag..."
                  value={filters.query}
                  onChange={(event) =>
                    updateFilter("query", event.target.value)
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="timeline-year">Year</label>
                <select
                  id="timeline-year"
                  value={filters.year}
                  onChange={(event) =>
                    updateFilter("year", event.target.value)
                  }
                >
                  <option value="all">All years</option>
                  {years.map((year) => (
                    <option key={year} value={String(year)}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="timeline-category">
                  Category
                </label>
                <select
                  id="timeline-category"
                  value={filters.category}
                  onChange={(event) =>
                    updateFilter(
                      "category",
                      event.target.value as Category | "all",
                    )
                  }
                >
                  <option value="all">All categories</option>
                  {TRAVEL_TIMELINE_CATEGORIES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="timeline-transport">
                  Transport
                </label>
                <select
                  id="timeline-transport"
                  value={filters.transport}
                  onChange={(event) =>
                    updateFilter(
                      "transport",
                      event.target.value as TransportMode | "all",
                    )
                  }
                >
                  <option value="all">All transport modes</option>
                  {TRAVEL_TIMELINE_TRANSPORTS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="travel-timeline-filter-result">
              <span className="muted small">
                Showing {filteredMarks.length.toLocaleString()} of{" "}
                {marks.length.toLocaleString()} memories
              </span>
            </div>
          </section>

          {groups.length === 0 ? (
            <EmptyState
              icon="🧭"
              title={
                marks.length === 0
                  ? "Your timeline is waiting"
                  : "No matching memories"
              }
            >
              {marks.length === 0
                ? "When you record places you visit, your journey will appear here in chronological order."
                : "Try another search term or change your filters to find more memories."}
            </EmptyState>
          ) : (
            <div className="travel-timeline-groups">
              <div className="travel-timeline-results-heading">
                <h2>Your journey</h2>
                <span className="muted small">
                  Newest visits first
                </span>
              </div>

              {groups.map((group) => (
                <TravelTimelineMonth
                  key={group.key}
                  group={group}
                />
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

// File: web/src/pages/travel-timeline.page.tsx
// End of file
