
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/explorer-achievements.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Explorer Achievements dashboard showing earned badges and progress.
 *
 * DETAILED EXPLANATION:
 *   - Displays overall achievement completion.
 *   - Shows memory, exploration, community and hunt milestones.
 *   - Filters achievements by category and unlock status.
 *   - Shows the user's exploration statistics.
 *   - Refreshes achievement progress from the existing APIs.
 *
 * PRIVACY:
 *   Authenticated page.
 *   All displayed statistics belong to the signed-in user.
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

import AchievementCard from "../components/explorer/AchievementCard";
import AchievementCategory from "../components/explorer/AchievementCategory";

import { describeError } from "../lib/api";

import {
  achievementCategoryLabels,
  loadExplorerAchievements,
  type AchievementCategory as CategoryId,
  type ExplorerAchievementSummary,
} from "../lib/explorer-achievements";

import type { PageRoute } from "../lib/page-registry";

import "../styles/explorer-achievements.css";

export const route: PageRoute = {
  path: "/achievements",
  access: "auth",
  title: "Achievements",
  nav: {
    label: "Achievements",
    order: 45,
  },
};

type AchievementFilter = "all" | "unlocked" | "in-progress" | "locked";

const CATEGORY_ORDER: CategoryId[] = [
  "memories",
  "exploration",
  "community",
  "hunts",
];

const FILTERS: Array<{
  id: AchievementFilter;
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "unlocked", label: "Unlocked" },
  { id: "in-progress", label: "In progress" },
  { id: "locked", label: "Locked" },
];

function SummaryStat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="explorer-achievement-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function formatNumber(value: number): string {
  return Math.floor(value).toLocaleString();
}

function AchievementOverview({
  data,
}: {
  data: ExplorerAchievementSummary;
}) {
  return (
    <>
      <section className="explorer-achievement-overview">
        <div className="explorer-achievement-score">
          <div
            className="explorer-achievement-ring"
            style={{
              background: `conic-gradient(var(--brand) ${data.percentage}%, var(--border) ${data.percentage}% 100%)`,
            }}
          >
            <div>
              <strong>{data.percentage}%</strong>
              <span>Complete</span>
            </div>
          </div>
        </div>

        <div className="explorer-achievement-overview-copy">
          <span className="explorer-achievement-eyebrow">
            YOUR EXPLORER RECORD
          </span>

          <h2>
            {data.unlocked === data.total
              ? "Every milestone achieved!"
              : "Your journey is taking shape"}
          </h2>

          <p>
            You have unlocked {data.unlocked} of {data.total} achievements.
            Keep recording memories, exploring places and joining hunts
            to unlock more.
          </p>

          <div className="explorer-achievement-overview-counts">
            <span>
              <strong>{data.unlocked}</strong> unlocked
            </span>
            <span>
              <strong>{data.inProgress}</strong> in progress
            </span>
            <span>
              <strong>{data.locked}</strong> not started
            </span>
          </div>
        </div>
      </section>

      <section className="explorer-achievement-stats">
        <SummaryStat
          label="Memories"
          value={formatNumber(data.context.marks)}
          detail="Places recorded"
        />

        <SummaryStat
          label="Public memories"
          value={formatNumber(data.context.publicMarks)}
          detail="Shared with the community"
        />

        <SummaryStat
          label="Trail distance"
          value={`${data.context.trailDistanceKm.toFixed(1)} km`}
          detail="Recorded journeys"
        />

        <SummaryStat
          label="Likes received"
          value={formatNumber(data.context.likesReceived)}
          detail="Community appreciation"
        />

        <SummaryStat
          label="Categories"
          value={formatNumber(data.context.categoriesExplored)}
          detail="Different place categories"
        />

        <SummaryStat
          label="Hunts created"
          value={formatNumber(data.context.ownedHunts)}
          detail="Your treasure hunts"
        />
      </section>
    </>
  );
}

