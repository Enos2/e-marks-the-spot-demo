
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/group-travel.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Group Travel & Trip Coordination page.
 *
 * DETAILED EXPLANATION:
 *   - Creates and manages group trips.
 *   - Records participants and their responsibilities.
 *   - Tracks preparation, packing and booking tasks.
 *   - Maintains trip notes.
 *   - Supports JSON backup and restore.
 *
 * STORAGE:
 *   Data is local to this browser. It is not live collaboration.
 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import type { PageRoute } from "../lib/page-registry";

import {
  addGroupNote,
  addGroupParticipant,
  addGroupTask,
  createGroupTrip,
  deleteGroupNote,
  removeGroupParticipant,
  deleteGroupTask,
  deleteGroupTrip,
  exportGroupTrips,
  filterGroupTrips,
  formatGroupDate,
  importGroupTrips,
  readGroupTravelStore,
  updateGroupTask,
  writeGroupTravelStore,
  type GroupTaskCategory,
  type GroupTrip,
} from "../lib/group-travel";

import { readTravelItineraries } from "../lib/travel-planner";

import "../styles/group-travel.css";

export const route: PageRoute = {
  path: "/group-travel",
  access: "auth",
  title: "Group Travel",
  nav: {
    label: "Group Travel",
    order: 55,
  },
};

const CATEGORY_LABELS: Record<GroupTaskCategory, string> = {
  packing: "Packing",
  booking: "Booking",
  transport: "Transport",
  food: "Food",
  documents: "Documents",
  activities: "Activities",
  other: "Other",
};

