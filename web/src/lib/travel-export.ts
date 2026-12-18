
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-export.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Provides safe, consistent exports of a member's own travel memories
 *   in JSON, CSV, GeoJSON and KML formats.
 *
 * DETAILED EXPLANATION:
 *   - Filters marks by date, category and visibility.
 *   - Projects only the fields required by each export format.
 *   - Excludes coordinates when the member disables location export.
 *   - Preserves approximate coordinates supplied by the server.
 *   - Escapes CSV and XML values before generating downloadable files.
 *   - Produces valid GeoJSON and KML documents.
 *
 * PRIVACY:
 *   This module does not request additional location data.
 *   It never attempts to reverse approximate coordinates.
 *   It only processes marks already returned by the authenticated API.
 */

import type {
  Category,
  PublicMark,
  Visibility,
} from "./endpoints";

export type TravelExportFormat =
  | "json"
  | "csv"
  | "geojson"
  | "kml";

export interface TravelExportFilters {
  fromDate: string;
  toDate: string;
  category: Category | "all";
  visibility: Visibility | "all";
  includeCoordinates: boolean;
}

export interface TravelExportRecord {
  id: string;
  title: string;
  description: string | null;
  category: Category;
  visibility: Visibility;
  placeName: string | null;
  visitedAt: string;
  transportMode: string | null;
  tags: string[];
  coordinates: {
    latitude: number;
    longitude: number;
    approximate: boolean;
  } | null;
  trail: {
    available: boolean;
    shared: boolean;
    distanceM: number | null;
    durationS: number | null;
  };
  media: Array<{
    url: string;
    caption: string | null;
  }>;
}

export interface TravelExportDocument {
  format: "e-marks-the-spot-travel-export";
  version: 1;
  exportedAt: string;
  filters: {
    fromDate: string | null;
    toDate: string | null;
    category: string;
    visibility: string;
    coordinatesIncluded: boolean;
  };
  totalRecords: number;
  records: TravelExportRecord[];
}

export const DEFAULT_TRAVEL_EXPORT_FILTERS: TravelExportFilters = {
  fromDate: "",
  toDate: "",
  category: "all",
  visibility: "all",
  includeCoordinates: false,
};

function validDate(value: string): number | null {
  if (!value) return null;

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.getTime();
}

export function filterTravelMarks(
  marks: PublicMark[],
  filters: TravelExportFilters,
): PublicMark[] {
  const from = validDate(filters.fromDate);
  const to = validDate(filters.toDate);

  return marks
    .filter((mark) => {
      if (filters.category !== "all" && mark.category !== filters.category) {
        return false;
      }

      if (filters.visibility !== "all" && mark.visibility !== filters.visibility) {
        return false;
      }

      const visited = new Date(mark.visitedAt).getTime();

      if (!Number.isFinite(visited)) {
        return false;
      }

      if (from !== null && visited < from) {
        return false;
      }

      if (to !== null && visited >= to + 86_400_000) {
        return false;
      }

      return true;
    })
    .sort(
      (a, b) =>
        new Date(a.visitedAt).getTime() -
        new Date(b.visitedAt).getTime(),
    );
}

export function toTravelExportRecords(
  marks: PublicMark[],
  includeCoordinates: boolean,
): TravelExportRecord[] {
  return marks.map((mark) => ({
    id: mark.id,
    title: mark.title,
    description: mark.description,
    category: mark.category,
    visibility: mark.visibility,
    placeName: mark.placeName,
    visitedAt: mark.visitedAt,
    transportMode: mark.transportMode,
    tags: [...mark.tags],
    coordinates: includeCoordinates
      ? {
          latitude: mark.location.lat,
          longitude: mark.location.lng,
          approximate: mark.location.approximate,
        }
      : null,
    trail: {
      available: mark.trail.available,
      shared: mark.trail.shared,
      distanceM: mark.trail.distanceM,
      durationS: mark.trail.durationS,
    },
    media: mark.media.map((item) => ({
      url: item.url,
      caption: item.caption,
    })),
  }));
}

function makeDocument(
  marks: PublicMark[],
  filters: TravelExportFilters,
): TravelExportDocument {
  const records = toTravelExportRecords(
    marks,
    filters.includeCoordinates,
  );

  return {
    format: "e-marks-the-spot-travel-export",
    version: 1,
    exportedAt: new Date().toISOString(),
    filters: {
      fromDate: filters.fromDate || null,
      toDate: filters.toDate || null,
      category: filters.category,
      visibility: filters.visibility,
      coordinatesIncluded: filters.includeCoordinates,
    },
    totalRecords: records.length,
    records,
  };
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  const text = Array.isArray(value)
    ? value.join("; ")
    : String(value);

  return `"${text.replace(/"/g, '""')}"`;
}