export default function ExplorerAchievementsPage() {
  const [data, setData] = useState<ExplorerAchievementSummary | null>(null);
  const [filter, setFilter] = useState<AchievementFilter>("all");
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await loadExplorerAchievements();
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

  const visibleAchievements = useMemo(() => {
    if (!data) return [];

    return data.achievements.filter((achievement) => {
      if (category !== "all" && achievement.category !== category) {
        return false;
      }

      if (filter === "unlocked" && !achievement.unlocked) {
        return false;
      }

      if (
        filter === "in-progress" &&
        (achievement.unlocked || achievement.progress === 0)
      ) {
        return false;
      }

      if (
        filter === "locked" &&
        (achievement.unlocked || achievement.progress > 0)
      ) {
        return false;
      }

      return true;
    });
  }, [data, category, filter]);

  const groupedAchievements = useMemo(() => {
    return CATEGORY_ORDER.map((categoryId) => ({
      id: categoryId,
      title: achievementCategoryLabels[categoryId],
      achievements: visibleAchievements.filter(
        (achievement) => achievement.category === categoryId,
      ),
    })).filter((group) => group.achievements.length > 0);
  }, [visibleAchievements]);

  return (
    <div className="stack explorer-achievements-page">
      <PageHeader
        title="Explorer Achievements"
        subtitle="Track your milestones as you make memories, explore places and discover treasure hunts."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refresh()}
            disabled={loading}
          >
            Refresh progress
          </button>
        }
      />

      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : null}

      {loading && !data ? (
        <Spinner label="Calculating your achievements..." />
      ) : null}

      {data ? (
        <>
          <AchievementOverview data={data} />

          <section className="explorer-achievement-category-overview">
            {CATEGORY_ORDER.map((categoryId) => {
              const progress = data.categories[categoryId];

              return (
                <AchievementCategory
                  key={categoryId}
                  title={achievementCategoryLabels[categoryId]}
                  category={categoryId}
                  unlocked={progress.unlocked}
                  total={progress.total}
                  percentage={progress.percentage}
                />
              );
            })}
          </section>

          <section className="explorer-achievement-list-section">
            <div className="explorer-achievement-list-heading">
              <div>
                <h2>Your achievements</h2>
                <p>
                  Earned milestones and the goals still ahead of you.
                </p>
              </div>

              <span>
                {visibleAchievements.length} shown
              </span>
            </div>

            <div className="explorer-achievement-controls">
              <div className="explorer-achievement-filter">
                {FILTERS.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={filter === item.id ? "active" : ""}
                    aria-pressed={filter === item.id}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <select
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as CategoryId | "all")
                }
                aria-label="Filter achievement category"
              >
                <option value="all">All categories</option>

                {CATEGORY_ORDER.map((categoryId) => (
                  <option value={categoryId} key={categoryId}>
                    {achievementCategoryLabels[categoryId]}
                  </option>
                ))}
              </select>
            </div>

            {visibleAchievements.length === 0 ? (
              <EmptyState
                icon="🏆"
                title="No achievements match this filter"
              >
                Change the filters to see other milestones.
              </EmptyState>
            ) : (
              <div className="explorer-achievement-groups">
                {groupedAchievements.map((group) => (
                  <section
                    className="explorer-achievement-group"
                    key={group.id}
                  >
                    <h3>{group.title}</h3>

                    <div className="explorer-achievement-grid">
                      {group.achievements.map((achievement) => (
                        <AchievementCard
                          key={achievement.id}
                          achievement={achievement}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>

          <section className="explorer-achievement-next-actions">
            <div>
              <h2>Keep exploring</h2>
              <p>
                Every memory and hunt brings you closer to another milestone.
              </p>
            </div>

            <div>
              <Link to="/marks/new" className="btn btn-primary">
                Record a memory
              </Link>

              <Link to="/hunts" className="btn btn-secondary">
                Explore hunts
              </Link>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

// File: web/src/pages/explorer-achievements.page.tsx
// End of file
