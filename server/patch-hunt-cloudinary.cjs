
/**
 * PROJECT: E Marks the Spot
 * FILE: server/patch-hunt-cloudinary.cjs
 * STATUS: TEMPORARY PATCH SCRIPT
 *
 * PURPOSE:
 * Safely integrates Cloudinary verification into checkpoint proof uploads.
 *
 * DETAILED EXPLANATION:
 * Checks exact source anchors, creates a backup, applies the import and
 * verification call, then validates the result. Restores the backup on failure.
 */

const fs = require("node:fs");
const path = require("node:path");

const target = path.join(
  __dirname,
  "src",
  "modules",
  "hunts",
  "hunts.ts",
);

const source = fs.readFileSync(target, "utf8");

const importAnchor =
  'import { aiConfigured, cloudinaryEnabled, env } from "../../config/config";';

const verificationImport =
  'import { verifyCloudinaryUpload } from "../media/media";';

const transactionAnchor =
  "    const totals = await withTransaction(async (client) => {";

const verificationCall =
  '      await verifyCloudinaryUpload(b.photoPublicId, me, "checkpoint");';

if (!source.trim()) {
  throw new Error("Hunt module is empty.");
}

if (!source.includes("export const huntsRouter")) {
  throw new Error("huntsRouter export is missing.");
}

if (source.includes("verifyCloudinaryUpload")) {
  throw new Error("Cloudinary verification already exists. No changes made.");
}

if (source.split(importAnchor).length !== 2) {
  throw new Error("Expected exactly one configuration import.");
}

const transactionPositions = [];
let searchPosition = 0;

while (true) {
  const position = source.indexOf(transactionAnchor, searchPosition);

  if (position === -1) break;

  const section = source.slice(position, position + 5000);

  if (
    section.includes("b.photoPublicId") &&
    section.includes("purpose = 'checkpoint'")
  ) {
    transactionPositions.push(position);
  }

  searchPosition = position + transactionAnchor.length;
}

if (transactionPositions.length !== 1) {
  throw new Error(
    `Expected one checkpoint transaction; found ${transactionPositions.length}.`,
  );
}

const newline = source.includes("\r\n") ? "\r\n" : "\n";

let updated = source.replace(
  importAnchor,
  `${importAnchor}${newline}${verificationImport}`,
);

const transactionPosition = updated.indexOf(transactionAnchor);

if (transactionPosition === -1) {
  throw new Error("Transaction anchor disappeared after import insertion.");
}

const verificationBlock = [
  "    // Verify the actual Cloudinary asset before opening the database transaction.",
  "    // The transaction below still locks and rechecks the upload to prevent reuse.",
  "    if (b.photoPublicId) {",
  verificationCall,
  "    }",
  "",
].join(newline);

updated =
  updated.slice(0, transactionPosition) +
  verificationBlock +
  updated.slice(transactionPosition);

const backup = `${target}.before-cloudinary.bak`;

fs.copyFileSync(target, backup);

try {
  fs.writeFileSync(target, updated, "utf8");

  const result = fs.readFileSync(target, "utf8");

  if (
    !result.includes(verificationImport) ||
    !result.includes(verificationCall) ||
    !result.includes("export const huntsRouter") ||
    result.indexOf(verificationCall) > result.indexOf(transactionAnchor)
  ) {
    throw new Error("Post-edit verification failed.");
  }

  console.log("SUCCESS: Checkpoint Cloudinary verification integrated.");
  console.log(`Updated: ${target}`);
  console.log(`Backup: ${backup}`);
  console.log(`File size: ${fs.statSync(target).size} bytes`);
} catch (error) {
  fs.copyFileSync(backup, target);
  throw error;
}

// End of file: server/patch-hunt-cloudinary.cjs

