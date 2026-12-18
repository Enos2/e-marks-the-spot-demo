
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/TravelTimelineMonth.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Renders one month of the member's travel timeline.
 *
 * DETAILED EXPLANATION:
 *   - Displays a month and year heading.
 *   - Shows the number of memories in that month.
 *   - Renders each memory using the existing MarkCard component.
 *   - Provides direct links to individual memory details.
 */

import { Link } from "react-router-dom";

import MarkCard from "./MarkCard";

import type {
  TravelTimelineMonthGroup,
} from "../lib/travel-timeline";

import {
  formatTimelineShortDate,
} from "../lib/travel-timeline";

interface TravelTimelineMonthProps {
  group: TravelTimelineMonthGroup;
}

export default function TravelTimelineMonth({
  group,
}: TravelTimelineMonthProps) {
  return (
    <section className="travel-timeline-month">
      <div className="travel-timeline-month-heading">
        <div>
          <h2>{group.label}</h2>
          <p className="muted small">
            {group.items.length.toLocaleString()}
            {" "}
            {group.items.length === 1 ? "memory" : "memories"}
          </p>
        </div>

        <span className="travel-timeline-month-count">
          {group.items.length}
        </span>
      </div>

      <div className="travel-timeline-track">
        {group.items.map((mark) => (
          <article
            className="travel-timeline-entry"
            key={mark.id}
          >
            <div className="travel-timeline-date">
              <span>{formatTimelineShortDate(mark.visitedAt)}</span>
            </div>

            <div className="travel-timeline-entry-content">
              <MarkCard mark={mark} />

              <div className="travel-timeline-entry-footer">
                <span className="muted small">
                  {mark.placeName || "Saved travel memory"}
                </span>

                <Link
                  to={`/marks/${mark.id}`}
                  className="btn btn-ghost"
                >
                  Open memory
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

// File: web/src/components/TravelTimelineMonth.tsx
// End of file
