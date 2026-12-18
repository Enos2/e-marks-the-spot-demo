
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/collection-transfer-api.ts
 * STATUS: NEW FILE - typed collection backup restoration API.
 *
 * PURPOSE:
 *   Provides the browser with a typed endpoint for restoring
 *   individual collections from JSON backups.
 *
 * DETAILED EXPLANATION:
 *   - Sends one collection per request.
 *   - Does not upload mark data or media.
 *   - Sends only collection metadata and mark IDs.
 *   - Receives imported and skipped mark counts.
 *   - Uses the authenticated API client.
 *
 * CONNECTS TO:
 *   lib/api.ts
 *   server/src/modules/collections/collection-transfer.ts
 */

import { apiRequest } from "./api";

import type {
  Visibility,
} from "./endpoints";

export interface CollectionImportInput {
  title: string;
  description?: string | null;
  markIds: string[];
  visibility: Visibility;
}

export interface CollectionImportResult {
  restored: boolean;
  collectionId: string;
  importedMarks: number;
  skippedMarks: number;
}

export const collectionTransferApi = {
  importOne: (
    input: CollectionImportInput,
  ) =>
    apiRequest<CollectionImportResult>(
      "/collections/transfer/import",
      {
        auth: true,
        method: "POST",
        body: input,
      },
    ),
};

// File: web/src/lib/collection-transfer-api.ts
// End of file
