
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/lib/geo.ts
 * STATUS: UPDATED
 *
 * PURPOSE:
 *   Shared coordinate validation, geographic calculations, trail processing,
 *   PostGIS text generation, and deterministic privacy-preserving location fuzzing.
 *
 * DETAILED EXPLANATION:
 *   - Zod schemas validate coordinates, trails, nearby searches and map bounds.
 *   - Haversine calculations measure distances over the Earth's surface.
 *   - Douglas-Peucker simplifies recorded trails without recursive stack growth.
 *   - PostGIS helpers produce parameter-ready WKT coordinate strings.
 *   - stableFuzz uses HMAC-derived bearing and distance with a spherical
 *     destination-point calculation to maintain the configured offset range.
 *
 * SECURITY:
 *   Hidden locations must use stableFuzz(), never random per-request offsets.
 *   The HMAC prevents clients from choosing or predicting offsets without
 *   access to the server secret.
 *
 * USED BY: marks, hunts, help, recommendations and lib/mark-view.ts.
 *
 * AI NOTE:
 *   PostGIS uses longitude first; application JSON uses { lat, lng }.
 *   Never expose exact coordinates for hidden locations.
 */
import crypto from "node:crypto";
import { z } from "zod";
import { env } from "../config/config";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface TrailPoint extends LatLng {
  t?: number | undefined;
}

/* ---------------------------- schemas ---------------------------- */

export const latSchema = z.number().min(-90).max(90);
export const lngSchema = z.number().min(-180).max(180);

export const coordinateSchema = z
  .object({
    lat: latSchema,
    lng: lngSchema,
    accuracy: z.number().min(0).max(100_000).optional(),
  })
  .strict();

export const trailPointSchema = z
  .object({
    lat: latSchema,
    lng: lngSchema,
    t: z.number().int().min(0).optional(),
  })
  .strict();

export const trailSchema = z.array(trailPointSchema).min(2).max(5000);

/** Query-string version of a point plus a search radius in metres. */
export const nearbyPointQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().min(50).max(50_000).default(2_000),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

/** Map rectangle. Limited in size so one request cannot scan the whole planet. */
export const bboxQuerySchema = z
  .object({
    minLat: z.coerce.number().min(-90).max(90),
    minLng: z.coerce.number().min(-180).max(180),
    maxLat: z.coerce.number().min(-90).max(90),
    maxLng: z.coerce.number().min(-180).max(180),
    limit: z.coerce.number().int().min(1).max(300).default(200),
  })
  .refine(
    (b) =>
      b.maxLat > b.minLat &&
      b.maxLng > b.minLng &&
      b.maxLat - b.minLat <= 10 &&
      b.maxLng - b.minLng <= 10,
    "The map area is invalid or too large.",
  );

/* ---------------------------- maths ---------------------------- */

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);

  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function trailLengthMeters(points: LatLng[]): number {
  let total = 0;

  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1]!, points[i]!);
  }

  return total;
}

/**
 * Duration from the earliest to latest timestamp.
 * Input timestamps are milliseconds; output is seconds.
 * Returns null when fewer than two timestamps exist.
 */
export function trailDurationSeconds(points: TrailPoint[]): number | null {
  let min = Infinity;
  let max = -Infinity;
  let count = 0;

  for (const point of points) {
    if (typeof point.t === "number") {
      count++;

      if (point.t < min) min = point.t;
      if (point.t > max) max = point.t;
    }
  }

  return count < 2 ? null : Math.max(0, Math.round((max - min) / 1000));
}

/**
 * Douglas-Peucker simplification.
 * Iterative implementation prevents stack overflow on long trails.
 */
