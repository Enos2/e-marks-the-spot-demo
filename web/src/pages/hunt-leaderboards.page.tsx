
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/hunt-leaderboards.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   A combined competitive rankings dashboard for treasure hunts.
 *
 * DETAILED EXPLANATION:
 *   - Displays combined standings across accessible hunts.
 *   - Shows points, checkpoint finds, first-place finishes and podiums.
 *   - Displays individual hunt leaderboards.
 *   - Supports search and active/ended hunt filters.
 *   - Highlights the signed-in user in the rankings.
 *   - Links to player profiles and individual hunts.
 *   - Supports manual refresh and partial leaderboard failures.
 *
 * PRIVACY:
 *   - Authenticated page.
 *   - Uses leaderboard entries returned by the server.
 *   - Does not expose private checkpoint coordinates or hidden locations.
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
  loadHuntLeaderboardHub,
  type HuntLeaderboard,
  type OverallPlayerRanking,
} from "../lib/hunt-leaderboards";

import type { PageRoute } from "../lib/page-registry";

import "../styles/hunt-leaderboards.css";

export const route: PageRoute = {
  path: "/hunt-leaderboards",
  access: "auth",
  title: "Hunt Leaderboards",
  nav: {
    label: "Leaderboards",
    order: 44,
  },
};

type HuntFilter = "all" | "active" | "ended";
type RankingTab = "overall" | "hunts";

const FILTERS: Array<{
  id: HuntFilter;
  label: string;
}> = [
  { id: "all", label: "All hunts" },
  { id: "active", label: "Active" },
  { id: "ended", label: "Ended" },
];

function formatNumber(value: number): string {
  return value.toLocaleString();
}

function formatRank(rank: number): string {
  if (rank === 1) return "1st";
  if (rank === 2) return "2nd";
  if (rank === 3) return "3rd";
  return `${rank}th`;
}

