
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/explore.page.tsx
 * STATUS: UPDATED FILE
 *
 * PURPOSE:
 *   The Explore page (/explore): everything for discovering new places,
 *   marks and people.
 *
 * DETAILED EXPLANATION:
 *   FIVE TABS:
 *     TRENDING        Marks getting attention, plus personalized recommendations.
 *     SEARCH          Search public marks by title, description, tags and place.
 *     NEARBY          Public marks around the member, displayed on a map.
 *     POPULAR PLACES  Places marked by at least two different people.
 *     PEOPLE          Search explorers, discover suggestions and manage follows.
 *
 *   PEOPLE FUNCTIONALITY:
 *     - Search explorers by name or username.
 *     - Display recommended explorers.
 *     - Load the current relationship for each explorer.
 *     - Follow public accounts immediately.
 *     - Send follow requests to private accounts.
 *     - Display pending follow requests.
 *     - Cancel pending requests.
 *     - Unfollow accounts.
 *     - Prevent duplicate follow actions while a request is processing.
 *
 * PRIVACY:
 *   Marks whose owners hide exact locations never appear in Nearby or maps.
 *   The browser location is read only after the member requests it.
 *
 * CONNECTS TO:
 *   lib/endpoints.ts
 *   lib/feed-api.ts
 *   components/SearchBox.tsx
 *   components/MarkCard.tsx
 *   components/MapView.tsx
 *   components/ui.tsx
 *   lib/hooks.ts
 */

import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import MapView, { type MapPinData } from "../components/MapView";
import MarkCard from "../components/MarkCard";
import SearchBox from "../components/SearchBox";

import {
  Avatar,
  EmptyState,
  LoadMore,
  Notice,
  PageHeader,
  Spinner,
  Tabs,
} from "../components/ui";

import { describeError } from "../lib/api";

import {
  marksApi,
  recommendationsApi,
  socialApi,
  usersApi,
  type Category,
  type PersonSummary,
  type PublicMark,
} from "../lib/endpoints";

import { feedApi } from "../lib/feed-api";

import {
  CATEGORY_LABEL,
  categoryEmoji,
  formatDistance,
} from "../lib/format";

import {
  getBrowserPosition,
  useAsync,
  type GeoPoint,
} from "../lib/hooks";

import type { PageRoute } from "../lib/page-registry";

import "../styles/pages.css";

export const route: PageRoute = {
  path: "/explore",
  access: "auth",
  title: "Explore",
  nav: {
    label: "Explore",
    order: 30,
  },
};

type TabId = "trending" | "search" | "nearby" | "places" | "people";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "trending", label: "Trending" },
  { id: "search", label: "Search" },
  { id: "nearby", label: "Nearby" },
  { id: "places", label: "Popular places" },
  { id: "people", label: "People" },
];

const RADII = [
  { m: 1000, label: "1 km" },
  { m: 2000, label: "2 km" },
  { m: 5000, label: "5 km" },
  { m: 10_000, label: "10 km" },
  { m: 25_000, label: "25 km" },
];

const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];

function CategorySelect({
  value,
  onChange,
  id,
}: {
  value: Category | "";
  onChange: (value: Category | "") => void;
  id: string;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>Category</label>

      <select
        id={id}
        value={value}
        onChange={(event) =>
          onChange(event.target.value as Category | "")
        }
      >
        <option value="">All</option>

        {CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {categoryEmoji(category)} {CATEGORY_LABEL[category]}
          </option>
        ))}
      </select>
    </div>
  );
}

function MarkGrid({ marks }: { marks: PublicMark[] }) {
  return (
    <div className="cards-grid">
      {marks.map((mark) => (
        <MarkCard key={mark.id} mark={mark} />
      ))}
    </div>
  );
}

