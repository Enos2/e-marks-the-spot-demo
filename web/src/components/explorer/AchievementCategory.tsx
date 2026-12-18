
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/explorer/AchievementCategory.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Reusable category heading and completion summary for achievements.
 *
 * DETAILED EXPLANATION:
 *   Displays a category title, unlocked count, total count and completion
 *   progress bar.
 */

import type { AchievementCategory } from "../../lib/explorer-achievements";

export default function AchievementCategory({
  title,
  category,
  unlocked,
  total,
  percentage,
}: {
  title: string;
  category: AchievementCategory;
  unlocked: number;
  total: number;
  percentage: number;
}) {
  return (
    <section
      className={`explorer-achievement-category explorer-category-${category}`}
    >
      <div className="explorer-achievement-category-heading">
        <div>
          <h2>{title}</h2>
          <p>
            {unlocked} of {total} achievements unlocked
          </p>
        </div>

        <strong>{percentage}%</strong>
      </div>

      <div
        className="explorer-category-progress-track"
        role="progressbar"
        aria-label={`${title} completion`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
      >
        <span style={{ width: `${percentage}%` }} />
      </div>
    </section>
  );
}

// File: web/src/components/explorer/AchievementCategory.tsx
// End of file
