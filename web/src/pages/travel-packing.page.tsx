
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-packing.page.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Travel Packing Lists and Trip Readiness page.
 *
 * DETAILED EXPLANATION:
 *   - Creates checklists linked to saved itineraries.
 *   - Provides a reusable packing essentials starter list.
 *   - Allows custom items and categories.
 *   - Tracks trip preparation progress.
 *   - Stores document reminders and notes.
 *   - Exports packing data as JSON.
 *
 * STORAGE:
 *   Packing lists are stored locally in this browser.
 */

import { useEffect, useMemo, useState, type FormEvent } from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import TravelPackingCard from "../components/TravelPackingCard";

import {
  PACKING_CATEGORIES,
  PACKING_PRESETS,
  addPackingItem,
  createPackingItem,
  createPackingList,
  deletePackingItem,
  deletePackingList,
  exportTravelPackingJson,
  getPackingProgress,
  readTravelPackingStore,
  togglePackingItem,
  updatePackingListNotes,
  writeTravelPackingStore,
  type PackingCategory,
  type TravelPackingList,
  type TravelPackingStore,
} from "../lib/travel-packing";

import { readTravelItineraries } from "../lib/travel-planner";
import type { PageRoute } from "../lib/page-registry";

import "../styles/travel-packing.css";

export const route: PageRoute = {
  path: "/travel-packing",
  access: "auth",
  title: "Travel Packing",
  nav: {
    label: "Packing Lists",
    order: 53,
  },
};