function LocationBar({
  position,
  busy,
  error,
  onLocate,
}: {
  position: GeoPoint | null;
  busy: boolean;
  error: string | null;
  onLocate: () => void;
}) {
  return (
    <div className="stack" style={{ marginBottom: 14 }}>
      <div className="row">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onLocate}
          disabled={busy}
        >
          {busy
            ? "Finding you..."
            : position
              ? "Update my location"
              : "Use my location"}
        </button>

        <span className="muted small">
          {position
            ? `Using your location (accurate to about ${Math.round(position.accuracy)} m).`
            : "We read your location only when you press this button."}
        </span>
      </div>

      {error ? <Notice kind="warn">{error}</Notice> : null}
    </div>
  );
}

function TrendingTab() {
  const trending = useAsync(
    () => recommendationsApi.trending(18),
    [],
  );

  const forYou = useAsync(
    () => recommendationsApi.forYou({ limit: 12 }),
    [],
  );

  return (
    <>
      {trending.error ? (
        <Notice kind="error">{trending.error}</Notice>
      ) : null}

      {trending.loading && !trending.data ? (
        <Spinner label="Loading trending marks..." />
      ) : null}

      {trending.data ? (
        trending.data.items.length > 0 ? (
          <MarkGrid marks={trending.data.items} />
        ) : (
          <EmptyState
            icon="🔥"
            title="Nothing is trending yet"
          >
            When people share public marks and others like them,
            they will show up here.
          </EmptyState>
        )
      ) : null}

      {forYou.data && forYou.data.items.length > 0 ? (
        <>
          <h2 className="section-title">For you</h2>
          <MarkGrid marks={forYou.data.items} />
        </>
      ) : null}
    </>
  );
}

