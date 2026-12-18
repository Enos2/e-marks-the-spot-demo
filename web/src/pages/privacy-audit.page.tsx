
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/privacy-audit.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Gives members one place to inspect and manage mark privacy and sharing.
 *
 * DETAILED EXPLANATION:
 *   - Summarizes public, friends-only and private marks.
 *   - Identifies non-private marks without hidden exact locations.
 *   - Identifies marks with shared trails.
 *   - Lists active share links and allows their revocation.
 *   - Supports changing an individual mark's visibility.
 *   - Provides filters for focused privacy reviews.
 *
 * PRIVACY:
 *   - Authenticated route.
 *   - Audits only the current member's marks.
 *   - Never displays exact coordinates or share tokens.
 */

import {
  useCallback,
  useEffect,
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

import { describeError } from "../lib/api";

import {
  changeMarkVisibility,
  loadPrivacyAudit,
  revokeMarkShareLink,
  summarizePrivacyAudit,
  type PrivacyAuditMark,
} from "../lib/privacy-audit";

import type {
  Visibility,
} from "../lib/endpoints";

import { formatDateTime } from "../lib/format";

import type { PageRoute } from "../lib/page-registry";

import "../styles/privacy-audit.css";

export const route: PageRoute = {
  path: "/privacy-audit",
  access: "auth",
  title: "Privacy Audit",
  nav: {
    label: "Privacy Audit",
    order: 38,
  },
};

type AuditFilter =
  | "all"
  | "public"
  | "friends"
  | "private"
  | "location"
  | "trails"
  | "links";

const FILTERS: Array<{
  id: AuditFilter;
  label: string;
}> = [
  { id: "all", label: "All marks" },
  { id: "public", label: "Public" },
  { id: "friends", label: "Friends-only" },
  { id: "private", label: "Private" },
  { id: "location", label: "Location review" },
  { id: "trails", label: "Shared trails" },
  { id: "links", label: "Active share links" },
];

const VISIBILITY_LABELS: Record<Visibility, string> = {
  private: "Private",
  friends: "Friends",
  public: "Public",
};

function visibilityClass(
  visibility: Visibility,
): string {
  return `privacy-visibility privacy-visibility-${visibility}`;
}

function matchesFilter(
  entry: PrivacyAuditMark,
  filter: AuditFilter,
): boolean {
  const { mark, shares } = entry;

  switch (filter) {
    case "public":
      return mark.visibility === "public";

    case "friends":
      return mark.visibility === "friends";

    case "private":
      return mark.visibility === "private";

    case "location":
      return (
        mark.visibility !== "private" &&
        !mark.hideExactLocation
      );

    case "trails":
      return mark.trail.shared;

    case "links":
      return shares.some((share) => share.active);

    default:
      return true;
  }
}

function SummaryCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <article className="privacy-summary-card">
      <span>{label}</span>
      <strong>{value.toLocaleString()}</strong>
      <small>{detail}</small>
    </article>
  );
}

function ShareLinkRow({
  entry,
  shareId,
  expiresAt,
  views,
  onRevoke,
  busy,
}: {
  entry: PrivacyAuditMark;
  shareId: string;
  expiresAt: string;
  views: number;
  onRevoke: (markId: string, shareId: string) => void;
  busy: boolean;
}) {
  return (
    <div className="privacy-share-row">
      <div className="privacy-share-details">
        <strong>Active share link</strong>

        <span className="muted small">
          Expires {formatDateTime(expiresAt)}
        </span>

        <span className="muted small">
          {views.toLocaleString()} recorded views
        </span>
      </div>

      <button
        type="button"
        className="btn btn-danger btn-small"
        disabled={busy}
        onClick={() => onRevoke(entry.mark.id, shareId)}
      >
        {busy ? "Revoking..." : "Revoke link"}
      </button>
    </div>
  );
}

