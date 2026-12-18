
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/achievements.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Personal achievement centre at /achievements.
 *
 * DETAILED EXPLANATION:
 *   - Shows total achievement completion.
 *   - Shows earned badges and upcoming milestones.
 *   - Filters achievements by category and earned status.
 *   - Shows achievement distribution by tier.
 *   - Displays the travel statistics behind the achievements.
 *   - Uses the authenticated marks statistics endpoint.
 *
 * PRIVACY:
 *   - Authenticated route.
 *   - Uses only the signed-in user's aggregate mark statistics.
 *   - Does not display private mark details or exact coordinates.
 */

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import AchievementCard from "../components/AchievementCard";

import {
  calculateAchievements,
  earnedAchievements,
  nextAchievements,
  summarizeAchievements,
  type AchievementCategory,
} from "../lib/achievements";

import { marksApi } from "../lib/endpoints";
import { formatDate, formatDistance } from "../lib/format";
import { useAsync } from "../lib/hooks";

import type { PageRoute } from "../lib/page-registry";

import "../styles/achievements.css";

export const route: PageRoute = {
  path: "/achievements",
  access: "auth",
  title: "Achievements",
  nav: {
    label: "Achievements",
    order: 45,
  },
};

type AchievementFilter =
  | "all"
  | "earned"
  | "in-progress";

type CategoryFilter =
  | "all"
  | AchievementCategory;

const CATEGORY_FILTERS: Array<{
  id: CategoryFilter;
  label: string;
}> = [
  { id: "all", label: "All categories" },
  { id: "exploration", label: "Exploration" },
  { id: "discovery", label: "Discovery" },
  { id: "sharing", label: "Sharing" },
  { id: "community", label: "Community" },
  { id: "journey", label: "Journeys" },
];

function SummaryCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <article className="achievement-summary-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function TravelStatistics({
  stats,
}: {
  stats: Awaited<ReturnType<typeof marksApi.statsMe>>;
}) {
  const categoryCount = stats.byCategory.filter(
    (item) => item.n > 0,
  ).length;

  return (
    <section className="achievement-travel-stats">
      <div className="achievement-section-heading">
        <div>
          <h2>Your travel record</h2>
          <p>
            The account statistics used to calculate your milestones.
          </p>
        </div>

        <Link to="/insights" className="btn btn-secondary">
          View insights
        </Link>
      </div>

      <div className="achievement-travel-grid">
        <SummaryCard
          label="Memories recorded"
          value={stats.totals.marks.toLocaleString()}
          detail="Total marks"
        />

        <SummaryCard
          label="Public memories"
          value={stats.totals.public.toLocaleString()}
          detail="Shared with everyone"
        />

        <SummaryCard
          label="Categories explored"
          value={`${categoryCount} / 7`}
          detail="Different categories"
        />

        <SummaryCard
          label="Trail distance"
          value={formatDistance(stats.totals.trailDistanceM)}
          detail="Recorded journeys"
        />

        <SummaryCard
          label="Likes received"
          value={stats.totals.likesReceived.toLocaleString()}
          detail="Community reactions"
        />

        <SummaryCard
          label="Comments received"
          value={stats.totals.commentsReceived.toLocaleString()}
          detail="Conversations on memories"
        />
      </div>

      <div className="achievement-date-range">
        <div>
          <span>First recorded visit</span>
          <strong>
            {stats.totals.firstVisit
              ? formatDate(stats.totals.firstVisit)
              : "Not recorded yet"}
          </strong>
        </div>

        <div>
          <span>Most recent visit</span>
          <strong>
            {stats.totals.lastVisit
              ? formatDate(stats.totals.lastVisit)
              : "Not recorded yet"}
          </strong>
        </div>
      </div>
    </section>
  );
}

