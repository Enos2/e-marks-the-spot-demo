
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/payments-api.ts
 * STATUS: UPDATED FILE - includes complete Plus membership, payment, entitlement, collection capacity and administrator API definitions.
 *
 * PURPOSE:
 *   Provides typed access to payment, membership and Plus-related
 *   endpoints used throughout the website.
 *
 * DETAILED EXPLANATION:
 *   MEMBER:
 *     - plans(): available membership plans.
 *     - me(): membership status and receipts.
 *     - entitlements(): plan limits and aggregate usage.
 *     - collectionCapacity(): individual collection capacity.
 *     - checkout(): starts an M-Pesa payment.
 *     - get(): retrieves payment status.
 *     - simulate(): development payment simulation.
 *     - plusInsights(): extended creator insights.
 *
 *   ADMIN:
 *     - summary(): payment statistics.
 *     - list(): payment records.
 *     - reconcile(): payment reconciliation.
 *     - grant(): administrator membership grant.
 *
 * CONNECTS TO:
 *   lib/api.ts
 *   lib/insights-api.ts
 *   lib/endpoints.ts
 *   server/src/modules/payments
 *   server/src/modules/plus
 *   server/src/modules/admin
 */

import { apiRequest } from "./api";

import type {
  InsightsOverview,
} from "./insights-api";

import type {
  Page,
  PageParams,
} from "./endpoints";

const A = {
  auth: true,
} as const;

/* ------------------------------------------------------------------ */
/* Plans and payment status                                             */
/* ------------------------------------------------------------------ */

export type PlanCode =
  | "plus_month"
  | "plus_year";

export type PaymentStatus =
  | "pending"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "expired";

export interface PlansResponse {
  enabled: boolean;
  mode: "off" | "simulated" | "daraja";

  plans: Array<{
    code: PlanCode;
    title: string;
    months: number;
    priceKes: number;
  }>;

  perks: string[];
}

export interface PlusStatus {
  active: boolean;
  until: string | null;
  grantedByAdmin: boolean;
}

/* ------------------------------------------------------------------ */
/* Entitlements and aggregate usage                                     */
/* ------------------------------------------------------------------ */

export interface PlusEntitlements {
  plus: boolean;
  plusUntil: string | null;

  insightsMaxDays: number;
  csvExport: boolean;

  collectionsMax: number;
  collectionMarksMax: number;
}

export interface PlusUsage {
  collectionsUsed: number;
  markAssociations: number;
  largestCollectionMarkCount: number;

  collectionsRemaining: number;
  marksRemainingInLargestCollection: number;
}

export interface PlusEntitlementsResponse {
  entitlements: PlusEntitlements;
  usage: PlusUsage;
}

/* ------------------------------------------------------------------ */
/* Individual collection capacity                                      */
/* ------------------------------------------------------------------ */

export interface CollectionCapacityItem {
  id: string;
  title: string;

  visibility: string;
  moderationStatus: string;

  markCount: number;
  markLimit: number;
  remaining: number;
  usagePercent: number;

  createdAt: string;
  updatedAt: string;
}

export interface CollectionCapacityResponse {
  entitlements: {
    plus: boolean;
    collectionsMax: number;
    collectionMarksMax: number;
  };

  summary: {
    collectionsUsed: number;
    totalMarkAssociations: number;
    collectionsAtOrAbove80: number;
    collectionsOverLimit: number;
  };

  collections: CollectionCapacityItem[];
}

/* ------------------------------------------------------------------ */
/* Payment records                                                      */
/* ------------------------------------------------------------------ */

export interface PaymentView {
  id: string;
  planCode: PlanCode;
  amountKes: number;

  status: PaymentStatus;

  receipt: string | null;
  resultDesc: string | null;

  createdAt: string;
  paidAt: string | null;
}

export interface AdminPaymentRow {
  id: string;
  username: string;

  planCode: PlanCode;
  amountKes: number;

  status: PaymentStatus;

  receipt: string | null;
  phoneLast4: string | null;
  resultDesc: string | null;

  provider: string;

  createdAt: string;
  paidAt: string | null;
}

export interface PaymentsSummary {
  paidLast30Days: number;
  revenueLast30DaysKes: number;
  unpaidLast30Days: number;

  pendingNow: number;
  activeMembers: number;

  mode: string;
  usable: boolean;
  problems: string[];
}

/* ------------------------------------------------------------------ */
/* Member payment API                                                   */
/* ------------------------------------------------------------------ */

export const paymentsApi = {
  plans: () =>
    apiRequest<PlansResponse>(
      "/payments/plans",
      A,
    ),

  me: () =>
    apiRequest<{
      plus: PlusStatus;
      payments: PaymentView[];
    }>(
      "/payments/me",
      A,
    ),

  entitlements: () =>
    apiRequest<PlusEntitlementsResponse>(
      "/plus/entitlements",
      A,
    ),

  collectionCapacity: () =>
    apiRequest<CollectionCapacityResponse>(
      "/plus/collections",
      A,
    ),

  checkout: (
    plan: PlanCode,
    phone: string,
  ) =>
    apiRequest<{
      id: string;
      status: "pending";
      message: string;
    }>(
      "/payments/checkout",
      {
        ...A,
        method: "POST",
        body: {
          plan,
          phone,
        },
      },
    ),

  get: (id: string) =>
    apiRequest<{
      payment: PaymentView;
      plus: PlusStatus;
    }>(
      `/payments/${id}`,
      A,
    ),

  simulate: (
    id: string,
    outcome: "success" | "cancel",
  ) =>
    apiRequest<{
      payment: PaymentView | null;
    }>(
      `/payments/simulate/${id}`,
      {
        ...A,
        method: "POST",
        body: {
          outcome,
        },
      },
    ),

  plusInsights: (
    days: 60 | 90,
  ) =>
    apiRequest<InsightsOverview>(
      "/plus/insights",
      {
        ...A,
        query: {
          days,
        },
      },
    ),
};

/* ------------------------------------------------------------------ */
/* Administrator payment API                                           */
/* ------------------------------------------------------------------ */

export const adminPaymentsApi = {
  summary: () =>
    apiRequest<PaymentsSummary>(
      "/admin/payments/summary",
      A,
    ),

  list: (
    params: PageParams & {
      status?: PaymentStatus;
    } = {},
  ) =>
    apiRequest<Page<AdminPaymentRow>>(
      "/admin/payments",
      {
        ...A,
        query: params,
      },
    ),

  reconcile: (id: string) =>
    apiRequest<{
      status: PaymentStatus;
    }>(
      `/admin/payments/${id}/reconcile`,
      {
        ...A,
        method: "POST",
      },
    ),

  grant: (
    username: string,
    months: number,
    reason: string,
  ) =>
    apiRequest<{
      until: string;
      plus: PlusStatus;
    }>(
      "/admin/payments/grant",
      {
        ...A,
        method: "POST",
        body: {
          username,
          months,
          reason,
        },
      },
    ),
};

// File: web/src/lib/payments-api.ts
// End of file
