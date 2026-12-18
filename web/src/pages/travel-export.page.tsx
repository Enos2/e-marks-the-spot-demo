
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-export.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   The Personal Travel Export Center. Members can download their own
 *   travel memories in formats supported by spreadsheet and mapping tools.
 *
 * DETAILED EXPLANATION:
 *   - Loads the member's own marks through the authenticated marks endpoint.
 *   - Retrieves paginated results before enabling export.
 *   - Filters by visit date, category and visibility.
 *   - Supports JSON, CSV, GeoJSON and KML.
 *   - Allows the member to exclude coordinates from an export.
 *   - Displays record counts and export status.
 *
 * PRIVACY:
 *   The page only loads the authenticated member's own marks.
 *   Approximate coordinates remain approximate.
 *   Coordinates are excluded by default.
 *
 * CONNECTS TO:
 *   lib/endpoints.ts
 *   lib/travel-export.ts
 *   components/TravelExportFormatCard.tsx
 *   components/ui.tsx
 */

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import TravelExportFormatCard from "../components/TravelExportFormatCard";
import {
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import { describeError } from "../lib/api";
import {
  marksApi,
  type Category,
  type PublicMark,
  type Visibility,
} from "../lib/endpoints";

import {
  DEFAULT_TRAVEL_EXPORT_FILTERS,
  buildTravelExport,
  downloadTravelExport,
  filterTravelMarks,
  type TravelExportFilters,
  type TravelExportFormat,
} from "../lib/travel-export";

import type { PageRoute } from "../lib/page-registry";

import "../styles/travel-export.css";

export const route: PageRoute = {
  path: "/travel-export",
  access: "auth",
  title: "Travel Export",
  nav: {
    label: "Travel Export",
    order: 47,
  },
};

const FORMATS: Array<{
  format: TravelExportFormat;
  title: string;
  description: string;
  extension: string;
}> = [
  {
    format: "json",
    title: "JSON",
    description:
      "A structured backup of your travel memories and their details.",
    extension: "json",
  },
  {
    format: "csv",
    title: "Spreadsheet",
    description:
      "Open your travel history in Excel, Google Sheets or another spreadsheet application.",
    extension: "csv",
  },
  {
    format: "geojson",
    title: "GeoJSON",
    description:
      "Use your memory locations in compatible GIS and mapping applications.",
    extension: "geojson",
  },
  {
    format: "kml",
    title: "KML",
    description:
      "Open your travel memories in Google Earth and other KML-compatible mapping tools.",
    extension: "kml",
  },
];

const CATEGORIES: Array<{
  value: Category | "all";
  label: string;
}> = [
  { value: "all", label: "All categories" },
  { value: "nature", label: "Nature" },
  { value: "adventure", label: "Adventure" },
  { value: "food", label: "Food" },
  { value: "city", label: "City" },
  { value: "culture", label: "Culture" },
  { value: "event", label: "Event" },
  { value: "general", label: "General" },
];

const VISIBILITIES: Array<{
  value: Visibility | "all";
  label: string;
}> = [
  { value: "all", label: "All visibility settings" },
  { value: "private", label: "Private" },
  { value: "friends", label: "Friends" },
  { value: "public", label: "Public" },
];

export default function TravelExportPage() {
  const [marks, setMarks] = useState<PublicMark[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyFormat, setBusyFormat] =
    useState<TravelExportFormat | null>(null);

  const [filters, setFilters] = useState<TravelExportFilters>({
    ...DEFAULT_TRAVEL_EXPORT_FILTERS,
  });

  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadMarks() {
      setLoading(true);
      setError(null);

      try {
        const all: PublicMark[] = [];
        let cursor: string | undefined;
        let pages = 0;

        do {
          const page = await marksApi.mine({
            limit: 100,
            ...(cursor ? { cursor } : {}),
          });

          all.push(...page.items);
          cursor = page.nextCursor ?? undefined;
          pages += 1;
        } while (cursor && pages < 100);

        if (!cancelled) {
          setMarks(all);
        }

        if (cursor && !cancelled) {
          setError(
            "Your account has more than 10,000 memories. The export currently includes the first 10,000. Contact support if you need a complete archive.",
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(describeError(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadMarks();

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredMarks = useMemo(
    () => filterTravelMarks(marks, filters),
    [marks, filters],
  );

  const withCoordinates = useMemo(
    () => filteredMarks.filter((mark) => !mark.location.approximate).length,
    [filteredMarks],
  );

  const approximateLocations = useMemo(
    () => filteredMarks.filter((mark) => mark.location.approximate).length,
    [filteredMarks],
  );

  function updateFilter<K extends keyof TravelExportFilters>(
    key: K,
    value: TravelExportFilters[K],
  ) {
    setFilters((current) => ({
      ...current,
      [key]: value,
    }));
    setNotice(null);
  }

  function exportFormat(format: TravelExportFormat) {
    if (busyFormat || filteredMarks.length === 0) return;

    setBusyFormat(format);
    setNotice(null);

    try {
      const result = buildTravelExport(
        filteredMarks,
        filters,
        format,
      );

      downloadTravelExport(
        result.content,
        result.mimeType,
        result.extension,
      );

      setNotice(
        `${result.count.toLocaleString()} memories exported as ${format.toUpperCase()}.`,
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyFormat(null);
    }
  }

  function resetFilters() {
    setFilters({
      ...DEFAULT_TRAVEL_EXPORT_FILTERS,
    });
    setNotice(null);
  }

  return (
    <>
      <PageHeader
        title="Travel Export Center"
        subtitle="Take your travel memories with you. Export your own records for backups, spreadsheets and mapping applications."
      />

      {loading ? (
        <Spinner label="Loading your travel memories..." />
      ) : null}

      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : null}

      {notice ? (
        <Notice kind="ok">{notice}</Notice>
      ) : null}

      {!loading ? (
        <div className="stack travel-export-page">
          <section className="travel-export-summary">
            <div className="card travel-export-summary-card">
              <span className="muted small">Your memories loaded</span>
              <strong>{marks.length.toLocaleString()}</strong>
            </div>

            <div className="card travel-export-summary-card">
              <span className="muted small">Matching your filters</span>
              <strong>{filteredMarks.length.toLocaleString()}</strong>
            </div>

            <div className="card travel-export-summary-card">
              <span className="muted small">Exact-location records</span>
              <strong>{withCoordinates.toLocaleString()}</strong>
            </div>

            <div className="card travel-export-summary-card">
              <span className="muted small">Approximate locations</span>
              <strong>{approximateLocations.toLocaleString()}</strong>
            </div>
          </section>

          <section className="card stack">
            <div className="travel-export-section-heading">
              <div>
                <h2>Choose what to export</h2>
                <p className="muted small">
                  Filters apply to every export format.
                </p>
              </div>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={resetFilters}
              >
                Reset filters
              </button>
            </div>

            <div className="travel-export-filters">
              <div className="field">
                <label htmlFor="travel-export-from">
                  Visited from
                </label>
                <input
                  id="travel-export-from"
                  type="date"
                  value={filters.fromDate}
                  max={filters.toDate || undefined}
                  onChange={(event) =>
                    updateFilter("fromDate", event.target.value)
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="travel-export-to">
                  Visited until
                </label>
                <input
                  id="travel-export-to"
                  type="date"
                  value={filters.toDate}
                  min={filters.fromDate || undefined}
                  onChange={(event) =>
                    updateFilter("toDate", event.target.value)
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="travel-export-category">
                  Category
                </label>
                <select
                  id="travel-export-category"
                  value={filters.category}
                  onChange={(event) =>
                    updateFilter(
                      "category",
                      event.target.value as Category | "all",
                    )
                  }
                >
                  {CATEGORIES.map((category) => (
                    <option
                      key={category.value}
                      value={category.value}
                    >
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="travel-export-visibility">
                  Visibility
                </label>
                <select
                  id="travel-export-visibility"
                  value={filters.visibility}
                  onChange={(event) =>
                    updateFilter(
                      "visibility",
                      event.target.value as Visibility | "all",
                    )
                  }
                >
                  {VISIBILITIES.map((visibility) => (
                    <option
                      key={visibility.value}
                      value={visibility.value}
                    >
                      {visibility.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="travel-export-coordinate-option">
              <input
                type="checkbox"
                checked={filters.includeCoordinates}
                onChange={(event) =>
                  updateFilter(
                    "includeCoordinates",
                    event.target.checked,
                  )
                }
              />

              <span>
                <strong>Include location coordinates</strong>
                <span className="muted small">
                  Coordinates are excluded by default. Approximate
                  locations remain approximate in every export.
                </span>
              </span>
            </label>

            <Notice kind="warn">
              Exported files are downloaded to your device. They may
              contain private memories, descriptions, photos and
              location information depending on your settings.
              Store and share them carefully.
            </Notice>
          </section>

          <section className="stack">
            <div>
              <h2>Export format</h2>
              <p className="muted small">
                Choose the format that matches how you want to use
                your memories.
              </p>
            </div>

            {filteredMarks.length === 0 ? (
              <div className="card">
                <p className="muted">
                  No memories match the selected filters. Change
                  your filters or reset them to continue.
                </p>
              </div>
            ) : (
              <div className="travel-export-format-grid">
                {FORMATS.map((item) => (
                  <TravelExportFormatCard
                    key={item.format}
                    format={item.format}
                    title={item.title}
                    description={item.description}
                    extension={item.extension}
                    busy={busyFormat === item.format}
                    disabled={busyFormat !== null}
                    onExport={exportFormat}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="card stack">
            <h2>Export notes</h2>

            <ul className="travel-export-notes">
              <li>
                Only memories belonging to your account are loaded.
              </li>
              <li>
                The export includes memory details, tags, transport
                mode and photo URLs.
              </li>
              <li>
                Trail summary information is included, but the
                actual trail route is not exported.
              </li>
              <li>
                Coordinates are omitted unless you explicitly enable
                them.
              </li>
              <li>
                Approximate locations are never converted into exact
                locations by this export.
              </li>
              <li>
                This export does not change your original memories,
                their visibility or their sharing settings.
              </li>
            </ul>

            <Link
              to="/collections/backup"
              className="btn btn-secondary"
              style={{ justifySelf: "start" }}
            >
              Open Collection Backup
            </Link>
          </section>
        </div>
      ) : null}
    </>
  );
}

// File: web/src/pages/travel-export.page.tsx
// End of file
