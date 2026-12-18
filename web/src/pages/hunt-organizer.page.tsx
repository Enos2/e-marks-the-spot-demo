
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/hunt-organizer.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   A central workspace for members who create and manage treasure hunts.
 *
 * DETAILED EXPLANATION:
 *   - Displays all hunts owned by the current member.
 *   - Shows hunt status, dates, player totals and pending approvals.
 *   - Allows organizers to inspect participant rosters.
 *   - Allows the creator to approve requests and change player roles.
 *   - Supports announcements to active hunt participants.
 *   - Supports starting and ending hunts through existing endpoints.
 *
 * SECURITY:
 *   - Only the creator's hunts are loaded.
 *   - The server validates every management action.
 *   - No checkpoint coordinates or private player location is displayed.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import {
  Avatar,
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import { describeError } from "../lib/api";

import {
  huntsApi,
  type HuntMember,
} from "../lib/endpoints";

import {
  formatOrganizerDate,
  huntStatusLabel,
  loadOrganizerOverview,
  memberRoleLabel,
  organizerStats,
  type OrganizerHunt,
} from "../lib/hunt-organizer";

import type { PageRoute } from "../lib/page-registry";

import "../styles/hunt-organizer.css";

export const route: PageRoute = {
  path: "/hunt-organizer",
  access: "auth",
  title: "Hunt Organizer",
  nav: {
    label: "Hunt Organizer",
    order: 43,
  },
};

type StatusFilter = "all" | "draft" | "active" | "ended";

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`organizer-status organizer-status-${status}`}>
      {huntStatusLabel(status)}
    </span>
  );
}

function HuntCard({
  item,
  selected,
  onSelect,
}: {
  item: OrganizerHunt;
  selected: boolean;
  onSelect: () => void;
}) {
  const pending = item.members.filter(
    (member) => member.status === "requested",
  ).length;

  const players = item.members.filter(
    (member) =>
      member.status === "active" && member.role === "player",
  ).length;

  return (
    <article
      className={`organizer-hunt-card${selected ? " selected" : ""}`}
    >
      <div className="organizer-hunt-heading">
        <StatusBadge status={item.hunt.status} />

        {pending > 0 ? (
          <span className="organizer-pending-count">
            {pending} pending
          </span>
        ) : null}
      </div>

      <h3>
        <Link to={`/hunts/${item.hunt.id}`}>
          {item.hunt.title}
        </Link>
      </h3>

      <p className="organizer-hunt-description">
        {item.hunt.description || "No description added."}
      </p>

      <div className="organizer-hunt-facts">
        <span>{players} active players</span>
        <span>{item.hunt.counts.checkpoints} checkpoints</span>
        <span>{item.hunt.counts.players} total members</span>
      </div>

      <div className="organizer-hunt-date">
        {item.hunt.startsAt
          ? `Starts ${formatOrganizerDate(item.hunt.startsAt)}`
          : "No start date set"}
      </div>

      <div className="organizer-hunt-actions">
        <button
          type="button"
          className="btn btn-secondary"
          aria-pressed={selected}
          onClick={onSelect}
        >
          {selected ? "Selected" : "Manage participants"}
        </button>

        <Link
          to={`/hunts/${item.hunt.id}`}
          className="btn btn-ghost"
        >
          Open hunt
        </Link>
      </div>
    </article>
  );
}

