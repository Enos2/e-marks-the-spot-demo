
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/privacy-audit.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Loads privacy and sharing information for the signed-in member's marks.
 *
 * DETAILED EXPLANATION:
 *   - Loads the member's marks through the authenticated, paginated marks API.
 *   - Retrieves share-link status for each mark with bounded concurrency.
 *   - Reports individual share-list failures without hiding the rest of the audit.
 *   - Provides typed helpers for visibility changes and share-link revocation.
 *
 * PRIVACY:
 *   - Only the authenticated member's own marks are audited.
 *   - Share tokens and exact coordinates are never returned by this module.
 *   - The server remains responsible for ownership and authorization checks.
 */

import {
  marksApi,
  type ShareItem,
} from "./endpoints";

import type {
  PublicMark,
  Visibility,
} from "./endpoints";

export interface PrivacyAuditMark {
  mark: PublicMark;
  shares: ShareItem[];
  sharesError: boolean;
}

export interface PrivacyAuditSummary {
  totalMarks: number;
  publicMarks: number;
  friendsMarks: number;
  privateMarks: number;
  exposedLocationMarks: number;
  sharedTrailMarks: number;
  activeShareLinks: number;
  marksWithActiveLinks: number;
}

const PAGE_SIZE = 100;
const MAX_MARK_PAGES = 50;
const SHARE_LOOKUP_CONCURRENCY = 5;

export async function loadPrivacyAudit(): Promise<PrivacyAuditMark[]> {
  const marks: PublicMark[] = [];
  let cursor: string | undefined;

  for (
    let pageNumber = 0;
    pageNumber < MAX_MARK_PAGES;
    pageNumber += 1
  ) {
    const page = await marksApi.mine({
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });

    marks.push(...page.items);

    if (!page.nextCursor) {
      break;
    }

    cursor = page.nextCursor;

    if (pageNumber === MAX_MARK_PAGES - 1) {
      throw new Error(
        "Your mark history is larger than the audit can currently load. Please try again later.",
      );
    }
  }

  const results: PrivacyAuditMark[] = new Array(marks.length);

  for (
    let start = 0;
    start < marks.length;
    start += SHARE_LOOKUP_CONCURRENCY
  ) {
    const batch = marks.slice(
      start,
      start + SHARE_LOOKUP_CONCURRENCY,
    );

    const batchResults = await Promise.all(
      batch.map(async (mark): Promise<PrivacyAuditMark> => {
        try {
          const result = await marksApi.shares(mark.id);

          return {
            mark,
            shares: result.items,
            sharesError: false,
          };
        } catch {
          return {
            mark,
            shares: [],
            sharesError: true,
          };
        }
      }),
    );

    batchResults.forEach((result, index) => {
      results[start + index] = result;
    });
  }

  return results;
}

export function summarizePrivacyAudit(
  entries: PrivacyAuditMark[],
): PrivacyAuditSummary {
  let publicMarks = 0;
  let friendsMarks = 0;
  let privateMarks = 0;
  let exposedLocationMarks = 0;
  let sharedTrailMarks = 0;
  let activeShareLinks = 0;
  let marksWithActiveLinks = 0;

  for (const entry of entries) {
    const { mark, shares } = entry;

    if (mark.visibility === "public") {
      publicMarks += 1;
    } else if (mark.visibility === "friends") {
      friendsMarks += 1;
    } else {
      privateMarks += 1;
    }

    if (
      mark.visibility !== "private" &&
      !mark.hideExactLocation
    ) {
      exposedLocationMarks += 1;
    }

    if (mark.trail.shared) {
      sharedTrailMarks += 1;
    }

    const activeCount = shares.filter(
      (share) => share.active,
    ).length;

    activeShareLinks += activeCount;

    if (activeCount > 0) {
      marksWithActiveLinks += 1;
    }
  }

  return {
    totalMarks: entries.length,
    publicMarks,
    friendsMarks,
    privateMarks,
    exposedLocationMarks,
    sharedTrailMarks,
    activeShareLinks,
    marksWithActiveLinks,
  };
}

export async function changeMarkVisibility(
  markId: string,
  visibility: Visibility,
): Promise<PublicMark> {
  const result = await marksApi.update(markId, {
    visibility,
  });

  return result.mark;
}

export async function revokeMarkShareLink(
  markId: string,
  shareId: string,
): Promise<void> {
  await marksApi.revokeShare(markId, shareId);
}

// File: web/src/lib/privacy-audit.ts
// End of file