export default function GroupTravelPage() {
  const [trips, setTrips] = useState<GroupTrip[]>(
    () => readGroupTravelStore().trips,
  );

  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    kind: "ok" | "error" | "warn" | "info";
    message: string;
  } | null>(null);

  const [storageAvailable, setStorageAvailable] = useState(true);
  const importRef = useRef<HTMLInputElement>(null);

  const [tripTitle, setTripTitle] = useState("");
  const [destination, setDestination] = useState("");
  const [itineraryId, setItineraryId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [description, setDescription] = useState("");

  const [participantName, setParticipantName] = useState("");
  const [participantContact, setParticipantContact] = useState("");
  const [participantResponsibility, setParticipantResponsibility] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskCategory, setTaskCategory] = useState<GroupTaskCategory>("packing");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");

  const [noteAuthor, setNoteAuthor] = useState("");
  const [noteContent, setNoteContent] = useState("");

  const [showTripForm, setShowTripForm] = useState(false);

  const itineraries = useMemo(() => readTravelItineraries(), []);
  const visibleTrips = useMemo(
    () => filterGroupTrips(trips, query),
    [trips, query],
  );

  const selectedTrip = trips.find((trip) => trip.id === selectedId) ?? null;

  useEffect(() => {
    setStorageAvailable(
      writeGroupTravelStore({ version: 1, trips }),
    );
  }, [trips]);

  function updateTrips(next: GroupTrip[]) {
    setTrips(next);
  }

  function handleCreateTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (endDate && startDate && endDate < startDate) {
      setNotice({
        kind: "error",
        message: "The end date cannot be earlier than the start date.",
      });
      return;
    }

    const trip = createGroupTrip({
      title: tripTitle,
      destination,
      itineraryId: itineraryId || null,
      startDate: startDate || null,
      endDate: endDate || null,
      description,
    });

    if (!trip.title || !trip.destination) {
      setNotice({
        kind: "error",
        message: "Enter a trip title and destination.",
      });
      return;
    }

    updateTrips([trip, ...trips]);
    setSelectedId(trip.id);
    setTripTitle("");
    setDestination("");
    setItineraryId("");
    setStartDate("");
    setEndDate("");
    setDescription("");
    setShowTripForm(false);
    setNotice({ kind: "ok", message: "Group trip created." });
  }

  function handleAddParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTrip) return;

    if (!participantName.trim()) {
      setNotice({ kind: "error", message: "Enter the participant's name." });
      return;
    }

    updateTrips(addGroupParticipant(trips, selectedTrip.id, {
      name: participantName,
      contact: participantContact,
      responsibility: participantResponsibility,
    }));

    setParticipantName("");
    setParticipantContact("");
    setParticipantResponsibility("");
    setNotice({ kind: "ok", message: "Participant added to this trip." });
  }

  function handleAddTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTrip) return;

    if (!taskTitle.trim()) {
      setNotice({ kind: "error", message: "Enter a task title." });
      return;
    }

    updateTrips(addGroupTask(trips, selectedTrip.id, {
      title: taskTitle,
      description: taskDescription,
      category: taskCategory,
      assignedTo: taskAssignee || null,
      dueDate: taskDueDate || null,
    }));

    setTaskTitle("");
    setTaskDescription("");
    setTaskCategory("packing");
    setTaskAssignee("");
    setTaskDueDate("");
    setNotice({ kind: "ok", message: "Task added." });
  }

  function handleAddNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTrip) return;

    if (!noteContent.trim()) {
      setNotice({ kind: "error", message: "Write a note first." });
      return;
    }

    updateTrips(addGroupNote(
      trips,
      selectedTrip.id,
      noteAuthor,
      noteContent,
    ));

    setNoteContent("");
    setNotice({ kind: "ok", message: "Trip note saved." });
  }

  function handleDeleteTrip(trip: GroupTrip) {
    if (!window.confirm(`Delete "${trip.title}" and all its group data?`)) {
      return;
    }

    updateTrips(deleteGroupTrip(trips, trip.id));
    setSelectedId(null);
    setNotice({ kind: "ok", message: "Group trip deleted." });
  }

  function exportBackup() {
    try {
      const blob = new Blob(
        [exportGroupTrips(trips)],
        { type: "application/json;charset=utf-8" },
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = `e-marks-group-trips-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setNotice({ kind: "ok", message: "Group-trip backup downloaded." });
    } catch {
      setNotice({ kind: "error", message: "Could not create the backup." });
    }
  }

  async function handleImportFile(file: File | undefined) {
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setNotice({
        kind: "error",
        message: "The backup file is too large. Maximum size is 5 MB.",
      });
      return;
    }

    try {
      const raw = await file.text();
      const result = importGroupTrips(raw);

      if (result.error) {
        setNotice({ kind: "error", message: result.error });
        return;
      }

      if (result.trips.length === 0) {
        setNotice({ kind: "warn", message: "The backup contains no trips." });
        return;
      }

      const replace = window.confirm(
        "Choose OK to replace all current group trips with this backup. Choose Cancel to merge the imported trips.",
      );

      const nextTrips = replace
        ? result.trips
        : [
            ...result.trips.filter(
              (incoming) => !trips.some((existing) => existing.id === incoming.id),
            ),
            ...trips,
          ];

      updateTrips(nextTrips);
      setSelectedId(null);
      setNotice({
        kind: "ok",
        message: replace
          ? `${result.trips.length} group trips restored.`
          : `${nextTrips.length - trips.length} new group trips imported.`,
      });
    } catch {
      setNotice({ kind: "error", message: "Could not read the backup file." });
    } finally {
      if (importRef.current) importRef.current.value = "";
    }
  }

  const completedTasks = selectedTrip?.tasks.filter((task) => task.completed).length ?? 0;
  const totalTasks = selectedTrip?.tasks.length ?? 0;

  return (
    <div className="stack group-travel-page">
      <PageHeader
        title="Group Travel"
        subtitle="Coordinate participants, trip responsibilities and preparation tasks."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={exportBackup}
              disabled={trips.length === 0}
            >
              Export backup
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => importRef.current?.click()}
            >
              Import backup
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => void handleImportFile(event.target.files?.[0])}
            />
          </>
        }
      />

      {notice ? <Notice kind={notice.kind}>{notice.message}</Notice> : null}

      {!storageAvailable ? (
        <Notice kind="warn">
          Browser storage is unavailable or full. Export a backup before leaving this page.
        </Notice>
      ) : null}

      <section className="group-travel-local-warning">
        <strong>Local planning workspace</strong>
        <p>
          Group trips are currently saved in this browser. Adding a participant
          does not send an invitation or grant another person account access.
        </p>
      </section>

      <section className="group-travel-overview">
        <article>
          <span>Group trips</span>
          <strong>{trips.length}</strong>
        </article>
        <article>
          <span>Participants</span>
          <strong>{trips.reduce((sum, trip) => sum + trip.participants.length, 0)}</strong>
        </article>
        <article>
          <span>Preparation tasks</span>
          <strong>{trips.reduce((sum, trip) => sum + trip.tasks.length, 0)}</strong>
        </article>
        <article>
          <span>Completed tasks</span>
          <strong>
            {trips.reduce(
              (sum, trip) => sum + trip.tasks.filter((task) => task.completed).length,
              0,
            )}
          </strong>
        </article>
      </section>

      <div className="group-travel-layout">
        <aside className="group-travel-sidebar">
          <div className="group-travel-sidebar-heading">
            <div>
              <h2>Your group trips</h2>
              <p>{visibleTrips.length} shown</p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowTripForm((value) => !value)}
            >
              {showTripForm ? "Close" : "New trip"}
            </button>
          </div>

          {showTripForm ? (
            <form className="group-travel-form" onSubmit={handleCreateTrip}>
              <div className="field">
                <label htmlFor="group-title">Trip title</label>
                <input
                  id="group-title"
                  value={tripTitle}
                  maxLength={160}
                  onChange={(event) => setTripTitle(event.target.value)}
                  placeholder="Family holiday"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="group-destination">Destination</label>
                <input
                  id="group-destination"
                  value={destination}
                  maxLength={160}
                  onChange={(event) => setDestination(event.target.value)}
                  placeholder="Mombasa"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="group-itinerary">Link saved itinerary</label>
                <select
                  id="group-itinerary"
                  value={itineraryId}
                  onChange={(event) => setItineraryId(event.target.value)}
                >
                  <option value="">No linked itinerary</option>
                  {itineraries.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} — {item.place}
                    </option>
                  ))}
                </select>
              </div>

              <div className="group-travel-date-grid">
                <div className="field">
                  <label htmlFor="group-start">Start date</label>
                  <input
                    id="group-start"
                    type="date"
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="group-end">End date</label>
                  <input
                    id="group-end"
                    type="date"
                    min={startDate || undefined}
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="group-description">Trip description</label>
                <textarea
                  id="group-description"
                  rows={3}
                  maxLength={3000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Purpose, plans and important details..."
                />
              </div>

              <button type="submit" className="btn btn-primary">
                Create group trip
              </button>
            </form>
          ) : null}

          <div className="field">
            <label htmlFor="group-search">Search trips</label>
            <input
              id="group-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search trips..."
            />
          </div>

          <div className="group-travel-trip-list">
            {visibleTrips.map((trip) => (
              <button
                type="button"
                key={trip.id}
                className={`group-travel-trip-option ${selectedId === trip.id ? "is-selected" : ""}`}
                onClick={() => setSelectedId(trip.id)}
              >
                <strong>{trip.title}</strong>
                <span>{trip.destination}</span>
                <small>
                  {trip.participants.length} participants · {trip.tasks.length} tasks
                </small>
              </button>
            ))}
            {visibleTrips.length === 0 ? (
              <p className="muted small">No matching group trips.</p>
            ) : null}
          </div>
        </aside>

        <main className="group-travel-detail">
          {!selectedTrip ? (
            <EmptyState
              icon="🧳"
              title="Select or create a group trip"
            >
              Choose a trip from the left to manage participants, tasks and notes.
            </EmptyState>
          ) : (
            <>
              <header className="group-travel-detail-header">
                <div>
                  <span className="group-travel-eyebrow">GROUP TRIP WORKSPACE</span>
                  <h2>{selectedTrip.title}</h2>
                  <p>{selectedTrip.destination}</p>
                  <div className="group-travel-date-range">
                    {formatGroupDate(selectedTrip.startDate)}
                    {" — "}
                    {formatGroupDate(selectedTrip.endDate)}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleDeleteTrip(selectedTrip)}
                >
                  Delete trip
                </button>
              </header>

              {selectedTrip.description ? (
                <p className="group-travel-description">{selectedTrip.description}</p>
              ) : null}

              {selectedTrip.itineraryId ? (
                <p className="group-travel-linked-itinerary">
                  Linked itinerary:{" "}
                  {itineraries.find((item) => item.id === selectedTrip.itineraryId)?.title
                    ?? "The linked itinerary is no longer available."}
                </p>
              ) : null}

              <section className="group-travel-progress">
                <div>
                  <strong>Preparation progress</strong>
                  <span>{completedTasks} of {totalTasks} tasks completed</span>
                </div>
                <div className="group-travel-progress-track">
                  <span
                    style={{
                      width: `${totalTasks ? (completedTasks / totalTasks) * 100 : 0}%`,
                    }}
                  />
                </div>
              </section>

              <section className="group-travel-section">
                <div className="group-travel-section-title">
                  <div>
                    <h3>Participants & responsibilities</h3>
                    <p>Keep track of who is joining and what they are handling.</p>
                  </div>
                  <span>{selectedTrip.participants.length}</span>
                </div>

                <form className="group-travel-inline-form" onSubmit={handleAddParticipant}>
                  <div className="field">
                    <label htmlFor="participant-name">Name</label>
                    <input
                      id="participant-name"
                      value={participantName}
                      maxLength={100}
                      onChange={(event) => setParticipantName(event.target.value)}
                      placeholder="Participant name"
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="participant-contact">Contact (optional)</label>
                    <input
                      id="participant-contact"
                      value={participantContact}
                      maxLength={160}
                      onChange={(event) => setParticipantContact(event.target.value)}
                      placeholder="Email or phone"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="participant-role">Responsibility</label>
                    <input
                      id="participant-role"
                      value={participantResponsibility}
                      maxLength={160}
                      onChange={(event) => setParticipantResponsibility(event.target.value)}
                      placeholder="e.g. Transport"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Add participant
                  </button>
                </form>

                {selectedTrip.participants.length ? (
                  <div className="group-travel-participant-list">
                    {selectedTrip.participants.map((person) => (
                      <article key={person.id}>
                        <div className="group-travel-avatar">
                          {person.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="group-travel-person-details">
                          <strong>{person.name}</strong>
                          {person.contact ? <span>{person.contact}</span> : null}
                          {person.responsibility ? (
                            <small>{person.responsibility}</small>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            if (window.confirm(`Remove ${person.name} from this trip?`)) {
                              updateTrips(
                                removeGroupParticipant(trips, selectedTrip.id, person.id),
                              );
                            }
                          }}
                        >
                          Remove
                        </button>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="muted small">No participants added yet.</p>
                )}
              </section>

              <section className="group-travel-section">
                <div className="group-travel-section-title">
                  <div>
                    <h3>Tasks & packing checklist</h3>
                    <p>Assign preparation tasks and mark them complete.</p>
                  </div>
                  <span>{selectedTrip.tasks.length}</span>
                </div>

                <form className="group-travel-task-form" onSubmit={handleAddTask}>
                  <div className="field">
                    <label htmlFor="group-task-title">Task</label>
                    <input
                      id="group-task-title"
                      value={taskTitle}
                      maxLength={160}
                      onChange={(event) => setTaskTitle(event.target.value)}
                      placeholder="Book accommodation"
                      required
                    />
                  </div>

                  <div className="group-travel-task-fields">
                    <div className="field">
                      <label htmlFor="group-task-category">Category</label>
                      <select
                        id="group-task-category"
                        value={taskCategory}
                        onChange={(event) =>
                          setTaskCategory(event.target.value as GroupTaskCategory)
                        }
                      >
                        {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="group-task-assignee">Assign to</label>
                      <select
                        id="group-task-assignee"
                        value={taskAssignee}
                        onChange={(event) => setTaskAssignee(event.target.value)}
                      >
                        <option value="">Unassigned</option>
                        {selectedTrip.participants.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="group-task-date">Due date</label>
                      <input
                        id="group-task-date"
                        type="date"
                        value={taskDueDate}
                        onChange={(event) => setTaskDueDate(event.target.value)}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="group-task-description">Details (optional)</label>
                    <textarea
                      id="group-task-description"
                      rows={2}
                      maxLength={1500}
                      value={taskDescription}
                      onChange={(event) => setTaskDescription(event.target.value)}
                      placeholder="Add useful details..."
                    />
                  </div>

                  <button type="submit" className="btn btn-primary">
                    Add task
                  </button>
                </form>

                <div className="group-travel-task-list">
                  {selectedTrip.tasks.map((task) => {
                    const assignee = selectedTrip.participants.find(
                      (person) => person.id === task.assignedTo,
                    );

                    return (
                      <article
                        key={task.id}
                        className={task.completed ? "is-completed" : ""}
                      >
                        <input
                          type="checkbox"
                          checked={task.completed}
                          aria-label={`Mark ${task.title} complete`}
                          onChange={(event) => updateTrips(
                            updateGroupTask(
                              trips,
                              selectedTrip.id,
                              task.id,
                              { completed: event.target.checked },
                            ),
                          )}
                        />
                        <div className="group-travel-task-content">
                          <strong>{task.title}</strong>
                          <div className="group-travel-task-meta">
                            <span>{CATEGORY_LABELS[task.category]}</span>
                            <span>{assignee ? `Assigned to ${assignee.name}` : "Unassigned"}</span>
                            {task.dueDate ? (
                              <span>Due {formatGroupDate(task.dueDate)}</span>
                            ) : null}
                          </div>
                          {task.description ? <p>{task.description}</p> : null}
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          aria-label={`Delete task ${task.title}`}
                          onClick={() => {
                            if (window.confirm(`Delete task "${task.title}"?`)) {
                              updateTrips(deleteGroupTask(trips, selectedTrip.id, task.id));
                            }
                          }}
                        >
                          Delete
                        </button>
                      </article>
                    );
                  })}

                  {selectedTrip.tasks.length === 0 ? (
                    <p className="muted small">No tasks yet. Add the first preparation task above.</p>
                  ) : null}
                </div>
              </section>

              <section className="group-travel-section">
                <div className="group-travel-section-title">
                  <div>
                    <h3>Trip notes</h3>
                    <p>Record meeting points, decisions and other useful details.</p>
                  </div>
                  <span>{selectedTrip.notes.length}</span>
                </div>

                <form className="group-travel-note-form" onSubmit={handleAddNote}>
                  <div className="field">
                    <label htmlFor="group-note-author">Author</label>
                    <input
                      id="group-note-author"
                      value={noteAuthor}
                      maxLength={100}
                      onChange={(event) => setNoteAuthor(event.target.value)}
                      placeholder="Your name"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="group-note-content">Note</label>
                    <textarea
                      id="group-note-content"
                      rows={3}
                      maxLength={3000}
                      value={noteContent}
                      onChange={(event) => setNoteContent(event.target.value)}
                      placeholder="Add a group planning note..."
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Save note
                  </button>
                </form>

                <div className="group-travel-note-list">
                  {selectedTrip.notes.map((note) => (
                    <article key={note.id}>
                      <div>
                        <strong>{note.author}</strong>
                        <time>{new Date(note.createdAt).toLocaleString()}</time>
                      </div>
                      <p>{note.content}</p>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          if (window.confirm("Delete this trip note?")) {
                            updateTrips(deleteGroupNote(trips, selectedTrip.id, note.id));
                          }
                        }}
                      >
                        Delete note
                      </button>
                    </article>
                  ))}
                  {selectedTrip.notes.length === 0 ? (
                    <p className="muted small">No trip notes have been added.</p>
                  ) : null}
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

// File: web/src/pages/group-travel.page.tsx
// End of file