function AuditCard({
  entry,
  busy,
  onVisibilityChange,
  onRevokeShare,
  busyShareId,
}: {
  entry: PrivacyAuditMark;
  busy: boolean;
  onVisibilityChange: (
    markId: string,
    visibility: Visibility,
  ) => void;
  onRevokeShare: (
    markId: string,
    shareId: string,
  ) => void;
  busyShareId: string | null;
}) {
  const { mark, shares, sharesError } = entry;

  const activeShares = shares.filter(
    (share) => share.active,
  );

  const locationWarning =
    mark.visibility !== "private" &&
    !mark.hideExactLocation;

  return (
    <article className="privacy-audit-card">
      <div className="privacy-audit-card-header">
        <div className="privacy-audit-title">
          <h2>{mark.title}</h2>

          <span className="muted small">
            {mark.placeName || "Place not specified"}
          </span>

          <span className="muted small">
            Visited {formatDateTime(mark.visitedAt)}
          </span>
        </div>

        <span className={visibilityClass(mark.visibility)}>
          {VISIBILITY_LABELS[mark.visibility]}
        </span>
      </div>

      <div className="privacy-audit-flags">
        {locationWarning ? (
          <span className="privacy-flag privacy-flag-warning">
            <span aria-hidden="true">⚠</span>
            Exact location is not hidden
          </span>
        ) : (
          <span className="privacy-flag privacy-flag-safe">
            <span aria-hidden="true">✓</span>
            Exact location protected or private
          </span>
        )}

        {mark.trail.shared ? (
          <span className="privacy-flag privacy-flag-warning">
            Shared trail
          </span>
        ) : (
          <span className="privacy-flag">
            Trail not shared
          </span>
        )}

        {sharesError ? (
          <span className="privacy-flag privacy-flag-warning">
            Share-link status unavailable
          </span>
        ) : (
          <span className="privacy-flag">
            {activeShares.length} active share links
          </span>
        )}
      </div>

      <div className="privacy-audit-controls">
        <label htmlFor={`visibility-${mark.id}`}>
          Mark visibility
        </label>

        <select
          id={`visibility-${mark.id}`}
          value={mark.visibility}
          disabled={busy}
          onChange={(event) =>
            onVisibilityChange(
              mark.id,
              event.target.value as Visibility,
            )
          }
        >
          <option value="private">Private</option>
          <option value="friends">Friends</option>
          <option value="public">Public</option>
        </select>

        <Link
          className="btn btn-secondary btn-small"
          to={`/marks/${mark.id}`}
        >
          Open mark
        </Link>
      </div>

      {activeShares.length > 0 ? (
        <section className="privacy-share-section">
          <h3>Active share links</h3>

          {activeShares.map((share) => (
            <ShareLinkRow
              key={share.id}
              entry={entry}
              shareId={share.id}
              expiresAt={share.expiresAt}
              views={share.views}
              onRevoke={onRevokeShare}
              busy={busyShareId === share.id}
            />
          ))}
        </section>
      ) : null}
    </article>
  );
}

