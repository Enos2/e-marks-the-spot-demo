
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/memories.page.tsx
 * STATUS: NEW FILE - introduces the dedicated Memory Journal.
 *
 * PURPOSE:
 *   Gives members a dedicated place to revisit memories created
 *   on the same calendar date in previous years.
 *
 * DETAILED EXPLANATION:
 *   - Retrieves memories using the existing authenticated endpoint.
 *   - Groups memories by the number of years ago.
 *   - Displays the original mark cards and their available media.
 *   - Provides direct access to individual memories.
 *   - Supports refreshing the memory collection.
 *   - Handles loading, empty and error states.
 *
 * SECURITY:
 *   - Requires authentication.
 *   - Uses the existing server-side owner-scoped memory endpoint.
 *   - Uses MarkCard for established mark privacy presentation.
 *   - Does not expose exact coordinates independently.
 *
 * CONNECTS TO:
 *   lib/endpoints.ts
 *   lib/hooks.ts
 *   components/MarkCard.tsx
 *   components/ui.tsx
 *   lib/page-registry.ts
 */

import {
  useMemo,
} from "react";

import {
  Link,
} from "react-router-dom";

import MarkCard from "../components/MarkCard";

import {
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import {
  describeError,
} from "../lib/api";

import {
  marksApi,
  type PublicMark,
} from "../lib/endpoints";

import {
  useAsync,
} from "../lib/hooks";

import type {
  PageRoute,
} from "../lib/page-registry";

import "../styles/pages.css";

/* ------------------------------------------------------------------ */
/* Route registration                                                    */
/* ------------------------------------------------------------------ */

export const route: PageRoute = {
  path: "/memories",
  access: "auth",
  title: "Memory Journal",

  nav: {
    label: "Memory Journal",
    order: 22,
  },
};

/* ------------------------------------------------------------------ */
/* Types                                                                */
/* ------------------------------------------------------------------ */

interface MemoryItem extends PublicMark {
  yearsAgo: number;
}

interface MemoryGroup {
  yearsAgo: number;
  items: MemoryItem[];
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

function groupMemories(
  memories: MemoryItem[],
): MemoryGroup[] {
  const groups = new Map<number, MemoryItem[]>();

  for (const memory of memories) {
    const existing =
      groups.get(memory.yearsAgo) ?? [];

    existing.push(memory);

    groups.set(
      memory.yearsAgo,
      existing,
    );
  }

  return Array.from(groups.entries())
    .map(([yearsAgo, items]) => ({
      yearsAgo,
      items,
    }))
    .sort(
      (a, b) =>
        a.yearsAgo - b.yearsAgo,
    );
}

function getYearLabel(yearsAgo: number): string {
  if (yearsAgo === 1) {
    return "One year ago";
  }

  return `${yearsAgo} years ago`;
}

/* ------------------------------------------------------------------ */
/* Memory group                                                         */
/* ------------------------------------------------------------------ */

function MemoryGroupSection({
  group,
}: {
  group: MemoryGroup;
}) {
  return (
    <section className="stack">
      <div className="spread">
        <div>
          <h2 style={{ margin: 0 }}>
            {getYearLabel(group.yearsAgo)}
          </h2>

          <p
            className="muted small"
            style={{ margin: "5px 0 0" }}
          >
            {group.items.length}
            {" "}
            {group.items.length === 1
              ? "memory"
              : "memories"}
          </p>
        </div>

        <span className="badge">
          {group.yearsAgo}y
        </span>
      </div>

      <div className="cards-grid">
        {group.items.map((memory) => (
          <article
            className="stack"
            key={memory.id}
          >
            <MarkCard mark={memory} />

            <div
              className="row"
              style={{
                justifyContent: "space-between",
              }}
            >
              <span className="muted small">
                Remember this visit?
              </span>

              <Link
                to={`/marks/${memory.id}`}
                className="btn btn-ghost"
              >
                Revisit memory
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Main page                                                            */
/* ------------------------------------------------------------------ */

export default function MemoriesPage() {
  const memories = useAsync(
    () => marksApi.memoriesToday(),
    [],
  );

  const items = useMemo(
    () =>
      (memories.data?.items ?? []) as MemoryItem[],
    [memories.data],
  );

  const groups = useMemo(
    () => groupMemories(items),
    [items],
  );

  const totalMemories = items.length;

  const oldestMemory = useMemo(
    () =>
      items.reduce(
        (oldest, item) =>
          Math.max(oldest, item.yearsAgo),
        0,
      ),
    [items],
  );

  if (
    memories.loading &&
    !memories.data
  ) {
    return (
      <Spinner label="Finding your memories..." />
    );
  }

  if (
    memories.error &&
    !memories.data
  ) {
    return (
      <div className="stack">
        <PageHeader
          title="Memory Journal"
          subtitle="Revisit the places and experiences you've recorded."
        />

        <Notice kind="error">
          {describeError(memories.error)}
        </Notice>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={memories.reload}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        title="Memory Journal"
        subtitle="Your past journeys, places and experiences."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={memories.reload}
            disabled={memories.loading}
          >
            {memories.loading
              ? "Refreshing..."
              : "Refresh memories"}
          </button>
        }
      />

      <section className="card stack">
        <div className="row">
          <span
            className="card-icon"
            aria-hidden="true"
          >
            ✨
          </span>

          <div className="stack" style={{ gap: 3 }}>
            <h2 style={{ margin: 0 }}>
              On this day
            </h2>

            <p
              className="muted small"
              style={{ margin: 0 }}
            >
              Places you visited on this calendar date
              in previous years.
            </p>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="card kpi">
            <span className="muted small">
              Memories found
            </span>

            <strong>
              {totalMemories.toLocaleString()}
            </strong>
          </div>

          <div className="card kpi">
            <span className="muted small">
              Oldest memory
            </span>

            <strong>
              {oldestMemory > 0
                ? `${oldestMemory} years`
                : "—"}
            </strong>
          </div>

          <div className="card kpi">
            <span className="muted small">
              Different years
            </span>

            <strong>
              {groups.length}
            </strong>
          </div>
        </div>

        <p
          className="muted small"
          style={{ margin: 0 }}
        >
          These memories are retrieved from your own
          saved marks. Their original privacy settings
          remain in effect.
        </p>
      </section>

      {memories.error ? (
        <Notice kind="warn">
          Some information may be from the previous
          successful request. Refresh to try again.
        </Notice>
      ) : null}

      {groups.length === 0 ? (
        <EmptyState
          icon="✨"
          title="No memories for today yet"
        >
          When you have marks from this calendar date
          in previous years, they will appear here.
          Keep recording the places that matter to you.
        </EmptyState>
      ) : (
        <>
          <div className="spread">
            <h2 style={{ margin: 0 }}>
              Your memories
            </h2>

            <span className="muted small">
              {totalMemories} found
            </span>
          </div>

          {groups.map((group) => (
            <MemoryGroupSection
              key={group.yearsAgo}
              group={group}
            />
          ))}
        </>
      )}

      <div className="row">
        <Link
          to="/my-marks"
          className="btn btn-secondary"
        >
          Browse all my marks
        </Link>

        <Link
          to="/marks/new"
          className="btn btn-primary"
        >
          Record a new memory
        </Link>
      </div>
    </div>
  );
}

// File: web/src/pages/memories.page.tsx
// End of file
