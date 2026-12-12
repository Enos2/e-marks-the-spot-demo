
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/modules/media/media.ts
 * STATUS: UPDATED FILE - Adds authoritative Cloudinary asset verification.
 *
 * PURPOSE:
 *   Authorises direct Cloudinary uploads, verifies uploaded assets against
 *   Cloudinary's authenticated Admin API, and manages mark photos and avatars.
 *
 * DETAILED EXPLANATION:
 *   - Signs uploads using a server-only Cloudinary API secret.
 *   - Stores upload ownership and purpose in media_uploads.
 *   - Verifies actual resource type, upload type, public ID, format, dimensions,
 *     byte size and creation time using Cloudinary's Admin API.
 *   - Never trusts client-supplied dimensions, format or byte size.
 *   - Uses verified metadata when attaching mark photos.
 *   - Requires the same verification before accepting profile avatars.
 *   - Exports verifyCloudinaryUpload for hunt checkpoint proof verification.
 *   - Retains existing ownership, one-time attachment and transaction checks.
 *
 * SECURITY:
 *   Never expose CLOUDINARY_API_SECRET to clients.
 *   Never trust a client-supplied delivery URL.
 *   Never accept client metadata as proof of an uploaded asset.
 *   Database ownership and purpose checks remain mandatory.
 *
 * CONNECTS TO:
 *   config/config.ts, db/database.ts, security-middleware.ts.
 *
 * File: server/src/modules/media/media.ts
 */

import crypto from "node:crypto";
import { Router, type Request } from "express";
import { z } from "zod";
import { cloudinaryEnabled, env, logger } from "../../config/config";
import { query, withTransaction } from "../../db/database";
import {
  HttpError,
  asyncHandler,
  requireAuth,
  validate,
  writeLimiter,
} from "../../middleware/security-middleware";
import { sanitizeUserText } from "../../security/security-core";

export const mediaRouter = Router();

const getParams = <T>(req: Request): T =>
  req.params as unknown as T;

const ALLOWED_FORMATS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "heic",
  "heif",
] as const;

const MAX_BYTES = 15_000_000;
const MAX_DIMENSION = 20_000;
const MAX_SIGN_AGE_MS = 2 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export type UploadPurpose =
  | "mark"
  | "avatar"
  | "hunt"
  | "checkpoint";

export interface VerifiedCloudinaryAsset {
  publicId: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: Date;
}

interface CloudinaryResource {
  public_id?: unknown;
  resource_type?: unknown;
  type?: unknown;
  format?: unknown;
  width?: unknown;
  height?: unknown;
  bytes?: unknown;
  created_at?: unknown;
}

interface CloudinaryResourcesResponse {
  resources?: CloudinaryResource[];
  error?: {
    message?: string;
  };
}

/* ------------------------------------------------------------------ */
/* Cloudinary helpers                                                   */
/* ------------------------------------------------------------------ */

function assertConfigured(): void {
  if (!cloudinaryEnabled) {
    throw new HttpError(
      503,
      "Photo uploads are not configured on this server yet.",
      "media_unavailable",
    );
  }
}

/**
 * Cloudinary signature:
 * SHA-1 of sorted key=value pairs followed by the API secret.
 */
function signParams(
  params: Record<string, string | number>,
): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(toSign + env.CLOUDINARY_API_SECRET)
    .digest("hex");
}

function deliveryUrl(publicId: string): string {
  return `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/f_auto,q_auto,w_1600,c_limit/${publicId}`;
}

function avatarDeliveryUrl(publicId: string): string {
  return `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/f_auto,q_auto,w_400,h_400,c_fill,g_face/${publicId}`;
}

function invalidUpload(): HttpError {
  return new HttpError(
    400,
    "The uploaded photo is invalid, expired or unavailable. Please upload it again.",
    "invalid_upload",
  );
}