export default function AchievementsPage() {
  const result = useAsync(() => marksApi.statsMe(), []);

  const [statusFilter, setStatusFilter] =
    useState<AchievementFilter>("all");

  const [categoryFilter, setCategoryFilter] =
    useState<CategoryFilter>("all");

  const stats = result.data;

  const achievements = useMemo(
    () => stats ? calculateAchievements(stats) : [],
    [stats],
  );

  const summary = useMemo(
    () => summarizeAchievements(achievements),
    [achievements],
  );

  const earned = useMemo(
    () => earnedAchievements(achievements),
    [achievements],
  );

  const upcoming = useMemo(
    () => nextAchievements(achievements, 4),
    [achievements],
  );

  const visibleAchievements = useMemo(
    () => achievements.filter((achievement) => {
      if (
        categoryFilter !== "all" &&
        achievement.category !== categoryFilter
      ) {
        return false;
      }

      if (
        statusFilter === "earned" &&
        !achievement.earned
      ) {
        return false;
      }

      if (
        statusFilter === "in-progress" &&
        achievement.earned
      ) {
        return false;
      }

      return true;
    }),
    [achievements, categoryFilter, statusFilter],
  );

  if (result.loading && !stats) {
    return (
      <Spinner label="Loading your achievements..." />
    );
  }

  if (result.error && !stats) {
    return (
      <div className="stack">
        <PageHeader
          title="Achievements"
          subtitle="Your travel milestones and personal badges."
        />

        <Notice kind="error">
          {result.error}
        </Notice>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => result.reload()}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!stats) {
    return (
      <EmptyState
        icon="🏆"
        title="Achievements unavailable"
      >
        Your travel statistics could not be loaded.
      </EmptyState>
    );
  }

  return (
    <div className="stack achievements-page">
      <PageHeader
        title="Achievements"
        subtitle="Every place you record, trail you travel and memory you share contributes to your explorer journey."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => result.reload()}
            disabled={result.loading}
          >
            Refresh
          </button>
        }
      />

      {result.error ? (
        <Notice kind="warn">
          The latest refresh failed. The page is showing the last
          successfully loaded statistics.
        </Notice>
      ) : null}

      <section className="achievement-hero">
        <div className="achievement-hero-copy">
          <span className="achievement-eyebrow">
            YOUR EXPLORER JOURNEY
          </span>

          <h2>
            {summary.earned === 0
              ? "Your journey starts here."
              : summary.earned === summary.total
                ? "You've completed every achievement!"
                : "Keep exploring. More milestones await."}
          </h2>

          <p>
            Earn badges by recording places, discovering new categories,
            sharing memories and documenting your journeys.
          </p>
        </div>

        <div className="achievement-completion">
          <strong>{summary.completion}%</strong>
          <span>Completed</span>

          <div
            className="achievement-completion-track"
            role="progressbar"
            aria-label="Overall achievement completion"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={summary.completion}
          >
            <span
              style={{
                width: `${summary.completion}%`,
              }}
            />
          </div>
        </div>
      </section>

      <section className="achievement-summary-grid">
        <SummaryCard
          label="Earned"
          value={summary.earned}
          detail="Badges unlocked"
        />

        <SummaryCard
          label="Remaining"
          value={summary.locked}
          detail="Still to unlock"
        />

        <SummaryCard
          label="Available"
          value={summary.total}
          detail="Total achievements"
        />

        <SummaryCard
          label="Completion"
          value={`${summary.completion}%`}
          detail="Overall progress"
        />
      </section>

      {upcoming.length > 0 ? (
        <section className="achievement-upcoming">
          <div className="achievement-section-heading">
            <div>
              <h2>Next milestones</h2>
              <p>
                These are the achievements closest to completion.
              </p>
            </div>
          </div>

          <div className="achievement-card-grid achievement-upcoming-grid">
            {upcoming.map((achievement) => (
              <AchievementCard
                key={achievement.id}
                achievement={achievement}
                compact
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="achievement-earned-section">
        <div className="achievement-section-heading">
          <div>
            <h2>Earned achievements</h2>
            <p>
              Your unlocked badges and milestones.
            </p>
          </div>

          <span className="achievement-count">
            {earned.length} earned
          </span>
        </div>

        {earned.length === 0 ? (
          <EmptyState
            icon="🎯"
            title="Your first badge is waiting"
          >
            Record your first visited place to unlock First Footprint.
            <div className="achievement-empty-action">
              <Link
                to="/marks/new"
                className="btn btn-primary"
              >
                Record a place
              </Link>
            </div>
          </EmptyState>
        ) : (
          <div className="achievement-card-grid">
            {earned.map((achievement) => (
              <AchievementCard
                key={achievement.id}
                achievement={achievement}
              />
            ))}
          </div>
        )}
      </section>

      <section className="achievement-directory">
        <div className="achievement-section-heading">
          <div>
            <h2>Achievement collection</h2>
            <p>
              Explore every available badge and track what remains.
            </p>
          </div>

          <span className="achievement-count">
            {visibleAchievements.length} shown
          </span>
        </div>

        <div className="achievement-filter-panel">
          <div className="achievement-filter-group">
            <label htmlFor="achievement-status">
              Achievement status
            </label>

            <select
              id="achievement-status"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value as AchievementFilter,
                )
              }
            >
              <option value="all">All achievements</option>
              <option value="earned">Earned</option>
              <option value="in-progress">Not yet earned</option>
            </select>
          </div>

          <div className="achievement-filter-group">
            <label htmlFor="achievement-category">
              Category
            </label>

            <select
              id="achievement-category"
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(
                  event.target.value as CategoryFilter,
                )
              }
            >
              {CATEGORY_FILTERS.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {visibleAchievements.length === 0 ? (
          <EmptyState
            icon="🔎"
            title="No achievements match these filters"
          >
            Change the status or category filter to see more badges.
          </EmptyState>
        ) : (
          <div className="achievement-card-grid">
            {visibleAchievements.map((achievement) => (
              <AchievementCard
                key={achievement.id}
                achievement={achievement}
              />
            ))}
          </div>
        )}
      </section>

      <section className="achievement-tier-section">
        <div className="achievement-section-heading">
          <div>
            <h2>Achievement tiers</h2>
            <p>
              Each badge belongs to a difficulty tier.
            </p>
          </div>
        </div>

        <div className="achievement-tier-grid">
          {(
            ["bronze", "silver", "gold", "platinum"] as const
          ).map((tier) => {
            const item = summary.byTier[tier];

            return (
              <article
                className={`achievement-tier-card achievement-tier-card-${tier}`}
                key={tier}
              >
                <span>{tier}</span>

                <strong>
                  {item.earned} / {item.total}
                </strong>

                <small>Earned</small>
              </article>
            );
          })}
        </div>
      </section>

      <TravelStatistics stats={stats} />

      <p className="achievement-disclaimer">
        Achievements are calculated from your current account statistics.
        They are personal progress indicators, not transferable rewards
        or prizes.
      </p>
    </div>
  );
}

// File: web/src/pages/achievements.page.tsx
// End of file
