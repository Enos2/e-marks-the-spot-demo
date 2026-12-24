
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/my-marks.page.tsx
 * STATUS: UPDATED - Bulk Mark Management.
 *
 * PURPOSE:
 *   Manage personal marks, trash, location privacy and bulk operations.
 *
 * DETAILED EXPLANATION:
 *   - Loads the authenticated user's own marks through the owner-scoped API.
 *   - Supports search, category and visibility filters with cursor pagination.
 *   - Supports selecting multiple loaded marks.
 *   - Supports bulk move-to-trash, restore and visibility changes.
 *   - Keeps permanent deletion as an individually confirmed operation.
 *   - Keeps exact-location privacy controls separate from visibility controls.
 *
 * SECURITY:
 *   All writes use authenticated server endpoints.
 *   The server remains responsible for ownership and permission checks.
 *   Selection in this page is not treated as an authorization mechanism.
 *
 * AI NOTE:
 *   The bulk endpoint accepts at most 100 IDs per request.
 *   Never send a mark ID to an owner-only endpoint without relying on
 *   the server's ownership validation.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import MarkCard from "../components/MarkCard";
import {
  EmptyState,
  LoadMore,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";
import { describeError } from "../lib/api";
import {
  marksApi,
  type Category,
  type PublicMark,
  type Visibility,
} from "../lib/endpoints";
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
type BulkAction = "delete" | "restore" | "set_visibility";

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
          <img
            src={thumbnailUrl(cover.url)}
            alt={cover.caption ?? mark.title}
            loading="lazy"
          />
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
          {categoryEmoji(mark.category)}{" "}
          {CATEGORY_LABEL[mark.category] ?? mark.category}
          {" · "}
          {formatDate(mark.visitedAt)}
          {" · "}
          {visibilityIcon(mark.visibility)}{" "}
          {VISIBILITY_LABEL[mark.visibility] ?? mark.visibility}
        </p>

        {mark.description ? (
          <p className="pre-wrap">{mark.description}</p>
        ) : null}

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
          This mark is in your trash. Restore it within 30 days or permanently
          delete it.
        </p>

        <div className="row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onRestore}
            disabled={busy}
          >
            {busy ? "Please wait..." : "Restore mark"}
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={onDelete}
            disabled={busy}
          >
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
            {categoryEmoji(mark.category)}{" "}
            {CATEGORY_LABEL[mark.category] ?? mark.category}
            {" · "}
            {formatDate(mark.visitedAt)}
          </span>
        </div>

        <span
          className={`chip ${
            hidden ? "chip-success" : "chip-warning"
          }`}
        >
          {hidden ? "Exact location hidden" : "Exact location enabled"}
        </span>
      </div>

      {mark.description ? (
        <p className="muted small">{mark.description}</p>
      ) : null}

      <div className="stack" style={{ gap: 5 }}>
        <strong className="small">
          {hidden
            ? "Approximate location sharing"
            : "Exact location sharing"}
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
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [bulkVisibility, setBulkVisibility] =
    useState<Visibility>("private");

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

        setItems((previous) =>
          cursor ? [...previous, ...page.items] : page.items,
        );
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
    setSelectedIds(new Set());
    setSuccess(null);
    void load();

    return () => {
      requestSequence.current += 1;
    };
  }, [load]);

  const isTrash = tab === "trash";
  const isPrivacy = tab === "privacy";
  const canSelect = !isPrivacy;

  const selectedCount = selectedIds.size;
  const allLoadedSelected =
    items.length > 0 &&
    items.every((mark) => selectedIds.has(mark.id));

  const hiddenCount = items.filter(
    (mark) => mark.hideExactLocation,
  ).length;

  const exposedCount = items.length - hiddenCount;

  function toggleSelected(id: string) {
    setSelectedIds((previous) => {
      const next = new Set(previous);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  function toggleSelectAllLoaded() {
    setSelectedIds((previous) => {
      const next = new Set(previous);

      if (allLoadedSelected) {
        for (const mark of items) {
          next.delete(mark.id);
        }
      } else {
        for (const mark of items) {
          next.add(mark.id);
        }
      }

      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function runBulkAction(
    action: BulkAction,
    nextVisibility?: Visibility,
  ) {
    const ids = Array.from(selectedIds);

    if (ids.length === 0 || bulkBusy) return;

    if (ids.length > 100) {
      setError(
        "The server accepts a maximum of 100 marks per bulk operation. Select fewer marks.",
      );
      return;
    }

    if (action === "delete") {
      const confirmed = window.confirm(
        `Move ${ids.length} selected mark(s) to the trash? You can restore them within 30 days.`,
      );

      if (!confirmed) return;
    }

    if (action === "restore") {
      const confirmed = window.confirm(
        `Restore ${ids.length} selected mark(s) from the trash?`,
      );

      if (!confirmed) return;
    }

    setBulkBusy(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await marksApi.bulk({
        ids,
        action,
        ...(action === "set_visibility" && nextVisibility
          ? { visibility: nextVisibility }
          : {}),
      });

      if (action === "delete" || action === "restore") {
        const changedIds = new Set(ids);

        setItems((previous) =>
          previous.filter((mark) => !changedIds.has(mark.id)),
        );
      } else {
        await load();
      }

      clearSelection();

      const actionLabel =
        action === "delete"
          ? "moved to the trash"
          : action === "restore"
            ? "restored"
            : `updated to ${VISIBILITY_LABEL[nextVisibility ?? "private"]}`;

      setSuccess(
        `${result.updated} of ${ids.length} selected mark(s) ${actionLabel}.`,
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBulkBusy(false);
    }
  }

  async function restoreMark(id: string) {
    setBusyId(id);
    setError(null);
    setSuccess(null);

    try {
      await marksApi.restore(id);
      setItems((previous) =>
        previous.filter((mark) => mark.id !== id),
      );
      setSelectedIds((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
      setSuccess("Mark restored successfully.");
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
    setSuccess(null);

    try {
      await marksApi.removePermanently(id);
      setItems((previous) =>
        previous.filter((mark) => mark.id !== id),
      );
      setSelectedIds((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
      setSuccess("Mark permanently deleted.");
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
    setSuccess(null);

    try {
      const result = await marksApi.update(mark.id, {
        hideExactLocation: nextValue,
      });

      setItems((previous) =>
        previous.map((item) =>
          item.id === mark.id ? result.mark : item,
        ),
      );

      setSuccess(
        nextValue
          ? "Exact location is now hidden for this mark."
          : "Exact location sharing is now enabled for this mark.",
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyId(null);
    }
  }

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
            <span className="card-icon" aria-hidden="true">
              🛡️
            </span>

            <div className="stack" style={{ gap: 3 }}>
              <h2 style={{ margin: 0 }}>
                Location privacy manager
              </h2>
              <p className="muted small" style={{ margin: 0 }}>
                Review and control exact-location sharing for your marks.
              </p>
            </div>
          </div>

          <Notice kind="info">
            Hiding an exact location replaces precise coordinates with an
            approximate location for viewers. It does not change who can see
            the mark. Your visibility setting remains in effect.
          </Notice>

          <div className="grid grid-2">
            <div className="card">
              <strong>{hiddenCount}</strong>
              <p className="muted small" style={{ margin: 0 }}>
                Hidden on this page
              </p>
            </div>

            <div className="card">
              <strong>{exposedCount}</strong>
              <p className="muted small" style={{ margin: 0 }}>
                Exact location enabled
              </p>
            </div>
          </div>

          <p className="muted small" style={{ margin: 0 }}>
            These counts cover the marks currently loaded on this page. Use
            Load more to review additional marks.
          </p>
        </section>
      ) : null}

      <div className="card stack">
        <div className="field">
          <label htmlFor="my-marks-search">
            Search your marks
          </label>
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
            <label htmlFor="my-marks-category">
              Category
            </label>
            <select
              id="my-marks-category"
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as Category | "")
              }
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
            <label htmlFor="my-marks-visibility">
              Visibility
            </label>
            <select
              id="my-marks-visibility"
              value={visibility}
              onChange={(event) =>
                setVisibility(event.target.value as Visibility | "")
              }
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

      {canSelect && items.length > 0 ? (
        <section className="card stack">
          <div className="row" style={{ alignItems: "center" }}>
            <div className="stack grow" style={{ gap: 3 }}>
              <strong>Bulk management</strong>
              <span className="muted small">
                {selectedCount} selected · {items.length} loaded
              </span>
            </div>

            <button
              type="button"
              className="btn btn-ghost"
              onClick={toggleSelectAllLoaded}
              disabled={bulkBusy || loading}
            >
              {allLoadedSelected
                ? "Deselect loaded"
                : "Select all loaded"}
            </button>
          </div>

          {selectedCount > 0 ? (
            <>
              <div className="row">
                {isTrash ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void runBulkAction("restore")}
                    disabled={bulkBusy}
                  >
                    {bulkBusy
                      ? "Processing..."
                      : `Restore ${selectedCount} selected`}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => void runBulkAction("delete")}
                    disabled={bulkBusy}
                  >
                    {bulkBusy
                      ? "Processing..."
                      : `Move ${selectedCount} to trash`}
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={clearSelection}
                  disabled={bulkBusy}
                >
                  Clear selection
                </button>
              </div>

              {!isTrash ? (
                <div className="row">
                  <div className="field grow">
                    <label htmlFor="bulk-visibility">
                      Change visibility of selected marks
                    </label>
                    <select
                      id="bulk-visibility"
                      value={bulkVisibility}
                      onChange={(event) =>
                        setBulkVisibility(
                          event.target.value as Visibility,
                        )
                      }
                      disabled={bulkBusy}
                    >
                      {VISIBILITIES.map((item) => (
                        <option key={item} value={item}>
                          {VISIBILITY_LABEL[item]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      void runBulkAction(
                        "set_visibility",
                        bulkVisibility,
                      )
                    }
                    disabled={bulkBusy}
                  >
                    Apply visibility
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <p className="muted small" style={{ margin: 0 }}>
              Select marks below to apply an action to multiple items.
            </p>
          )}

          <p className="muted small" style={{ margin: 0 }}>
            Select all loaded only selects marks currently displayed on this
            page. Load more to include additional marks.
          </p>
        </section>
      ) : null}

      {error ? <Notice kind="error">{error}</Notice> : null}
      {success ? <Notice kind="ok">{success}</Notice> : null}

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
          {items.map((mark) => (
            <div className="stack" key={mark.id}>
              {canSelect ? (
                <label className="row small">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(mark.id)}
                    onChange={() => toggleSelected(mark.id)}
                    disabled={bulkBusy}
                  />
                  <span>
                    Select <strong>{mark.title}</strong>
                  </span>
                </label>
              ) : null}

              {isTrash ? (
                <TrashedMarkCard
                  mark={mark}
                  busy={busyId === mark.id || bulkBusy}
                  onRestore={() => void restoreMark(mark.id)}
                  onDelete={() =>
                    void permanentlyDeleteMark(mark.id)
                  }
                />
              ) : isPrivacy ? (
                <LocationPrivacyCard
                  mark={mark}
                  busy={busyId === mark.id}
                  onToggle={() =>
                    void toggleLocationPrivacy(mark)
                  }
                />
              ) : (
                <MarkCard mark={mark} />
              )}
            </div>
          ))}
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