function downloadJson(content: string) {
  const blob = new Blob(
    [content],
    { type: "application/json;charset=utf-8" },
  );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = `e-marks-packing-lists-${new Date()
    .toISOString()
    .slice(0, 10)}.json`;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function localToday(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function TravelPackingPage() {
  const [store, setStore] = useState<TravelPackingStore>(
    () => readTravelPackingStore(),
  );

  const [storageAvailable, setStorageAvailable] = useState(true);
  const [notice, setNotice] = useState<{
    kind: "ok" | "error" | "warn" | "info";
    message: string;
  } | null>(null);

  const itineraries = useMemo(
    () => readTravelItineraries(),
    [],
  );

  const [listName, setListName] = useState("");
  const [destination, setDestination] = useState("");
  const [itineraryId, setItineraryId] = useState("");
  const [departureDate, setDepartureDate] = useState("");

  const [activeListId, setActiveListId] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemCategory, setItemCategory] = useState<PackingCategory>("other");
  const [itemEssential, setItemEssential] = useState(false);

  useEffect(() => {
    setStorageAvailable(writeTravelPackingStore(store));
  }, [store]);

  const overall = useMemo(() => {
    const allItems = store.lists.flatMap((list) => list.items);
    const completed = allItems.filter((item) => item.completed).length;
    const essential = allItems.filter((item) => item.essential);
    const essentialCompleted = essential.filter((item) => item.completed).length;

    return {
      lists: store.lists.length,
      items: allItems.length,
      completed,
      remaining: allItems.length - completed,
      essentialRemaining: essential.length - essentialCompleted,
      percentage: allItems.length === 0
        ? 0
        : Math.round((completed / allItems.length) * 100),
    };
  }, [store]);

  function handleCreateList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanName = listName.trim();
    const cleanDestination = destination.trim();

    if (!cleanName || !cleanDestination) {
      setNotice({
        kind: "error",
        message: "Enter a checklist name and destination.",
      });
      return;
    }

    if (store.lists.length >= 100) {
      setNotice({
        kind: "error",
        message: "You have reached the maximum of 100 packing lists.",
      });
      return;
    }

    const linked = itineraries.find((item) => item.id === itineraryId);

    const list = createPackingList({
      name: cleanName,
      destination: cleanDestination,
      itineraryId: linked?.id ?? null,
      departureDate: departureDate || linked?.startDate || null,
    });

    setStore((current) => ({
      ...current,
      lists: [list, ...current.lists],
    }));

    setActiveListId(list.id);
    setListName("");
    setDestination("");
    setItineraryId("");
    setDepartureDate("");

    setNotice({
      kind: "ok",
      message: "Packing checklist created.",
    });
  }

  function handleItineraryChange(id: string) {
    setItineraryId(id);

    const selected = itineraries.find((item) => item.id === id);

    if (selected) {
      setDestination(selected.place);
      setListName(`${selected.title} packing list`);
      setDepartureDate(selected.startDate ?? "");
    }
  }

  function handleAddItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = itemName.trim();

    if (!activeListId || !name) return;

    const list = store.lists.find((item) => item.id === activeListId);

    if (!list) return;

    if (list.items.length >= 500) {
      setNotice({
        kind: "error",
        message: "This checklist has reached the 500-item limit.",
      });
      return;
    }

    const item = createPackingItem({
      name,
      category: itemCategory,
      essential: itemEssential,
    });

    setStore((current) => ({
      ...current,
      lists: addPackingItem(current.lists, activeListId, item),
    }));

    setItemName("");
    setItemEssential(false);

    setNotice({
      kind: "ok",
      message: "Packing item added.",
    });
  }

  function handleAddEssentials() {
    if (!activeListId) return;

    const list = store.lists.find((item) => item.id === activeListId);

    if (!list) return;

    const existing = new Set(
      list.items.map((item) => item.name.toLowerCase()),
    );

    const additions = PACKING_PRESETS
      .filter((item) => !existing.has(item.name.toLowerCase()))
      .map((item) => createPackingItem(item));

    if (list.items.length + additions.length > 500) {
      setNotice({
        kind: "error",
        message: "There is not enough room for all preset items.",
      });
      return;
    }

    setStore((current) => ({
      ...current,
      lists: current.lists.map((entry) => entry.id === activeListId
        ? {
            ...entry,
            items: [...entry.items, ...additions],
            updatedAt: new Date().toISOString(),
          }
        : entry),
    }));

    setNotice({
      kind: "ok",
      message: `${additions.length} packing essentials added.`,
    });
  }

  function handleToggle(listId: string, itemId: string) {
    setStore((current) => ({
      ...current,
      lists: togglePackingItem(current.lists, listId, itemId),
    }));
  }

  function handleDeleteItem(listId: string, itemId: string) {
    setStore((current) => ({
      ...current,
      lists: deletePackingItem(current.lists, listId, itemId),
    }));
  }

  function handleDeleteList(listId: string) {
    if (!window.confirm("Delete this packing checklist and all its items?")) {
      return;
    }

    setStore((current) => ({
      ...current,
      lists: deletePackingList(current.lists, listId),
    }));

    if (activeListId === listId) setActiveListId("");

    setNotice({
      kind: "ok",
      message: "Packing checklist deleted.",
    });
  }

  function handleSaveNotes(listId: string, notes: string) {
    setStore((current) => ({
      ...current,
      lists: updatePackingListNotes(current.lists, listId, notes),
    }));

    setNotice({
      kind: "ok",
      message: "Preparation notes saved.",
    });
  }

  function handleExport() {
    try {
      downloadJson(exportTravelPackingJson(store.lists));

      setNotice({
        kind: "ok",
        message: "Packing list backup downloaded.",
      });
    } catch {
      setNotice({
        kind: "error",
        message: "Could not export your packing lists.",
      });
    }
  }

  const activeList = store.lists.find(
    (list) => list.id === activeListId,
  );

  return (
    <div className="stack travel-packing-page">
      <PageHeader
        title="Travel Packing & Readiness"
        subtitle="Prepare for your trips, organize essential documents and track everything you still need to pack."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExport}
            disabled={store.lists.length === 0}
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

      <section className="travel-packing-storage-note">
        🔒 Your packing lists are stored in this browser on this device.
        They are not synchronized with other devices.
      </section>

      <section className="travel-packing-overview">
        <article>
          <span>Checklists</span>
          <strong>{overall.lists}</strong>
        </article>
        <article>
          <span>Items packed</span>
          <strong>{overall.completed}/{overall.items}</strong>
        </article>
        <article>
          <span>Items remaining</span>
          <strong>{overall.remaining}</strong>
        </article>
        <article>
          <span>Essential items remaining</span>
          <strong>{overall.essentialRemaining}</strong>
        </article>
      </section>

      <section className="card travel-packing-create">
        <div className="travel-packing-section-heading">
          <div>
            <span className="travel-packing-eyebrow">NEW CHECKLIST</span>
            <h2>Prepare for a trip</h2>
            <p>Create a checklist or link it to an existing itinerary.</p>
          </div>
          <span className="travel-packing-heading-icon">🧳</span>
        </div>

        <form onSubmit={handleCreateList} className="travel-packing-form">
          <div className="field">
            <label htmlFor="packing-itinerary">Saved itinerary</label>
            <select
              id="packing-itinerary"
              value={itineraryId}
              onChange={(event) => handleItineraryChange(event.target.value)}
            >
              <option value="">Standalone trip</option>
              {itineraries.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} — {item.place}
                </option>
              ))}
            </select>
          </div>

          <div className="travel-packing-form-grid">
            <div className="field">
              <label htmlFor="packing-list-name">Checklist name</label>
              <input
                id="packing-list-name"
                value={listName}
                maxLength={120}
                onChange={(event) => setListName(event.target.value)}
                placeholder="Mombasa holiday"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="packing-destination">Destination</label>
              <input
                id="packing-destination"
                value={destination}
                maxLength={160}
                onChange={(event) => setDestination(event.target.value)}
                placeholder="Mombasa, Kenya"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="packing-departure">Departure date</label>
              <input
                id="packing-departure"
                type="date"
                min={localToday()}
                value={departureDate}
                onChange={(event) => setDepartureDate(event.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={!listName.trim() || !destination.trim()}
          >
            Create packing checklist
          </button>
        </form>
      </section>

      <section className="card travel-packing-add-item">
        <div className="travel-packing-section-heading">
          <div>
            <span className="travel-packing-eyebrow">CHECKLIST ITEMS</span>
            <h2>Add packing items</h2>
            <p>Select a checklist before adding items.</p>
          </div>
        </div>

        <form onSubmit={handleAddItem} className="travel-packing-form">
          <div className="field">
            <label htmlFor="packing-active-list">Checklist</label>
            <select
              id="packing-active-list"
              value={activeListId}
              onChange={(event) => setActiveListId(event.target.value)}
            >
              <option value="">Choose a checklist</option>
              {store.lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name} — {list.destination}
                </option>
              ))}
            </select>
          </div>

          <div className="travel-packing-form-grid">
            <div className="field">
              <label htmlFor="packing-item-name">Item name</label>
              <input
                id="packing-item-name"
                value={itemName}
                maxLength={160}
                onChange={(event) => setItemName(event.target.value)}
                placeholder="Travel adapter"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="packing-item-category">Category</label>
              <select
                id="packing-item-category"
                value={itemCategory}
                onChange={(event) =>
                  setItemCategory(event.target.value as PackingCategory)
                }
              >
                {PACKING_CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="travel-packing-essential-toggle">
            <input
              type="checkbox"
              checked={itemEssential}
              onChange={(event) => setItemEssential(event.target.checked)}
            />
            Mark as essential
          </label>

          <div className="travel-packing-action-row">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!activeListId || !itemName.trim()}
            >
              Add item
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleAddEssentials}
              disabled={!activeListId}
            >
              Add standard packing essentials
            </button>
          </div>
        </form>
      </section>

      <section className="travel-packing-saved">
        <div className="travel-packing-section-heading">
          <div>
            <h2>Your packing checklists</h2>
            <p>Track preparation progress for every planned trip.</p>
          </div>
        </div>

        {store.lists.length === 0 ? (
          <EmptyState
            icon="🧳"
            title="No packing checklists yet"
          >
            Create your first checklist above to start preparing for
            your next trip.
          </EmptyState>
        ) : (
          <div className="travel-packing-list">
            {store.lists.map((list: TravelPackingList) => {
              const linked = list.itineraryId
                ? itineraries.find((item) => item.id === list.itineraryId)
                : null;

              return (
                <div key={list.id}>
                  {list.itineraryId && !linked ? (
                    <Notice kind="info">
                      The original itinerary is no longer available.
                      This packing checklist has been preserved.
                    </Notice>
                  ) : null}

                  <TravelPackingCard
                    list={list}
                    onToggle={handleToggle}
                    onDeleteItem={handleDeleteItem}
                    onDeleteList={handleDeleteList}
                    onUpdateNotes={handleSaveNotes}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

// File: web/src/pages/travel-packing.page.tsx
// End of file