/**
 * Verifies an upload using Cloudinary's authenticated Admin API.
 *
 * Client-provided width, height, bytes and MIME information are deliberately
 * not used here. Cloudinary's resource metadata is authoritative.
 *
 * This function checks the database ownership record first, then verifies
 * the actual asset. Callers must still lock and re-check the upload record
 * inside their final database transaction before attaching it.
 */
export async function verifyCloudinaryUpload(
  publicId: string,
  ownerId: string,
  purpose: UploadPurpose,
): Promise<VerifiedCloudinaryAsset> {
  assertConfigured();

  const upload = await query<{ created_at: Date }>(
    `SELECT created_at
       FROM media_uploads
      WHERE public_id = $1
        AND owner_id = $2
        AND purpose = $3
        AND attached = FALSE
        AND created_at > now() - interval '2 hours'`,
    [publicId, ownerId, purpose],
  );

  const uploadRecord = upload.rows[0];

  if (!uploadRecord) {
    throw invalidUpload();
  }

  // A public ID must remain inside the namespace generated for this user
  // and upload purpose. Never accept an arbitrary Cloudinary asset.
  const expectedPrefix =
    `${env.CLOUDINARY_FOLDER}/${purpose}/${ownerId}/`;

  if (!publicId.startsWith(expectedPrefix)) {
    throw invalidUpload();
  }

  const endpoint =
    `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/resources/image/upload`;

  const url = new URL(endpoint);
  url.searchParams.append("public_ids[]", publicId);

  const credentials = Buffer.from(
    `${env.CLOUDINARY_API_KEY}:${env.CLOUDINARY_API_SECRET}`,
  ).toString("base64");

  let response: Response;

  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Basic ${credentials}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    logger.warn(
      {
        purpose,
        error:
          error instanceof Error
            ? error.name
            : "Cloudinary verification request failed",
      },
      "Cloudinary asset verification unavailable",
    );

    throw new HttpError(
      503,
      "We could not verify your photo with the image provider. Please try again.",
      "media_verification_unavailable",
    );
  }

  if (!response.ok) {
    // A missing resource is an invalid upload. Authentication failures,
    // rate limits and provider errors are service failures, not user errors.
    if (response.status === 404) {
      throw invalidUpload();
    }

    logger.warn(
      {
        status: response.status,
        purpose,
      },
      "Cloudinary Admin API returned an unsuccessful response",
    );

    throw new HttpError(
      502,
      "The image provider could not verify your photo. Please try again.",
      "media_verification_failed",
    );
  }

  let data: CloudinaryResourcesResponse;

  try {
    data = (await response.json()) as CloudinaryResourcesResponse;
  } catch {
    logger.warn(
      { purpose },
      "Cloudinary Admin API returned invalid JSON",
    );

    throw new HttpError(
      502,
      "The image provider returned an invalid verification response.",
      "media_verification_failed",
    );
  }

  const resource = data.resources?.find(
    (item) => item.public_id === publicId,
  );

  if (!resource) {
    throw invalidUpload();
  }

  if (
    resource.resource_type !== "image" ||
    resource.type !== "upload"
  ) {
    throw invalidUpload();
  }

  const format =
    typeof resource.format === "string"
      ? resource.format.toLowerCase()
      : "";

  if (!(ALLOWED_FORMATS as readonly string[]).includes(format)) {
    throw new HttpError(
      400,
      "This image format is not supported.",
      "unsupported_image_format",
    );
  }

  const width = resource.width;
  const height = resource.height;
  const bytes = resource.bytes;

  if (
    typeof width !== "number" ||
    !Number.isInteger(width) ||
    width < 1 ||
    width > MAX_DIMENSION ||
    typeof height !== "number" ||
    !Number.isInteger(height) ||
    height < 1 ||
    height > MAX_DIMENSION
  ) {
    throw new HttpError(
      400,
      "The uploaded image has invalid dimensions.",
      "invalid_image_dimensions",
    );
  }

  if (
    typeof bytes !== "number" ||
    !Number.isInteger(bytes) ||
    bytes < 1 ||
    bytes > MAX_BYTES
  ) {
    throw new HttpError(
      400,
      "The photo exceeds the maximum allowed upload size.",
      "image_too_large",
    );
  }

  if (typeof resource.created_at !== "string") {
    throw invalidUpload();
  }

  const createdAt = new Date(resource.created_at);

  if (!Number.isFinite(createdAt.getTime())) {
    throw invalidUpload();
  }

  const signedAt = new Date(uploadRecord.created_at);
  const now = Date.now();

  // The Cloudinary resource must not predate the signed upload record
  // beyond reasonable clock skew.
  if (
    createdAt.getTime() <
    signedAt.getTime() - CLOCK_SKEW_MS
  ) {
    throw invalidUpload();
  }

  // Reject impossible future timestamps.
  if (createdAt.getTime() > now + CLOCK_SKEW_MS) {
    throw invalidUpload();
  }

  // The signature is only intended for a short upload window.
  if (
    now - signedAt.getTime() >
    MAX_SIGN_AGE_MS
  ) {
    throw invalidUpload();
  }

  return {
    publicId,
    format,
    width,
    height,
    bytes,
    createdAt,
  };
}

