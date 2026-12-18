
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/bulk-marks.page.tsx
 * STATUS: NEW FILE - adds comprehensive bulk mark management.
 *
 * PURPOSE:
 *   Provides a dedicated workspace for managing multiple personal marks
 *   without opening and editing each mark individually.
 *
 * DETAILED EXPLANATION:
 *   - Loads the authenticated member's active marks or trash.
 *   - Supports text search and pagination.
 *   - Allows selection of individual marks.
 *   - Allows selection of all currently loaded marks.
 *   - Supports bulk deletion of active marks.
 *   - Supports bulk restoration of trashed marks.
 *   - Supports bulk visibility changes.
 *   - Limits each operation to the server's 100-mark maximum.
 *   - Clears completed selections after successful operations.
 *   - Displays operation results and errors.
 *
 * SECURITY:
 *   - All data is retrieved through authenticated marksApi endpoints.
 *   - All bulk operations are checked against server-side ownership.
 *   - The server remains responsible for validating mark IDs.
 *   - Permanent deletion is intentionally not exposed here.
 *   - Bulk deletion moves marks to trash and remains recoverable.
 *
 * CONNECTS TO:
 *   lib/endpoints.ts
 *   lib/api.ts
 *   lib/page-registry.ts
 *   styles/marks.css
 *   styles/pages.css
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Link,
} from "react-router-dom";

import {
  EmptyState,
  LoadMore,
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
  type Visibility,
} from "../lib/endpoints";

import {
  CATEGORY_LABEL,
  VISIBILITY_LABEL,
  categoryEmoji,
  formatDate,
  visibilityIcon,
} from "../lib/format";

import type {
  PageRoute,
} from "../lib/page-registry";

import "../styles/marks.css";
import "../styles/pages.css";

/* ------------------------------------------------------------------ */
/* Page registration                                                    */
/* ------------------------------------------------------------------ */

export const route: PageRoute = {
  path: "/marks/manage",
  access: "auth",
  title: "Bulk mark manager",

  nav: {
    label: "Bulk mark manager",
    order: 21,
  },
};

/* ------------------------------------------------------------------ */
/* Types                                                                */
/* ------------------------------------------------------------------ */

type MarkMode = "active" | "trash";

type BulkAction =
  | "delete"
  | "restore"
  | "set_visibility";

const MAX_BULK_SELECTION = 100;

const VISIBILITIES: Visibility[] = [
  "private",
  "friends",
  "public",
];

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

function markDescription(mark: PublicMark): string {
  return [
    CATEGORY_LABEL[mark.category] ?? mark.category,
    formatDate(mark.visitedAt),
    `${mark.tags.length} tags`,
  ].join(" · ");
}

/* ------------------------------------------------------------------ */
/* Mark selection card                                                  */
/* ------------------------------------------------------------------ */

function SelectableMark({
  mark,
  selected,
  disabled,
  onToggle,
  mode,
}: {
  mark: PublicMark;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
  mode: MarkMode;
}) {
  return (
    <article
      className="card"
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 14,
        padding: 16,
        borderColor: selected
          ? "var(--brand)"
          : "var(--border)",
      }}
    >
      <input
        type="checkbox"
        checked={selected}
        disabled={disabled}
        onChange={onToggle}
        aria-label={`Select ${mark.title}`}
        style={{
          width: 20,
          height: 20,
          flexShrink: 0,
          marginTop: 4,
        }}
      />

      <div
        style={{
          fontSize: 28,
          flexShrink: 0,
        }}
        aria-hidden="true"
      >
        {categoryEmoji(mark.category)}
      </div>

      <div
        className="stack"
        style={{
          flex: 1,
          minWidth: 0,
          gap: 5,
        }}
      >
        <div className="spread">
          <strong
            style={{
              overflowWrap: "anywhere",
            }}
          >
            {mark.title}
          </strong>

          {selected ? (
            <span className="badge">
              Selected
            </span>
          ) : null}
        </div>

        <p
          className="muted small"
          style={{ margin: 0 }}
        >
          {markDescription(mark)}
        </p>

        <p
          className="muted small"
          style={{ margin: 0 }}
        >
          {visibilityIcon(mark.visibility)}
          {" "}
          {VISIBILITY_LABEL[mark.visibility]}
        </p>

        {mode === "trash" ? (
          <p
            className="muted small"
            style={{ margin: 0 }}
          >
            This mark is in your trash and may be restored
            within the recovery period.
          </p>
        ) : null}

        <div className="row">
          <Link
            to={`/marks/${mark.id}`}
            className="btn btn-ghost"
          >
            View mark
          </Link>
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Main page                                                            */
/* ------------------------------------------------------------------ */

