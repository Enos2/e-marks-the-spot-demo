
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/payments-api.ts
 * STATUS: UPDATED FILE - adds typed Plus entitlement and usage reporting.
 *
 * PURPOSE:
 *   Typed calls to the server's payment routes: Plus plans, membership
 *   status, receipts, M-Pesa checkout, payment tracking, extended insights,
 *   and administrator payment tools.
 *
 * DETAILED EXPLANATION:
 *   MEMBER:
 *     - plans(): available plans, prices, perks and payment mode.
 *     - me(): current Plus status and recent payment receipts.
 *     - entitlements(): actual plan limits and collection usage.
 *     - checkout(): starts an M-Pesa payment.
 *     - get(): checks the progress of a payment.
 *     - simulate(): development-only simulated payment outcome.
 *     - plusInsights(): Plus-only extended creator insights.
 *
 *   ADMIN:
 *     - summary(), list(), reconcile(), grant().
 *
 *   The phone number is sent once to start the M-Pesa prompt. It is not
 *   stored by the website.
 *
 * CONNECTS TO:
 *   lib/api.ts, lib/insights-api.ts, lib/endpoints.ts,
 *   server/src/modules/payments, modules/plus and admin-payments.
 */

import { apiRequest } from "./api";
import type { InsightsOverview } from "./insights-api";
import type { Page, PageParams } from "./endpoints";

const A = { auth: true } as const;

export type PlanCode = "plus_month" | "plus_year";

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
        body: { plan, phone },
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
        body: { outcome },
      },
    ),

  plusInsights: (days: 60 | 90) =>
    apiRequest<InsightsOverview>(
      "/plus/insights",
      {
        ...A,
        query: { days },
      },
    ),
};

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
