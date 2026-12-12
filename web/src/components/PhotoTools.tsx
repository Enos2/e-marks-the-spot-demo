
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/PhotoTools.tsx
 * STATUS: UPDATED FILE - Improved HEIC/HEIF MIME detection.
 *
 * PURPOSE:
 *   Provides photo selection, previews, uploads and photo management for marks.
 *
 * DETAILED EXPLANATION:
 *   - PhotoPicker selects photos before a mark is created.
 *   - PhotoManager adds or removes photos from an existing mark.
 *   - Both components use the server's signed Cloudinary upload flow.
 *   - Only JPEG, PNG, WebP, HEIC and HEIF images are accepted.
 *   - Supported extensions are checked when browser MIME information is
 *     missing or generic (application/octet-stream).
 *   - Explicit unsupported MIME types remain rejected.
 *   - File size is checked against the server's advertised limit.
 *   - Failed uploads are reported without discarding successfully uploaded photos.
 *   - Preview object URLs are revoked when no longer needed.
 *
 * CONNECTS TO:
 *   lib/endpoints.ts, lib/format.ts, lib/hooks.ts, components/ui.tsx.
 *
 * SECURITY:
 *   Never upload without a server-generated signature.
 *   Never expose the Cloudinary API secret in browser code.
 *   Server-side validation remains authoritative.
 */

import { useEffect, useMemo, useState } from "react";
import { describeError } from "../lib/api";
import {
  mediaApi,
  uploadMarkPhoto,
  type MediaItem,
} from "../lib/endpoints";
import { thumbnailUrl } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { Notice } from "./ui";
import "../styles/marks.css";

const DEFAULT_MAX_BYTES = 15_000_000;

const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const GENERIC_MIME_TYPES = new Set([
  "",
  "application/octet-stream",
  "binary/octet-stream",
]);

const ACCEPTED_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
]);

const FILE_ACCEPT = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
].join(",");

function usePhotoStatus() {
  return useAsync(() => mediaApi.status(), []);
}

function isSupportedImage(file: File): boolean {
  const mime = file.type.trim().toLowerCase();

  const name = file.name.toLowerCase();
  const extension = name.includes(".")
    ? name.slice(name.lastIndexOf("."))
    : "";

  if (ACCEPTED_MIME_TYPES.has(mime)) {
    return true;
  }

  if (GENERIC_MIME_TYPES.has(mime)) {
    return ACCEPTED_EXTENSIONS.has(extension);
  }

  return false;
}

