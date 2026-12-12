/**
 * PROJECT: E Marks the Spot
 * FILE: server/tests/db/reliability.test.ts
 * STATUS: UPDATED FILE - fixes stale-email test setup and gives repeated error events a consistent source location for fingerprint testing.
 *
 * PURPOSE:
 *   Database tests for the email retry queue and the error tracker, using a FAKE email sender (nothing is really sent).
 *
 * DETAILED EXPLANATION:
 *   QUEUE:
 *     - A message is sent once and its text is wiped afterwards.
 *     - A temporary failure schedules a later retry.
 *     - The sixth failure makes a message dead.
 *     - A permanent failure makes a message dead immediately.
 *     - Two workers never send the same message twice.
 *     - A message stuck in sending for 10 minutes is recovered.
 *     - An admin can retry a dead message or cancel it.
 *
 *   ERROR TRACKER:
 *     - The same error at the same source location is ONE row with an incremented count.
 *     - A resolved error that happens again is reopened.
 *     - An ignored error stays ignored.
 *     - Stored messages are scrubbed and request data is not retained.
 *
 *   TESTING:
 *     - Skipped unless TEST_DB=yes.
 *     - The stale-message test temporarily disables only the updated_at trigger
 *       to simulate a server crash accurately.
 *     - Error fixtures use one stable source location so fingerprint comparisons
 *       test message normalisation rather than test-runner line numbers.
 *
 * CONNECTS TO:
 *   server/src/lib/outbox.ts,
 *   server/src/lib/error-capture.ts,
 *   server/tests/db/test-helpers.ts.
 *
 * AI NOTE:
 *   Never use a real email provider in these tests.
 *   Never weaken production retry or error-grouping rules to make a test pass.
 */

import assert from "node:assert/strict";
import type { Request } from "express";
import { after, before, describe, it } from "node:test";
import { query } from "../../src/db/database";
import { captureError } from "../../src/lib/error-capture";
import type { DeliveryResult, EmailMessage } from "../../src/lib/mailer";
import {
  MAX_ATTEMPTS,
  cancelEmail,
  listDeadEmails,
  processOutbox,
  queueEmail,
  retryDeadEmail,
} from "../../src/lib/outbox";
import { RUN_DB } from "./test-helpers";

const TO = "zt_queue@test.invalid";

async function row(id: string): Promise<Record<string, unknown>> {
  const result = await query<Record<string, unknown>>(
    `SELECT status, attempts, text_body, html_body, last_error, next_attempt_at
       FROM email_outbox
      WHERE id = $1::bigint`,
    [id],
  );

  return result.rows[0]!;
}

async function makeDue(id: string): Promise<void> {
  await query(
    "UPDATE email_outbox SET next_attempt_at = now() - interval '1 second' WHERE id = $1::bigint",
    [id],
  );
}

/**
 * Simulates a message that was left in the sending state by a crashed server.
 *
 * The normal updated_at trigger would overwrite the old timestamp during
 * this update. It is disabled only for this controlled test operation and
 * immediately restored, even if the update fails.
 */
async function makeStaleSending(id: string): Promise<void> {
  await query("ALTER TABLE email_outbox DISABLE TRIGGER trg_email_outbox_updated");

  try {
    await query(
      `UPDATE email_outbox
          SET status = 'sending',
              updated_at = now() - interval '11 minutes'
        WHERE id = $1::bigint`,
      [id],
    );
  } finally {
    await query("ALTER TABLE email_outbox ENABLE TRIGGER trg_email_outbox_updated");
  }
}

