
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/TravelCalendarGrid.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Renders a month calendar with daily memory activity.
 *
 * DETAILED EXPLANATION:
 *   - Displays a Monday-first calendar.
 *   - Highlights days containing recorded memories.
 *   - Uses stronger activity levels for busier days.
 *   - Marks the currently selected date.
 *   - Sends date selection to the parent page.
 */

import {
  dateKey,
  getMonthCalendarDates,
} from "../lib/travel-calendar";

const WEEKDAYS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
];

export default function TravelCalendarGrid({
  year,
  month,
  activity,
  selectedDate,
  onSelect,
}: {
  year: number;
  month: number;
  activity: Map<string, number>;
  selectedDate: string;
  onSelect: (dateKey: string) => void;
}) {
  const dates = getMonthCalendarDates(year, month);

  const maximumActivity = Math.max(
    1,
    ...Array.from(activity.values()),
  );

  return (
    <div className="travel-calendar-grid">
      <div className="travel-calendar-weekdays">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>

      <div className="travel-calendar-days">
        {dates.map((date, index) => {
          if (!date) {
            return (
              <div
                className="travel-calendar-empty-day"
                key={`empty-${index}`}
                aria-hidden="true"
              />
            );
          }

          const key = dateKey(date);
          const count = activity.get(key) ?? 0;
          const level =
            count === 0
              ? 0
              : Math.min(
                  4,
                  Math.ceil((count / maximumActivity) * 4),
                );

          const selected = key === selectedDate;
          const today = key === dateKey(new Date());

          return (
            <button
              type="button"
              key={key}
              className={[
                "travel-calendar-day",
                count > 0 ? `activity-${level}` : "",
                selected ? "is-selected" : "",
                today ? "is-today" : "",
              ].filter(Boolean).join(" ")}
              onClick={() => onSelect(key)}
              aria-pressed={selected}
              aria-label={`${date.toLocaleDateString()}, ${count} ${count === 1 ? "memory" : "memories"}`}
              title={`${count} ${count === 1 ? "memory" : "memories"}`}
            >
              <span>{date.getDate()}</span>

              {count > 0 ? (
                <small>{count}</small>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="travel-calendar-legend">
        <span>Less activity</span>
        <i className="activity-legend-1" />
        <i className="activity-legend-2" />
        <i className="activity-legend-3" />
        <i className="activity-legend-4" />
        <span>More activity</span>
      </div>
    </div>
  );
}

// File: web/src/components/TravelCalendarGrid.tsx
// End of file
