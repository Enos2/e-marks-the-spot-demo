
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/TravelOrganizerCard.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Reusable cards for booking and document records.
 *
 * DETAILED EXPLANATION:
 *   - Displays booking details and status controls.
 *   - Displays document metadata and expiry warnings.
 *   - Allows users to remove records.
 */

import {
  BOOKING_TYPES,
  DOCUMENT_TYPES,
  getDocumentExpiry,
  type TravelBooking,
  type TravelBookingStatus,
  type TravelDocument,
} from "../lib/travel-organizer";

interface BookingProps {
  booking: TravelBooking;
  onStatusChange: (id: string, status: TravelBookingStatus) => void;
  onDelete: (id: string) => void;
}

export function TravelBookingCard({
  booking,
  onStatusChange,
  onDelete,
}: BookingProps) {
  const type = BOOKING_TYPES.find((item) => item.value === booking.type);

  return (
    <article className="card travel-organizer-card">
      <div className="travel-organizer-card-heading">
        <div>
          <span className="travel-organizer-type">
            {type?.icon} {type?.label ?? "Booking"}
          </span>
          <h3>{booking.title}</h3>
          <p className="muted small">{booking.provider}</p>
        </div>
        <span className={`travel-organizer-status status-${booking.status}`}>
          {booking.status}
        </span>
      </div>

      <dl className="travel-organizer-details">
        {booking.reference ? (
          <>
            <dt>Reference</dt>
            <dd>{booking.reference}</dd>
          </>
        ) : null}
        {booking.contact ? (
          <>
            <dt>Contact</dt>
            <dd>{booking.contact}</dd>
          </>
        ) : null}
        {booking.location ? (
          <>
            <dt>Location</dt>
            <dd>{booking.location}</dd>
          </>
        ) : null}
        {booking.startDate ? (
          <>
            <dt>Start date</dt>
            <dd>{booking.startDate}</dd>
          </>
        ) : null}
        {booking.endDate ? (
          <>
            <dt>End date</dt>
            <dd>{booking.endDate}</dd>
          </>
        ) : null}
        {booking.amount !== null ? (
          <>
            <dt>Cost</dt>
            <dd>
              {booking.currency}{" "}
              {booking.amount.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}
            </dd>
          </>
        ) : null}
      </dl>

      {booking.notes ? (
        <p className="travel-organizer-notes">{booking.notes}</p>
      ) : null}

      <div className="travel-organizer-card-actions">
        <label className="travel-organizer-status-control">
          <span>Update status</span>
          <select
            value={booking.status}
            onChange={(event) =>
              onStatusChange(
                booking.id,
                event.target.value as TravelBookingStatus,
              )
            }
          >
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
            <option value="completed">Completed</option>
          </select>
        </label>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => onDelete(booking.id)}
        >
          Delete
        </button>
      </div>
    </article>
  );
}

interface DocumentProps {
  document: TravelDocument;
  onDelete: (id: string) => void;
}

export function TravelDocumentCard({
  document,
  onDelete,
}: DocumentProps) {
  const type = DOCUMENT_TYPES.find((item) => item.value === document.type);
  const expiry = getDocumentExpiry(document);

  return (
    <article className="card travel-organizer-card">
      <div className="travel-organizer-card-heading">
        <div>
          <span className="travel-organizer-type">
            {type?.icon} {type?.label ?? "Document"}
          </span>
          <h3>{document.name}</h3>
        </div>
        <span className={`travel-organizer-expiry expiry-${expiry.severity}`}>
          {expiry.label}
        </span>
      </div>

      <dl className="travel-organizer-details">
        {document.holder ? (
          <>
            <dt>Holder</dt>
            <dd>{document.holder}</dd>
          </>
        ) : null}
        {document.issuingCountry ? (
          <>
            <dt>Issuing country</dt>
            <dd>{document.issuingCountry}</dd>
          </>
        ) : null}
        {document.reference ? (
          <>
            <dt>Reference</dt>
            <dd>{document.reference}</dd>
          </>
        ) : null}
        {document.issueDate ? (
          <>
            <dt>Issue date</dt>
            <dd>{document.issueDate}</dd>
          </>
        ) : null}
        {document.expiryDate ? (
          <>
            <dt>Expiry date</dt>
            <dd>{document.expiryDate}</dd>
          </>
        ) : null}
        <dt>Reminder window</dt>
        <dd>{document.reminderDays} days before expiry</dd>
      </dl>

      {document.notes ? (
        <p className="travel-organizer-notes">{document.notes}</p>
      ) : null}

      <div className="travel-organizer-card-actions">
        <span className="muted small">
          Metadata only — no document file stored.
        </span>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => onDelete(document.id)}
        >
          Delete
        </button>
      </div>
    </article>
  );
}

// File: web/src/components/TravelOrganizerCard.tsx
// End of file
