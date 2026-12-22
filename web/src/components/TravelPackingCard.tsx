
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/TravelPackingCard.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Displays and manages one trip packing checklist.
 *
 * DETAILED EXPLANATION:
 *   - Shows checklist completion and readiness.
 *   - Groups items by category.
 *   - Highlights essential items.
 *   - Allows checking and removing items.
 *   - Displays document and preparation notes.
 */

import { useState } from "react";

import {
  PACKING_CATEGORIES,
  getPackingProgress,
  type TravelPackingList,
} from "../lib/travel-packing";

interface Props {
  list: TravelPackingList;
  onToggle: (listId: string, itemId: string) => void;
  onDeleteItem: (listId: string, itemId: string) => void;
  onDeleteList: (listId: string) => void;
  onUpdateNotes: (listId: string, notes: string) => void;
}

export default function TravelPackingCard({
  list,
  onToggle,
  onDeleteItem,
  onDeleteList,
  onUpdateNotes,
}: Props) {
  const [notes, setNotes] = useState(list.notes);
  const [expanded, setExpanded] = useState(true);

  const progress = getPackingProgress(list);

  return (
    <article className="card travel-packing-card">
      <div className="travel-packing-card-heading">
        <div>
          <span className="travel-packing-destination">
            📍 {list.destination}
          </span>
          <h3>{list.name}</h3>
          {list.departureDate ? (
            <p className="muted small">
              Departure: {list.departureDate}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
        >
          {expanded ? "Collapse" : "Open checklist"}
        </button>
      </div>

      <div className="travel-packing-progress">
        <div className="travel-packing-progress-label">
          <strong>{progress.percentage}% ready</strong>
          <span>{progress.completed} of {progress.total} packed</span>
        </div>

        <div
          className="travel-packing-progress-track"
          role="progressbar"
          aria-valuenow={progress.percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${progress.percentage}% packing progress`}
        >
          <span style={{ width: `${progress.percentage}%` }} />
        </div>

        <div className="travel-packing-readiness">
          <span>
            Essential items: {progress.essentialCompleted}/{progress.essentialTotal}
          </span>
          {progress.ready ? (
            <strong className="travel-packing-ready">Ready to go</strong>
          ) : (
            <strong className="travel-packing-pending">
              {progress.remaining} items remaining
            </strong>
          )}
        </div>
      </div>

      {expanded ? (
        <>
          {list.items.length === 0 ? (
            <p className="muted small">
              This checklist is empty. Add items to start preparing.
            </p>
          ) : (
            <div className="travel-packing-categories">
              {PACKING_CATEGORIES.map((category) => {
                const items = list.items.filter(
                  (item) => item.category === category.value,
                );

                if (items.length === 0) return null;

                return (
                  <section
                    className="travel-packing-category"
                    key={category.value}
                  >
                    <h4>
                      {category.icon} {category.label}
                      <span>{items.filter((item) => item.completed).length}/{items.length}</span>
                    </h4>

                    <div className="travel-packing-items">
                      {items.map((item) => (
                        <div
                          className={`travel-packing-item ${item.completed ? "is-completed" : ""}`}
                          key={item.id}
                        >
                          <label>
                            <input
                              type="checkbox"
                              checked={item.completed}
                              onChange={() => onToggle(list.id, item.id)}
                            />
                            <span>{item.name}</span>
                            {item.essential ? (
                              <small className="travel-packing-essential">
                                Essential
                              </small>
                            ) : null}
                          </label>

                          <button
                            type="button"
                            className="travel-packing-remove"
                            aria-label={`Remove ${item.name}`}
                            onClick={() => onDeleteItem(list.id, item.id)}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          <div className="travel-packing-notes">
            <label htmlFor={`packing-notes-${list.id}`}>
              Preparation notes and document reminders
            </label>
            <textarea
              id={`packing-notes-${list.id}`}
              rows={3}
              maxLength={3000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Visa requirements, booking references, documents to collect..."
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onUpdateNotes(list.id, notes)}
            >
              Save notes
            </button>
          </div>

          <div className="travel-packing-card-footer">
            <span className="muted small">
              {progress.remaining} remaining · {progress.essentialRemaining} essential remaining
            </span>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => onDeleteList(list.id)}
            >
              Delete checklist
            </button>
          </div>
        </>
      ) : null}
    </article>
  );
}

// File: web/src/components/TravelPackingCard.tsx
// End of file
