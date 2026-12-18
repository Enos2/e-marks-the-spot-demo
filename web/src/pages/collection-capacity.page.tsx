
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/collection-capacity.page.tsx
 * STATUS: NEW FILE - introduces the individual collection capacity manager.
 *
 * PURPOSE:
 *   Allows signed-in members to inspect and manage the storage capacity
 *   of every collection they own.
 *
 * DETAILED EXPLANATION:
 *   - Shows the active Free or Plus plan.
 *   - Displays total collections and mark associations.
 *   - Shows individual mark counts and capacity limits.
 *   - Calculates remaining capacity using server-provided values.
 *   - Highlights collections approaching their limits.
 *   - Identifies collections exceeding their current plan limits.
 *   - Provides search and attention filters.
 *   - Links directly to the relevant collection.
 *   - Allows the member to refresh capacity information.
 *
 * SECURITY:
 *   - Requires an authenticated session.
 *   - Uses the server's owner-scoped collection capacity endpoint.
 *   - Never accepts another member's collection ID as an API query.
 *   - Does not expose private collection information to other members.
 *
 * CONNECTS TO:
 *   lib/payments-api.ts
 *   lib/hooks.ts
 *   components/ui.tsx
 *   lib/page-registry.ts
 *   styles/pages.css
 */

import {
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

import { useAsync } from "../lib/hooks";

import {
  paymentsApi,
  type CollectionCapacityItem,
} from "../lib/payments-api";

import type {
  PageRoute,
} from "../lib/page-registry";

import "../styles/pages.css";

export const route: PageRoute = {
  path: "/plus/collections",
  access: "auth",
  title: "Collection capacity",

  nav: {
    label: "Collection capacity",
    order: 71,
  },
};

type CapacityFilter =
  | "all"
  | "attention"
  | "over-limit";

function formatNumber(value: number): string {
  return value.toLocaleString();
}

function getVisibilityLabel(
  visibility: string,
): string {
  switch (visibility) {
    case "private":
      return "Private";

    case "friends":
      return "Friends";

    case "public":
      return "Public";

    default:
      return visibility;
  }
}

function getModerationLabel(
  status: string,
): string | null {
  if (status === "hidden") {
    return "Hidden by moderation";
  }

  if (status === "removed") {
    return "Removed by moderation";
  }

  return null;
}

function CapacityProgress({
  collection,
}: {
  collection: CollectionCapacityItem;
}) {
  const overLimit =
    collection.markCount >
    collection.markLimit;

  const percentage = Math.min(
    100,
    Math.max(0, collection.usagePercent),
  );

  const approachingLimit =
    collection.usagePercent >= 80;

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="spread">
        <strong>
          Mark capacity
        </strong>

        <span className="muted small">
          {formatNumber(collection.markCount)}
          {" / "}
          {formatNumber(collection.markLimit)}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={`${collection.title} mark capacity`}
        aria-valuemin={0}
        aria-valuemax={collection.markLimit}
        aria-valuenow={Math.min(
          collection.markCount,
          collection.markLimit,
        )}
        aria-valuetext={
          `${collection.markCount} of ${collection.markLimit} marks used`
        }
        style={{
          height: 10,
          overflow: "hidden",
          borderRadius: 999,
          background: "var(--border)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${percentage}%`,
            borderRadius: 999,
            background: overLimit
              ? "var(--danger, #dc2626)"
              : approachingLimit
                ? "var(--accent)"
                : "var(--brand)",
            transition: "width 180ms ease",
          }}
        />
      </div>

      {overLimit ? (
        <Notice kind="error">
          This collection exceeds your current plan limit.
          Existing marks remain available, but additional
          marks cannot be added until capacity is available.
        </Notice>
      ) : approachingLimit ? (
        <Notice kind="warn">
          This collection is approaching its capacity limit.
          Consider removing mark associations you no longer need.
        </Notice>
      ) : (
        <p className="muted small" style={{ margin: 0 }}>
          {formatNumber(collection.remaining)}
          {" "}additional marks can be added.
        </p>
      )}
    </div>
  );
}

function CollectionCapacityCard({
  collection,
}: {
  collection: CollectionCapacityItem;
}) {
  const moderationLabel =
    getModerationLabel(
      collection.moderationStatus,
    );

  return (
    <article
      className="card settings-card"
      style={{
        marginBottom: 0,
        gap: 14,
      }}
    >
      <div className="spread">
        <div style={{ minWidth: 0 }}>
          <h2 style={{ overflowWrap: "anywhere" }}>
            {collection.title}
          </h2>

          <p
            className="muted small"
            style={{ margin: "5px 0 0" }}
          >
            {getVisibilityLabel(collection.visibility)}
            {" · "}
            Updated{" "}
            {new Date(
              collection.updatedAt,
            ).toLocaleDateString()}
          </p>
        </div>

        <span className="badge">
          {collection.usagePercent}%
        </span>
      </div>

      {moderationLabel ? (
        <Notice kind="warn">
          {moderationLabel}
        </Notice>
      ) : null}

      <CapacityProgress
        collection={collection}
      />

      <div className="kpi-grid">
        <div className="card kpi">
          <span className="muted small">
            Marks in collection
          </span>

          <strong>
            {formatNumber(collection.markCount)}
          </strong>
        </div>

        <div className="card kpi">
          <span className="muted small">
            Remaining capacity
          </span>

          <strong>
            {formatNumber(collection.remaining)}
          </strong>
        </div>
      </div>

      <div className="row">
        <Link
          to={`/collections/${collection.id}`}
          className="btn btn-secondary"
        >
          Open collection
        </Link>
      </div>
    </article>
  );
}

