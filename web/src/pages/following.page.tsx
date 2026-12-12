
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/following.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Dedicated Following feed showing ranked marks from explorers the
 *   authenticated member follows.
 *
 * DETAILED EXPLANATION:
 *   - Uses the existing authenticated /feed/following API.
 *   - Displays recommendation-aware FeedMarkCard components.
 *   - Supports cursor-based pagination.
 *   - Supports refreshing and retrying failed requests.
 *   - Prevents duplicate marks when loading additional pages.
 *   - Provides navigation to Explore when the feed is empty.
 *
 * CONNECTS TO:
 *   lib/feed-api.ts
 *   components/FeedMarkCard.tsx
 *   components/ui.tsx
 *
 * SECURITY:
 *   Authentication and visibility permissions are enforced by the server.
 */

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import FeedMarkCard from "../components/FeedMarkCard";
import { EmptyState, LoadMore, Notice, PageHeader, Spinner } from "../components/ui";
import { describeError } from "../lib/api";
import { feedApi, type FeedItem } from "../lib/feed-api";
import type { PageRoute } from "../lib/page-registry";
import "../styles/pages.css";

export const route: PageRoute = {
  path: "/following",
  access: "auth",
  title: "Following",
  nav: { label: "Following", order: 20 },
};

export default function FollowingPage() {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async (cursor?: string) => {
    setLoading(true);
    setError(null);

    try {
      const page = await feedApi.following({
        limit: 12,
        ...(cursor ? { cursor } : {}),
      });

      setItems((current) => {
        if (!cursor) return page.items;

        const existing = new Set(current.map((item) => item.mark.id));
        return [
          ...current,
          ...page.items.filter((item) => !existing.has(item.mark.id)),
        ];
      });

      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  return (
    <>
      <PageHeader
        title="Following"
        subtitle="Discover the places and memories shared by explorers you follow."
      />

      <div className="spread" style={{ marginBottom: 18 }}>
        <span className="muted small">
          Your community, your discoveries.
        </span>

        <button
          type="button"
          className="btn btn-secondary"
          disabled={loading}
          onClick={() => void loadFeed()}
        >
          ↻ Refresh
        </button>
      </div>

      {error ? (
        <Notice kind="error">
          {error}
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginLeft: 10 }}
            onClick={() => void loadFeed()}
            disabled={loading}
          >
            Try again
          </button>
        </Notice>
      ) : null}

      {loading && items.length === 0 ? (
        <Spinner label="Loading your following feed..." />
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <EmptyState
          icon="👥"
          title="Your feed is waiting for explorers"
          action={
            <Link to="/explore?tab=people" className="btn btn-primary">
              Find explorers
            </Link>
          }
        >
          Follow people whose discoveries interest you. Their public marks
          will appear here as they share new places and memories.
        </EmptyState>
      ) : null}

      {items.length > 0 ? (
        <>
          <div className="cards-grid">
            {items.map((item) => (
              <FeedMarkCard
                key={item.mark.id}
                item={item}
              />
            ))}
          </div>

          <LoadMore
            hasMore={nextCursor !== null}
            loading={loading}
            onClick={() => void loadFeed(nextCursor ?? undefined)}
          />

          {!loading && !nextCursor ? (
            <p
              className="muted small"
              style={{ textAlign: "center", marginTop: 18 }}
            >
              You're all caught up.
            </p>
          ) : null}
        </>
      ) : null}
    </>
  );
}

// File: web/src/pages/following.page.tsx
// End of file