function validatePhoto(
  file: File,
  maxBytes: number,
): string | null {
  if (!isSupportedImage(file)) {
    return `"${file.name}" is not a supported image. Use JPEG, PNG, WebP, HEIC or HEIF.`;
  }

  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }

  if (file.size > maxBytes) {
    return `"${file.name}" exceeds the ${Math.round(maxBytes / 1_000_000)} MB upload limit.`;
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Photo picker                                                        */
/* ------------------------------------------------------------------ */

export function PhotoPicker({
  files,
  onChange,
  max,
  disabled = false,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  max: number;
  disabled?: boolean;
}) {
  const status = usePhotoStatus();

  const [error, setError] = useState<string | null>(null);

  const previews = useMemo(
    () => files.map((file) => URL.createObjectURL(file)),
    [files],
  );

  useEffect(
    () => () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    },
    [previews],
  );

  const maxBytes = status.data?.maxBytes ?? DEFAULT_MAX_BYTES;

  function add(list: FileList | null) {
    if (!list || disabled) return;

    setError(null);

    const next = [...files];
    const problems: string[] = [];

    for (const file of Array.from(list)) {
      const validationError = validatePhoto(file, maxBytes);

      if (validationError) {
        problems.push(validationError);
        continue;
      }

      const duplicate = next.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified,
      );

      if (duplicate) {
        problems.push(`"${file.name}" has already been selected.`);
        continue;
      }

      if (next.length >= max) {
        problems.push(`You can add up to ${max} photos.`);
        break;
      }

      next.push(file);
    }

    onChange(next);

    if (problems.length > 0) {
      setError(problems.join(" "));
    }
  }

  if (status.data && !status.data.enabled) {
    return (
      <Notice kind="info">
        Photo uploads are not enabled on this server yet.
        You can add photos to the mark later.
      </Notice>
    );
  }

  return (
    <div className="stack">
      <div className="field">
        <label htmlFor="photo-input">
          Photos (optional, up to {max})
        </label>

        <input
          id="photo-input"
          type="file"
          accept={FILE_ACCEPT}
          multiple
          disabled={disabled || files.length >= max}
          onChange={(event) => {
            add(event.target.files);
            event.target.value = "";
          }}
        />

        <span className="muted small">
          JPEG, PNG, WebP, HEIC or HEIF.
          Maximum {Math.round(maxBytes / 1_000_000)} MB per photo.
        </span>
      </div>

      {error ? <Notice kind="warn">{error}</Notice> : null}

      {files.length > 0 ? (
        <div className="photo-grid">
          {files.map((file, index) => (
            <div
              className="photo-tile"
              key={`${file.name}-${file.size}-${file.lastModified}`}
            >
              <img src={previews[index]} alt={file.name} />

              <button
                type="button"
                className="photo-remove"
                onClick={() =>
                  onChange(files.filter((_, i) => i !== index))
                }
                disabled={disabled}
                aria-label={`Remove ${file.name}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Existing mark photo manager                                         */
/* ------------------------------------------------------------------ */

export function PhotoManager({
  markId,
  media,
  max,
  onChange,
}: {
  markId: string;
  media: MediaItem[];
  max: number;
  onChange: (media: MediaItem[]) => void;
}) {
  const status = usePhotoStatus();

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const maxBytes = status.data?.maxBytes ?? DEFAULT_MAX_BYTES;

  async function upload(list: FileList | null) {
    if (!list || list.length === 0 || busy) return;

    setError(null);
    setBusy(true);

    let current = [...media];

    const problems: string[] = [];
    const selectedFiles = Array.from(list);

    try {
      for (let index = 0; index < selectedFiles.length; index++) {
        const file = selectedFiles[index]!;

        if (current.length >= max) {
          problems.push(`You can have up to ${max} photos.`);
          break;
        }

        const validationError = validatePhoto(file, maxBytes);

        if (validationError) {
          problems.push(validationError);
          continue;
        }

        setProgress(
          `Uploading photo ${index + 1} of ${selectedFiles.length}...`,
        );

        try {
          const attached = await uploadMarkPhoto(markId, file);

          current = [
            ...current,
            {
              id: attached.id,
              url: attached.url,
              kind: "photo",
              width: null,
              height: null,
              caption: attached.caption,
              sortOrder: attached.sortOrder,
            },
          ];

          onChange(current);
        } catch (uploadError) {
          problems.push(
            `"${file.name}": ${describeError(uploadError)}`,
          );
        }
      }
    } finally {
      setProgress(null);
      setBusy(false);
    }

    if (problems.length > 0) {
      setError(problems.join(" "));
    }
  }

  async function remove(id: string) {
    if (busy) return;

    setError(null);

    try {
      await mediaApi.remove(id);

      onChange(media.filter((item) => item.id !== id));
    } catch (removeError) {
      setError(describeError(removeError));
    }
  }

  if (status.data && !status.data.enabled) {
    return (
      <Notice kind="info">
        Photo uploads are not enabled on this server yet.
      </Notice>
    );
  }

  return (
    <div className="stack">
      <strong>
        Photos ({media.length}/{max})
      </strong>

      {media.length > 0 ? (
        <div className="photo-grid">
          {media.map((item) => (
            <div className="photo-tile" key={item.id}>
              <img
                src={thumbnailUrl(item.url, 300)}
                alt={item.caption ?? "Photo"}
              />

              <button
                type="button"
                className="photo-remove"
                onClick={() => void remove(item.id)}
                disabled={busy}
                aria-label="Delete photo"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {error ? <Notice kind="error">{error}</Notice> : null}

      {progress ? (
        <span className="muted small">{progress}</span>
      ) : null}

      <div className="field">
        <label htmlFor="photo-add">Add photos</label>

        <input
          id="photo-add"
          type="file"
          accept={FILE_ACCEPT}
          multiple
          disabled={busy || media.length >= max}
          onChange={(event) => {
            void upload(event.target.files);
            event.target.value = "";
          }}
        />

        <span className="muted small">
          JPEG, PNG, WebP, HEIC or HEIF.
          Maximum {Math.round(maxBytes / 1_000_000)} MB per photo.
        </span>
      </div>
    </div>
  );
}

// File: web/src/components/PhotoTools.tsx
// End of file