export default function CollectionCapacityPage() {
  const [search, setSearch] =
    useState("");

  const [filter, setFilter] =
    useState<CapacityFilter>("all");

  const capacity = useAsync(
    () => paymentsApi.collectionCapacity(),
    [],
  );

  const data = capacity.data;

  const collections =
    data?.collections ?? [];

  const visibleCollections = useMemo(() => {
    const normalizedSearch =
      search.trim().toLowerCase();

    return collections.filter(
      (collection) => {
        const matchesSearch =
          !normalizedSearch ||
          collection.title
            .toLowerCase()
            .includes(normalizedSearch);

        const matchesFilter =
          filter === "all" ||
          (
            filter === "attention" &&
            collection.usagePercent >= 80
          ) ||
          (
            filter === "over-limit" &&
            collection.markCount >
              collection.markLimit
          );

        return (
          matchesSearch &&
          matchesFilter
        );
      },
    );
  }, [
    collections,
    search,
    filter,
  ]);

  if (capacity.loading && !data) {
    return (
      <Spinner label="Loading collection capacity..." />
    );
  }

  if (capacity.error && !data) {
    return (
      <div className="stack">
        <PageHeader
          title="Collection capacity"
          subtitle="Manage the capacity of your collections."
        />

        <Notice kind="error">
          {capacity.error}
        </Notice>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={capacity.reload}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const {
    entitlements,
    summary,
  } = data;

  return (
    <div className="stack">
      <PageHeader
        title="Collection capacity"
        subtitle="Monitor the storage limits of your collections."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={capacity.reload}
            disabled={capacity.loading}
          >
            {capacity.loading
              ? "Refreshing..."
              : "Refresh"}
          </button>
        }
      />

      <section className="card settings-card">
        <div className="spread">
          <div>
            <h2>Your membership</h2>

            <p
              className="muted small"
              style={{ margin: "5px 0 0" }}
            >
              Your current collection capacity allowance.
            </p>
          </div>

          <span className="badge">
            {entitlements.plus
              ? "Plus plan"
              : "Free plan"}
          </span>
        </div>

        <div className="kpi-grid">
          <div className="card kpi">
            <span className="muted small">
              Collections used
            </span>

            <strong>
              {formatNumber(
                summary.collectionsUsed,
              )}
            </strong>

            <span className="muted small">
              of{" "}
              {formatNumber(
                entitlements.collectionsMax,
              )}
            </span>
          </div>

          <div className="card kpi">
            <span className="muted small">
              Total mark associations
            </span>

            <strong>
              {formatNumber(
                summary.totalMarkAssociations,
              )}
            </strong>
          </div>

          <div className="card kpi">
            <span className="muted small">
              Collections needing attention
            </span>

            <strong>
              {formatNumber(
                summary.collectionsAtOrAbove80,
              )}
            </strong>
          </div>

          <div className="card kpi">
            <span className="muted small">
              Collections over limit
            </span>

            <strong>
              {formatNumber(
                summary.collectionsOverLimit,
              )}
            </strong>
          </div>
        </div>

        <p
          className="muted small"
          style={{ margin: 0 }}
        >
          Your plan supports{" "}
          {formatNumber(
            entitlements.collectionsMax,
          )}
          {" "}collections, with up to{" "}
          {formatNumber(
            entitlements.collectionMarksMax,
          )}
          {" "}marks in each collection.
        </p>

        {!entitlements.plus ? (
          <div className="row">
            <Link
              to="/plus"
              className="btn btn-primary"
            >
              Explore Plus
            </Link>
          </div>
        ) : null}
      </section>

      <section className="stack">
        <div className="spread">
          <div>
            <h2 style={{ margin: 0 }}>
              Your collections
            </h2>

            <p
              className="muted small"
              style={{ margin: "5px 0 0" }}
            >
              Collections are ordered by their mark usage.
            </p>
          </div>

          <span className="muted small">
            {visibleCollections.length}
            {" "}shown
          </span>
        </div>

        <div
          className="row"
          style={{ alignItems: "flex-end" }}
        >
          <div
            className="field"
            style={{ flex: 1, minWidth: 180 }}
          >
            <label htmlFor="capacity-search">
              Search collections
            </label>

            <input
              id="capacity-search"
              type="search"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search by collection title"
            />
          </div>

          <div
            className="field"
            style={{ minWidth: 180 }}
          >
            <label htmlFor="capacity-filter">
              Filter
            </label>

            <select
              id="capacity-filter"
              value={filter}
              onChange={(event) =>
                setFilter(
                  event.target.value as CapacityFilter,
                )
              }
            >
              <option value="all">
                All collections
              </option>

              <option value="attention">
                Needs attention (80%+)
              </option>

              <option value="over-limit">
                Over plan limit
              </option>
            </select>
          </div>
        </div>

        {visibleCollections.length === 0 ? (
          <EmptyState
            icon="📂"
            title={
              collections.length === 0
                ? "No collections yet"
                : "No matching collections"
            }
          >
            {collections.length === 0
              ? "Create a collection to start organising your saved places."
              : "Try another search or change the selected filter."}
          </EmptyState>
        ) : (
          <div className="stack">
            {visibleCollections.map(
              (collection) => (
                <CollectionCapacityCard
                  key={collection.id}
                  collection={collection}
                />
              ),
            )}
          </div>
        )}
      </section>

      {capacity.error ? (
        <Notice kind="error">
          The latest refresh failed. The information displayed
          may be from your previous successful request.
          {` ${capacity.error}`}
        </Notice>
      ) : null}
    </div>
  );
}

// File: web/src/pages/collection-capacity.page.tsx
// End of file
