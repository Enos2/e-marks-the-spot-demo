
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/CollectionActivity.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Displays the paginated activity timeline for a collection.
 *
 * DETAILED EXPLANATION:
 *   - Loads the latest activity events from the collection API.
 *   - Displays the responsible member, event description and timestamp.
 *   - Supports cursor-based pagination through Load more.
 *   - Shows loading, empty and error states.
 *   - Can refresh the timeline after collection changes.
 *
 * PRIVACY:
 *   - Does not fetch or display mark content.
 *   - Does not display coordinates or trail information.
 *   - Uses only the safe event details returned by the API.
 */

import { useCallback, useEffect, useState } from "react";

import {
  collectionsApi,
  type CollectionActivityItem,
  type CollectionActivityType,
} from "../lib/collections-api";

import { describeError } from "../lib/api";
import { formatDateTime } from "../lib/format";

import {
  Avatar,
  EmptyState,
  LoadMore,
  Notice,
  Spinner,
} from "./ui";

import "../styles/collections.css";

const EVENT_LABELS: Record<CollectionActivityType, string> = {
  collection_created: "created this collection",
  collection_updated: "updated collection details",
  mark_added: "added a mark to the collection",
  mark_removed: "removed a mark from the collection",
  collaborator_invited: "invited a collaborator",
  invitation_accepted: "accepted a collaboration invitation",
  invitation_declined: "declined a collaboration invitation",
  collaborator_removed: "removed a collaborator",
};

function eventDescription(
  item: CollectionActivityItem,
): string {
  const base = EVENT_LABELS[item.type] ?? "performed an activity";

  if (
    item.type === "collaborator_invited" &&
    typeof item.details.username === "string"
  ) {
    return `invited @${item.details.username} to collaborate`;
  }

  return base;
}

function ActivityItem({
  item,
}: {
  item: CollectionActivityItem;
}) {
  const displayName =
    item.actor?.displayName?.trim() ||
    item.actor?.username ||
    "A former member";

  return (
    <article className="collection-activity-item">
      <div className="collection-activity-avatar">
        <Avatar
          person={{
            displayName,
            avatarUrl: item.actor?.avatarUrl ?? null,
          }}
          size={38}
        />
      </div>

      <div className="collection-activity-content">
        <p className="collection-activity-description">
          <strong>{displayName}</strong>{" "}
          {eventDescription(item)}
        </p>

        <time
          className="muted small"
          dateTime={item.createdAt}
        >
          {formatDateTime(item.createdAt)}
        </time>
      </div>

      <span
        className="collection-activity-icon"
        aria-hidden="true"
      >
        {item.type.startsWith("collaborator") ||
        item.type.startsWith("invitation")
          ? "👥"
          : item.type.startsWith("mark_")
            ? "📍"
            : "📁"}
      </span>
    </article>
  );
}

export default function CollectionActivity({
  collectionId,
}: {
  collectionId: string;
}) {
  const [items, setItems] = useState<CollectionActivityItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (
    cursor?: string,
    replace = false,
  ) => {
    if (cursor) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const result = await collectionsApi.activity(
        collectionId,
        {
          limit: 15,
          ...(cursor ? { cursor } : {}),
        },
      );

      setItems((previous) =>
        replace || !cursor
          ? result.items
          : [...previous, ...result.items],
      );

      setNextCursor(result.nextCursor);
      setError(null);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [collectionId]);

  useEffect(() => {
    setItems([]);
    setNextCursor(null);
    setError(null);
    void load(undefined, true);
  }, [load]);

  return (
    <section
      className="collection-activity card"
      aria-labelledby="collection-activity-heading"
    >
      <div className="collection-activity-heading">
        <div>
          <h2 id="collection-activity-heading">
            Activity
          </h2>
          <p className="muted small">
            Recent changes and collaboration activity.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void load(undefined, true)}
          disabled={loading || loadingMore}
        >
          Refresh
        </button>
      </div>

      {error ? (
        <Notice kind="error">
          {error}
        </Notice>
      ) : null}

      {loading && items.length === 0 ? (
        <Spinner label="Loading collection activity..." />
      ) : null}

      {!loading && items.length === 0 && !error ? (
        <EmptyState
          icon="🕒"
          title="No activity yet"
        >
          Collection changes and collaboration events will appear here.
        </EmptyState>
      ) : null}

      {items.length > 0 ? (
        <div className="collection-activity-list">
          {items.map((item) => (
            <ActivityItem
              key={item.id}
              item={item}
            />
          ))}
        </div>
      ) : null}

      <LoadMore
        hasMore={nextCursor !== null}
        loading={loadingMore}
        onClick={() => {
          if (nextCursor) {
            void load(nextCursor);
          }
        }}
      />
    </section>
  );
}

// File: web/src/components/CollectionActivity.tsx
// End of file
