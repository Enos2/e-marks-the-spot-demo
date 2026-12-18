
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/AchievementCard.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Reusable achievement card for earned and locked milestones.
 *
 * DETAILED EXPLANATION:
 *   - Shows achievement icon, title, category and tier.
 *   - Displays earned state or progress towards the target.
 *   - Supports compact cards and full cards.
 *   - Uses accessible progress indicators.
 */

import type { AchievementProgress } from "../lib/achievements";
import { achievementCategoryLabel } from "../lib/achievements";

import "./achievement-card.css";

export default function AchievementCard({
  achievement,
  compact = false,
}: {
  achievement: AchievementProgress;
  compact?: boolean;
}) {
  const {
    title,
    description,
    icon,
    tier,
    category,
    current,
    target,
    unit,
    progress,
    earned,
    remaining,
  } = achievement;

  return (
    <article
      className={[
        "achievement-card",
        `achievement-card-${tier}`,
        earned ? "is-earned" : "is-locked",
        compact ? "is-compact" : "",
      ].filter(Boolean).join(" ")}
    >
      <div className="achievement-card-top">
        <div className="achievement-card-icon" aria-hidden="true">
          {icon}
        </div>

        <span className={`achievement-tier achievement-tier-${tier}`}>
          {tier}
        </span>
      </div>

      <div className="achievement-card-content">
        <span className="achievement-category">
          {achievementCategoryLabel(category)}
        </span>

        <h3>{title}</h3>

        {!compact ? (
          <p>{description}</p>
        ) : null}
      </div>

      {earned ? (
        <div className="achievement-earned-label">
          <span aria-hidden="true">✓</span>
          Achievement earned
        </div>
      ) : (
        <div className="achievement-progress">
          <div className="achievement-progress-label">
            <span>
              {unit === "km"
                ? `${current.toFixed(1)} / ${target} km`
                : `${Math.floor(current).toLocaleString()} / ${target.toLocaleString()} ${unit}`}
            </span>

            <strong>{progress}%</strong>
          </div>

          <div
            className="achievement-progress-track"
            role="progressbar"
            aria-label={`${title} progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span style={{ width: `${progress}%` }} />
          </div>

          <small>
            {unit === "km"
              ? `${remaining.toFixed(1)} km remaining`
              : `${Math.ceil(remaining).toLocaleString()} ${unit} remaining`}
          </small>
        </div>
      )}
    </article>
  );
}

// File: web/src/components/AchievementCard.tsx
// End of file
