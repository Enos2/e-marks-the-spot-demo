
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/CollectionCollaboration.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Provides collection collaboration controls:
 *   - Owners invite members by username.
 *   - Owners view accepted collaborators and pending invitations.
 *   - Owners remove collaborators or cancel invitations.
 *   - Members accept or decline incoming invitations.
 *
 * SECURITY:
 *   Backend permissions remain authoritative.
 *   This component does not grant access by itself.
 */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { describeError } from "../lib/api";
import {
  collectionsApi,
  type CollectionCollaborator,
  type CollectionInvitation,
} from "../lib/collections-api";
import { Notice, Spinner } from "./ui";

interface CollectionCollaborationPanelProps {
  collectionId: string;
}

export function CollectionCollaborationPanel({
  collectionId,
}: CollectionCollaborationPanelProps) {
  const [username, setUsername] = useState("");
  const [collaborators, setCollaborators] = useState<CollectionCollaborator[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [workingUser, setWorkingUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadCollaborators = useCallback(async () => {
    setLoading(true);

    try {
      const result = await collectionsApi.collaborators(collectionId);
      setCollaborators(result.collaborators);
      setError(null);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [collectionId]);

  useEffect(() => {
    void loadCollaborators();
  }, [loadCollaborators]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanUsername = username.trim();

    if (cleanUsername.length < 3) {
      setError("Enter a valid username.");
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      const result = await collectionsApi.invite(collectionId, cleanUsername);

      setUsername("");
      setMessage(`Invitation sent to @${result.member.username}.`);

      await loadCollaborators();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function removeCollaborator(member: CollectionCollaborator) {
    const isPending = member.status === "pending";

    const confirmed = window.confirm(
      isPending
        ? `Cancel the invitation sent to @${member.username}?`
        : `Remove @${member.username} from this collection?`,
    );

    if (!confirmed) return;

    setWorkingUser(member.id);
    setError(null);
    setMessage(null);

    try {
      await collectionsApi.removeCollaborator(collectionId, member.id);

      setCollaborators((previous) =>
        previous.filter((item) => item.id !== member.id),
      );

      setMessage(
        isPending
          ? `Invitation to @${member.username} cancelled.`
          : `@${member.username} was removed from this collection.`,
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setWorkingUser(null);
    }
  }

  const accepted = collaborators.filter(
    (member) => member.status === "accepted",
  );

  const pending = collaborators.filter(
    (member) => member.status === "pending",
  );

  return (
    <section className="card stack">
      <div className="stack">
        <div>
          <h2 style={{ margin: 0 }}>Collaborators</h2>
          <p className="muted small">
            Invite other members to contribute marks to this collection.
            You remain the collection owner and control its settings.
          </p>
        </div>

        <form className="row" onSubmit={invite}>
          <input
            className="grow"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter a member's username"
            aria-label="Member username"
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9_]+"
            required
          />

          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || username.trim().length < 3}
          >
            {busy ? "Sending..." : "Invite"}
          </button>
        </form>

        {error ? <Notice kind="error">{error}</Notice> : null}
        {message ? <Notice kind="ok">{message}</Notice> : null}
      </div>

      <div className="stack">
        <div className="row">
          <h3 style={{ margin: 0 }}>Accepted members</h3>
          <span className="badge">{accepted.length}</span>
        </div>

        {loading ? (
          <Spinner label="Loading collaborators..." />
        ) : accepted.length === 0 ? (
          <p className="muted small">
            No collaborators yet. Invite someone to contribute.
          </p>
        ) : (
          accepted.map((member) => (
            <div className="collection-pick" key={member.id}>
              {member.avatarUrl ? (
                <img
                  src={member.avatarUrl}
                  alt=""
                  width={40}
                  height={40}
                  style={{
                    borderRadius: "50%",
                    objectFit: "cover",
                  }}
                />
              ) : (
                <span className="badge" aria-hidden="true">
                  {member.username.slice(0, 1).toUpperCase()}
                </span>
              )}

              <span className="grow" style={{ minWidth: 0 }}>
                <strong>{member.displayName}</strong>
                <br />
                <span className="muted small">@{member.username}</span>
              </span>

              <span className="badge">Collaborator</span>

              <button
                type="button"
                className="btn btn-ghost"
                disabled={workingUser === member.id}
                onClick={() => void removeCollaborator(member)}
              >
                {workingUser === member.id ? "Removing..." : "Remove"}
              </button>
            </div>
          ))
        )}
      </div>

      <div className="stack">
        <div className="row">
          <h3 style={{ margin: 0 }}>Pending invitations</h3>
          <span className="badge">{pending.length}</span>
        </div>

        {!loading && pending.length === 0 ? (
          <p className="muted small">No pending invitations.</p>
        ) : (
          pending.map((member) => (
            <div className="collection-pick" key={member.id}>
              <span className="grow">
                <strong>{member.displayName}</strong>
                <br />
                <span className="muted small">@{member.username}</span>
              </span>

              <span className="badge">Pending</span>

              <button
                type="button"
                className="btn btn-ghost"
                disabled={workingUser === member.id}
                onClick={() => void removeCollaborator(member)}
              >
                {workingUser === member.id ? "Cancelling..." : "Cancel"}
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

/**
 * Incoming invitations are displayed independently of collection detail.
 * A member must be able to respond before gaining access to a private
 * collection.
 */
export function CollectionInvitationsPanel() {
  const [invitations, setInvitations] = useState<CollectionInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingInvitation, setWorkingInvitation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadInvitations = useCallback(async () => {
    setLoading(true);

    try {
      const result = await collectionsApi.invitations();
      setInvitations(result.invitations);
      setError(null);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  async function respond(
    invitation: CollectionInvitation,
    action: "accept" | "decline",
  ) {
    setWorkingInvitation(invitation.id);
    setError(null);
    setMessage(null);

    try {
      await collectionsApi.respondToInvitation(invitation.id, action);

      setInvitations((previous) =>
        previous.filter((item) => item.id !== invitation.id),
      );

      setMessage(
        action === "accept"
          ? `You joined "${invitation.collection.title}".`
          : `You declined the invitation to "${invitation.collection.title}".`,
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setWorkingInvitation(null);
    }
  }

  if (loading && invitations.length === 0) {
    return <Spinner label="Loading collection invitations..." />;
  }

  if (!loading && invitations.length === 0 && !error && !message) {
    return null;
  }

  return (
    <section className="card stack">
      <div>
        <h2 style={{ margin: 0 }}>Collection invitations</h2>
        <p className="muted small">
          Other members have invited you to contribute to their collections.
        </p>
      </div>

      {error ? <Notice kind="error">{error}</Notice> : null}
      {message ? <Notice kind="ok">{message}</Notice> : null}

      {invitations.map((invitation) => (
        <div className="collection-pick" key={invitation.id}>
          {invitation.owner.avatarUrl ? (
            <img
              src={invitation.owner.avatarUrl}
              alt=""
              width={42}
              height={42}
              style={{
                borderRadius: "50%",
                objectFit: "cover",
              }}
            />
          ) : (
            <span className="badge" aria-hidden="true">
              {invitation.owner.username.slice(0, 1).toUpperCase()}
            </span>
          )}

          <span className="grow" style={{ minWidth: 0 }}>
            <strong>{invitation.collection.title}</strong>
            <br />
            <span className="muted small">
              Invited by {invitation.owner.displayName} (@
              {invitation.owner.username})
            </span>
            <br />
            <Link
              to={`/collections/${invitation.collection.id}`}
              className="small"
            >
              View collection
            </Link>
          </span>

          <button
            type="button"
            className="btn btn-primary"
            disabled={workingInvitation === invitation.id}
            onClick={() => void respond(invitation, "accept")}
          >
            Accept
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            disabled={workingInvitation === invitation.id}
            onClick={() => void respond(invitation, "decline")}
          >
            Decline
          </button>
        </div>
      ))}
    </section>
  );
}

// File: web/src/components/CollectionCollaboration.tsx

export default CollectionCollaborationPanel;
