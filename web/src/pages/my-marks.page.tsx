/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/my-marks.page.tsx
 * STATUS: UPDATED FILE - replaces an incorrectly duplicated Notifications page with the complete My Marks experience.
 *
 * PURPOSE:
 *   The authenticated member's personal mark library (/my-marks). Displays active marks and deleted marks in the trash.
 *
 * DETAILED EXPLANATION:
 *   - Loads the signed-in member's marks from the authenticated marks API.
 *   - Supports searching by text, filtering by category and visibility.
 *   - Uses cursor pagination to load additional marks.
 *   - Provides a separate trash view for marks deleted within the 30-day recovery period.
 *   - Allows the owner to restore trashed marks or permanently delete them.
 *   - Active marks use the shared MarkCard component.
 *   - Trashed marks are displayed without links to their unavailable detail pages.
 *   - Uses request sequencing to prevent older filter requests from overwriting newer results.
 *
 * CONNECTS TO:
 *   server/src/modules/marks/marks.ts,
 *   web/src/lib/endpoints.ts,
 *   web/src/components/MarkCard.tsx,
 *   web/src/components/ui.tsx,
 *   web/src/lib/format.ts.
 *
 * AI NOTE:
 *   Never expose another user's private marks here. The /marks/mine endpoint is authenticated and scoped to the current owner.
 *   Permanent deletion is irreversible and must always require explicit confirmation.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import MarkCard from "../components/MarkCard";
import { EmptyState, LoadMore, Notice, PageHeader, Spinner } from "../components/ui";
import { describeError } from "../lib/api";
import { marksApi, type Category, type PublicMark, type Visibility } from "../lib/endpoints";
import { CATEGORY_LABEL, categoryEmoji, formatDate, visibilityIcon, VISIBILITY_LABEL } from "../lib/format";
import { thumbnailUrl } from "../lib/format";
import type { PageRoute } from "../lib/page-registry";
import "../styles/marks.css";
import "../styles/pages.css";

export const route: PageRoute = {
  path: "/my-marks",
  access: "auth",
  title: "My Marks",
  nav: { label: "My Marks", order: 20 },
};

type MarksTab = "active" | "trash";

const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];
const VISIBILITIES: Visibility[] = ["private", "friends", "public"];