function MemberRow({
  member,
  owner,
  busy,
  onApprove,
  onRemove,
  onRole,
}: {
  member: HuntMember;
  owner: boolean;
  busy: boolean;
  onApprove: (member: HuntMember) => void;
  onRemove: (member: HuntMember) => void;
  onRole: (member: HuntMember) => void;
}) {
  return (
    <div className="organizer-member-row">
      <Avatar person={member} size={42} />

      <div className="organizer-member-info">
        <Link to={`/u/${member.username}`}>
          <strong>{member.displayName}</strong>
        </Link>

        <span className="muted small">
          @{member.username} · {memberRoleLabel(member.role)}
        </span>

        <span className="muted small">
          {member.status} · {member.points} points
        </span>
      </div>

      <div className="organizer-member-actions">
        {member.status === "requested" ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => onApprove(member)}
          >
            Approve
          </button>
        ) : null}

        {owner &&
        member.status === "active" &&
        member.role !== "owner" ? (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => onRole(member)}
          >
            {member.role === "organizer"
              ? "Make player"
              : "Make organiser"}
          </button>
        ) : null}

        {(member.role === "player" || owner) &&
        member.role !== "owner" ? (
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => onRemove(member)}
          >
            Remove
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function HuntOrganizerPage() {
  const [items, setItems] = useState<OrganizerHunt[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [filter, setFilter] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [announcement, setAnnouncement] = useState("");
  const [announcementTitle, setAnnouncementTitle] = useState("");

  const refresh = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);

    setError(null);

    try {
      const result = await loadOrganizerOverview();
      setItems(result.hunts);

      if (result.errors.length > 0) {
        setError(
          `${result.errors.length} participant roster(s) could not be loaded. You can still manage the other hunts.`,
        );
      }

      setSelectedId((previous) => {
        if (previous && result.hunts.some((item) => item.hunt.id === previous)) {
          return previous;
        }

        return result.hunts[0]?.hunt.id ?? null;
      });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const stats = useMemo(() => organizerStats(items), [items]);

  const filtered = useMemo(
    () =>
      items.filter(
        (item) => filter === "all" || item.hunt.status === filter,
      ),
    [items, filter],
  );

  const selected = items.find(
    (item) => item.hunt.id === selectedId,
  ) ?? null;

  async function runAction(
    action: () => Promise<unknown>,
    success: string,
  ) {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      await action();
      setNotice(success);
      await refresh(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  function approve(member: HuntMember) {
    if (!selected) return;

    void runAction(
      () => huntsApi.approveMember(selected.hunt.id, member.id),
      `${member.displayName} has been approved.`,
    );
  }

  function remove(member: HuntMember) {
    if (!selected) return;

    if (!window.confirm(
      `Remove ${member.displayName} from "${selected.hunt.title}"?`,
    )) {
      return;
    }

    void runAction(
      () => huntsApi.removeMember(selected.hunt.id, member.id),
      `${member.displayName} has been removed from the hunt.`,
    );
  }

  function changeRole(member: HuntMember) {
    if (!selected) return;

    const nextRole =
      member.role === "organizer" ? "player" : "organizer";

    if (!window.confirm(
      `Change ${member.displayName}'s role to ${memberRoleLabel(nextRole)}?`,
    )) {
      return;
    }

    void runAction(
      () =>
        huntsApi.setMemberRole(
          selected.hunt.id,
          member.id,
          nextRole,
        ),
      `${member.displayName}'s role has been updated.`,
    );
  }

  async function sendAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selected) return;

    const body = announcement.trim();
    const title = announcementTitle.trim();

    if (!body) return;

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const result = await huntsApi.announce(
        selected.hunt.id,
        body,
        title || undefined,
      );

      setAnnouncement("");
      setAnnouncementTitle("");

      setNotice(
        `Announcement sent to ${result.notified} participant${
          result.notified === 1 ? "" : "s"
        }.`,
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function changeHuntStatus(action: "start" | "end") {
    if (!selected) return;

    const title = selected.hunt.title;

    const confirmed = window.confirm(
      action === "start"
        ? `Start "${title}" now? Players will be able to play the hunt.`
        : `End "${title}" now? This will close the hunt for active play.`,
    );

    if (!confirmed) return;

    await runAction(
      () =>
        action === "start"
          ? huntsApi.start(selected.hunt.id)
          : huntsApi.end(selected.hunt.id),
      action === "start"
        ? "The hunt has been started."
        : "The hunt has been ended.",
    );
  }

  if (loading && items.length === 0) {
    return <Spinner label="Loading your organizer dashboard..." />;
  }

  return (
    <div className="stack organizer-page">
      <PageHeader
        title="Hunt Organizer"
        subtitle="Manage your treasure hunts, participants and announcements."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void refresh(true)}
              disabled={refreshing}
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            <Link to="/hunts/new" className="btn btn-primary">
              Create hunt
            </Link>
          </>
        }
      />

      {error ? <Notice kind="warn">{error}</Notice> : null}
      {notice ? <Notice kind="ok">{notice}</Notice> : null}

      <section className="organizer-stats">
        <article>
          <strong>{stats.totalHunts}</strong>
          <span>Total hunts</span>
        </article>

        <article>
          <strong>{stats.activeHunts}</strong>
          <span>Live hunts</span>
        </article>

        <article>
          <strong>{stats.activePlayers}</strong>
          <span>Active players</span>
        </article>

        <article>
          <strong>{stats.pendingApprovals}</strong>
          <span>Pending approvals</span>
        </article>
      </section>

      <section className="organizer-section">
        <div className="organizer-section-heading">
          <div>
            <h2>Your hunts</h2>
            <p className="muted small">
              Select a hunt to manage its participants and operations.
            </p>
          </div>

          <label className="organizer-filter">
            <span className="muted small">Filter</span>
            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as StatusFilter)
              }
            >
              <option value="all">All hunts</option>
              <option value="draft">Drafts</option>
              <option value="active">Live</option>
              <option value="ended">Ended</option>
            </select>
          </label>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon="🧭"
            title="No hunts in this view"
          >
            Create a hunt or change the selected filter.
          </EmptyState>
        ) : (
          <div className="organizer-hunt-grid">
            {filtered.map((item) => (
              <HuntCard
                key={item.hunt.id}
                item={item}
                selected={selectedId === item.hunt.id}
                onSelect={() => setSelectedId(item.hunt.id)}
              />
            ))}
          </div>
        )}
      </section>

      {selected ? (
        <section className="organizer-section organizer-management">
          <div className="organizer-section-heading">
            <div>
              <span className="muted small">Selected hunt</span>
              <h2>{selected.hunt.title}</h2>
              <p className="muted small">
                {selected.hunt.owner.displayName} ·{" "}
                {selected.hunt.counts.checkpoints} checkpoints
              </p>
            </div>

            <Link
              to={`/hunts/${selected.hunt.id}`}
              className="btn btn-secondary"
            >
              Open full hunt
            </Link>
          </div>

          <div className="organizer-lifecycle">
            <div>
              <strong>Hunt status</strong>
              <StatusBadge status={selected.hunt.status} />
            </div>

            <div className="organizer-lifecycle-actions">
              {selected.hunt.status === "draft" ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || selected.hunt.counts.checkpoints < 1}
                  onClick={() => void changeHuntStatus("start")}
                >
                  Start hunt
                </button>
              ) : null}

              {selected.hunt.status === "active" ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={() => void changeHuntStatus("end")}
                >
                  End hunt
                </button>
              ) : null}
            </div>
          </div>

          {selected.hunt.status === "draft" &&
          selected.hunt.counts.checkpoints < 1 ? (
            <Notice kind="warn">
              Add at least one checkpoint before starting this hunt.
            </Notice>
          ) : null}

          <div className="organizer-subsection">
            <h3>Participants</h3>

            {selected.membersError ? (
              <Notice kind="error">
                {selected.membersError}
              </Notice>
            ) : null}

            {!selected.membersError &&
            selected.members.length === 0 ? (
              <EmptyState
                icon="👥"
                title="No participants yet"
              >
                Participants and join requests will appear here.
              </EmptyState>
            ) : null}

            <div className="organizer-member-list">
              {selected.members.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  owner={selected.hunt.me.isOwner}
                  busy={busy}
                  onApprove={approve}
                  onRemove={remove}
                  onRole={changeRole}
                />
              ))}
            </div>
          </div>

          {selected.hunt.me.isManager ? (
            <form
              className="organizer-announcement"
              onSubmit={(event) => void sendAnnouncement(event)}
            >
              <h3>Send an announcement</h3>

              <p className="muted small">
                Send a notification to active participants in this hunt.
              </p>

              <div className="field">
                <label htmlFor="organizer-announcement-title">
                  Title (optional)
                </label>

                <input
                  id="organizer-announcement-title"
                  type="text"
                  maxLength={100}
                  value={announcementTitle}
                  onChange={(event) =>
                    setAnnouncementTitle(event.target.value)
                  }
                  placeholder="Hunt update"
                  disabled={busy}
                />
              </div>

              <div className="field">
                <label htmlFor="organizer-announcement-body">
                  Message
                </label>

                <textarea
                  id="organizer-announcement-body"
                  rows={3}
                  maxLength={300}
                  value={announcement}
                  onChange={(event) =>
                    setAnnouncement(event.target.value)
                  }
                  placeholder="Write an update for your participants..."
                  required
                  disabled={busy}
                />

                <span className="muted small">
                  {announcement.length}/300 characters
                </span>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy || !announcement.trim()}
              >
                Send announcement
              </button>
            </form>
          ) : null}
        </section>
      ) : null}

      <p className="organizer-footer-note">
        Management actions are checked by the server. The dashboard only
        displays information your account is allowed to access.
      </p>
    </div>
  );
}

// File: web/src/pages/hunt-organizer.page.tsx
// End of file
