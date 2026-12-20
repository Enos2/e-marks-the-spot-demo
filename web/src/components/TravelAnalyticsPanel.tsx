/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/TravelAnalyticsPanel.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Renders the visual analytics sections for the Travel Analytics page.
 *
 * DETAILED EXPLANATION:
 *   - Displays monthly travel activity as a twelve-month chart.
 *   - Displays category distribution.
 *   - Displays the member's mark visibility distribution.
 *   - Displays frequently used tags.
 *   - Shows the busiest recorded month.
 *
 * CONNECTS TO:
 *   lib/travel-analytics.ts
 *   pages/travel-analytics.page.tsx
 */

import {
  CATEGORY_LABEL,
  categoryEmoji,
} from "../lib/format";

import type {
  TravelAnalyticsData,
  TravelAnalyticsPoint,
} from "../lib/travel-analytics";

interface TravelAnalyticsPanelProps {
  data: TravelAnalyticsData;
}

function MonthlyActivity({
  points,
  busiestMonth,
}: {
  points: TravelAnalyticsPoint[];
  busiestMonth: TravelAnalyticsPoint | null;
}) {
  const maximum = Math.max(
    1,
    ...points.map((point) => point.value),
  );

  return (
    <section className="card travel-analytics-panel">
      <div className="travel-analytics-panel-heading">
        <div>
          <h2>Monthly activity</h2>
          <p className="muted small">
            Your recorded memories over the last twelve months.
          </p>
        </div>

        {busiestMonth ? (
          <span className="travel-analytics-highlight">
            Busiest: {busiestMonth.label}
          </span>
        ) : null}
      </div>

      <div
        className="travel-analytics-month-chart"
        role="img"
        aria-label="Monthly memory activity for the last twelve months"
      >
        {points.map((point) => {
          const height = point.value > 0
            ? Math.max(
                7,
                (point.value / maximum) * 100,
              )
            : 0;

          return (
            <div
              className="travel-analytics-month-column"
              key={point.key}
              title={`${point.label}: ${point.value} memories`}
            >
              <span className="travel-analytics-month-value">
                {point.value > 0 ? point.value : ""}
              </span>

              <div className="travel-analytics-month-bar-area">
                <div
                  className={[
                    "travel-analytics-month-bar",
                    point.value > 0 ? "has-activity" : "",
                  ].filter(Boolean).join(" ")}
                  style={{
                    height: `${height}%`,
                  }}
                />
              </div>

              <span className="travel-analytics-month-label">
                {point.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="travel-analytics-chart-footer">
        <span>
          {points.reduce(
            (sum, point) => sum + point.value,
            0,
          ).toLocaleString()} memories recorded
        </span>

        <span>
          {points.filter((point) => point.value > 0).length}
          {" "}active months
        </span>
      </div>
    </section>
  );
}

function Breakdown({
  title,
  description,
  points,
  emptyText,
  labelFor,
}: {
  title: string;
  description: string;
  points: TravelAnalyticsPoint[];
  emptyText: string;
  labelFor?: (point: TravelAnalyticsPoint) => string;
}) {
  const hasValues = points.some(
    (point) => point.value > 0,
  );

  return (
    <section className="card travel-analytics-panel">
      <div className="travel-analytics-panel-heading">
        <div>
          <h2>{title}</h2>
          <p className="muted small">{description}</p>
        </div>
      </div>

      {!hasValues ? (
        <p className="muted small">
          {emptyText}
        </p>
      ) : (
        <div className="travel-analytics-breakdown">
          {points.map((point) => (
            <div
              className="travel-analytics-breakdown-item"
              key={point.key}
            >
              <div className="travel-analytics-breakdown-label">
                <span>
                  {labelFor
                    ? labelFor(point)
                    : point.label}
                </span>

                <strong>
                  {point.value.toLocaleString()}
                  <small>{point.percentage}%</small>
                </strong>
              </div>

              <div className="travel-analytics-progress">
                <div
                  className="travel-analytics-progress-fill"
                  style={{
                    width: `${point.percentage}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function TopTags({
  points,
}: {
  points: TravelAnalyticsPoint[];
}) {
  return (
    <section className="card travel-analytics-panel">
      <div className="travel-analytics-panel-heading">
        <div>
          <h2>Your popular tags</h2>
          <p className="muted small">
            The labels you use most often on your memories.
          </p>
        </div>
      </div>

      {points.length === 0 ? (
        <p className="muted small">
          Add tags to your memories to see your most common topics here.
        </p>
      ) : (
        <div className="travel-analytics-tags">
          {points.map((point, index) => (
            <span
              className="travel-analytics-tag"
              key={point.key}
            >
              <span>#{point.label}</span>
              <strong>{point.value}</strong>
              {index === 0 ? (
                <small>Most used</small>
              ) : null}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export default function TravelAnalyticsPanel({
  data,
}: TravelAnalyticsPanelProps) {
  return (
    <div className="travel-analytics-panels">
      <MonthlyActivity
        points={data.monthly}
        busiestMonth={data.busiestMonth}
      />

      <div className="travel-analytics-two-column">
        <Breakdown
          title="Places by category"
          description="The types of places you record."
          points={data.categories}
          emptyText="Your category breakdown will appear after you record a memory."
          labelFor={(point) => {
            const label =
              CATEGORY_LABEL[point.key] ?? point.key;

            return `${categoryEmoji(point.key)} ${label}`;
          }}
        />

        <Breakdown
          title="Privacy distribution"
          description="How your memories are currently shared."
          points={data.visibility}
          emptyText="Your privacy distribution will appear here."
        />
      </div>

      <TopTags points={data.tags} />
    </div>
  );
}

// File: web/src/components/TravelAnalyticsPanel.tsx
// End of file