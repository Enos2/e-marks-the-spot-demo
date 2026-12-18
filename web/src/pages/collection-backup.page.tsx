
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/collection-backup.page.tsx
 * STATUS: NEW FILE - adds downloadable collection backups and restore.
 *
 * PURPOSE:
 *   Provides a complete browser interface for exporting collections
 *   and restoring them from previously downloaded JSON backups.
 *
 * DETAILED EXPLANATION:
 *   BACKUP:
 *     - Downloads all owned collections.
 *     - Includes collection metadata and associated mark IDs.
 *     - Creates a versioned JSON backup file.
 *
 *   RESTORE:
 *     - Reads a JSON backup locally in the browser.
 *     - Validates its structure before sending anything.
 *     - Restores collections one at a time.
 *     - Shows imported and skipped mark counts.
 *     - Defaults restored collections to private visibility.
 *     - Allows the member to preserve original visibility explicitly.
 *
 * SECURITY:
 *   - Requires authentication.
 *   - The server verifies mark ownership.
 *   - No mark coordinates, photos or private media are uploaded.
 *   - Existing collections are never overwritten.
 *
 * CONNECTS TO:
 *   lib/collections-api.ts
 *   lib/collection-transfer-api.ts
 *   lib/api.ts
 *   lib/page-registry.ts
 */

import {
  useState,
  type ChangeEvent,
} from "react";

import {
  Link,
} from "react-router-dom";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import {
  describeError,
} from "../lib/api";

import {
  collectionsApi,
  type CollectionExport,
} from "../lib/collections-api";

import {
  collectionTransferApi,
} from "../lib/collection-transfer-api";

import type {
  Visibility,
} from "../lib/endpoints";

import type {
  PageRoute,
} from "../lib/page-registry";

export const route: PageRoute = {
  path: "/collections/backup",
  access: "auth",
  title: "Collection backup",
  nav: {
    label: "Collection backup",
    order: 36,
  },
};

const BACKUP_FORMAT =
  "e-marks-the-spot-collections";

interface BackupDocument {
  format: string;
  version: number;
  exportedAt: string;
  collections: CollectionExport[];
}

interface RestoreEntry {
  title: string;
  description: string | null;
  visibility: Visibility;
  markIds: string[];
}

interface RestoreSummary {
  collectionsRestored: number;
  marksRestored: number;
  marksSkipped: number;
  failures: string[];
}

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isVisibility(
  value: unknown,
): value is Visibility {
  return (
    value === "private" ||
    value === "friends" ||
    value === "public"
  );
}

function parseBackup(
  value: unknown,
): RestoreEntry[] {
  if (!isObject(value)) {
    throw new Error(
      "This file is not a valid E Marks the Spot backup.",
    );
  }

  if (
    value.format !== undefined &&
    value.format !== BACKUP_FORMAT
  ) {
    throw new Error(
      "This backup belongs to an unsupported format.",
    );
  }

  if (!Array.isArray(value.collections)) {
    throw new Error(
      "The backup does not contain a collections list.",
    );
  }

  if (value.collections.length > 200) {
    throw new Error(
      "A backup cannot contain more than 200 collections.",
    );
  }

  return value.collections.map(
    (raw, index) => {
      if (!isObject(raw)) {
        throw new Error(
          `Collection ${index + 1} is invalid.`,
        );
      }

      const title =
        typeof raw.title === "string"
          ? raw.title.trim()
          : "";

      if (
        title.length < 1 ||
        title.length > 80
      ) {
        throw new Error(
          `Collection ${index + 1} has an invalid title.`,
        );
      }

      const description =
        typeof raw.description === "string"
          ? raw.description
          : null;

      if (
        description !== null &&
        description.length > 500
      ) {
        throw new Error(
          `The description in collection ${index + 1} is too long.`,
        );
      }

      const rawMarks = Array.isArray(raw.marks)
        ? raw.marks
        : [];

      if (rawMarks.length > 2000) {
        throw new Error(
          `Collection ${index + 1} contains more than 2,000 mark references.`,
        );
      }

      const markIds = rawMarks
        .map((mark) => {
          if (
            !isObject(mark) ||
            typeof mark.markId !== "string"
          ) {
            return null;
          }

          return mark.markId;
        })
        .filter(
          (id): id is string =>
            id !== null &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id),
        );

      return {
        title,
        description,
        visibility: isVisibility(raw.visibility)
          ? raw.visibility
          : "private",
        markIds: [...new Set(markIds)],
      };
    },
  );
}