export default function PrivacyAuditPage() {
  const [entries, setEntries] = useState<PrivacyAuditMark[]>([]);
  const [filter, setFilter] = useState<AuditFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyMarkId, setBusyMarkId] = useState<string | null>(null);
  const [busyShareId, setBusyShareId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await loadPrivacyAudit();
      setEntries(result);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const summary = useMemo(
    () => summarizePrivacyAudit(entries),
    [entries],
  );

  const visibleEntries = useMemo(
    () => entries.filter(
      (entry) => matchesFilter(entry, filter),
    ),
    [entries, filter],
  );

  async function updateVisibility(
    markId: string,
    visibility: Visibility,
  ) {
    const current = entries.find(
      (entry) => entry.mark.id === markId,
    );

    if (!current || current.mark.visibility === visibility) {
      return;
    }

    setBusyMarkId(markId);
    setError(null);
    setNotice(null);

    try {
      const updated = await changeMarkVisibility(
        markId,
        visibility,
      );

      setEntries((previous) =>
        previous.map((entry) =>
          entry.mark.id === markId
            ? { ...entry, mark: updated }
            : entry,
        ),
      );

      setNotice(
        `"${updated.title}" is now ${VISIBILITY_LABELS[visibility].toLowerCase()}.`,
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyMarkId(null);
    }
  }

  async function revokeShare(
    markId: string,
    shareId: string,
  ) {
    setBusyShareId(shareId);
    setError(null);
    setNotice(null);

    try {
      await revokeMarkShareLink(markId, shareId);

      setEntries((previous) =>
        previous.map((entry) =>
          entry.mark.id === markId
            ? {
                ...entry,
                shares: entry.shares.map((share) =>
                  share.id === shareId
                    ? {
                        ...share,
                        active: false,
                        revokedAt: new Date().toISOString(),
                      }
                    : share,
                ),
              }
            : entry,
        ),
      );

      setNotice("The share link has been revoked.");
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyShareId(null);
    }
  }

  return (
    <div className="stack privacy-audit-page">
      <PageHeader
        title="Privacy & Sharing Audit"
        subtitle="Review what your marks expose and manage the links you have shared."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refresh()}
            disabled={loading}
          >
            Refresh audit
          </button>
        }
      />

      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : null}

      {notice ? (
        <Notice kind="success">{notice}</Notice>
      ) : null}

      {loading && entries.length === 0 ? (
        <Spinner label="Auditing your marks and share links..." />
      ) : null}

      {!loading && entries.length === 0 && !error ? (
        <EmptyState
          icon="🔐"
          title="No marks to audit"
        >
          Once you create marks, this page will help you review their
          privacy settings and active share links.
        </EmptyState>
      ) : null}

      {entries.length > 0 ? (
        <>
          <section className="privacy-summary-grid">
            <SummaryCard
              label="Total marks"
              value={summary.totalMarks}
              detail="Marks in your account"
            />

            <SummaryCard
              label="Public"
              value={summary.publicMarks}
              detail="Visible to everyone"
            />

            <SummaryCard
              label="Friends-only"
              value={summary.friendsMarks}
              detail="Visible to accepted friends"
            />

            <SummaryCard
              label="Private"
              value={summary.privateMarks}
              detail="Private marks"
            />

            <SummaryCard
              label="Location review"
              value={summary.exposedLocationMarks}
              detail="Non-private marks without hidden exact locations"
            />

            <SummaryCard
              label="Shared trails"
              value={summary.sharedTrailMarks}
              detail="Marks with trail sharing enabled"
            />

            <SummaryCard
              label="Active share links"
              value={summary.activeShareLinks}
              detail="Links that have not been revoked"
            />

            <SummaryCard
              label="Marks with links"
              value={summary.marksWithActiveLinks}
              detail="Marks with at least one active link"
            />
          </section>

          <section className="privacy-audit-guidance">
            <strong>Review these settings carefully</strong>
            <p>
              A public mark can reveal its place and other visible details.
              Hidden exact-location settings and trail-sharing settings are
              separate controls. Revoking a share link does not change the
              mark's normal visibility.
            </p>
          </section>

          <section className="privacy-filter-panel">
            <div>
              <h2>Review your marks</h2>
              <p className="muted small">
                Filter the audit to focus on a particular privacy setting.
              </p>
            </div>

            <div className="privacy-filter-list">
              {FILTERS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={
                    filter === item.id
                      ? "privacy-filter active"
                      : "privacy-filter"
                  }
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {visibleEntries.length === 0 ? (
            <EmptyState
              icon="✓"
              title="No matching marks"
            >
              There are no marks matching this audit filter.
            </EmptyState>
          ) : (
            <div className="privacy-audit-list">
              {visibleEntries.map((entry) => (
                <AuditCard
                  key={entry.mark.id}
                  entry={entry}
                  busy={busyMarkId === entry.mark.id}
                  onVisibilityChange={updateVisibility}
                  onRevokeShare={revokeShare}
                  busyShareId={busyShareId}
                />
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

// File: web/src/pages/privacy-audit.page.tsx
// End of file