/**
 * Deletes files from Cloudinary.
 * Existing callers use best-effort cleanup.
 */
export async function destroyCloudinaryAssets(
  publicIds: string[],
): Promise<void> {
  if (!cloudinaryEnabled || publicIds.length === 0) return;

  await Promise.allSettled(
    publicIds.map(async (publicId) => {
      const timestamp = Math.floor(Date.now() / 1000);

      const body = new URLSearchParams({
        public_id: publicId,
        timestamp: String(timestamp),
        api_key: env.CLOUDINARY_API_KEY!,
        signature: signParams({
          public_id: publicId,
          timestamp,
        }),
      });

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`,
        {
          method: "POST",
          body,
          signal: AbortSignal.timeout(15_000),
        },
      );

      if (!response.ok) {
        logger.warn(
          { status: response.status },
          "Cloudinary destroy failed",
        );
      }
    }),
  );
}

/* ------------------------------------------------------------------ */
/* Schemas                                                              */
/* ------------------------------------------------------------------ */

const publicIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9/_-]{10,250}$/, "Invalid file name.");

const mediaParams = z.object({
  mediaId: z.string().uuid(),
});

const signSchema = z
  .object({
    purpose: z
      .enum(["mark", "avatar", "hunt", "checkpoint"])
      .default("mark"),
  })
  .strict();

const attachSchema = z
  .object({
    markId: z.string().uuid(),
    publicId: publicIdSchema,

    // Retained for compatibility with existing clients.
    // These values are never trusted or stored.
    width: z.number().int().min(1).max(20_000).optional(),
    height: z.number().int().min(1).max(20_000).optional(),
    bytes: z.number().int().min(1).max(MAX_BYTES).optional(),

    caption: z.string().trim().max(300).optional(),
  })
  .strict();

const avatarSchema = z
  .object({
    publicId: publicIdSchema,
  })
  .strict();

const updateMediaSchema = z
  .object({
    caption: z.string().trim().max(300).nullable().optional(),
    sortOrder: z.number().int().min(0).max(100).optional(),
  })
  .strict()
  .refine(
    (body) => Object.keys(body).length > 0,
    "Nothing to update.",
  );

const reorderSchema = z
  .object({
    markId: z.string().uuid(),
    mediaIds: z.array(z.string().uuid()).min(1).max(30),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Routes                                                               */
/* ------------------------------------------------------------------ */

mediaRouter.get("/status", (_req, res) => {
  res.json({
    enabled: cloudinaryEnabled,
    maxPhotosPerMark: env.MAX_PHOTOS_PER_MARK,
    maxBytes: MAX_BYTES,
    allowedFormats: [...ALLOWED_FORMATS],
  });
});

/* ----------------------------- Sign -------------------------------- */

mediaRouter.post(
  "/sign",
  requireAuth,
  writeLimiter,
  validate(signSchema),
  asyncHandler(async (req, res) => {
    assertConfigured();

    const userId = req.auth!.userId;
    const { purpose } = req.body as z.infer<typeof signSchema>;

    const recent = await query<{ n: number }>(
      `SELECT count(*)::int AS n
         FROM media_uploads
        WHERE owner_id = $1
          AND created_at > now() - interval '24 hours'`,
      [userId],
    );

    if ((recent.rows[0]?.n ?? 0) >= env.MAX_UPLOAD_SIGNS_PER_DAY) {
      throw new HttpError(
        429,
        "You have reached the daily photo upload limit. Please try again tomorrow.",
        "daily_limit",
      );
    }

    const publicId =
      `${env.CLOUDINARY_FOLDER}/${purpose}/${userId}/${crypto.randomUUID()}`;

    const timestamp = Math.floor(Date.now() / 1000);

    const signed = {
      allowed_formats: ALLOWED_FORMATS.join(","),
      public_id: publicId,
      timestamp,
    };

    await query(
      `INSERT INTO media_uploads (public_id, owner_id, purpose)
       VALUES ($1, $2, $3)`,
      [publicId, userId, purpose],
    );

    res.json({
      uploadUrl:
        `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      publicId,
      fields: {
        ...signed,
        api_key: env.CLOUDINARY_API_KEY,
        signature: signParams(signed),
      },
      expiresInSeconds: 3600,
    });
  }),
);