function medal(rank: number): string {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return `#${rank}`;
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <article className="hunt-leaderboard-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function OverallPlayerRow({
  player,
  position,
}: {
  player: OverallPlayerRanking;
  position: number;
}) {
  return (
    <article
      className={
        player.isMe
          ? "hunt-overall-row hunt-overall-row-me"
          : "hunt-overall-row"
      }
    >
      <div className="hunt-overall-rank">
        {medal(position)}
      </div>

      <div className="hunt-overall-person">
        <div className="hunt-overall-avatar">
          {player.avatarUrl ? (
            <img
              src={player.avatarUrl}
              alt=""
              loading="lazy"
            />
          ) : (
            <span>
              {player.displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
        </div>

        <div className="hunt-overall-person-name">
          <Link to={`/u/${player.username}`}>
            {player.displayName}
          </Link>

          <span>@{player.username}</span>

          {player.isMe ? (
            <small className="hunt-leaderboard-you">
              You
            </small>
          ) : null}
        </div>
      </div>

      <div className="hunt-overall-metric">
        <strong>{formatNumber(player.points)}</strong>
        <span>Points</span>
      </div>

      <div className="hunt-overall-metric">
        <strong>{formatNumber(player.checkpointsFound)}</strong>
        <span>Finds</span>
      </div>

      <div className="hunt-overall-metric">
        <strong>{formatNumber(player.firstPlaceFinishes)}</strong>
        <span>1st places</span>
      </div>

      <div className="hunt-overall-metric">
        <strong>{formatNumber(player.podiumFinishes)}</strong>
        <span>Podiums</span>
      </div>
    </article>
  );
}

function HuntRankingCard({
  leaderboard,
}: {
  leaderboard: HuntLeaderboard;
}) {
  const { hunt, entries, total, error } = leaderboard;

  return (
    <article className="hunt-leaderboard-card">
      <div className="hunt-leaderboard-card-head">
        <div className="hunt-leaderboard-card-title">
          <span
            className={
              hunt.status === "active"
                ? "hunt-leaderboard-status is-active"
                : "hunt-leaderboard-status is-ended"
            }
          >
            {hunt.status === "active" ? "LIVE" : "ENDED"}
          </span>

          <h2>{hunt.title}</h2>

          <p>
            Organised by {hunt.owner.displayName}
          </p>
        </div>

        <span className="hunt-leaderboard-player-count">
          {formatNumber(total)} players
        </span>
      </div>

      {error ? (
        <Notice kind="warn">
          This leaderboard could not be loaded. Open the hunt to try again.
        </Notice>
      ) : null}

      {!error && entries.length === 0 ? (
        <p className="hunt-leaderboard-empty">
          No ranked players have been recorded yet.
        </p>
      ) : null}

      {entries.length > 0 ? (
        <div className="hunt-leaderboard-table">
          {entries.slice(0, 10).map((entry) => (
            <div
              className={
                entry.isMe
                  ? "hunt-leaderboard-player is-me"
                  : "hunt-leaderboard-player"
              }
              key={entry.id}
            >
              <span className="hunt-leaderboard-player-rank">
                {medal(entry.rank)}
              </span>

              <div className="hunt-leaderboard-player-info">
                <Link to={`/u/${entry.username}`}>
                  {entry.displayName}
                </Link>

                <span>@{entry.username}</span>
              </div>

              <div className="hunt-leaderboard-player-score">
                <strong>{formatNumber(entry.points)}</strong>
                <span>points</span>
              </div>

              <div className="hunt-leaderboard-player-finds">
                {formatNumber(entry.found)} found
              </div>

              {entry.isMe ? (
                <span className="hunt-leaderboard-you">
                  You
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {entries.length > 10 ? (
        <p className="hunt-leaderboard-more">
          Showing the top 10 of {formatNumber(total)} players.
        </p>
      ) : null}

      <div className="hunt-leaderboard-card-footer">
        <Link
          to={`/hunts/${hunt.id}`}
          className="btn btn-secondary"
        >
          Open hunt
        </Link>
      </div>
    </article>
  );
}

export default function HuntLeaderboardsPage() {
  const [data, setData] = useState<Awaited<
    ReturnType<typeof loadHuntLeaderboardHub>
  > | null>(null);

  const [tab, setTab] = useState<RankingTab>("overall");
  const [filter, setFilter] = useState<HuntFilter>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await loadHuntLeaderboardHub();
      setData(result);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visibleHunts = useMemo(() => {
    if (!data) return [];

    const term = search.trim().toLowerCase();

    return data.hunts.filter((item) => {
      if (filter !== "all" && item.hunt.status !== filter) {
        return false;
      }

      if (!term) return true;

      return (
        item.hunt.title.toLowerCase().includes(term) ||
        item.hunt.owner.displayName.toLowerCase().includes(term)
      );
    });
  }, [data, filter, search]);

  const overallPlayers = data?.overall ?? [];

  const myRanking = overallPlayers.find(
    (player) => player.isMe,
  );

  const myPosition = myRanking
    ? overallPlayers.findIndex((player) => player.id === myRanking.id) + 1
    : 0;

  return (
    <div className="stack hunt-leaderboards-page">
      <PageHeader
        title="Hunt Leaderboards"
        subtitle="Compare your performance and see who is leading across your treasure hunts."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refresh()}
            disabled={loading}
          >
            Refresh rankings
          </button>
        }
      />

      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : null}

      {loading && !data ? (
        <Spinner label="Loading hunt rankings..." />
      ) : null}

      {data ? (
        <>
          <section className="hunt-leaderboard-summary">
            <StatCard
              label="Ranked hunts"
              value={formatNumber(data.loadedHunts)}
              detail={`${formatNumber(data.totalHunts)} eligible hunts`}
            />

            <StatCard
              label="Players ranked"
              value={formatNumber(data.totalPlayers)}
              detail="Across loaded leaderboards"
            />

            <StatCard
              label="Combined points"
              value={formatNumber(data.totalPoints)}
              detail="Points in returned rankings"
            />

            <StatCard
              label="Checkpoint finds"
              value={formatNumber(data.totalFinds)}
              detail="Finds in returned rankings"
            />
          </section>

          {myRanking ? (
            <section className="hunt-my-ranking">
              <div>
                <span>Your combined position</span>
                <strong>{formatRank(myPosition)}</strong>
                <small>
                  Across {formatNumber(myRanking.huntsRanked)} ranked hunts
                </small>
              </div>

              <div>
                <strong>{formatNumber(myRanking.points)}</strong>
                <span>Points</span>
              </div>

              <div>
                <strong>{formatNumber(myRanking.checkpointsFound)}</strong>
                <span>Checkpoints found</span>
              </div>

              <div>
                <strong>{formatNumber(myRanking.podiumFinishes)}</strong>
                <span>Podium finishes</span>
              </div>
            </section>
          ) : null}

          {data.failedHunts > 0 ? (
            <Notice kind="warn">
              {formatNumber(data.failedHunts)} hunt leaderboard(s) could not be loaded.
              The combined standings include only successfully loaded leaderboards.
            </Notice>
          ) : null}

          <section className="hunt-leaderboard-tabs">
            <button
              type="button"
              className={tab === "overall" ? "active" : ""}
              aria-pressed={tab === "overall"}
              onClick={() => setTab("overall")}
            >
              Overall rankings
            </button>

            <button
              type="button"
              className={tab === "hunts" ? "active" : ""}
              aria-pressed={tab === "hunts"}
              onClick={() => setTab("hunts")}
            >
              Individual hunts
            </button>
          </section>

          {tab === "overall" ? (
            <section className="hunt-overall-section">
              <div className="hunt-leaderboard-section-heading">
                <div>
                  <h2>Overall standings</h2>
                  <p>
                    Players are ranked by combined points, then first-place
                    finishes and checkpoint finds.
                  </p>
                </div>
              </div>

              <Notice kind="info">
                Overall standings aggregate the entries returned by each
                accessible hunt leaderboard. They are not a global ranking
                of every account on the platform.
              </Notice>

              {overallPlayers.length === 0 ? (
                <EmptyState
                  icon="🏆"
                  title="No rankings available yet"
                >
                  Rankings will appear when players start finding checkpoints
                  in your active or completed hunts.
                  <div className="hunt-leaderboard-empty-action">
                    <Link to="/hunts" className="btn btn-primary">
                      Explore hunts
                    </Link>
                  </div>
                </EmptyState>
              ) : (
                <div className="hunt-overall-list">
                  <div className="hunt-overall-header">
                    <span>Rank</span>
                    <span>Player</span>
                    <span>Points</span>
                    <span>Finds</span>
                    <span>1st places</span>
                    <span>Podiums</span>
                  </div>

                  {overallPlayers.map((player, index) => (
                    <OverallPlayerRow
                      key={player.id}
                      player={player}
                      position={index + 1}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : (
            <section className="hunt-individual-section">
              <div className="hunt-leaderboard-toolbar">
                <div>
                  <h2>Individual hunt rankings</h2>
                  <p>
                    See the leading players in each hunt.
                  </p>
                </div>

                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search hunts..."
                  aria-label="Search hunt leaderboards"
                />
              </div>

              <div className="hunt-leaderboard-filters">
                {FILTERS.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={
                      filter === item.id
                        ? "active"
                        : ""
                    }
                    aria-pressed={filter === item.id}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {visibleHunts.length === 0 ? (
                <EmptyState
                  icon="🔎"
                  title="No matching hunt rankings"
                >
                  Try another filter or search term.
                </EmptyState>
              ) : (
                <div className="hunt-leaderboard-grid">
                  {visibleHunts.map((item) => (
                    <HuntRankingCard
                      key={item.hunt.id}
                      leaderboard={item}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}

// File: web/src/pages/hunt-leaderboards.page.tsx
// End of file