export function simplifyTrail<T extends LatLng>(
  points: T[],
  toleranceM = 3,
): T[] {
  if (points.length <= 2) return points;

  const lat0 = points[0]!.lat;
  const lng0 = points[0]!.lng;

  const kx = 111_320 * Math.cos(toRad(lat0));
  const ky = 110_540;

  const xy = points.map((point) => ({
    x: (point.lng - lng0) * kx,
    y: (point.lat - lat0) * ky,
  }));

  const distanceToSegment = (
    point: { x: number; y: number },
    start: { x: number; y: number },
    end: { x: number; y: number },
  ): number => {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared === 0) {
      return Math.hypot(point.x - start.x, point.y - start.y);
    }

    const t = Math.max(
      0,
      Math.min(
        1,
        ((point.x - start.x) * dx + (point.y - start.y) * dy) /
          lengthSquared,
      ),
    );

    return Math.hypot(
      point.x - (start.x + t * dx),
      point.y - (start.y + t * dy),
    );
  };

  const keep = new Array<boolean>(points.length).fill(false);

  keep[0] = true;
  keep[points.length - 1] = true;

  const stack: Array<[number, number]> = [[0, points.length - 1]];

  while (stack.length > 0) {
    const [start, end] = stack.pop()!;

    let maxDistance = -1;
    let index = -1;

    for (let i = start + 1; i < end; i++) {
      const distance = distanceToSegment(
        xy[i]!,
        xy[start]!,
        xy[end]!,
      );

      if (distance > maxDistance) {
        maxDistance = distance;
        index = i;
      }
    }

    if (index !== -1 && maxDistance > toleranceM) {
      keep[index] = true;
      stack.push([start, index], [index, end]);
    }
  }

  return points.filter((_, index) => keep[index]);
}

/* ---------------------------- PostGIS text ---------------------------- */

const fmt = (number: number): string => number.toFixed(7);

/** Produces POINT(lng lat) for ST_GeogFromText($n). */
export function toPointWkt(point: LatLng): string {
  return `POINT(${fmt(point.lng)} ${fmt(point.lat)})`;
}

/** Produces LINESTRING(lng lat, ...) for ST_GeogFromText($n). */
export function toLineStringWkt(points: LatLng[]): string {
  if (points.length < 2) {
    throw new Error("A trail needs at least 2 points");
  }

  return `LINESTRING(${points
    .map((point) => `${fmt(point.lng)} ${fmt(point.lat)}`)
    .join(", ")})`;
}

/* ---------------------------- privacy ---------------------------- */

export const roundCoord = (number: number): number =>
  Math.round(number * 1e5) / 1e5;

/**
 * Returns a deterministic privacy-preserving coordinate.
 *
 * The HMAC derives:
 *   - A stable bearing between 0 and 360 degrees.
 *   - A stable distance between minM and maxM.
 *
 * The spherical destination-point formula is used instead of approximate
 * metres-per-degree conversion. This avoids the distance drift that caused
 * offsets to exceed the configured maximum.
 *
 * The same seed and secret always produce the same destination.
 */
export function stableFuzz(
  lat: number,
  lng: number,
  seedId: string,
  minM = 150,
  maxM = 400,
): LatLng {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    throw new RangeError("Invalid coordinates supplied to stableFuzz");
  }

  if (
    !Number.isFinite(minM) ||
    !Number.isFinite(maxM) ||
    minM < 0 ||
    maxM < minM
  ) {
    throw new RangeError("Invalid distance range supplied to stableFuzz");
  }

  if (!seedId || typeof seedId !== "string") {
    throw new TypeError("stableFuzz requires a non-empty seed identifier");
  }

  const digest = crypto
    .createHmac("sha256", Buffer.from(env.FIELD_ENCRYPTION_KEY, "hex"))
    .update(`fuzz:${seedId}`)
    .digest();

  const bearing =
    (digest.readUInt32BE(0) / 0x1_0000_0000) * 2 * Math.PI;

  const distance =
    minM +
    (digest.readUInt32BE(4) / 0x1_0000_0000) * (maxM - minM);

  const angularDistance = distance / EARTH_RADIUS_M;

  const lat1 = toRad(lat);
  const lng1 = toRad(lng);

  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);

  const sinAngularDistance = Math.sin(angularDistance);
  const cosAngularDistance = Math.cos(angularDistance);

  const lat2 = Math.asin(
    sinLat1 * cosAngularDistance +
      cosLat1 * sinAngularDistance * Math.cos(bearing),
  );

  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) *
        sinAngularDistance *
        cosLat1,
      cosAngularDistance - sinLat1 * Math.sin(lat2),
    );

  const normalizedLng =
    ((toDegrees(lng2) + 540) % 360) - 180;

  return {
    lat: toDegrees(lat2),
    lng: normalizedLng,
  };
}

// File: server/src/lib/geo.ts
// End of file