/* ---------------------------- Attach ------------------------------- */

mediaRouter.post(
  "/attach",
  requireAuth,
  writeLimiter,
  validate(attachSchema),
  asyncHandler(async (req, res) => {
    assertConfigured();

    const userId = req.auth!.userId;
    const b = req.body as z.infer<typeof attachSchema>;

    // Verify the real Cloudinary asset before opening the database
    // transaction. Never trust metadata sent by the browser.
    const verified = await verifyCloudinaryUpload(
      b.publicId,
      userId,
      "mark",
    );

    const item = await withTransaction(async (client) => {
      const upload = await client.query(
        `SELECT 1
           FROM media_uploads
          WHERE public_id = $1
            AND owner_id = $2
            AND purpose = 'mark'
            AND attached = FALSE
          FOR UPDATE`,
        [b.publicId, userId],
      );

      if (!upload.rowCount) {
        throw invalidUpload();
      }

      const mark = await client.query<{ n: number }>(
        `SELECT (
           SELECT count(*)::int
             FROM mark_media
            WHERE mark_id = m.id
         ) AS n
           FROM marks m
          WHERE m.id = $1
            AND m.owner_id = $2
            AND m.deleted_at IS NULL
          FOR UPDATE`,
        [b.markId, userId],
      );

      const count = mark.rows[0]?.n;

      if (count === undefined) {
        throw new HttpError(
          404,
          "Mark not found.",
          "not_found",
        );
      }

      if (count >= env.MAX_PHOTOS_PER_MARK) {
        throw new HttpError(
          400,
          `A mark can have at most ${env.MAX_PHOTOS_PER_MARK} photos.`,
          "too_many_photos",
        );
      }

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO mark_media (
           mark_id,
           owner_id,
           url,
           kind,
           width,
           height,
           bytes,
           public_id,
           caption,
           sort_order
         )
         VALUES ($1, $2, $3, 'photo', $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          b.markId,
          userId,
          deliveryUrl(verified.publicId),
          verified.width,
          verified.height,
          verified.bytes,
          verified.publicId,
          b.caption
            ? sanitizeUserText(b.caption, 300)
            : null,
          count,
        ],
      );

      await client.query(
        `UPDATE media_uploads
            SET attached = TRUE
          WHERE public_id = $1
            AND owner_id = $2
            AND attached = FALSE`,
        [b.publicId, userId],
      );

      return {
        id: inserted.rows[0]!.id,
        url: deliveryUrl(verified.publicId),
        caption: b.caption ?? null,
        sortOrder: count,
      };
    });

    res.status(201).json({ media: item });
  }),
);

/* ----------------------------- Avatar ------------------------------ */