export default function BulkMarksPage() {
  const [mode, setMode] =
    useState<MarkMode>("active");

  const [search, setSearch] =
    useState("");

  const [items, setItems] =
    useState<PublicMark[]>([]);

  const [nextCursor, setNextCursor] =
    useState<string | null>(null);

  const [selected, setSelected] =
    useState<Set<string>>(new Set());

  const [visibility, setVisibility] =
    useState<Visibility>("private");

  const [loading, setLoading] =
    useState(true);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [message, setMessage] =
    useState<string | null>(null);

  const requestSequence = useRef(0);

  /* -------------------------------------------------------------- */
  /* Load marks                                                       */
  /* -------------------------------------------------------------- */

  const load = useCallback(
    async (cursor?: string) => {
      const requestId =
        ++requestSequence.current;

      setLoading(true);
      setError(null);

      try {
        const page = await marksApi.mine({
          limit: 100,
          trash: mode === "trash",

          ...(search.trim()
            ? { q: search.trim() }
            : {}),

          ...(cursor
            ? { cursor }
            : {}),
        });

        if (
          requestId !== requestSequence.current
        ) {
          return;
        }

        setItems((previous) =>
          cursor
            ? [
                ...previous,
                ...page.items.filter(
                  (item) =>
                    !previous.some(
                      (existing) =>
                        existing.id === item.id,
                    ),
                ),
              ]
            : page.items,
        );

        setNextCursor(page.nextCursor);

        setSelected(new Set());
      } catch (err) {
        if (
          requestId !== requestSequence.current
        ) {
          return;
        }

        setError(describeError(err));

        if (!cursor) {
          setItems([]);
          setNextCursor(null);
        }
      } finally {
        if (
          requestId === requestSequence.current
        ) {
          setLoading(false);
        }
      }
    },
    [mode, search],
  );

  useEffect(() => {
    setItems([]);
    setSelected(new Set());
    setNextCursor(null);

    void load();

    return () => {
      requestSequence.current += 1;
    };
  }, [load]);

  /* -------------------------------------------------------------- */
  /* Selection                                                        */
  /* -------------------------------------------------------------- */

  const allSelected = useMemo(
    () =>
      items.length > 0 &&
      items.every(
        (item) => selected.has(item.id),
      ),
    [items, selected],
  );

  function toggleSelection(id: string) {
    setSelected((previous) => {
      const next = new Set(previous);

      if (next.has(id)) {
        next.delete(id);
        return next;
      }

      if (
        next.size >= MAX_BULK_SELECTION
      ) {
        return previous;
      }

      next.add(id);

      return next;
    });

    setError(null);
    setMessage(null);
  }

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
      return;
    }

    setSelected(
      new Set(
        items
          .slice(0, MAX_BULK_SELECTION)
          .map((item) => item.id),
      ),
    );

    setError(null);
    setMessage(null);
  }

  function clearSelection() {
    setSelected(new Set());
    setError(null);
    setMessage(null);
  }

  /* -------------------------------------------------------------- */
  /* Bulk operations                                                  */
  /* -------------------------------------------------------------- */

  async function executeBulkAction(
    action: BulkAction,
  ) {
    if (selected.size === 0) {
      setError(
        "Select at least one mark first.",
      );
      return;
    }

    if (
      selected.size > MAX_BULK_SELECTION
    ) {
      setError(
        "You can manage a maximum of 100 marks per operation.",
      );
      return;
    }

    if (
      action === "delete" &&
      !window.confirm(
        `Move ${selected.size} selected marks to trash? You can restore them within 30 days.`,
      )
    ) {
      return;
    }

    const ids = Array.from(selected);

    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      const result = await marksApi.bulk({
        ids,
        action,

        ...(action === "set_visibility"
          ? { visibility }
          : {}),
      });

      setSelected(new Set());

      setMessage(
        `${result.updated} of ${ids.length} selected marks were successfully ${
          action === "delete"
            ? "moved to trash"
            : action === "restore"
              ? "restored"
              : "updated"
        }.`,
      );

      await load();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  /* -------------------------------------------------------------- */
  /* Derived values                                                   */
  /* -------------------------------------------------------------- */

  const selectedCount = selected.size;

  const activeMode = mode === "active";

  const emptyTitle =
    mode === "trash"
      ? "Your trash is empty"
      : "No marks found";

  /* -------------------------------------------------------------- */
  /* Render                                                           */
  /* -------------------------------------------------------------- */

  return (
    <div className="stack">
      <PageHeader
        title="Bulk mark manager"
        subtitle="Manage multiple marks together instead of opening them one at a time."
        actions={
          <Link
            to="/my-marks"
            className="btn btn-secondary"
          >
            My marks
          </Link>
        }
      />

      <section className="card stack">
        <div className="row">
          <span
            className="card-icon"
            aria-hidden="true"
          >
            ☑️
          </span>

          <div className="stack" style={{ gap: 3 }}>
            <h2 style={{ margin: 0 }}>
              Batch operations
            </h2>

            <p
              className="muted small"
              style={{ margin: 0 }}
            >
              Select marks and apply one operation
              to all of them.
            </p>
          </div>
        </div>

        <div className="grid grid-2">
          <div className="card">
            <strong>
              {items.length.toLocaleString()}
            </strong>

            <p
              className="muted small"
              style={{ margin: 0 }}
            >
              Currently loaded
            </p>
          </div>

          <div className="card">
            <strong>
              {selectedCount}
            </strong>

            <p
              className="muted small"
              style={{ margin: 0 }}
            >
              Selected
            </p>
          </div>
        </div>

        <p
          className="muted small"
          style={{ margin: 0 }}
        >
          Each operation supports up to
          {" "}
          {MAX_BULK_SELECTION}
          {" "}marks. Selecting all applies to
          currently loaded marks only.
        </p>
      </section>

      <div
        className="tabs"
        role="tablist"
        aria-label="Mark management mode"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeMode}
          className={
            `tab${activeMode ? " active" : ""}`
          }
          onClick={() => {
            setMode("active");
            clearSelection();
          }}
        >
          Active marks
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={!activeMode}
          className={
            `tab${!activeMode ? " active" : ""}`
          }
          onClick={() => {
            setMode("trash");
            clearSelection();
          }}
        >
          Trash
        </button>
      </div>

      <section className="card stack">
        <div className="field">
          <label htmlFor="bulk-mark-search">
            Search marks
          </label>

          <input
            id="bulk-mark-search"
            type="search"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            placeholder="Search titles, descriptions and places..."
          />
        </div>

        <div className="spread">
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              disabled={
                busy ||
                items.length === 0
              }
            />

            <strong>
              Select all loaded marks
            </strong>
          </label>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={clearSelection}
            disabled={
              selectedCount === 0 ||
              busy
            }
          >
            Clear selection
          </button>
        </div>
      </section>

      {error ? (
        <Notice kind="error">
          {error}
        </Notice>
      ) : null}

      {message ? (
        <Notice kind="success">
          {message}
        </Notice>
      ) : null}

      {loading && items.length === 0 ? (
        <Spinner label="Loading your marks..." />
      ) : null}

      {!loading && items.length === 0 && !error ? (
        <EmptyState
          icon="📍"
          title={emptyTitle}
        >
          {mode === "trash"
            ? "Marks you move to trash will appear here."
            : "Try another search or create your first mark."}
        </EmptyState>
      ) : null}

      <div className="stack">
        {items.map((mark) => (
          <SelectableMark
            key={mark.id}
            mark={mark}
            mode={mode}
            selected={selected.has(mark.id)}
            disabled={
              busy ||
              (
                !selected.has(mark.id) &&
                selectedCount >= MAX_BULK_SELECTION
              )
            }
            onToggle={() =>
              toggleSelection(mark.id)
            }
          />
        ))}
      </div>

      <LoadMore
        hasMore={nextCursor !== null}
        loading={loading}
        onClick={() =>
          void load(nextCursor ?? undefined)
        }
      />

      {selectedCount > 0 ? (
        <section className="card stack">
          <div className="spread">
            <h2 style={{ margin: 0 }}>
              Selected marks
            </h2>

            <span className="badge">
              {selectedCount} / {MAX_BULK_SELECTION}
            </span>
          </div>

          {activeMode ? (
            <>
              <div className="field">
                <label htmlFor="bulk-visibility">
                  New visibility
                </label>

                <select
                  id="bulk-visibility"
                  value={visibility}
                  onChange={(event) =>
                    setVisibility(
                      event.target.value as Visibility,
                    )
                  }
                  disabled={busy}
                >
                  {VISIBILITIES.map((item) => (
                    <option
                      key={item}
                      value={item}
                    >
                      {VISIBILITY_LABEL[item]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    void executeBulkAction(
                      "set_visibility",
                    )
                  }
                  disabled={busy}
                >
                  Change visibility
                </button>

                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    void executeBulkAction("delete")
                  }
                  disabled={busy}
                >
                  Move to trash
                </button>
              </div>
            </>
          ) : (
            <div className="row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  void executeBulkAction("restore")
                }
                disabled={busy}
              >
                Restore selected marks
              </button>
            </div>
          )}

          {busy ? (
            <p
              className="muted small"
              style={{ margin: 0 }}
            >
              Processing your selected marks...
            </p>
          ) : null}
        </section>
      ) : null}

      <p
        className="muted small"
        style={{ textAlign: "center" }}
      >
        Bulk deletion moves marks to trash. Permanent
        deletion remains available through the individual
        trash management workflow.
      </p>
    </div>
  );
}

// File: web/src/pages/bulk-marks.page.tsx
// End of file
