
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/blocked.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Allows members to review and manage accounts they have blocked.
 *
 * FEATURES:
 *   - List blocked accounts.
 *   - Unblock accounts.
 *   - Open member profiles.
 *   - Display when an account was blocked.
 *   - Loading, error, and empty states.
 *
 * CONNECTS TO:
 *   lib/auth.tsx, lib/endpoints.ts, components/ui.tsx.
 */

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar, EmptyState, Notice, Spinner } from "../components/ui";
import { describeError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { socialApi, type PersonSummary } from "../lib/endpoints";
import type { PageRoute } from "../lib/page-registry";
import "../styles/pages.css";

interface BlockedPerson extends PersonSummary {
  blockedAt: string;
}

export const route: PageRoute = {
  path: "/blocked",
  access: "auth",
  title: "Blocked Accounts",
  nav: { label: "Blocked", order: 95 },
};

export default function BlockedPage() {
  const { user } = useAuth();

  const [people, setPeople] = useState<BlockedPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<string[]>([]);

  const loadBlocked = useCallback(async () => {
    if (!user?.id) return;

    setLoading(true);
    setError(null);

    try {
      const result = await socialApi.blocks();
      setPeople(result.items);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadBlocked();
  }, [loadBlocked]);

  async function unblock(person: BlockedPerson) {
    if (
      !window.confirm(
        `Unblock @${person.username}? They may be able to see your public content and interact with you again.`,
      )
    ) {
      return;
    }

    setBusyIds((previous) => [...previous, person.id]);
    setError(null);
    setMessage(null);

    try {
      await socialApi.unblock(person.id);

      setPeople((previous) =>
        previous.filter((item) => item.id !== person.id),
      );

      setMessage(`@${person.username} has been unblocked.`);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyIds((previous) =>
        previous.filter((id) => id !== person.id),
      );
    }
  }

  if (!user) {
    return <Spinner label="Loading your account..." />;
  }

  return (
    <div className="stack">
      <section className="page-heading">
        <div>
          <h1>Blocked accounts</h1>
          <p className="muted">
            Manage accounts you have blocked. Unblocking restores the
            possibility of interacting with each other.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void loadBlocked()}
          disabled={loading}
        >
          Refresh
        </button>
      </section>

      {message ? <Notice kind="info">{message}</Notice> : null}
      {error ? <Notice kind="info">{error}</Notice> : null}

      {loading ? (
        <Spinner label="Loading blocked accounts..." />
      ) : people.length === 0 && !error ? (
        <EmptyState icon="🛡️" title="No blocked accounts">
          You have not blocked anyone. Accounts you block will appear here
          so you can manage them later.

          <div style={{ marginTop: 14 }}>
            <Link to="/explore" className="btn btn-primary">
              Explore people
            </Link>
          </div>
        </EmptyState>
      ) : (
        <section className="card stack">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>Your blocked list</h2>
            <span className="muted small">
              {people.length} {people.length === 1 ? "account" : "accounts"}
            </span>
          </div>

          <div className="stack">
            {people.map((person) => {
              const busy = busyIds.includes(person.id);

              return (
                <div
                  className="person-row"
                  key={person.id}
                  style={{
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    className="row"
                    style={{ alignItems: "center", gap: 12, minWidth: 0 }}
                  >
                    <Avatar person={person} size={48} />

                    <div style={{ minWidth: 0 }}>
                      <Link to={`/u/${person.username}`}>
                        <strong>{person.displayName}</strong>
                      </Link>

                      <div className="muted small">
                        @{person.username}
                      </div>

                      <div className="muted small">
                        Blocked{" "}
                        {new Date(person.blockedAt).toLocaleDateString(
                          undefined,
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          },
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <Link
                      to={`/u/${person.username}`}
                      className="btn btn-ghost"
                    >
                      Profile
                    </Link>

                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy}
                      onClick={() => void unblock(person)}
                    >
                      {busy ? "Unblocking..." : "Unblock"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

// File: web/src/pages/blocked.page.tsx
// End of file
