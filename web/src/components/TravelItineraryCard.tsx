
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/TravelItineraryCard.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Displays and edits one saved travel itinerary.
 *
 * DETAILED EXPLANATION:
 *   - Shows destination, duration, budget, interests and itinerary.
 *   - Allows editing the title, notes, status and planned start date.
 *   - Allows the user to delete an itinerary.
 *   - Keeps all mutations controlled by the parent page.
 *
 * STORAGE:
 *   This component does not access browser storage directly.
 */

import { useState } from "react";

import {
  formatItineraryDate,
  getItineraryStatusLabel,
  type TravelItinerary,
  type ItineraryStatus,
} from "../lib/travel-planner";

interface TravelItineraryCardProps {
  itinerary: TravelItinerary;
  onUpdate: (
    id: string,
    changes: Partial<
      Pick<
        TravelItinerary,
        "title" | "notes" | "status" | "startDate"
      >
    >,
  ) => void;
  onDelete: (id: string) => void;
}

export default function TravelItineraryCard({
  itinerary,
  onUpdate,
  onDelete,
}: TravelItineraryCardProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(itinerary.title);
  const [notes, setNotes] = useState(itinerary.notes);
  const [status, setStatus] = useState<ItineraryStatus>(
    itinerary.status,
  );
  const [startDate, setStartDate] = useState(
    itinerary.startDate ?? "",
  );

  function saveChanges() {
    const cleanTitle = title.trim();

    if (!cleanTitle) return;

    onUpdate(itinerary.id, {
      title: cleanTitle,
      notes: notes.trim(),
      status,
      startDate: startDate || null,
    });

    setEditing(false);
  }

  function cancelEditing() {
    setTitle(itinerary.title);
    setNotes(itinerary.notes);
    setStatus(itinerary.status);
    setStartDate(itinerary.startDate ?? "");
    setEditing(false);
  }

  const budgetLabel = {
    low: "Low budget",
    medium: "Medium budget",
    high: "High budget",
  }[itinerary.budget];

  return (
    <article className="travel-itinerary-card">
      <div className="travel-itinerary-card-top">
        <div className="travel-itinerary-card-heading">
          <span className="travel-itinerary-place">
            📍 {itinerary.place}
          </span>

          {!editing ? (
            <h3>{itinerary.title}</h3>
          ) : null}
        </div>

        {!editing ? (
          <span className={`travel-itinerary-status status-${itinerary.status}`}>
            {getItineraryStatusLabel(itinerary.status)}
          </span>
        ) : null}
      </div>

      <div className="travel-itinerary-meta">
        <span>🗓️ {itinerary.days} days</span>
        <span>💰 {budgetLabel}</span>
        <span>📅 {formatItineraryDate(itinerary.startDate)}</span>
      </div>

      {itinerary.interests.length > 0 ? (
        <div className="travel-itinerary-interests">
          {itinerary.interests.map((interest) => (
            <span key={interest}>{interest}</span>
          ))}
        </div>
      ) : null}

      {editing ? (
        <div className="travel-itinerary-editor">
          <div className="field">
            <label htmlFor={`itinerary-title-${itinerary.id}`}>
              Itinerary title
            </label>
            <input
              id={`itinerary-title-${itinerary.id}`}
              value={title}
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={`itinerary-status-${itinerary.id}`}>
              Status
            </label>
            <select
              id={`itinerary-status-${itinerary.id}`}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as ItineraryStatus)
              }
            >
              <option value="idea">Idea</option>
              <option value="planned">Planned</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor={`itinerary-date-${itinerary.id}`}>
              Planned start date
            </label>
            <input
              id={`itinerary-date-${itinerary.id}`}
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={`itinerary-notes-${itinerary.id}`}>
              Personal notes
            </label>
            <textarea
              id={`itinerary-notes-${itinerary.id}`}
              rows={3}
              maxLength={5000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Bookings, things to pack, reminders..."
            />
          </div>

          <div className="travel-itinerary-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={saveChanges}
              disabled={!title.trim()}
            >
              Save changes
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={cancelEditing}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <details className="travel-itinerary-plan">
            <summary>View itinerary plan</summary>
            <div className="pre-wrap travel-itinerary-plan-content">
              {itinerary.plan || "No generated plan was saved."}
            </div>
          </details>

          {itinerary.notes ? (
            <div className="travel-itinerary-notes">
              <strong>Personal notes</strong>
              <p className="pre-wrap">{itinerary.notes}</p>
            </div>
          ) : null}

          <div className="travel-itinerary-card-footer">
            <span className="muted small">
              Updated {formatItineraryDate(
                itinerary.updatedAt.slice(0, 10),
              )}
            </span>

            <div className="travel-itinerary-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditing(true)}
              >
                Edit
              </button>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onDelete(itinerary.id)}
              >
                Delete
              </button>
            </div>
          </div>
        </>
      )}
    </article>
  );
}

// File: web/src/components/TravelItineraryCard.tsx
// End of file
