
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/connections.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Central social connections page for managing followers, following,
 *   friends, and incoming follow requests.
 *
 * FEATURES:
 *   - View followers and remove unwanted followers.
 *   - View followed accounts and unfollow them.
 *   - View mutual friends.
 *   - Accept or reject incoming follow requests.
 *   - Cursor-based pagination.
 *   - Loading, empty, and error states.
 *   - Direct navigation to member profiles.
 *
 * CONNECTS TO:
 *   lib/auth.tsx, lib/endpoints.ts, components/ui.tsx.
 */

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar, EmptyState, LoadMore, Notice, Spinner, Tabs } from "../components/ui";
import { describeError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { socialApi, type PersonSummary } from "../lib/endpoints";
import type { PageRoute } from "../lib/page-registry";
import "../styles/pages.css";

export const route: PageRoute = {
  path: "/connections",
  access: "auth",
  title: "Connections",
  nav: { label: "Connections", order: 35 },
};

type ConnectionTab = "followers" | "following" | "friends" | "requests";

const connectionTabs: Array<{ id: ConnectionTab; label: string }> = [
  { id: "followers", label: "Followers" },
  { id: "following", label: "Following" },
  { id: "friends", label: "Friends" },
  { id: "requests", label: "Requests" },
];

export default function ConnectionsPage() {
  const { user } = useAuth();

  const [tab, setTab] = useState<ConnectionTab>("followers");
  const [people, setPeople] = useState<PersonSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<string[]>([]);

  const loadPeople = useCallback(
    async (cursor?: string) => {
      if (!user?.id) return;

      if (cursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setPeople([]);
        setNextCursor(null);
      }

      setError(null);

      try {
        const params = {
          limit: 20,
          ...(cursor ? { cursor } : {}),
        };

        let page;

        switch (tab) {
          case "followers":
            page = await socialApi.followers(user.id, params);
            break;

          case "following":
            page = await socialApi.following(user.id, params);
            break;

          case "friends":
            page = await socialApi.friends(params);
            break;

          case "requests":
            page = await socialApi.followRequests(params);
            break;
        }

        setPeople((previous) => {
          if (!cursor) return page.items;

          const existingIds = new Set(previous.map((person) => person.id));
          return [
            ...previous,
            ...page.items.filter((person) => !existingIds.has(person.id)),
          ];
        });

        setNextCursor(page.nextCursor);
      } catch (err) {
        setError(describeError(err));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [tab, user?.id],
  );

  useEffect(() => {
    void loadPeople();
  }, [loadPeople]);

  function markBusy(id: string, busy: boolean) {
    setBusyIds((previous) =>
      busy
        ? [...new Set([...previous, id])]
        : previous.filter((item) => item !== id),
    );
  }

  async function removeFollower(person: PersonSummary) {
    if (
      !window.confirm(
        `Remove @${person.username} from your followers?`,
      )
    ) {
      return;
    }

    markBusy(person.id, true);
    setMessage(null);

    try {
      await socialApi.removeFollower(person.id);

      setPeople((previous) =>
        previous.filter((item) => item.id !== person.id),
      );

      setMessage(`@${person.username} was removed from your followers.`);
    } catch (err) {
      setError(describeError(err));
    } finally {
      markBusy(person.id, false);
    }
  }

  async function unfollow(person: PersonSummary) {
    if (
      !window.confirm(
        `Are you sure you want to unfollow @${person.username}?`,
      )
    ) {
      return;
    }

    markBusy(person.id, true);
    setMessage(null);

    try {
      await socialApi.unfollow(person.id);

      setPeople((previous) =>
        previous.filter((item) => item.id !== person.id),
      );

      setMessage(`You unfollowed @${person.username}.`);
    } catch (err) {
      setError(describeError(err));
    } finally {
      markBusy(person.id, false);
    }
  }

  async function respondToRequest(
    person: PersonSummary,
    accepted: boolean,
  ) {
    markBusy(person.id, true);
    setMessage(null);

    try {
      if (accepted) {
        await socialApi.acceptRequest(person.id);
        setMessage(`You are now connected with @${person.username}.`);
      } else {
        await socialApi.rejectRequest(person.id);
        setMessage(`The request from @${person.username} was declined.`);
      }

      setPeople((previous) =>
        previous.filter((item) => item.id !== person.id),
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      markBusy(person.id, false);
    }
  }

  const emptyContent: Record<ConnectionTab, { icon: string; title: string; description: string }> = {
    followers: {
      icon: "👥",
      title: "No followers yet",
      description: "When people follow you, they will appear here.",
    },
    following: {
      icon: "➕",
      title: "You are not following anyone",
      description: "Discover interesting people and follow their journeys.",
    },
    friends: {
      icon: "🤝",
      title: "No mutual connections yet",
      description: "Friends are people who follow you and whom you follow back.",
    },
    requests: {
      icon: "📩",
      title: "No pending requests",
      description: "Incoming follow requests will appear here.",
    },
  };

  const empty = emptyContent[tab];

  if (!user) {
    return <Spinner label="Loading your account..." />;
  }

  return (
    <div className="stack">
      <section className="page-heading">
        <div>
          <h1>Your connections</h1>
          <p className="muted">
            Manage the people you connect with on E Marks the Spot.
          </p>
        </div>
      </section>

      {message ? <Notice kind="info">{message}</Notice> : null}
      {error ? <Notice kind="info">{error}</Notice> : null}

      <Tabs<ConnectionTab>
        tabs={connectionTabs}
        active={tab}
        onChange={(nextTab) => {
          setMessage(null);
          setError(null);
          setTab(nextTab);
        }}
      />

      {loading ? (
        <Spinner label="Loading connections..." />
      ) : people.length === 0 && !error ? (
        <EmptyState icon={empty.icon} title={empty.title}>
          {empty.description}
          <div style={{ marginTop: 14 }}>
            <Link to="/explore" className="btn btn-primary">
              Discover people
            </Link>
          </div>
        </EmptyState>
      ) : (
        <section className="card stack">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>
              {connectionTabs.find((item) => item.id === tab)?.label}
            </h2>
            <span className="muted small">
              {people.length} loaded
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
                    <Avatar person={person} size={46} />

                    <div style={{ minWidth: 0 }}>
                      <Link to={`/u/${person.username}`}>
                        <strong>{person.displayName}</strong>
                      </Link>

                      <div className="muted small">
                        @{person.username}
                      </div>
                    </div>
                  </div>

                  <div
                    className="row"
                    style={{ gap: 8, flexWrap: "wrap" }}
                  >
                    {tab === "followers" ? (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() => void removeFollower(person)}
                      >
                        Remove
                      </button>
                    ) : null}

                    {tab === "following" ? (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() => void unfollow(person)}
                      >
                        Unfollow
                      </button>
                    ) : null}

                    {tab === "requests" ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() =>
                            void respondToRequest(person, true)
                          }
                        >
                          Accept
                        </button>

                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={busy}
                          onClick={() =>
                            void respondToRequest(person, false)
                          }
                        >
                          Decline
                        </button>
                      </>
                    ) : null}

                    <Link
                      to={`/u/${person.username}`}
                      className="btn btn-ghost"
                    >
                      Profile
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          <LoadMore
            hasMore={nextCursor !== null}
            loading={loadingMore}
            onClick={() =>
              void loadPeople(nextCursor ?? undefined)
            }
          />
        </section>
      )}
    </div>
  );
}

// File: web/src/pages/connections.page.tsx
// End of file