function TrashedMarkCard({
  mark,
  busy,
  onRestore,
  onDelete,
}: {
  mark: PublicMark;
  busy: boolean;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const cover = mark.media[0];

  return (
    <article className="card stack">
      {cover ? (
        <div className="mark-card-cover">
          <img src={thumbnailUrl(cover.url)} alt={cover.caption ?? mark.title} loading="lazy" />
        </div>
      ) : (
        <div className="row">
          <span className="card-icon" aria-hidden="true">
            {categoryEmoji(mark.category)}
          </span>
          <strong>{mark.title}</strong>
        </div>
      )}

      <div className="stack">
        <h3 style={{ margin: 0 }}>{mark.title}</h3>

        <p className="muted small" style={{ margin: 0 }}>
          {categoryEmoji(mark.category)} {CATEGORY_LABEL[mark.category] ?? mark.category}
          {" · "}
          {formatDate(mark.visitedAt)}
          {" · "}
          {visibilityIcon(mark.visibility)} {VISIBILITY_LABEL[mark.visibility] ?? mark.visibility}
        </p>

        {mark.description ? <p className="pre-wrap">{mark.description}</p> : null}

        {mark.tags.length > 0 ? (
          <div className="row">
            {mark.tags.slice(0, 5).map((tag) => (
              <span className="chip" key={tag}>
                #{tag}
              </span>
            ))}
          </div>
        ) : null}

        <p className="muted small">
          This mark is in your trash. Restore it within 30 days or permanently delete it.
        </p>

        <div className="row">
          <button type="button" className="btn btn-primary" onClick={onRestore} disabled={busy}>
            {busy ? "Please wait..." : "Restore mark"}
          </button>

          <button type="button" className="btn btn-ghost" onClick={onDelete} disabled={busy}>
            Permanently delete
          </button>
        </div>
      </div>
    </article>
  );
}

export default function MyMarksPage() {
  const [tab, setTab] = useState<MarksTab>("active");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [visibility, setVisibility] = useState<Visibility | "">("");

  const [items, setItems] = useState<PublicMark[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const requestSequence = useRef(0);

  const load = useCallback(
    async (cursor?: string) => {
      const requestId = ++requestSequence.current;

      setLoading(true);
      setError(null);

      try {
        const page = await marksApi.mine({
          limit: 20,
          trash: tab === "trash",
          ...(search.trim() ? { q: search.trim() } : {}),
          ...(category ? { category } : {}),
          ...(visibility ? { visibility } : {}),
          ...(cursor ? { cursor } : {}),
        });

        if (requestId !== requestSequence.current) return;

        setItems((previous) => (cursor ? [...previous, ...page.items] : page.items));
        setNextCursor(page.nextCursor);
      } catch (err) {
        if (requestId !== requestSequence.current) return;

        setError(describeError(err));

        if (!cursor) {
          setItems([]);
          setNextCursor(null);
        }
      } finally {
        if (requestId === requestSequence.current) {
          setLoading(false);
        }
      }
    },
    [tab, search, category, visibility],
  );

  useEffect(() => {
    void load();

    return () => {
      requestSequence.current += 1;
    };
  }, [load]);

  async function restoreMark(id: string) {
    setBusyId(id);
    setError(null);

    try {
      await marksApi.restore(id);
      setItems((previous) => previous.filter((mark) => mark.id !== id));
      void load();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function permanentlyDeleteMark(id: string) {
    const confirmed = window.confirm(
      "Permanently delete this mark? This cannot be undone, and its associated photos will also be removed.",
    );

    if (!confirmed) return;

    setBusyId(id);
    setError(null);

    try {
      await marksApi.removePermanently(id);
      setItems((previous) => previous.filter((mark) => mark.id !== id));
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyId(null);
    }
  }

  const isTrash = tab === "trash";

  return (
    <div className="stack">
      <PageHeader
        title="My Marks"
        subtitle="Your personal collection of places, experiences and memories."
        actions={
          <Link to="/marks/new" className="btn btn-primary">
            + Create a mark
          </Link>
        }
      />

      <div className="tabs" role="tablist" aria-label="Your marks">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "active"}
          className={`tab${tab === "active" ? " active" : ""}`}
          onClick={() => setTab("active")}
        >
          My marks
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "trash"}
          className={`tab${tab === "trash" ? " active" : ""}`}
          onClick={() => setTab("trash")}
        >
          Trash
        </button>
      </div>

      <div className="card stack">
        <div className="field">
          <label htmlFor="my-marks-search">Search your marks</label>
          <input
            id="my-marks-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search titles, descriptions and places..."
          />
        </div>

        <div className="row">
          <div className="field grow">
            <label htmlFor="my-marks-category">Category</label>
            <select
              id="my-marks-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as Category | "")}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {categoryEmoji(item)} {CATEGORY_LABEL[item]}
                </option>
              ))}
            </select>
          </div>

          <div className="field grow">
            <label htmlFor="my-marks-visibility">Visibility</label>
            <select
              id="my-marks-visibility"
              value={visibility}
              onChange={(event) => setVisibility(event.target.value as Visibility | "")}
            >
              <option value="">All visibility settings</option>
              {VISIBILITIES.map((item) => (
                <option key={item} value={item}>
                  {VISIBILITY_LABEL[item]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error ? <Notice kind="error">{error}</Notice> : null}

      {loading && items.length === 0 ? (
        <Spinner label={isTrash ? "Loading your trash..." : "Loading your marks..."} />
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <EmptyState
          icon={isTrash ? "🗑️" : "📍"}
          title={
            isTrash
              ? "Your trash is empty"
              : search.trim() || category || visibility
                ? "No matching marks"
                : "You haven't marked any places yet"
          }
          action={
            !isTrash ? (
              <Link to="/marks/new" className="btn btn-primary">
                Create your first mark
              </Link>
            ) : undefined
          }
        >
          {isTrash
            ? "Marks you delete will appear here for 30 days, giving you time to restore them."
            : "Save the places you visit, add photos and memories, and build your personal map of experiences."}
        </EmptyState>
      ) : null}

      {items.length > 0 ? (
        <div className="cards-grid">
          {items.map((mark) =>
            isTrash ? (
              <TrashedMarkCard
                key={mark.id}
                mark={mark}
                busy={busyId === mark.id}
                onRestore={() => void restoreMark(mark.id)}
                onDelete={() => void permanentlyDeleteMark(mark.id)}
              />
            ) : (
              <MarkCard key={mark.id} mark={mark} />
            ),
          )}
        </div>
      ) : null}

      <LoadMore
        hasMore={nextCursor !== null}
        loading={loading}
        onClick={() => void load(nextCursor ?? undefined)}
      />
    </div>
  );
}

// File: web/src/pages/my-marks.page.tsx
// End of file