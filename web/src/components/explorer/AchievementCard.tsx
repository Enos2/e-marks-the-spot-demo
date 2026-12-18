
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/explorer/AchievementCard.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Reusable presentation component for a single Explorer achievement.
 *
 * DETAILED EXPLANATION:
 *   Displays the achievement icon, title, description, unlock status,
 *   progress bar, current progress and remaining requirement.
 */

import type { ExplorerAchievement } from "../../lib/explorer-achievements";

export default function AchievementCard({
  achievement,
}: {
  achievement: ExplorerAchievement;
}) {
  const progressLabel =
    achievement.unit === "km"
      ? `${achievement.progress.toFixed(1)} / ${achievement.target} km`
      : `${Math.floor(achievement.progress)} / ${achievement.target} ${achievement.unit}`;

  return (
    <article
      className={
        achievement.unlocked
          ? "explorer-achievement-card is-unlocked"
          : "explorer-achievement-card"
      }
    >
      <div className="explorer-achievement-icon">
        {achievement.icon}
      </div>

      <div className="explorer-achievement-content">
        <div className="explorer-achievement-title-row">
          <h3>{achievement.title}</h3>

          <span
            className={
              achievement.unlocked
                ? "explorer-achievement-status unlocked"
                : "explorer-achievement-status"
            }
          >
            {achievement.unlocked ? "Unlocked" : "In progress"}
          </span>
        </div>

        <p>{achievement.description}</p>

        <div
          className="explorer-achievement-progress-track"
          role="progressbar"
          aria-label={`${achievement.title} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={achievement.percentage}
        >
          <span
            style={{
              width: `${achievement.percentage}%`,
            }}
          />
        </div>

        <div className="explorer-achievement-progress-meta">
          <span>{progressLabel}</span>

          <strong>
            {achievement.unlocked
              ? "Completed"
              : `${achievement.percentage}%`}
          </strong>
        </div>
      </div>
    </article>
  );
}

// File: web/src/components/explorer/AchievementCard.tsx
// End of file