mediaRouter.post(
  "/avatar",
  requireAuth,
  writeLimiter,
  validate(avatarSchema),
  asyncHandler(async (req, res) => {
    assertConfigured();

    const userId = req.auth!.userId;
    const { publicId } = req.body as z.infer<typeof avatarSchema>;

    // Cloudinary metadata, not client metadata, determines whether
    // the new avatar is safe to attach.
    await verifyCloudinaryUpload(
      publicId,
      userId,
      "avatar",
    );

    const url = await withTransaction(async (client) => {
      const upload = await client.query(
        `SELECT 1
           FROM media_uploads
          WHERE public_id = $1
            AND owner_id = $2
            AND purpose = 'avatar'
            AND attached = FALSE
          FOR UPDATE`,
        [publicId, userId],
      );

      if (!upload.rowCount) {
        throw invalidUpload();
      }

      const link = avatarDeliveryUrl(publicId);

      await client.query(
        "UPDATE users SET avatar_url = $2 WHERE id = $1",
        [userId, link],
      );

      await client.query(
        `UPDATE media_uploads
            SET attached = TRUE
          WHERE public_id = $1
            AND owner_id = $2
            AND attached = FALSE`,
        [publicId, userId],
      );

      return link;
    });

    res.json({ avatarUrl: url });
  }),
);

/* ----------------------------- Update ------------------------------ */

mediaRouter.patch(
  "/:mediaId",
  requireAuth,
  validate(mediaParams, "params"),
  validate(updateMediaSchema),
  asyncHandler(async (req, res) => {
    const { mediaId } =
      getParams<z.infer<typeof mediaParams>>(req);

    const b = req.body as z.infer<typeof updateMediaSchema>;

    const params: unknown[] = [mediaId, req.auth!.userId];
    const sets: string[] = [];

    if (b.caption !== undefined) {
      params.push(
        b.caption === null
          ? null
          : sanitizeUserText(b.caption, 300),
      );
      sets.push(`caption = $${params.length}`);
    }

    if (b.sortOrder !== undefined) {
      params.push(b.sortOrder);
      sets.push(`sort_order = $${params.length}`);
    }

    const result = await query(
      `UPDATE mark_media
          SET ${sets.join(", ")}
        WHERE id = $1
          AND owner_id = $2`,
      params,
    );

    if (!result.rowCount) {
      throw new HttpError(
        404,
        "Photo not found.",
        "not_found",
      );
    }

    res.json({ ok: true });
  }),
);

/* ----------------------------- Reorder ----------------------------- */

mediaRouter.post(
  "/reorder",
  requireAuth,
  validate(reorderSchema),
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const b = req.body as z.infer<typeof reorderSchema>;

    await withTransaction(async (client) => {
      for (
        let index = 0;
        index < b.mediaIds.length;
        index++
      ) {
        await client.query(
          `UPDATE mark_media
              SET sort_order = $4
            WHERE id = $1
              AND mark_id = $2
              AND owner_id = $3`,
          [
            b.mediaIds[index],
            b.markId,
            userId,
            index,
          ],
        );
      }
    });

    res.json({ ok: true });
  }),
);

/* ----------------------------- Delete ------------------------------ */

mediaRouter.delete(
  "/:mediaId",
  requireAuth,
  validate(mediaParams, "params"),
  asyncHandler(async (req, res) => {
    const { mediaId } =
      getParams<z.infer<typeof mediaParams>>(req);

    const result = await query<{
      public_id: string | null;
    }>(
      `DELETE FROM mark_media
        WHERE id = $1
          AND owner_id = $2
        RETURNING public_id`,
      [mediaId, req.auth!.userId],
    );

    const row = result.rows[0];

    if (!row) {
      throw new HttpError(
        404,
        "Photo not found.",
        "not_found",
      );
    }

    if (row.public_id) {
      void destroyCloudinaryAssets([row.public_id]);
    }

    res.status(204).end();
  }),
);

// File: server/src/modules/media/media.ts
// End of file