function makeCsv(
  records: TravelExportRecord[],
): string {
  const headers = [
    "ID",
    "Title",
    "Description",
    "Category",
    "Visibility",
    "Place",
    "Visited At",
    "Transport Mode",
    "Tags",
    "Latitude",
    "Longitude",
    "Location Approximate",
    "Trail Available",
    "Trail Shared",
    "Trail Distance (m)",
    "Trail Duration (s)",
    "Photos",
  ];

  const rows = records.map((record) => [
    record.id,
    record.title,
    record.description,
    record.category,
    record.visibility,
    record.placeName,
    record.visitedAt,
    record.transportMode,
    record.tags,
    record.coordinates?.latitude ?? "",
    record.coordinates?.longitude ?? "",
    record.coordinates?.approximate ?? "",
    record.trail.available,
    record.trail.shared,
    record.trail.distanceM,
    record.trail.durationS,
    record.media.map((item) => item.url),
  ]);

  return [
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ].join("\r\n");
}

function makeGeoJson(
  records: TravelExportRecord[],
): object {
  return {
    type: "FeatureCollection",
    name: "E Marks the Spot travel memories",
    features: records.map((record) => ({
      type: "Feature",
      id: record.id,
      geometry: record.coordinates
        ? {
            type: "Point",
            coordinates: [
              record.coordinates.longitude,
              record.coordinates.latitude,
            ],
          }
        : null,
      properties: {
        title: record.title,
        description: record.description,
        category: record.category,
        visibility: record.visibility,
        placeName: record.placeName,
        visitedAt: record.visitedAt,
        transportMode: record.transportMode,
        tags: record.tags,
        locationApproximate:
          record.coordinates?.approximate ?? null,
        trailAvailable: record.trail.available,
        trailShared: record.trail.shared,
        trailDistanceM: record.trail.distanceM,
        photos: record.media,
      },
    })),
  };
}

function xmlEscape(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function makeKml(
  records: TravelExportRecord[],
): string {
  const placemarks = records.map((record) => {
    const description = [
      record.description ?? "",
      `Category: ${record.category}`,
      `Visibility: ${record.visibility}`,
      `Visited: ${record.visitedAt}`,
      record.placeName ? `Place: ${record.placeName}` : "",
      record.coordinates?.approximate
        ? "Location: approximate"
        : "",
      record.trail.available
        ? `Trail distance: ${record.trail.distanceM ?? "Unknown"} metres`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    const point = record.coordinates
      ? `<Point><coordinates>${record.coordinates.longitude},${record.coordinates.latitude},0</coordinates></Point>`
      : "";

    return [
      "<Placemark>",
      `<name>${xmlEscape(record.title)}</name>`,
      `<description>${xmlEscape(description)}</description>`,
      `<TimeStamp><when>${xmlEscape(record.visitedAt)}</when></TimeStamp>`,
      point,
      "</Placemark>",
    ].join("");
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    "<Document>",
    "<name>E Marks the Spot travel memories</name>",
    ...placemarks,
    "</Document>",
    "</kml>",
  ].join("\n");
}

export function buildTravelExport(
  marks: PublicMark[],
  filters: TravelExportFilters,
  format: TravelExportFormat,
): {
  content: string;
  mimeType: string;
  extension: string;
  count: number;
} {
  const selected = filterTravelMarks(marks, filters);
  const document = makeDocument(selected, filters);

  switch (format) {
    case "json":
      return {
        content: JSON.stringify(document, null, 2),
        mimeType: "application/json;charset=utf-8",
        extension: "json",
        count: selected.length,
      };

    case "csv":
      return {
        content: makeCsv(document.records),
        mimeType: "text/csv;charset=utf-8",
        extension: "csv",
        count: selected.length,
      };

    case "geojson":
      return {
        content: JSON.stringify(
          makeGeoJson(document.records),
          null,
          2,
        ),
        mimeType: "application/geo+json;charset=utf-8",
        extension: "geojson",
        count: selected.length,
      };

    case "kml":
      return {
        content: makeKml(document.records),
        mimeType: "application/vnd.google-earth.kml+xml;charset=utf-8",
        extension: "kml",
        count: selected.length,
      };
  }
}

export function downloadTravelExport(
  content: string,
  mimeType: string,
  extension: string,
): void {
  const blob = new Blob(
    ["\uFEFF", content],
    { type: mimeType },
  );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10);

  anchor.href = url;
  anchor.download = `e-marks-the-spot-travel-export-${date}.${extension}`;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// File: web/src/lib/travel-export.ts
// End of file
