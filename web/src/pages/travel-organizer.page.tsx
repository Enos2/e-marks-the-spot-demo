
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-organizer.page.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Travel Documents and Booking Organizer page.
 *
 * DETAILED EXPLANATION:
 *   - Creates and manages travel booking records.
 *   - Tracks travel document metadata and expiry dates.
 *   - Links bookings and documents to saved itineraries.
 *   - Filters bookings and documents.
 *   - Exports a JSON backup.
 *
 * SECURITY:
 *   Stores metadata only. It does not upload or store document scans.
 *
 * STORAGE:
 *   Browser-local storage only.
 */

import { useEffect, useMemo, useState, type FormEvent } from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import {
  TravelBookingCard,
  TravelDocumentCard,
} from "../components/TravelOrganizerCard";

import {
  BOOKING_TYPES,
  DOCUMENT_TYPES,
  createTravelBooking,
  createTravelDocument,
  deleteTravelBooking,
  deleteTravelDocument,
  exportTravelOrganizerJson,
  getDocumentExpiry,
  readTravelOrganizerStore,
  updateTravelBookingStatus,
  writeTravelOrganizerStore,
  type TravelBookingStatus,
  type TravelBookingType,
  type TravelDocumentType,
  type TravelOrganizerStore,
} from "../lib/travel-organizer";

import { readTravelItineraries } from "../lib/travel-planner";
import type { PageRoute } from "../lib/page-registry";

import "../styles/travel-organizer.css";

export const route: PageRoute = {
  path: "/travel-organizer",
  access: "auth",
  title: "Travel Organizer",
  nav: {
    label: "Travel Organizer",
    order: 54,
  },
};

