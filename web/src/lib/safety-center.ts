
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/safety-center.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Loads and coordinates the data displayed in the authenticated Safety Center.
 *
 * DETAILED EXPLANATION:
 *   - Loads personal help requests, nearby alerts and contact alerts.
 *   - Loads emergency numbers and nearby-helper preferences.
 *   - Allows individual data sources to fail without hiding the others.
 *   - Uses the existing authenticated API wrappers.
 *
 * SECURITY:
 *   - Does not read browser location.
 *   - Location is requested only by the page after an explicit user action.
 *   - Nearby alert coordinates remain approximate as supplied by the server.
 *   - No private location data is stored in this module.
 */

import {
  helpApi,
  usersApi,
  type EmergencyNumber,
  type HelpKind,
  type NearbyAlert,
  type HelperSettings,
} from "./endpoints";

export type MyHelpRequest =
  Awaited<ReturnType<typeof helpApi.mine>>["items"][number];

export type ContactHelpAlert =
  Awaited<ReturnType<typeof helpApi.contactAlerts>>["items"][number];

export interface SafetyCenterData {
  myRequests: MyHelpRequest[];
  nearbyAlerts: NearbyAlert[];
  contactAlerts: ContactHelpAlert[];
  emergencyNumbers: EmergencyNumber[];
  helper: HelperSettings | null;
  errors: {
    myRequests: string | null;
    nearbyAlerts: string | null;
    contactAlerts: string | null;
    emergencyNumbers: string | null;
    helper: string | null;
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "This information could not be loaded.";
}

export async function loadSafetyCenter(): Promise<SafetyCenterData> {
  const [
    requestsResult,
    nearbyResult,
    contactsResult,
    numbersResult,
    helperResult,
  ] = await Promise.allSettled([
    helpApi.mine(),
    helpApi.nearby(),
    helpApi.contactAlerts(),
    helpApi.numbers(),
    usersApi.helper(),
  ]);

  return {
    myRequests:
      requestsResult.status === "fulfilled"
        ? requestsResult.value.items
        : [],

    nearbyAlerts:
      nearbyResult.status === "fulfilled"
        ? nearbyResult.value.items
        : [],

    contactAlerts:
      contactsResult.status === "fulfilled"
        ? contactsResult.value.items
        : [],

    emergencyNumbers:
      numbersResult.status === "fulfilled"
        ? numbersResult.value.emergencyNumbers
        : [],

    helper:
      helperResult.status === "fulfilled"
        ? helperResult.value.helper
        : null,

    errors: {
      myRequests:
        requestsResult.status === "rejected"
          ? errorMessage(requestsResult.reason)
          : null,

      nearbyAlerts:
        nearbyResult.status === "rejected"
          ? errorMessage(nearbyResult.reason)
          : null,

      contactAlerts:
        contactsResult.status === "rejected"
          ? errorMessage(contactsResult.reason)
          : null,

      emergencyNumbers:
        numbersResult.status === "rejected"
          ? errorMessage(numbersResult.reason)
          : null,

      helper:
        helperResult.status === "rejected"
          ? errorMessage(helperResult.reason)
          : null,
    },
  };
}

export function helpKindLabel(kind: HelpKind): string {
  const labels: Record<HelpKind, string> = {
    lost: "Lost or need directions",
    directions: "Need directions",
    medical: "Medical assistance",
    safety: "Personal safety",
  };

  return labels[kind];
}

export function helpStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    open: "Waiting for help",
    acknowledged: "Someone has responded",
    resolved: "Resolved",
    cancelled: "Cancelled",
  };

  return labels[status] ?? status;
}

export function isOpenHelpStatus(status: string): boolean {
  return status === "open" || status === "acknowledged";
}

export function formatSafetyDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function validateHelpMessage(value: string): string | null {
  const message = value.trim();

  if (message.length > 500) {
    return "Keep your message below 500 characters.";
  }

  return null;
}

// File: web/src/lib/safety-center.ts
// End of file
