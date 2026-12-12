
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/trending.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Displays the community trending feed, allowing members to
 *   discover popular public marks with cursor-based pagination.
 *
 * DETAILED EXPLANATION:
 *   - Loads trending marks from the existing feed API.
 *   - Supports refresh and load-more pagination.
 *   - Prevents duplicate marks when appending pages.
 *   - Displays loading, empty and error states.
 *   - Uses the shared FeedMarkCard component.
 */

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import FeedMarkCard from "../components/FeedMarkCard";
import {
  EmptyState,
  LoadMore,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";
import { describeError } from "../lib/api";
import { feedApi, type FeedItem } from "../lib/feed-api";
import type { PageRoute } from "../lib/page-registry";
import "../styles/pages.css";

export const route: PageRoute = {
  path: "/trending",
  access: "auth",
  title: "Trending",
  nav: {
    label: "Trending",
    order: 21,
  },
};

export default function TrendingPage() {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async (cursor?: string) => {
    setLoading(true);
    setError(null);

    try {
      const page = await feedApi.trending({
        limit: 12,
        ...(cursor ? { cursor } : {}),
      });

      setItems((current) => {
        if (!cursor) return page.items;

        const existing = new Set(
          current.map((item) => item.mark.id),
        );

        return [
          ...current,
          ...page.items.filter(
            (item) => !existing.has(item.mark.id),
          ),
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
        title="Trending"
        subtitle="Explore the places, experiences and memories gaining attention across the community."
      />

      <div
        className="spread"
        style={{ marginBottom: 18 }}
      >
        <span className="muted small">
          Discover what's happening around the community.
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
            onClick={() => void loadFeed()}
          >
            Try again
          </button>
        </Notice>
      ) : null}

      {loading && items.length === 0 ? (
        <Spinner label="Loading trending discoveries..." />
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <EmptyState
          icon="🔥"
          title="Trending discoveries are on their way"
          action={
            <Link
              to="/explore"
              className="btn btn-primary"
            >
              Explore places
            </Link>
          }
        >
          There are no trending discoveries to show right now.
          Check back as the community shares more places and memories.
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
            onClick={() =>
              void loadFeed(nextCursor ?? undefined)
            }
          />

          {!loading && !nextCursor ? (
            <p
              className="muted small"
              style={{
                textAlign: "center",
                marginTop: 18,
              }}
            >
              You've reached the end of trending discoveries.
            </p>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/* End of file: web/src/pages/trending.page.tsx */