function localToday(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function downloadBackup(content: string) {
  const blob = new Blob(
    [content],
    { type: "application/json;charset=utf-8" },
  );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = `e-marks-travel-organizer-${localToday()}.json`;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function TravelOrganizerPage() {
  const [store, setStore] = useState<TravelOrganizerStore>(
    () => readTravelOrganizerStore(),
  );

  const [storageAvailable, setStorageAvailable] = useState(true);
  const [notice, setNotice] = useState<{
    kind: "ok" | "error" | "warn" | "info";
    message: string;
  } | null>(null);

  const itineraries = useMemo(() => readTravelItineraries(), []);

  const [tab, setTab] = useState<"bookings" | "documents">("bookings");
  const [search, setSearch] = useState("");
  const [itineraryFilter, setItineraryFilter] = useState("all");

  const [bookingItinerary, setBookingItinerary] = useState("");
  const [bookingType, setBookingType] = useState<TravelBookingType>("accommodation");
  const [bookingTitle, setBookingTitle] = useState("");
  const [bookingProvider, setBookingProvider] = useState("");
  const [bookingReference, setBookingReference] = useState("");
  const [bookingContact, setBookingContact] = useState("");
  const [bookingLocation, setBookingLocation] = useState("");
  const [bookingStart, setBookingStart] = useState("");
  const [bookingEnd, setBookingEnd] = useState("");
  const [bookingAmount, setBookingAmount] = useState("");
  const [bookingCurrency, setBookingCurrency] = useState<"KES" | "USD" | "GBP" | "EUR">("KES");
  const [bookingStatus, setBookingStatus] = useState<TravelBookingStatus>("pending");
  const [bookingNotes, setBookingNotes] = useState("");

  const [documentItinerary, setDocumentItinerary] = useState("");
  const [documentType, setDocumentType] = useState<TravelDocumentType>("passport");
  const [documentName, setDocumentName] = useState("");
  const [documentHolder, setDocumentHolder] = useState("");
  const [documentCountry, setDocumentCountry] = useState("");
  const [documentReference, setDocumentReference] = useState("");
  const [documentIssueDate, setDocumentIssueDate] = useState("");
  const [documentExpiryDate, setDocumentExpiryDate] = useState("");
  const [documentReminder, setDocumentReminder] = useState("30");
  const [documentNotes, setDocumentNotes] = useState("");

  useEffect(() => {
    setStorageAvailable(writeTravelOrganizerStore(store));
  }, [store]);

  const visibleBookings = useMemo(() => {
    const query = search.trim().toLowerCase();

    return store.bookings.filter((booking) => {
      if (
        itineraryFilter !== "all" &&
        (booking.itineraryId ?? "none") !== itineraryFilter
      ) {
        return false;
      }

      if (!query) return true;

      return [
        booking.title,
        booking.provider,
        booking.reference,
        booking.location,
        booking.contact,
        booking.notes,
      ].join(" ").toLowerCase().includes(query);
    });
  }, [store.bookings, search, itineraryFilter]);

  const visibleDocuments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return store.documents.filter((document) => {
      if (
        itineraryFilter !== "all" &&
        (document.itineraryId ?? "none") !== itineraryFilter
      ) {
        return false;
      }

      if (!query) return true;

      return [
        document.name,
        document.holder,
        document.issuingCountry,
        document.reference,
        document.notes,
      ].join(" ").toLowerCase().includes(query);
    });
  }, [store.documents, search, itineraryFilter]);

  const expirySummary = useMemo(() => {
    const statuses = store.documents.map((document) =>
      getDocumentExpiry(document),
    );

    return {
      expired: statuses.filter((item) => item.severity === "expired").length,
      warning: statuses.filter((item) => item.severity === "warning").length,
      safe: statuses.filter((item) => item.severity === "ok").length,
    };
  }, [store.documents]);

  function handleCreateBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const title = bookingTitle.trim();
    const provider = bookingProvider.trim();
    const amount = bookingAmount.trim() === ""
      ? null
      : Number(bookingAmount);

    if (!title || !provider) {
      setNotice({
        kind: "error",
        message: "Enter a booking title and provider.",
      });
      return;
    }

    if (
      amount !== null &&
      (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000_000_000)
    ) {
      setNotice({
        kind: "error",
        message: "Enter a valid booking amount.",
      });
      return;
    }

    if (bookingStart && bookingEnd && bookingEnd < bookingStart) {
      setNotice({
        kind: "error",
        message: "The booking end date cannot be before its start date.",
      });
      return;
    }

    if (store.bookings.length >= 500) {
      setNotice({
        kind: "error",
        message: "You have reached the 500 booking record limit.",
      });
      return;
    }

    const booking = createTravelBooking({
      itineraryId: bookingItinerary || null,
      type: bookingType,
      provider,
      title,
      reference: bookingReference.trim(),
      contact: bookingContact.trim(),
      location: bookingLocation.trim(),
      startDate: bookingStart || null,
      endDate: bookingEnd || null,
      amount,
      currency: bookingCurrency,
      status: bookingStatus,
      notes: bookingNotes.trim(),
    });

    setStore((current) => ({
      ...current,
      bookings: [booking, ...current.bookings],
    }));

    setBookingTitle("");
    setBookingProvider("");
    setBookingReference("");
    setBookingContact("");
    setBookingLocation("");
    setBookingStart("");
    setBookingEnd("");
    setBookingAmount("");
    setBookingNotes("");
    setBookingStatus("pending");

    setNotice({
      kind: "ok",
      message: "Booking record saved.",
    });
  }

  function handleCreateDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = documentName.trim();
    const reminder = Number(documentReminder);

    if (!name) {
      setNotice({
        kind: "error",
        message: "Enter a document name.",
      });
      return;
    }

    if (!Number.isInteger(reminder) || reminder < 0 || reminder > 365) {
      setNotice({
        kind: "error",
        message: "Reminder days must be between 0 and 365.",
      });
      return;
    }

    if (
      documentIssueDate &&
      documentExpiryDate &&
      documentExpiryDate < documentIssueDate
    ) {
      setNotice({
        kind: "error",
        message: "Expiry date cannot be before the issue date.",
      });
      return;
    }

    if (store.documents.length >= 500) {
      setNotice({
        kind: "error",
        message: "You have reached the 500 document record limit.",
      });
      return;
    }

    const document = createTravelDocument({
      itineraryId: documentItinerary || null,
      type: documentType,
      name,
      holder: documentHolder.trim(),
      issuingCountry: documentCountry.trim(),
      reference: documentReference.trim(),
      issueDate: documentIssueDate || null,
      expiryDate: documentExpiryDate || null,
      reminderDays: reminder,
      notes: documentNotes.trim(),
    });

    setStore((current) => ({
      ...current,
      documents: [document, ...current.documents],
    }));

    setDocumentName("");
    setDocumentHolder("");
    setDocumentCountry("");
    setDocumentReference("");
    setDocumentIssueDate("");
    setDocumentExpiryDate("");
    setDocumentNotes("");
    setDocumentReminder("30");

    setNotice({
      kind: "ok",
      message: "Travel document record saved.",
    });
  }

  function handleDeleteBooking(id: string) {
    if (!window.confirm("Delete this booking record?")) return;

    setStore((current) => ({
      ...current,
      bookings: deleteTravelBooking(current.bookings, id),
    }));
  }

  function handleDeleteDocument(id: string) {
    if (!window.confirm("Delete this travel document record?")) return;

    setStore((current) => ({
      ...current,
      documents: deleteTravelDocument(current.documents, id),
    }));
  }

  function handleBookingStatusChange(
    id: string,
    status: TravelBookingStatus,
  ) {
    setStore((current) => ({
      ...current,
      bookings: updateTravelBookingStatus(current.bookings, id, status),
    }));
  }

  function handleExport() {
    try {
      downloadBackup(exportTravelOrganizerJson(store));

      setNotice({
        kind: "ok",
        message: "Travel organizer backup downloaded.",
      });
    } catch {
      setNotice({
        kind: "error",
        message: "Could not export your travel organizer backup.",
      });
    }
  }

  return (
    <div className="stack travel-organizer-page">
      <PageHeader
        title="Travel Documents & Bookings"
        subtitle="Keep your reservations, booking references and travel document reminders organized."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExport}
            disabled={store.bookings.length === 0 && store.documents.length === 0}
          >
            Export backup
          </button>
        }
      />

      {notice ? (
        <Notice kind={notice.kind}>{notice.message}</Notice>
      ) : null}

      {!storageAvailable ? (
        <Notice kind="warn">
          Browser storage is unavailable or full. Export a backup to
          preserve your latest changes.
        </Notice>
      ) : null}

      <section className="travel-organizer-security-note">
        <strong>Privacy reminder</strong>
        <p>
          Store booking metadata and document reminders only. Do not enter
          passwords, full card numbers, passport scans or other sensitive
          credentials. Records remain in this browser and are not synced.
        </p>
      </section>

      <section className="travel-organizer-summary">
        <article>
          <span>Bookings</span>
          <strong>{store.bookings.length}</strong>
        </article>
        <article>
          <span>Document records</span>
          <strong>{store.documents.length}</strong>
        </article>
        <article>
          <span>Expiry warnings</span>
          <strong>{expirySummary.warning}</strong>
        </article>
        <article>
          <span>Expired documents</span>
          <strong>{expirySummary.expired}</strong>
        </article>
      </section>

      <section className="travel-organizer-tabs">
        <button
          type="button"
          className={`btn ${tab === "bookings" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("bookings")}
        >
          Bookings
        </button>
        <button
          type="button"
          className={`btn ${tab === "documents" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("documents")}
        >
          Travel documents
        </button>
      </section>

      <section className="card travel-organizer-form-card">
        {tab === "bookings" ? (
          <>
            <div className="travel-organizer-section-heading">
              <div>
                <span className="travel-organizer-eyebrow">RESERVATIONS</span>
                <h2>Add a booking</h2>
                <p>Record transport, accommodation and activity reservations.</p>
              </div>
              <span className="travel-organizer-icon">🎫</span>
            </div>

            <form className="travel-organizer-form" onSubmit={handleCreateBooking}>
              <div className="field">
                <label htmlFor="organizer-booking-itinerary">Linked itinerary</label>
                <select
                  id="organizer-booking-itinerary"
                  value={bookingItinerary}
                  onChange={(event) => setBookingItinerary(event.target.value)}
                >
                  <option value="">Standalone booking</option>
                  {itineraries.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} — {item.place}
                    </option>
                  ))}
                </select>
              </div>

              <div className="travel-organizer-form-grid">
                <div className="field">
                  <label htmlFor="organizer-booking-type">Booking type</label>
                  <select
                    id="organizer-booking-type"
                    value={bookingType}
                    onChange={(event) =>
                      setBookingType(event.target.value as TravelBookingType)
                    }
                  >
                    {BOOKING_TYPES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-title">Booking title</label>
                  <input
                    id="organizer-booking-title"
                    value={bookingTitle}
                    maxLength={200}
                    onChange={(event) => setBookingTitle(event.target.value)}
                    placeholder="Nairobi to Mombasa"
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-provider">Provider</label>
                  <input
                    id="organizer-booking-provider"
                    value={bookingProvider}
                    maxLength={200}
                    onChange={(event) => setBookingProvider(event.target.value)}
                    placeholder="Airline, hotel or operator"
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-reference">Booking reference</label>
                  <input
                    id="organizer-booking-reference"
                    value={bookingReference}
                    maxLength={120}
                    onChange={(event) => setBookingReference(event.target.value)}
                    placeholder="Confirmation reference"
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-contact">Provider contact</label>
                  <input
                    id="organizer-booking-contact"
                    value={bookingContact}
                    maxLength={180}
                    onChange={(event) => setBookingContact(event.target.value)}
                    placeholder="Phone or email"
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-location">Location</label>
                  <input
                    id="organizer-booking-location"
                    value={bookingLocation}
                    maxLength={200}
                    onChange={(event) => setBookingLocation(event.target.value)}
                    placeholder="Terminal, hotel or meeting point"
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-start">Start date</label>
                  <input
                    id="organizer-booking-start"
                    type="date"
                    value={bookingStart}
                    onChange={(event) => setBookingStart(event.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-end">End date</label>
                  <input
                    id="organizer-booking-end"
                    type="date"
                    value={bookingEnd}
                    onChange={(event) => setBookingEnd(event.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-amount">Cost (optional)</label>
                  <input
                    id="organizer-booking-amount"
                    type="number"
                    min="0"
                    max="1000000000000"
                    step="0.01"
                    value={bookingAmount}
                    onChange={(event) => setBookingAmount(event.target.value)}
                    placeholder="0.00"
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-currency">Currency</label>
                  <select
                    id="organizer-booking-currency"
                    value={bookingCurrency}
                    onChange={(event) =>
                      setBookingCurrency(event.target.value as typeof bookingCurrency)
                    }
                  >
                    <option value="KES">KES</option>
                    <option value="USD">USD</option>
                    <option value="GBP">GBP</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="organizer-booking-status">Status</label>
                  <select
                    id="organizer-booking-status"
                    value={bookingStatus}
                    onChange={(event) =>
                      setBookingStatus(event.target.value as TravelBookingStatus)
                    }
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="organizer-booking-notes">Notes</label>
                <textarea
                  id="organizer-booking-notes"
                  rows={3}
                  maxLength={3000}
                  value={bookingNotes}
                  onChange={(event) => setBookingNotes(event.target.value)}
                  placeholder="Check-in details, luggage allowance or other reminders..."
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={!bookingTitle.trim() || !bookingProvider.trim()}
              >
                Save booking
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="travel-organizer-section-heading">
              <div>
                <span className="travel-organizer-eyebrow">DOCUMENT REGISTER</span>
                <h2>Add a travel document</h2>
                <p>Track document details and expiry dates without uploading scans.</p>
              </div>
              <span className="travel-organizer-icon">🛂</span>
            </div>

            <form className="travel-organizer-form" onSubmit={handleCreateDocument}>
              <div className="field">
                <label htmlFor="organizer-document-itinerary">Linked itinerary</label>
                <select
                  id="organizer-document-itinerary"
                  value={documentItinerary}
                  onChange={(event) => setDocumentItinerary(event.target.value)}
                >
                  <option value="">General travel document</option>
                  {itineraries.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} — {item.place}
                    </option>
                  ))}
                </select>
              </div>

              <div className="travel-organizer-form-grid">
                <div className="field">
                  <label htmlFor="organizer-document-type">Document type</label>
                  <select
                    id="organizer-document-type"
                    value={documentType}
                    onChange={(event) =>
                      setDocumentType(event.target.value as TravelDocumentType)
                    }
                  >
                    {DOCUMENT_TYPES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="organizer-document-name">Document name</label>
                  <input
                    id="organizer-document-name"
                    value={documentName}
                    maxLength={160}
                    onChange={(event) => setDocumentName(event.target.value)}
                    placeholder="Passport"
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-document-holder">Holder name</label>
                  <input
                    id="organizer-document-holder"
                    value={documentHolder}
                    maxLength={160}
                    onChange={(event) => setDocumentHolder(event.target.value)}
                    placeholder="Document holder"
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-document-country">Issuing country</label>
                  <input
                    id="organizer-document-country"
                    value={documentCountry}
                    maxLength={100}
                    onChange={(event) => setDocumentCountry(event.target.value)}
                    placeholder="Country"
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-document-reference">Reference (optional)</label>
                  <input
                    id="organizer-document-reference"
                    value={documentReference}
                    maxLength={120}
                    onChange={(event) => setDocumentReference(event.target.value)}
                    placeholder="Non-sensitive reference"
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-document-issue">Issue date</label>
                  <input
                    id="organizer-document-issue"
                    type="date"
                    value={documentIssueDate}
                    onChange={(event) => setDocumentIssueDate(event.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-document-expiry">Expiry date</label>
                  <input
                    id="organizer-document-expiry"
                    type="date"
                    value={documentExpiryDate}
                    onChange={(event) => setDocumentExpiryDate(event.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="organizer-document-reminder">Remind before expiry</label>
                  <select
                    id="organizer-document-reminder"
                    value={documentReminder}
                    onChange={(event) => setDocumentReminder(event.target.value)}
                  >
                    <option value="0">On expiry date</option>
                    <option value="7">7 days</option>
                    <option value="14">14 days</option>
                    <option value="30">30 days</option>
                    <option value="60">60 days</option>
                    <option value="90">90 days</option>
                    <option value="180">180 days</option>
                    <option value="365">365 days</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="organizer-document-notes">Notes</label>
                <textarea
                  id="organizer-document-notes"
                  rows={3}
                  maxLength={3000}
                  value={documentNotes}
                  onChange={(event) => setDocumentNotes(event.target.value)}
                  placeholder="Renewal reminders or document requirements..."
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={!documentName.trim()}
              >
                Save document record
              </button>
            </form>
          </>
        )}
      </section>

      <section className="travel-organizer-records">
        <div className="travel-organizer-section-heading">
          <div>
            <h2>{tab === "bookings" ? "Your bookings" : "Your travel documents"}</h2>
            <p>
              {tab === "bookings"
                ? "Review reservations and update their status."
                : "Review expiry dates and document reminders."}
            </p>
          </div>
        </div>

        <div className="travel-organizer-filters">
          <div className="field">
            <label htmlFor="organizer-search">Search records</label>
            <input
              id="organizer-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search title, provider, reference..."
            />
          </div>

          <div className="field">
            <label htmlFor="organizer-filter-itinerary">Trip</label>
            <select
              id="organizer-filter-itinerary"
              value={itineraryFilter}
              onChange={(event) => setItineraryFilter(event.target.value)}
            >
              <option value="all">All trips</option>
              <option value="none">Standalone records</option>
              {itineraries.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {tab === "bookings" ? (
          visibleBookings.length === 0 ? (
            <EmptyState icon="🎫" title="No matching bookings">
              Add a booking above or adjust your search filters.
            </EmptyState>
          ) : (
            <div className="travel-organizer-record-grid">
              {visibleBookings.map((booking) => (
                <div key={booking.id}>
                  {booking.itineraryId ? (
                    <p className="travel-organizer-linked-trip">
                      Linked trip:{" "}
                      {itineraries.find((item) => item.id === booking.itineraryId)?.title
                        ?? "Itinerary no longer available"}
                    </p>
                  ) : null}
                  <TravelBookingCard
                    booking={booking}
                    onStatusChange={handleBookingStatusChange}
                    onDelete={handleDeleteBooking}
                  />
                </div>
              ))}
            </div>
          )
        ) : visibleDocuments.length === 0 ? (
          <EmptyState icon="📄" title="No matching travel documents">
            Add a document record above or adjust your search filters.
          </EmptyState>
        ) : (
          <div className="travel-organizer-record-grid">
            {visibleDocuments.map((document) => (
              <div key={document.id}>
                {document.itineraryId ? (
                  <p className="travel-organizer-linked-trip">
                    Linked trip:{" "}
                    {itineraries.find((item) => item.id === document.itineraryId)?.title
                      ?? "Itinerary no longer available"}
                  </p>
                ) : null}
                <TravelDocumentCard
                  document={document}
                  onDelete={handleDeleteDocument}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// File: web/src/pages/travel-organizer.page.tsx
// End of file
