
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/my-marks.page.tsx
 * STATUS: UPDATED - My Marks, Trash and Location Privacy Manager.
 *
 * PURPOSE:
 *   Manage personal marks, recover deleted marks and review exact-location privacy.
 *
 * SECURITY:
 *   All mark operations use authenticated, owner-scoped API endpoints.
 *   Location privacy changes are persisted by the server.
 *   Permanent deletion always requires explicit confirmation.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import MarkCard from "../components/MarkCard";
import { EmptyState, LoadMore, Notice, PageHeader, Spinner } from "../components/ui";
import { describeError } from "../lib/api";
import { marksApi, type Category, type PublicMark, type Visibility } from "../lib/endpoints";
import {
  CATEGORY_LABEL,
  categoryEmoji,
  formatDate,
  visibilityIcon,
  VISIBILITY_LABEL,
  thumbnailUrl,
} from "../lib/format";
import type { PageRoute } from "../lib/page-registry";
import "../styles/marks.css";
import "../styles/pages.css";

export const route: PageRoute = {
  path: "/my-marks",
  access: "auth",
  title: "My Marks",
  nav: { label: "My Marks", order: 20 },
};

type MarksTab = "active" | "trash" | "privacy";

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
              <span className="chip" key={tag}>#{tag}</span>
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

function LocationPrivacyCard({
  mark,
  busy,
  onToggle,
}: {
  mark: PublicMark;
  busy: boolean;
  onToggle: () => void;
}) {
  const hidden = mark.hideExactLocation;

  return (
    <article className="card stack">
      <div className="row" style={{ alignItems: "flex-start" }}>
        <span className="card-icon" aria-hidden="true">
          {hidden ? "🛡️" : "📍"}
        </span>
        <div className="stack grow" style={{ gap: 4 }}>
          <strong>{mark.title}</strong>
          <span className="muted small">
            {categoryEmoji(mark.category)} {CATEGORY_LABEL[mark.category] ?? mark.category}
            {" · "}
            {formatDate(mark.visitedAt)}
          </span>
        </div>
        <span className={`chip ${hidden ? "chip-success" : "chip-warning"}`}>
          {hidden ? "Exact location hidden" : "Exact location enabled"}
        </span>
      </div>

      {mark.description ? (
        <p className="muted small">{mark.description}</p>
      ) : null}

      <div className="stack" style={{ gap: 5 }}>
        <strong className="small">
          {hidden ? "Approximate location sharing" : "Exact location sharing"}
        </strong>
        <p className="muted small" style={{ margin: 0 }}>
          {hidden
            ? "People who can view this mark receive an approximate location instead of its exact coordinates."
            : "The exact location may be visible to people permitted to view this mark. Your mark's visibility setting still applies."}
        </p>
      </div>

      <div className="row">
        <Link to={`/marks/${mark.id}`} className="btn btn-ghost">
          View mark
        </Link>
        <button
          type="button"
          className={hidden ? "btn btn-ghost" : "btn btn-primary"}
          onClick={onToggle}
          disabled={busy}
        >
          {busy
            ? "Saving..."
            : hidden
              ? "Allow exact location"
              : "Hide exact location"}
        </button>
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

  async function toggleLocationPrivacy(mark: PublicMark) {
    const nextValue = !mark.hideExactLocation;

    setBusyId(mark.id);
    setError(null);

    try {
      const result = await marksApi.update(mark.id, {
        hideExactLocation: nextValue,
      });

      setItems((previous) =>
        previous.map((item) =>
          item.id === mark.id ? result.mark : item,
        ),
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyId(null);
    }
  }

  const isTrash = tab === "trash";
  const isPrivacy = tab === "privacy";

  const hiddenCount = items.filter((mark) => mark.hideExactLocation).length;
  const exposedCount = items.length - hiddenCount;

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

        <button
          type="button"
          role="tab"
          aria-selected={tab === "privacy"}
          className={`tab${tab === "privacy" ? " active" : ""}`}
          onClick={() => setTab("privacy")}
        >
          Location privacy
        </button>
      </div>

      {isPrivacy ? (
        <section className="card stack">
          <div className="row" style={{ alignItems: "center" }}>
            <span className="card-icon" aria-hidden="true">🛡️</span>
            <div className="stack" style={{ gap: 3 }}>
              <h2 style={{ margin: 0 }}>Location privacy manager</h2>
              <p className="muted small" style={{ margin: 0 }}>
                Review and control exact-location sharing for your marks.
              </p>
            </div>
          </div>

          <Notice kind="info">
            Hiding an exact location replaces precise coordinates with an approximate
            location for viewers. It does not change who can see the mark.
            Your visibility setting remains in effect.
          </Notice>

          <div className="grid grid-2">
            <div className="card">
              <strong>{hiddenCount}</strong>
              <p className="muted small" style={{ margin: 0 }}>Hidden on this page</p>
            </div>
            <div className="card">
              <strong>{exposedCount}</strong>
              <p className="muted small" style={{ margin: 0 }}>Exact location enabled</p>
            </div>
          </div>

          <p className="muted small" style={{ margin: 0 }}>
            These counts cover the marks currently loaded on this page. Use Load more
            to review additional marks.
          </p>
        </section>
      ) : null}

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
        <Spinner
          label={
            isTrash
              ? "Loading your trash..."
              : isPrivacy
                ? "Loading location privacy..."
                : "Loading your marks..."
          }
        />
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <EmptyState
          icon={isTrash ? "🗑️" : isPrivacy ? "🛡️" : "📍"}
          title={
            isTrash
              ? "Your trash is empty"
              : search.trim() || category || visibility
                ? "No matching marks"
                : isPrivacy
                  ? "No marks to review"
                  : "You haven't marked any places yet"
          }
          action={
            !isTrash && !isPrivacy ? (
              <Link to="/marks/new" className="btn btn-primary">
                Create your first mark
              </Link>
            ) : undefined
          }
        >
          {isTrash
            ? "Marks you delete will appear here for 30 days, giving you time to restore them."
            : isPrivacy
              ? "Your active marks will appear here so you can manage their exact-location privacy."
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
            ) : isPrivacy ? (
              <LocationPrivacyCard
                key={mark.id}
                mark={mark}
                busy={busyId === mark.id}
                onToggle={() => void toggleLocationPrivacy(mark)}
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
