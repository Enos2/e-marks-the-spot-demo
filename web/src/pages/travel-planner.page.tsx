
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-planner.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Travel Planning and Saved Itineraries page at /travel-planner.
 *
 * DETAILED EXPLANATION:
 *   - Generates travel plans through the existing AI trip-plan endpoint.
 *   - Saves generated plans to browser-local storage.
 *   - Lists, searches and filters saved itineraries.
 *   - Supports editing, deleting and exporting saved plans.
 *   - Tracks idea, planned and completed travel.
 *
 * PRIVACY AND STORAGE:
 *   Saved itineraries remain in this browser on this device.
 *   They are not synchronized with the server or other devices.
 *   The AI receives only the destination and planning preferences
 *   submitted in the form.
 */

import { useEffect, useMemo, useState, type FormEvent } from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import TravelItineraryCard from "../components/TravelItineraryCard";

import { describeError } from "../lib/api";
import { aiApi, type Language } from "../lib/endpoints";

import type { PageRoute } from "../lib/page-registry";

import {
  createTravelItinerary,
  deleteTravelItinerary,
  exportTravelItineraries,
  filterTravelItineraries,
  readTravelItineraries,
  updateTravelItinerary,
  writeTravelItineraries,
  type ItineraryStatus,
  type TravelItinerary,
} from "../lib/travel-planner";

import "../styles/travel-planner.css";

export const route: PageRoute = {
  path: "/travel-planner",
  access: "auth",
  title: "Travel Planner",
  nav: {
    label: "Travel Planner",
    order: 50,
  },
};

type Budget = "low" | "medium" | "high";

