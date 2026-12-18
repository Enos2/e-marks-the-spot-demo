
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-calendar.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Interactive calendar of the signed-in user's recorded travel memories.
 *
 * DETAILED EXPLANATION:
 *   - Shows monthly memory activity.
 *   - Allows browsing previous and next months.
 *   - Highlights dates with recorded visits.
 *   - Displays memories for the selected day.
 *   - Shows monthly totals, active days and busiest date.
 *   - Allows jumping to years containing memories.
 *
 * PRIVACY:
 *   Uses the authenticated marksApi.mine endpoint.
 *   Displays the user's own marks through the established MarkCard component.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router-dom";

import MarkCard from "../components/MarkCard";
import TravelCalendarGrid from "../components/TravelCalendarGrid";

import {
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import { describeError } from "../lib/api";

import {
  formatCalendarDate,
  formatCalendarMonth,
  getCalendarMonthSummary,
  loadTravelCalendar,
  type TravelCalendarData,
} from "../lib/travel-calendar";

import type { PageRoute } from "../lib/page-registry";

import "../styles/travel-calendar.css";

export const route: PageRoute = {
  path: "/travel-calendar",
  access: "auth",
  title: "Travel Calendar",
  nav: {
    label: "Travel Calendar",
    order: 46,
  },
};

function Metric({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <article className="travel-calendar-metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function shiftMonth(date: Date, amount: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth() + amount,
    1,
  );
}

export default function TravelCalendarPage() {
  const [data, setData] = useState<TravelCalendarData | null>(null);
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState(
    () => {
      const today = new Date();
      const year = today.getFullYear();
      const currentMonth = String(today.getMonth() + 1).padStart(2, "0");
      const day = String(today.getDate()).padStart(2, "0");
      return `${year}-${currentMonth}-${day}`;
    },
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await loadTravelCalendar();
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

  const monthSummary = useMemo(() => {
    if (!data) return null;

    return getCalendarMonthSummary(
      data,
      month.getFullYear(),
      month.getMonth(),
    );
  }, [data, month]);

  const activity = useMemo(() => {
    const result = new Map<string, number>();

    if (!data) return result;

    for (const [key, marks] of data.byDay.entries()) {
      result.set(key, marks.length);
    }

    return result;
  }, [data]);

  const selectedMarks = data?.byDay.get(selectedDate) ?? [];

  const selectedDateObject = useMemo(() => {
    const [year, monthNumber, day] = selectedDate
      .split("-")
      .map(Number);

    return new Date(year, monthNumber - 1, day);
  }, [selectedDate]);

  function goToMonth(amount: number) {
    setMonth((current) => shiftMonth(current, amount));
  }

  function goToYear(year: number) {
    setMonth((current) =>
      new Date(year, current.getMonth(), 1),
    );
  }

  if (loading && !data) {
    return <Spinner label="Loading your travel calendar..." />;
  }

  return (
    <div className="stack travel-calendar-page">
      <PageHeader
        title="Travel Calendar"
        subtitle="See when you explored, revisit your memories and discover your most active travel days."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refresh()}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        }
      />

      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : null}

      {data ? (
        <>
          <section className="travel-calendar-overview">
            <Metric
              label="Memories recorded"
              value={data.totalMarks.toLocaleString()}
            />

            <Metric
              label="Days explored"
              value={data.byDay.size.toLocaleString()}
            />

            <Metric
              label="Years active"
              value={data.years.length.toLocaleString()}
            />

            <Metric
              label="This month"
              value={(monthSummary?.totalMarks ?? 0).toLocaleString()}
            />
          </section>

          <section className="travel-calendar-main">
            <div className="travel-calendar-panel">
              <div className="travel-calendar-month-heading">
                <div>
                  <h2>{formatCalendarMonth(month)}</h2>
                  <p>
                    Select a date to revisit the memories recorded that day.
                  </p>
                </div>

                <div className="travel-calendar-navigation">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => goToMonth(-1)}
                    aria-label="Previous month"
                  >
                    ‹
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setMonth(
                      new Date(new Date().getFullYear(), new Date().getMonth(), 1),
                    )}
                  >
                    Today
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => goToMonth(1)}
                    aria-label="Next month"
                  >
                    ›
                  </button>
                </div>
              </div>

              <TravelCalendarGrid
                year={month.getFullYear()}
                month={month.getMonth()}
                activity={activity}
                selectedDate={selectedDate}
                onSelect={setSelectedDate}
              />

              {monthSummary ? (
                <div className="travel-calendar-month-summary">
                  <Metric
                    label="Memories this month"
                    value={monthSummary.totalMarks}
                  />

                  <Metric
                    label="Days with visits"
                    value={monthSummary.activeDays}
                  />

                  <Metric
                    label="Busiest day"
                    value={
                      monthSummary.busiestDay
                        ? monthSummary.busiestDay.date.toLocaleDateString(
                            undefined,
                            { day: "numeric", month: "short" },
                          )
                        : "—"
                    }
                  />
                </div>
              ) : null}
            </div>

            <aside className="travel-calendar-year-panel">
              <h2>Explore your years</h2>

              <p>
                Jump to a year in which you recorded at least one memory.
              </p>

              {data.years.length ? (
                <div className="travel-calendar-years">
                  {data.years.map((year) => (
                    <button
                      type="button"
                      key={year}
                      className={
                        month.getFullYear() === year
                          ? "active"
                          : ""
                      }
                      onClick={() => goToYear(year)}
                    >
                      {year}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="muted small">No recorded years yet.</p>
              )}

              <div className="travel-calendar-date-range">
                <span>First recorded visit</span>
                <strong>{data.firstVisit ?? "—"}</strong>

                <span>Most recent recorded visit</span>
                <strong>{data.lastVisit ?? "—"}</strong>
              </div>
            </aside>
          </section>

          <section className="travel-calendar-selected">
            <div className="travel-calendar-selected-heading">
              <div>
                <span className="travel-calendar-eyebrow">
                  SELECTED DAY
                </span>

                <h2>{formatCalendarDate(selectedDateObject)}</h2>

                <p>
                  {selectedMarks.length}{" "}
                  {selectedMarks.length === 1 ? "memory" : "memories"} recorded
                </p>
              </div>
            </div>

            {selectedMarks.length ? (
              <div className="cards-grid">
                {selectedMarks.map((mark) => (
                  <article className="stack" key={mark.id}>
                    <MarkCard mark={mark} />

                    <div className="travel-calendar-mark-link">
                      <Link
                        to={`/marks/${mark.id}`}
                        className="btn btn-secondary"
                      >
                        Open memory
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                icon="🗓️"
                title="No memories on this date"
              >
                Choose a highlighted day to revisit a recorded journey, or
                <Link to="/marks/new"> record a new memory</Link>.
              </EmptyState>
            )}
          </section>
        </>
      ) : !error ? (
        <EmptyState
          icon="🗓️"
          title="Your calendar is ready for its first memory"
        >
          <Link to="/marks/new" className="btn btn-primary">
            Record your first memory
          </Link>
        </EmptyState>
      ) : null}
    </div>
  );
}

// File: web/src/pages/travel-calendar.page.tsx
// End of file