function SearchTab({ initialQ }: { initialQ: string }) {
  const [input, setInput] = useState(initialQ);
  const [category, setCategory] = useState<Category | "">("");
  const [tag, setTag] = useState("");

  const [applied, setApplied] = useState<{
    q: string;
    category: Category | "";
    tag: string;
  }>({
    q: initialQ.trim(),
    category: "",
    tag: "",
  });

  const [items, setItems] = useState<PublicMark[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(cursor?: string) {
    if (applied.q.length < 2) {
      setItems([]);
      setNext(null);
      return;
    }

    setLoading(true);

    try {
      const page = await feedApi.search({
        q: applied.q,
        limit: 12,
        ...(applied.category
          ? { category: applied.category }
          : {}),
        ...(applied.tag
          ? { tag: applied.tag }
          : {}),
        ...(cursor ? { cursor } : {}),
      });

      const marks = page.items.map((item) => item.mark);

      setItems((previous) =>
        cursor ? [...previous, ...marks] : marks,
      );

      setNext(page.nextCursor);
      setError(null);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void run();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied]);

  useEffect(() => {
    if (initialQ.trim() !== applied.q) {
      setInput(initialQ);

      setApplied((previous) => ({
        ...previous,
        q: initialQ.trim(),
      }));
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ]);

  function searchFor(text: string) {
    setInput(text);

    setApplied({
      q: text.trim(),
      category,
      tag: tag.trim().toLowerCase().replace(/^#/, ""),
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    searchFor(input);
  }

  return (
    <>
      <form className="filters" onSubmit={submit}>
        <div className="field grow">
          <label htmlFor="explore-q">Search words</label>

          <SearchBox
            id="explore-q"
            value={input}
            onChange={setInput}
            onPick={searchFor}
            placeholder="Beach, waterfall, nyama choma..."
          />
        </div>

        <CategorySelect
          id="explore-category"
          value={category}
          onChange={setCategory}
        />

        <div className="field">
          <label htmlFor="explore-tag">Tag</label>

          <input
            id="explore-tag"
            type="text"
            value={tag}
            onChange={(event) => setTag(event.target.value)}
            placeholder="hike"
          />
        </div>

        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      {error ? <Notice kind="error">{error}</Notice> : null}

      {applied.q.length < 2 ? (
        <p className="muted">
          Type at least two letters and press Search.
        </p>
      ) : null}

      {loading && items.length === 0 ? (
        <Spinner label="Searching..." />
      ) : null}

      {applied.q.length >= 2 &&
      !loading &&
      items.length === 0 &&
      !error ? (
        <EmptyState icon="🔎" title="No marks found">
          Try different words, or remove a filter.
        </EmptyState>
      ) : null}

      <MarkGrid marks={items} />

      <LoadMore
        hasMore={next !== null}
        loading={loading}
        onClick={() => void run(next ?? undefined)}
      />
    </>
  );
}

function NearbyTab({
  position,
  locBusy,
  locError,
  onLocate,
}: {
  position: GeoPoint | null;
  locBusy: boolean;
  locError: string | null;
  onLocate: () => void;
}) {
  const [radius, setRadius] = useState(5000);
  const [category, setCategory] = useState<Category | "">("");

  const nearby = useAsync(
    () =>
      position
        ? marksApi.nearby({
            lat: position.lat,
            lng: position.lng,
            radius,
            ...(category ? { category } : {}),
            limit: 30,
          })
        : Promise.resolve({
            items: [] as Awaited<
              ReturnType<typeof marksApi.nearby>
            >["items"],
          }),
    [position?.lat, position?.lng, radius, category],
  );

  const pins: MapPinData[] = (
    nearby.data?.items ?? []
  ).map((mark) => ({
    id: mark.id,
    lat: mark.location.lat,
    lng: mark.location.lng,
    title: mark.title,
    subtitle: `${formatDistance(mark.distanceM)} away`,
    href: `/marks/${mark.id}`,
    emoji: categoryEmoji(mark.category),
  }));

  return (
    <>
      <LocationBar
        position={position}
        busy={locBusy}
        error={locError}
        onLocate={onLocate}
      />

      {position ? (
        <>
          <div className="filters">
            <div className="field">
              <label htmlFor="nearby-radius">Within</label>

              <select
                id="nearby-radius"
                value={radius}
                onChange={(event) =>
                  setRadius(Number(event.target.value))
                }
              >
                {RADII.map((item) => (
                  <option key={item.m} value={item.m}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <CategorySelect
              id="nearby-category"
              value={category}
              onChange={setCategory}
            />
          </div>

          {nearby.error ? (
            <Notice kind="error">{nearby.error}</Notice>
          ) : null}

          <MapView
            height={320}
            pins={pins}
            me={position}
            fit={pins.length > 0}
            center={position}
            zoom={13}
          />

          {nearby.loading && !nearby.data ? (
            <Spinner label="Looking around you..." />
          ) : null}

          {nearby.data && nearby.data.items.length === 0 ? (
            <div style={{ marginTop: 16 }}>
              <EmptyState
                icon="🧭"
                title="Nothing marked near you yet"
              >
                Try a bigger distance, or be the first to mark
                a spot here.
              </EmptyState>
            </div>
          ) : null}

          <div
            className="cards-grid"
            style={{ marginTop: 18 }}
          >
            {nearby.data?.items.map((mark) => (
              <div key={mark.id} className="stack">
                <MarkCard mark={mark} />

                <span className="muted small">
                  {formatDistance(mark.distanceM)} from you
                </span>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}

function PlacesTab({
  position,
  locBusy,
  locError,
  onLocate,
}: {
  position: GeoPoint | null;
  locBusy: boolean;
  locError: string | null;
  onLocate: () => void;
}) {
  const [radius, setRadius] = useState(10_000);
  const [category, setCategory] = useState<Category | "">("");

  const places = useAsync(
    () =>
      position
        ? recommendationsApi.places({
            lat: position.lat,
            lng: position.lng,
            radius,
            ...(category ? { category } : {}),
            limit: 20,
          })
        : Promise.resolve({
            items: [] as Awaited<
              ReturnType<typeof recommendationsApi.places>
            >["items"],
          }),
    [position?.lat, position?.lng, radius, category],
  );

  const pins: MapPinData[] = (
    places.data?.items ?? []
  ).map((place, index) => ({
    id: `${place.name}-${index}`,
    lat: place.location.lat,
    lng: place.location.lng,
    title: place.name,
    subtitle: `${place.people} people · ${place.marks} marks`,
    emoji: categoryEmoji(place.category),
  }));

  return (
    <>
      <LocationBar
        position={position}
        busy={locBusy}
        error={locError}
        onLocate={onLocate}
      />

      {position ? (
        <>
          <div className="filters">
            <div className="field">
              <label htmlFor="places-radius">Within</label>

              <select
                id="places-radius"
                value={radius}
                onChange={(event) =>
                  setRadius(Number(event.target.value))
                }
              >
                {RADII.map((item) => (
                  <option key={item.m} value={item.m}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <CategorySelect
              id="places-category"
              value={category}
              onChange={setCategory}
            />
          </div>

          <p className="muted small">
            A place is listed only when at least two different
            people have marked it.
          </p>

          {places.error ? (
            <Notice kind="error">{places.error}</Notice>
          ) : null}

          <MapView
            height={300}
            pins={pins}
            me={position}
            fit={pins.length > 0}
            center={position}
            zoom={12}
          />

          {places.loading && !places.data ? (
            <Spinner label="Finding popular places..." />
          ) : null}

          {places.data && places.data.items.length === 0 ? (
            <div style={{ marginTop: 16 }}>
              <EmptyState
                icon="📍"
                title="No popular places here yet"
              >
                Try a bigger distance or another category.
              </EmptyState>
            </div>
          ) : null}

          <div className="card" style={{ marginTop: 16 }}>
            {places.data?.items.map((place, index) => (
              <div
                className="place-item"
                key={`${place.name}-${index}`}
              >
                <span className="place-emoji">
                  {categoryEmoji(place.category)}
                </span>

                <div>
                  <strong>{place.name}</strong>

                  <div className="muted small">
                    {place.people} people · {place.marks} marks ·{" "}
                    {place.likes} likes
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}

/**
 * PEOPLE TAB
 *
 * This component handles the relationship between the signed-in
 * member and each explorer shown in search or recommendations.
 */

type FollowState =
  | "loading"
  | "not-following"
  | "following"
  | "requested"
  | "unavailable";

type ExplorerWithReason = PersonSummary & {
  reason?: string;
};

function ExplorerRow({
  person,
  reason,
}: {
  person: ExplorerWithReason;
  reason?: string;
}) {
  const [followState, setFollowState] =
    useState<FollowState>("loading");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadRelationship() {
      try {
        const response = await usersApi.profile(person.username);

        if (!active) return;

        const relationship = response.user.relationship;

        if (relationship.iFollow) {
          setFollowState("following");
        } else if (relationship.iRequested) {
          setFollowState("requested");
        } else {
          setFollowState("not-following");
        }
      } catch {
        if (active) {
          setFollowState("unavailable");
        }
      }
    }

    void loadRelationship();

    return () => {
      active = false;
    };
  }, [person.username]);

  async function toggleFollow() {
    if (busy || followState === "loading" ||
        followState === "unavailable") {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      if (
        followState === "following" ||
        followState === "requested"
      ) {
        await socialApi.unfollow(person.id);
        setFollowState("not-following");
      } else {
        const response = await socialApi.follow(person.id);

        setFollowState(
          response.status === "accepted"
            ? "following"
            : "requested",
        );
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const buttonLabel = (() => {
    switch (followState) {
      case "loading":
        return "Loading...";
      case "following":
        return "Following";
      case "requested":
        return "Requested";
      case "unavailable":
        return "Unavailable";
      default:
        return "Follow";
    }
  })();

  const buttonClass =
    followState === "following" ||
    followState === "requested"
      ? "btn btn-secondary"
      : "btn btn-primary";

  return (
    <div className="stack">
      <div className="person-row">
        <Avatar person={person} size={42} />

        <div style={{ flex: 1, minWidth: 0 }}>
          <Link to={`/u/${person.username}`}>
            <strong>{person.displayName}</strong>
          </Link>

          <div className="muted small">
            @{person.username}
            {reason ? ` · ${reason}` : ""}
          </div>
        </div>

        <button
          type="button"
          className={buttonClass}
          onClick={() => void toggleFollow()}
          disabled={
            busy ||
            followState === "loading" ||
            followState === "unavailable"
          }
          aria-label={`${buttonLabel} ${person.displayName}`}
        >
          {busy ? "Please wait..." : buttonLabel}
        </button>
      </div>

      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : null}

      {followState === "unavailable" ? (
        <p className="muted small">
          Relationship information could not be loaded.
          Open this explorer's profile to manage the connection.
        </p>
      ) : null}
    </div>
  );
}

function PeopleTab() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");

  const results = useAsync(
    () =>
      query.length >= 2
        ? usersApi.search(query)
        : Promise.resolve({ items: [] }),
    [query],
  );

  const suggested = useAsync(
    () => recommendationsApi.people(10),
    [],
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(input.trim());
  }

  return (
    <>
      <form className="filters" onSubmit={submit}>
        <div className="field grow">
          <label htmlFor="people-q">
            Find an explorer
          </label>

          <input
            id="people-q"
            type="search"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Name or username"
          />
        </div>

        <button
          type="submit"
          className="btn btn-primary"
        >
          Search
        </button>
      </form>

      {query.length >= 2 ? (
        <div className="card">
          {results.loading && !results.data ? (
            <Spinner label="Searching..." />
          ) : null}

          {results.error ? (
            <Notice kind="error">{results.error}</Notice>
          ) : null}

          {results.data &&
          results.data.items.length === 0 ? (
            <p className="muted">
              Nobody found for "{query}".
            </p>
          ) : null}

          {results.data?.items.map((person) => (
            <ExplorerRow
              key={person.id}
              person={person}
            />
          ))}
        </div>
      ) : null}

      {suggested.loading && !suggested.data ? (
        <Spinner label="Finding explorers for you..." />
      ) : null}

      {suggested.error ? (
        <Notice kind="error">{suggested.error}</Notice>
      ) : null}

      {suggested.data &&
      suggested.data.items.length > 0 ? (
        <>
          <h2 className="section-title">
            Explorers to follow
          </h2>

          <div className="card">
            {suggested.data.items.map((person) => (
              <ExplorerRow
                key={person.id}
                person={person}
                reason={person.reason}
              />
            ))}
          </div>
        </>
      ) : null}

      {suggested.data &&
      suggested.data.items.length === 0 &&
      query.length < 2 ? (
        <EmptyState
          icon="👥"
          title="No explorer suggestions yet"
        >
          Search for people by their name or username to
          discover other explorers.
        </EmptyState>
      ) : null}
    </>
  );
}

export default function ExplorePage() {
  const [params, setParams] = useSearchParams();

  const q = params.get("q") ?? "";
  const requested = params.get("tab");

  const tab = (
    TABS.some((item) => item.id === requested)
      ? requested
      : q
        ? "search"
        : "trending"
  ) as TabId;

  const [position, setPosition] =
    useState<GeoPoint | null>(null);

  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] =
    useState<string | null>(null);

  async function locate() {
    setLocError(null);
    setLocBusy(true);

    try {
      setPosition(await getBrowserPosition());
    } catch (err) {
      setLocError(
        err instanceof Error
          ? err.message
          : "Could not read your location.",
      );
    } finally {
      setLocBusy(false);
    }
  }

  function changeTab(id: TabId) {
    setParams(
      id === "search" && q
        ? { tab: id, q }
        : { tab: id },
    );
  }

  return (
    <>
      <PageHeader
        title="Explore"
        subtitle="Discover places, marks and explorers."
      />

      <Tabs<TabId>
        tabs={TABS}
        active={tab}
        onChange={changeTab}
      />

      {tab === "trending" ? <TrendingTab /> : null}

      {tab === "search" ? (
        <SearchTab initialQ={q} />
      ) : null}

      {tab === "nearby" ? (
        <NearbyTab
          position={position}
          locBusy={locBusy}
          locError={locError}
          onLocate={() => void locate()}
        />
      ) : null}

      {tab === "places" ? (
        <PlacesTab
          position={position}
          locBusy={locBusy}
          locError={locError}
          onLocate={() => void locate()}
        />
      ) : null}

      {tab === "people" ? <PeopleTab /> : null}
    </>
  );
}

// File: web/src/pages/explore.page.tsx
// End of file