function downloadJson(
  filename: string,
  value: unknown,
): void {
  const blob = new Blob(
    [
      JSON.stringify(value, null, 2),
    ],
    {
      type: "application/json",
    },
  );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  URL.revokeObjectURL(url);
}

export default function CollectionBackupPage() {
  const [exporting, setExporting] =
    useState(false);

  const [file, setFile] =
    useState<File | null>(null);

  const [preview, setPreview] =
    useState<RestoreEntry[] | null>(null);

  const [preserveVisibility, setPreserveVisibility] =
    useState(false);

  const [restoring, setRestoring] =
    useState(false);

  const [progress, setProgress] =
    useState("");

  const [error, setError] =
    useState<string | null>(null);

  const [message, setMessage] =
    useState<string | null>(null);

  const [summary, setSummary] =
    useState<RestoreSummary | null>(null);

  async function exportBackup() {
    setExporting(true);
    setError(null);
    setMessage(null);

    try {
      const result =
        await collectionsApi.exportMine();

      const backup: BackupDocument = {
        format: BACKUP_FORMAT,
        version: 1,
        exportedAt: new Date().toISOString(),
        collections: result.collections,
      };

      const date =
        new Date().toISOString().slice(0, 10);

      downloadJson(
        `e-marks-the-spot-collections-${date}.json`,
        backup,
      );

      setMessage(
        `${result.collections.length} collections included in your backup.`,
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setExporting(false);
    }
  }

  async function selectBackup(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const selected =
      event.target.files?.[0] ?? null;

    setFile(selected);
    setPreview(null);
    setSummary(null);
    setError(null);
    setMessage(null);

    if (!selected) return;

    if (selected.size > 20 * 1024 * 1024) {
      setError(
        "The backup file is larger than the 20 MB limit.",
      );
      return;
    }

    try {
      const contents = await selected.text();
      const parsed = JSON.parse(contents) as unknown;

      const collections = parseBackup(parsed);

      setPreview(collections);

      setMessage(
        `Backup inspected successfully. ${collections.length} collections are ready for restoration.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The backup could not be read.",
      );
    }
  }

  async function restoreBackup() {
    if (!preview || preview.length === 0) {
      setError(
        "Choose a valid backup containing collections first.",
      );
      return;
    }

    setRestoring(true);
    setError(null);
    setMessage(null);
    setSummary(null);

    const result: RestoreSummary = {
      collectionsRestored: 0,
      marksRestored: 0,
      marksSkipped: 0,
      failures: [],
    };

    for (
      let index = 0;
      index < preview.length;
      index += 1
    ) {
      const collection = preview[index]!;

      setProgress(
        `Restoring collection ${index + 1} of ${preview.length}: ${collection.title}`,
      );

      try {
        const restored =
          await collectionTransferApi.importOne({
            title: collection.title,

            description:
              collection.description,

            markIds:
              collection.markIds,

            visibility:
              preserveVisibility
                ? collection.visibility
                : "private",
          });

        result.collectionsRestored += 1;

        result.marksRestored +=
          restored.importedMarks;

        result.marksSkipped +=
          restored.skippedMarks;
      } catch (err) {
        result.failures.push(
          `${collection.title}: ${describeError(err)}`,
        );
      }
    }

    setSummary(result);
    setRestoring(false);
    setProgress("");

    if (result.failures.length === 0) {
      setMessage(
        "Your backup restoration completed successfully.",
      );
    } else {
      setError(
        "Restoration finished with some collections that could not be imported. Review the results below.",
      );
    }
  }

  return (
    <div className="stack">
      <PageHeader
        title="Collection backup"
        subtitle="Download a copy of your collections or restore them from a previous backup."
      />

      <div className="card stack">
        <h2>Download a backup</h2>

        <p className="muted">
          Download a JSON file containing your collection
          details and the IDs of their associated marks.
          Keep this file somewhere safe.
        </p>

        <Notice kind="info">
          Backups contain collection metadata and mark
          references. They do not contain photographs,
          videos, GPS coordinates or the actual mark records.
        </Notice>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void exportBackup()}
          disabled={exporting}
        >
          {exporting
            ? "Preparing backup..."
            : "Download collections backup"}
        </button>
      </div>

      <div className="card stack">
        <h2>Restore from a backup</h2>

        <p className="muted">
          Select a previously downloaded E Marks the Spot
          collection backup. The file is inspected in your
          browser before restoration begins.
        </p>

        <div className="field">
          <label htmlFor="collection-backup-file">
            Backup JSON file
          </label>

          <input
            id="collection-backup-file"
            type="file"
            accept=".json,application/json"
            disabled={restoring}
            onChange={(event) =>
              void selectBackup(event)
            }
          />
        </div>

        {file ? (
          <p className="muted small">
            Selected: {file.name}
            {" · "}
            {(file.size / 1024).toFixed(1)} KB
          </p>
        ) : null}

        {preview ? (
          <Notice kind="ok">
            Valid backup: {preview.length} collections,
            {" "}
            {preview.reduce(
              (total, item) =>
                total + item.markIds.length,
              0,
            ).toLocaleString()}
            {" "}mark references.
          </Notice>
        ) : null}

        <label
          className="row"
          style={{
            alignItems: "flex-start",
            gap: 10,
          }}
        >
          <input
            type="checkbox"
            checked={preserveVisibility}
            disabled={restoring}
            onChange={(event) =>
              setPreserveVisibility(
                event.target.checked,
              )
            }
          />

          <span>
            Preserve original collection visibility.
            <span
              className="muted small"
              style={{ display: "block" }}
            >
              If unchecked, every restored collection
              will be private.
            </span>
          </span>
        </label>

        <Notice kind="warn">
          Restoring creates new collections. It does not
          overwrite or merge with existing collections.
          Only active marks owned by your account can be
          restored. Other mark references will be skipped.
        </Notice>

        {progress ? (
          <Notice kind="info">
            {progress}
          </Notice>
        ) : null}

        <button
          type="button"
          className="btn btn-primary"
          disabled={
            restoring ||
            !preview ||
            preview.length === 0
          }
          onClick={() => void restoreBackup()}
        >
          {restoring
            ? "Restoring..."
            : "Restore collections"}
        </button>
      </div>

      {error ? (
        <Notice kind="error">
          {error}
        </Notice>
      ) : null}

      {message ? (
        <Notice kind="ok">
          {message}
        </Notice>
      ) : null}

      {summary ? (
        <div className="card stack">
          <h2>Restoration results</h2>

          <div className="kpi-grid">
            <div className="card kpi">
              <span className="muted small">
                Collections restored
              </span>
              <strong>
                {summary.collectionsRestored}
              </strong>
            </div>

            <div className="card kpi">
              <span className="muted small">
                Marks restored
              </span>
              <strong>
                {summary.marksRestored.toLocaleString()}
              </strong>
            </div>

            <div className="card kpi">
              <span className="muted small">
                Marks skipped
              </span>
              <strong>
                {summary.marksSkipped.toLocaleString()}
              </strong>
            </div>

            <div className="card kpi">
              <span className="muted small">
                Failed collections
              </span>
              <strong>
                {summary.failures.length}
              </strong>
            </div>
          </div>

          {summary.failures.length > 0 ? (
            <div className="stack">
              <h3>Collections requiring attention</h3>

              {summary.failures.map(
                (failure, index) => (
                  <Notice
                    key={`${index}-${failure}`}
                    kind="error"
                  >
                    {failure}
                  </Notice>
                ),
              )}
            </div>
          ) : null}

          <div className="row">
            <Link
              to="/collections"
              className="btn btn-primary"
            >
              View my collections
            </Link>

            <Link
              to="/plus/collections"
              className="btn btn-secondary"
            >
              View collection capacity
            </Link>
          </div>
        </div>
      ) : null}

      {!preview && !error ? (
        <EmptyState
          icon="🗂️"
          title="Your backup is ready when you are"
        >
          Choose a JSON backup file to inspect it before
          restoring anything.
        </EmptyState>
      ) : null}
    </div>
  );
}

// File: web/src/pages/collection-backup.page.tsx
// End of file