describe("email retry queue (database)", { skip: !RUN_DB }, () => {
  before(async () => {
    await query("DELETE FROM email_outbox WHERE to_email = $1", [TO]);
  });

  after(async () => {
    await query(
      "DELETE FROM email_outbox WHERE to_email LIKE '%@test.invalid'",
    );
  });

  const ok = async (): Promise<DeliveryResult> => ({
    ok: true,
    permanent: false,
    error: null,
  });

  it("sends once and wipes the text afterwards", async () => {
    const id = await queueEmail({
      kind: "test",
      to: TO,
      subject: "Hello",
      text: "secret text",
      html: "<p>secret</p>",
    });

    const seen: EmailMessage[] = [];

    const summary = await processOutbox(50, async (message) => {
      if (message.to === TO) {
        seen.push(message);
      }

      return ok();
    });

    assert.ok(summary.sent >= 1);
    assert.equal(seen.length, 1);
    assert.equal(seen[0]!.text, "secret text");

    const stored = await row(id);

    assert.equal(stored["status"], "sent");
    assert.equal(stored["text_body"], "");
    assert.equal(stored["html_body"], null);
  });

  it("retries a temporary failure later and gives up on the sixth", async () => {
    const id = await queueEmail({
      kind: "test",
      to: TO,
      subject: "Flaky",
      text: "body",
    });

    const fail = async (): Promise<DeliveryResult> => ({
      ok: false,
      permanent: false,
      error: "provider answered 503",
    });

    await processOutbox(50, fail);

    let stored = await row(id);

    assert.equal(stored["status"], "queued");
    assert.equal(stored["attempts"], 1);

    assert.ok(
      new Date(stored["next_attempt_at"] as string).getTime() >
        Date.now() + 60_000,
      "the next try is scheduled in the future",
    );

    let calls = 0;

    await processOutbox(50, async () => {
      calls += 1;
      return fail();
    });

    assert.equal(calls, 0, "not due yet: nothing is sent");

    for (let attempt = 2; attempt <= MAX_ATTEMPTS; attempt++) {
      await makeDue(id);
      await processOutbox(50, fail);
    }

    stored = await row(id);

    assert.equal(stored["status"], "dead");
    assert.equal(stored["attempts"], MAX_ATTEMPTS);
    assert.equal(stored["last_error"], "provider answered 503");
  });

  it("makes a permanent failure dead at once", async () => {
    const id = await queueEmail({
      kind: "test",
      to: TO,
      subject: "Bad address",
      text: "body",
    });

    await processOutbox(50, async () => ({
      ok: false,
      permanent: true,
      error: "provider answered 422",
    }));

    assert.equal((await row(id))["status"], "dead");
  });

  it("never sends the same message twice when two workers run at once", async () => {
    const ids = await Promise.all(
      [1, 2, 3, 4, 5].map((number) =>
        queueEmail({
          kind: "test",
          to: TO,
          subject: `Parallel ${number}`,
          text: "body",
        }),
      ),
    );

    const sentCount = new Map<string, number>();

    const slow = async (message: EmailMessage): Promise<DeliveryResult> => {
      if (message.to === TO) {
        sentCount.set(
          message.subject,
          (sentCount.get(message.subject) ?? 0) + 1,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 30));

      return ok();
    };

    await Promise.all([
      processOutbox(50, slow),
      processOutbox(50, slow),
    ]);

    for (const number of [1, 2, 3, 4, 5]) {
      assert.equal(
        sentCount.get(`Parallel ${number}`),
        1,
        `message ${number} sent exactly once`,
      );
    }

    for (const id of ids) {
      assert.equal((await row(id))["status"], "sent");
    }
  });

  it("puts a message stuck in 'sending' back in the queue", async () => {
    const id = await queueEmail({
      kind: "test",
      to: TO,
      subject: "Stuck",
      text: "body",
    });

    await makeStaleSending(id);

    await processOutbox(50, ok);

    assert.equal((await row(id))["status"], "sent");
  });

  it("lets an admin retry a dead message and cancel one", async () => {
    const dead = await queueEmail({
      kind: "test",
      to: TO,
      subject: "Dead one",
      text: "still here",
    });

    await processOutbox(50, async () => ({
      ok: false,
      permanent: true,
      error: "nope",
    }));

    assert.ok(
      (await listDeadEmails(100)).some(
        (email) => email.id === dead && email.to === "z***@test.invalid",
      ),
      "recipient is masked in the list",
    );

    assert.equal(await retryDeadEmail(dead), true);
    assert.equal((await row(dead))["status"], "queued");

    assert.equal(
      await retryDeadEmail(dead),
      false,
      "only dead messages can be retried",
    );

    assert.equal(await cancelEmail(dead), true);

    const cancelled = await row(dead);

    assert.equal(cancelled["status"], "cancelled");
    assert.equal(cancelled["text_body"], "", "the text is wiped");

    assert.equal(
      await retryDeadEmail(dead),
      false,
      "a cancelled message cannot come back",
    );
  });
});

class ZtError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZtError";
  }
}

/**
 * All test errors use the same simulated application source location.
 * This ensures the tests check normalised message grouping rather than
 * accidentally generating a different fingerprint for each test line.
 */
function createZtError(message: string): ZtError {
  const error = new ZtError(message);

  error.stack = [
    `ZtError: ${message}`,
    "    at saveMark (/app/src/modules/marks/marks.ts:123:15)",
  ].join("\n");

  return error;
}

describe("error tracker (database)", { skip: !RUN_DB }, () => {
  const fakeRequest = {
    method: "POST",
    baseUrl: "/api/v1/zt",
    route: { path: "/:id" },
    requestId: "req-zt-1",
    body: { password: "hunter2" },
    ip: "1.2.3.4",
  } as unknown as Request;

  before(async () => {
    await query("DELETE FROM error_events WHERE name = 'ZtError'");
  });

  after(async () => {
    await query("DELETE FROM error_events WHERE name = 'ZtError'");
  });

  it("groups the same error into one row, and keeps no request data", async () => {
    await captureError(
      createZtError("Could not save for jane@example.com, code 12345678"),
      fakeRequest,
    );

    await captureError(
      createZtError("Could not save for bob@example.com, code 87654321"),
      fakeRequest,
    );

    const rows = await query<Record<string, unknown>>(
      "SELECT * FROM error_events WHERE name = 'ZtError'",
    );

    assert.equal(rows.rowCount, 1);

    const stored = rows.rows[0]!;

    assert.equal(stored["occurrences"], 2);
    assert.equal(stored["route"], "POST /api/v1/zt/:id");
    assert.equal(stored["sample_request_id"], "req-zt-1");

    const storedText = JSON.stringify(stored);

    for (const secret of [
      "jane@example.com",
      "bob@example.com",
      "12345678",
      "hunter2",
      "1.2.3.4",
    ]) {
      assert.ok(
        !storedText.includes(secret),
        `"${secret}" must not be stored`,
      );
    }
  });

  it("reopens a resolved error that happens again, and leaves an ignored one ignored", async () => {
    await query(
      "UPDATE error_events SET status = 'resolved' WHERE name = 'ZtError'",
    );

    await captureError(
      createZtError("Could not save for x@example.com, code 11111111"),
      fakeRequest,
    );

    const reopened = await query<{ status: string }>(
      "SELECT status FROM error_events WHERE name = 'ZtError'",
    );

    assert.equal(reopened.rows[0]!.status, "open");

    await query(
      "UPDATE error_events SET status = 'ignored' WHERE name = 'ZtError'",
    );

    await captureError(
      createZtError("Could not save for y@example.com, code 22222222"),
      fakeRequest,
    );

    const ignored = await query<{ status: string }>(
      "SELECT status FROM error_events WHERE name = 'ZtError'",
    );

    assert.equal(ignored.rows[0]!.status, "ignored");
  });
});

// File: server/tests/db/reliability.test.ts
// End of file