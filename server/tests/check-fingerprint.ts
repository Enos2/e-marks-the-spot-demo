
/**
 * PROJECT: E Marks the Spot
 * FILE: server/tests/check-fingerprint.ts
 * STATUS: TEMPORARY DIAGNOSTIC
 *
 * PURPOSE:
 * Temporarily investigates the error fingerprinting implementation.
 *
 * This diagnostic verifies that:
 * 1. Different UUIDs and numeric IDs normalize to the same message.
 * 2. The same application stack location produces the same top frame.
 * 3. Equivalent errors produce identical fingerprints.
 *
 * This file is intended only for diagnosing the failing fingerprint
 * normalization unit test in server/tests/unit/reliability.test.ts.
 *
 * It does not modify application data, connect to the database,
 * or change production error-capture behavior.
 *
 * Remove this file after the investigation is complete.
 */

import { randomUUID } from "node:crypto";

import {
  fingerprintOf,
  normalizeForFingerprint,
  topFrame,
} from "../src/lib/error-capture";

// ------------------------------------------------------------
// 1. Prepare a consistent application stack trace.
// ------------------------------------------------------------

const stack = [
  "Error: boom",
  "    at handler (/app/node_modules/express/lib/router.js:10:3)",
  "    at save (/app/src/modules/marks/marks.ts:123:15)",
].join("\n");

// ------------------------------------------------------------
// 2. Create equivalent messages with different IDs.
// ------------------------------------------------------------

const messageA = `Cannot find mark ${randomUUID()} for user 12345`;
const messageB = `Cannot find mark ${randomUUID()} for user 98765`;

// ------------------------------------------------------------
// 3. Inspect normalized messages.
// ------------------------------------------------------------

console.log("\n========== MESSAGE NORMALIZATION ==========");
console.log("MESSAGE A:", normalizeForFingerprint(messageA));
console.log("MESSAGE B:", normalizeForFingerprint(messageB));

// ------------------------------------------------------------
// 4. Inspect the extracted application stack frame.
// ------------------------------------------------------------

console.log("\n========== STACK FRAME ==========");
console.log("FRAME:", topFrame(stack));

// ------------------------------------------------------------
// 5. Compare generated fingerprints.
// ------------------------------------------------------------

const fingerprintA = fingerprintOf("Error", messageA, stack);
const fingerprintB = fingerprintOf("Error", messageB, stack);

console.log("\n========== FINGERPRINT COMPARISON ==========");
console.log("FINGERPRINT A:", fingerprintA);
console.log("FINGERPRINT B:", fingerprintB);
console.log("MATCH:", fingerprintA === fingerprintB);

console.log("\n========== DIAGNOSTIC COMPLETE ==========\n");

/**
 * END OF FILE
 * PATH: server/tests/check-fingerprint.ts
 */
