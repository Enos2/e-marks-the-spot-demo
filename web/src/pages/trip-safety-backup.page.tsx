
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/trip-safety-backup.page.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Provide a user interface for restoring trip safety backups.
 *
 * DETAILED EXPLANATION:
 *   - Accepts JSON backups exported by E Marks the Spot.
 *   - Validates the selected file before importing.
 *   - Merges plans with existing browser records.
 *   - Reports how many plans were added, updated or skipped.
 *   - Displays current local backup statistics.
 *
 * SECURITY:
 *   - Rejects unsupported backup formats.
 *   - Limits import file size.
 *   - Does not upload backup contents to a server.
 *   - Does not automatically delete existing plans.
 */

import { useState, type ChangeEvent } from "react";

import {
  Notice,
  PageHeader,
} from "../components/ui";

import { readTripSafetyStore } from "../lib/trip-safety";
import { restoreTripSafetyBackup } from "../lib/trip-safety-backup";

import type { PageRoute } from "../lib/page-registry";

import "../styles/trip-safety-backup.css";

export const route: PageRoute = {
  path: "/trip-safety-backup",
  access: "auth",
  title: "Safety Backup",
  nav: {
    label: "Safety Backup",
    order: 60,
  },
};

export default function TripSafetyBackupPage() {
  const [plans] = useState(
    () => readTripSafetyStore().plans,
  );

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeKind, setNoticeKind] = useState<
    "ok" | "warn" | "error"
  >("ok");

  const [restoreSummary, setRestoreSummary] = useState<{
    added: number;
    updated: number;
    skipped: number;
    total: number;
  } | null>(null);

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".json")) {
      setNoticeKind("error");
      setNotice("Select a JSON backup file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setNoticeKind("error");
      setNotice("The backup file exceeds the 5 MB limit.");
      return;
    }

    setBusy(true);
    setNotice("");
    setRestoreSummary(null);

    try {
      const content = await file.text();
      const result = restoreTripSafetyBackup(content);

      setRestoreSummary(result);
      setNoticeKind("ok");
      setNotice("Your trip safety backup was restored successfully.");
    } catch (error) {
      setNoticeKind("error");
      setNotice(
        error instanceof Error
          ? error.message
          : "The backup could not be restored.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack trip-safety-backup-page">
      <PageHeader
        title="Trip Safety Backup"
        subtitle="Restore trip safety plans from a previously exported JSON backup."
      />

      <section className="trip-safety-backup-warning">
        <strong>Before importing</strong>
        <p>
          Imported plans are merged with the plans already stored in
          this browser. For an itinerary that already has a plan,
          the newer version is kept. Older or duplicate versions are
          skipped.
        </p>
      </section>

      {notice ? (
        <Notice kind={noticeKind === "error" ? "warn" : noticeKind}>
          {notice}
        </Notice>
      ) : null}

      <section className="trip-safety-backup-panel">
        <div className="trip-safety-backup-icon" aria-hidden="true">
          📂
        </div>

        <div>
          <h2>Restore a backup</h2>
          <p>
            Select a JSON file previously exported from the Trip Safety
            planner.
          </p>
        </div>

        <label className="btn btn-primary trip-safety-backup-file">
          {busy ? "Restoring backup..." : "Choose backup file"}
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={handleImport}
          />
        </label>

        <span className="trip-safety-backup-hint">
          Maximum file size: 5 MB. Supported format: E Marks the Spot
          trip safety backup, version 1.
        </span>
      </section>

      {restoreSummary ? (
        <section className="trip-safety-restore-summary">
          <h2>Restore results</h2>

          <div className="trip-safety-restore-stats">
            <article>
              <strong>{restoreSummary.added}</strong>
              <span>Plans added</span>
            </article>

            <article>
              <strong>{restoreSummary.updated}</strong>
              <span>Plans updated</span>
            </article>

            <article>
              <strong>{restoreSummary.skipped}</strong>
              <span>Plans skipped</span>
            </article>

            <article>
              <strong>{restoreSummary.total}</strong>
              <span>Total saved plans</span>
            </article>
          </div>

          <p>
            Open Trip Safety to review the restored plans.
          </p>
        </section>
      ) : null}

      <section className="trip-safety-backup-current">
        <h2>Current browser backup data</h2>

        <div className="trip-safety-backup-current-stats">
          <article>
            <strong>{plans.length}</strong>
            <span>Plans currently saved</span>
          </article>

          <article>
            <strong>
              {plans.reduce(
                (total, plan) => total + plan.contacts.length,
                0,
              )}
            </strong>
            <span>Emergency contacts</span>
          </article>

          <article>
            <strong>
              {plans.reduce(
                (total, plan) => total + plan.checkIns.length,
                0,
              )}
            </strong>
            <span>Scheduled check-ins</span>
          </article>
        </div>

        <a className="btn btn-secondary" href="/trip-safety">
          Open Trip Safety
        </a>
      </section>

      <Notice kind="info">
        Restored information is saved in this browser only. This feature
        does not synchronize backups between devices or upload them to
        your account. Keep a separate copy of important backup files.
      </Notice>
    </div>
  );
}

// File: web/src/pages/trip-safety-backup.page.tsx
// End of file
