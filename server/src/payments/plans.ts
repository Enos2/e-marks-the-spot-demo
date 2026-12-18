
/**
 * PROJECT: E Marks the Spot
 * FILE: server/src/payments/plans.ts
 * STATUS: UPDATED - lists the enforced Plus collection capacity benefits.
 *
 * PURPOSE:
 *   Defines the Plus plans, membership date arithmetic and the benefits
 *   displayed to members considering a subscription.
 *
 * DETAILED EXPLANATION:
 *   - Monthly and yearly plans.
 *   - Prices are loaded from the environment through payments/config.ts.
 *   - extendPeriod() adds calendar months to the later of the current
 *     membership end date and the current date.
 *   - PERKS lists benefits that are actually implemented and enforced.
 *
 * CONNECTS TO:
 *   payments/service.ts, lib/entitlements.ts,
 *   modules/payments/payments.ts.
 *
 * AI NOTE:
 *   Only list a benefit here after the server enforces it.
 */

export const PLAN_CODES = ["plus_month", "plus_year"] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const PLANS: Record<PlanCode, { title: string; months: number }> = {
  plus_month: { title: "Plus, 1 month", months: 1 },
  plus_year: { title: "Plus, 12 months", months: 12 },
};

export const PERKS: string[] = [
  "Insights for the last 60 and 90 days (free members see 30)",
  "Download your insights as a spreadsheet (CSV)",
  "Create up to 200 collections (free members can create 50)",
  "Store up to 2,000 marks in each collection (free members can store 500)",
  "You help keep E Marks the Spot running, ad-free and free of data selling",
];

export function addMonths(base: Date, months: number): Date {
  const date = new Date(base.getTime());
  const day = date.getUTCDate();

  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);

  const lastDay = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      0,
    ),
  ).getUTCDate();

  date.setUTCDate(Math.min(day, lastDay));

  return date;
}

export function extendPeriod(
  currentEnd: Date | null,
  now: Date,
  months: number,
): Date {
  const start =
    currentEnd && currentEnd.getTime() > now.getTime()
      ? currentEnd
      : now;

  return addMonths(start, months);
}

// File: server/src/payments/plans.ts
// End of file