export default function TravelPlannerPage() {
  const [itineraries, setItineraries] = useState<TravelItinerary[]>(
    () => readTravelItineraries(),
  );

  const [place, setPlace] = useState("");
  const [days, setDays] = useState(2);
  const [budget, setBudget] = useState<Budget>("medium");
  const [interests, setInterests] = useState("");
  const [language, setLanguage] = useState<Language>("en");

  const [generatedPlan, setGeneratedPlan] = useState("");
  const [generatedPlace, setGeneratedPlace] = useState("");
  const [busy, setBusy] = useState(false);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    ItineraryStatus | "all"
  >("all");

  const [notice, setNotice] = useState<{
    kind: "ok" | "error" | "warn" | "info";
    message: string;
  } | null>(null);

  const [storageAvailable, setStorageAvailable] = useState(true);

  useEffect(() => {
    setStorageAvailable(
      writeTravelItineraries(itineraries),
    );
  }, [itineraries]);

  const visibleItineraries = useMemo(
    () => filterTravelItineraries(
      itineraries,
      query,
      statusFilter,
    ),
    [itineraries, query, statusFilter],
  );

  const counts = useMemo(() => ({
    total: itineraries.length,
    ideas: itineraries.filter((item) => item.status === "idea").length,
    planned: itineraries.filter((item) => item.status === "planned").length,
    completed: itineraries.filter((item) => item.status === "completed").length,
  }), [itineraries]);

  async function generatePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanPlace = place.trim();

    if (cleanPlace.length < 2) {
      setNotice({
        kind: "error",
        message: "Enter a destination with at least two characters.",
      });
      return;
    }

    const selectedInterests = interests
      .split(",")
      .map((item) => item.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 10);

    setBusy(true);
    setNotice(null);
    setGeneratedPlan("");

    try {
      const response = await aiApi.tripPlan({
        place: cleanPlace,
        days,
        budget,
        interests: selectedInterests,
        language,
      });

      setGeneratedPlan(response.plan);
      setGeneratedPlace(cleanPlace);

      setNotice({
        kind: "ok",
        message: "Your travel plan is ready. Review it before saving.",
      });
    } catch (error) {
      setNotice({
        kind: "error",
        message: describeError(error),
      });
    } finally {
      setBusy(false);
    }
  }

  function saveGeneratedPlan() {
    if (!generatedPlan.trim() || !generatedPlace.trim()) return;

    const selectedInterests = interests
      .split(",")
      .map((item) => item.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 10);

    const itinerary = createTravelItinerary({
      title: `${generatedPlace} trip`,
      place: generatedPlace,
      days,
      budget,
      interests: selectedInterests,
      plan: generatedPlan,
      notes: "",
      status: "idea",
      startDate: null,
    });

    setItineraries((current) => [
      itinerary,
      ...current,
    ]);

    setGeneratedPlan("");
    setNotice({
      kind: "ok",
      message: "Itinerary saved in this browser.",
    });
  }

  function handleUpdate(
    id: string,
    changes: Partial<
      Pick<
        TravelItinerary,
        "title" | "notes" | "status" | "startDate"
      >
    >,
  ) {
    setItineraries((current) =>
      updateTravelItinerary(current, id, changes),
    );

    setNotice({
      kind: "ok",
      message: "Itinerary updated.",
    });
  }

  function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Delete this saved itinerary? This cannot be undone.",
    );

    if (!confirmed) return;

    setItineraries((current) =>
      deleteTravelItinerary(current, id),
    );

    setNotice({
      kind: "ok",
      message: "Itinerary deleted.",
    });
  }

  function exportAll() {
    if (itineraries.length === 0) return;

    try {
      const content = exportTravelItineraries(itineraries);
      const blob = new Blob(
        [content],
        { type: "application/json;charset=utf-8" },
      );

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = `e-marks-travel-itineraries-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setNotice({
        kind: "ok",
        message: "Your itinerary backup has been downloaded.",
      });
    } catch {
      setNotice({
        kind: "error",
        message: "The itinerary export could not be created.",
      });
    }
  }

  return (
    <div className="stack travel-planner-page">
      <PageHeader
        title="Travel Planner"
        subtitle="Turn destinations into organized trips and keep your travel plans together."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={exportAll}
            disabled={itineraries.length === 0}
          >
            Export plans
          </button>
        }
      />

      {notice ? (
        <Notice kind={notice.kind}>
          {notice.message}
        </Notice>
      ) : null}

      {!storageAvailable ? (
        <Notice kind="warn">
          Browser storage is unavailable or full. Your latest changes
          may not survive a page refresh. Export your plans if possible.
        </Notice>
      ) : null}

      <section className="travel-planner-storage-note">
        <span aria-hidden="true">🔒</span>
        <div>
          <strong>Saved on this device</strong>
          <p>
            Your itineraries are stored in this browser. They are not
            uploaded to your account or synchronized to another device.
            Use Export plans to keep a separate backup.
          </p>
        </div>
      </section>

      <section className="travel-planner-summary">
        <article>
          <span>Total itineraries</span>
          <strong>{counts.total}</strong>
        </article>
        <article>
          <span>Ideas</span>
          <strong>{counts.ideas}</strong>
        </article>
        <article>
          <span>Planned trips</span>
          <strong>{counts.planned}</strong>
        </article>
        <article>
          <span>Completed</span>
          <strong>{counts.completed}</strong>
        </article>
      </section>

      <section className="travel-planner-generator card">
        <div className="travel-planner-section-heading">
          <div>
            <span className="travel-planner-eyebrow">
              AI TRIP BUILDER
            </span>
            <h2>Plan your next adventure</h2>
            <p>
              Generate a suggested itinerary, review it and save it
              to your travel planner.
            </p>
          </div>
          <span className="travel-planner-heading-icon">🧭</span>
        </div>

        <form className="travel-planner-form" onSubmit={generatePlan}>
          <div className="field">
            <label htmlFor="planner-place">Destination</label>
            <input
              id="planner-place"
              type="text"
              maxLength={160}
              value={place}
              onChange={(event) => setPlace(event.target.value)}
              placeholder="Nairobi, Mombasa, Naivasha..."
              required
            />
          </div>

          <div className="travel-planner-form-grid">
            <div className="field">
              <label htmlFor="planner-days">Trip duration</label>
              <select
                id="planner-days"
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={value}>
                    {value} {value === 1 ? "day" : "days"}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="planner-budget">Budget level</label>
              <select
                id="planner-budget"
                value={budget}
                onChange={(event) =>
                  setBudget(event.target.value as Budget)
                }
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="planner-language">Plan language</label>
              <select
                id="planner-language"
                value={language}
                onChange={(event) =>
                  setLanguage(event.target.value as Language)
                }
              >
                <option value="en">English</option>
                <option value="sw">Kiswahili</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="planner-interests">
              Interests (comma separated)
            </label>
            <input
              id="planner-interests"
              type="text"
              maxLength={300}
              value={interests}
              onChange={(event) => setInterests(event.target.value)}
              placeholder="Nature, food, hiking, culture, wildlife..."
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || place.trim().length < 2}
          >
            {busy ? "Generating your plan..." : "Generate travel plan"}
          </button>
        </form>

        {generatedPlan ? (
          <div className="travel-planner-generated">
            <div className="travel-planner-generated-heading">
              <div>
                <span className="travel-planner-eyebrow">
                  GENERATED PLAN
                </span>
                <h3>{generatedPlace}</h3>
              </div>
              <span className="travel-planner-generated-days">
                {days} {days === 1 ? "day" : "days"}
              </span>
            </div>

            <div className="travel-planner-generated-content pre-wrap">
              {generatedPlan}
            </div>

            <div className="travel-planner-generated-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={saveGeneratedPlan}
              >
                Save itinerary
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setGeneratedPlan("")}
              >
                Discard plan
              </button>
            </div>
          </div>
        ) : null}

        <p className="muted small travel-planner-ai-disclaimer">
          AI suggestions may contain inaccurate prices, opening hours
          or travel information. Verify important details with local
          providers before making bookings.
        </p>
      </section>

      <section className="travel-planner-saved">
        <div className="travel-planner-section-heading">
          <div>
            <h2>Saved itineraries</h2>
            <p>
              Manage your upcoming trips, ideas and travel history.
            </p>
          </div>
        </div>

        {itineraries.length > 0 ? (
          <div className="travel-planner-filters">
            <div className="field grow">
              <label htmlFor="planner-search">Search itineraries</label>
              <input
                id="planner-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search destination, notes or interests..."
              />
            </div>

            <div className="field travel-planner-status-filter">
              <label htmlFor="planner-filter-status">Status</label>
              <select
                id="planner-filter-status"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value as ItineraryStatus | "all",
                  )
                }
              >
                <option value="all">All itineraries</option>
                <option value="idea">Ideas</option>
                <option value="planned">Planned</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>
        ) : null}

        {itineraries.length === 0 ? (
          <EmptyState
            icon="🧳"
            title="No saved itineraries yet"
          >
            Generate a trip plan above and save it here. You can then
            add dates, personal notes and track its progress.
          </EmptyState>
        ) : visibleItineraries.length === 0 ? (
          <EmptyState
            icon="🔎"
            title="No matching itineraries"
          >
            Try another search term or change the status filter.
          </EmptyState>
        ) : (
          <div className="travel-planner-list">
            {visibleItineraries.map((itinerary) => (
              <TravelItineraryCard
                key={itinerary.id}
                itinerary={itinerary}
                onUpdate={handleUpdate}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// File: web/src/pages/travel-planner.page.tsx
// End of file
