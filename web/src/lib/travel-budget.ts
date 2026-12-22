
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/travel-budget.ts
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Travel budget and expense data model, validation and persistence.
 *
 * DETAILED EXPLANATION:
 *   - Stores separate budgets for individual trips.
 *   - Stores expenses against a selected budget.
 *   - Supports KES, USD, GBP and EUR without mixing currencies.
 *   - Calculates spending, remaining balances and budget utilization.
 *   - Exports a complete JSON backup and CSV expense report.
 *
 * STORAGE:
 *   Browser-local storage only. Data is not synchronized to the server.
 */

export type TravelCurrency = "KES" | "USD" | "GBP" | "EUR";

export type TravelExpenseCategory =
  | "transport"
  | "accommodation"
  | "food"
  | "activities"
  | "shopping"
  | "other";

export interface TravelBudget {
  id: string;
  itineraryId: string | null;
  name: string;
  currency: TravelCurrency;
  limit: number;
  createdAt: string;
  updatedAt: string;
}

export interface TravelExpense {
  id: string;
  budgetId: string;
  description: string;
  category: TravelExpenseCategory;
  amount: number;
  date: string;
  createdAt: string;
}

export interface TravelBudgetSnapshot {
  budget: TravelBudget;
  expenses: TravelExpense[];
  spent: number;
  remaining: number;
  percentage: number;
  expenseCount: number;
}

const STORAGE_KEY = "emarks.travel-budget.v1";

const CURRENCIES: TravelCurrency[] = [
  "KES",
  "USD",
  "GBP",
  "EUR",
];

const CATEGORIES: TravelExpenseCategory[] = [
  "transport",
  "accommodation",
  "food",
  "activities",
  "shopping",
  "other",
];

interface TravelBudgetStore {
  version: 1;
  budgets: TravelBudget[];
  expenses: TravelExpense[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value);
}

function cleanString(value: unknown, max: number): string {
  return typeof value === "string"
    ? value.trim().slice(0, max)
    : "";
}

function validCurrency(value: unknown): value is TravelCurrency {
  return typeof value === "string" &&
    CURRENCIES.includes(value as TravelCurrency);
}

function validCategory(
  value: unknown,
): value is TravelExpenseCategory {
  return typeof value === "string" &&
    CATEGORIES.includes(value as TravelExpenseCategory);
}

function validAmount(value: unknown): value is number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1_000_000_000_000;
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string") return false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function normalizeBudget(value: unknown): TravelBudget | null {
  if (!isRecord(value)) return null;

  const id = cleanString(value.id, 100);
  const name = cleanString(value.name, 120);

  if (!id || !name || !validCurrency(value.currency)) {
    return null;
  }

  if (!validAmount(value.limit) || value.limit <= 0) {
    return null;
  }

  const createdAt = cleanString(value.createdAt, 60);
  const updatedAt = cleanString(value.updatedAt, 60);

  if (!createdAt || !updatedAt) return null;

  const itineraryId = value.itineraryId === null
    ? null
    : cleanString(value.itineraryId, 100) || null;

  return {
    id,
    itineraryId,
    name,
    currency: value.currency,
    limit: value.limit,
    createdAt,
    updatedAt,
  };
}

function normalizeExpense(value: unknown): TravelExpense | null {
  if (!isRecord(value)) return null;

  const id = cleanString(value.id, 100);
  const budgetId = cleanString(value.budgetId, 100);
  const description = cleanString(value.description, 160);

  if (!id || !budgetId || !description) return null;
  if (!validCategory(value.category)) return null;
  if (!validAmount(value.amount) || value.amount <= 0) return null;
  if (!validDate(value.date)) return null;

  const createdAt = cleanString(value.createdAt, 60);
  if (!createdAt) return null;

  return {
    id,
    budgetId,
    description,
    category: value.category,
    amount: value.amount,
    date: value.date,
    createdAt,
  };
}

function createId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `travel-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function readTravelBudgetStore(): TravelBudgetStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return {
        version: 1,
        budgets: [],
        expenses: [],
      };
    }

    const parsed: unknown = JSON.parse(raw);

    if (!isRecord(parsed)) {
      throw new Error("Invalid travel budget data.");
    }

    const budgets = Array.isArray(parsed.budgets)
      ? parsed.budgets
          .map(normalizeBudget)
          .filter((item): item is TravelBudget => item !== null)
      : [];

    const budgetIds = new Set(budgets.map((item) => item.id));

    const expenses = Array.isArray(parsed.expenses)
      ? parsed.expenses
          .map(normalizeExpense)
          .filter(
            (item): item is TravelExpense =>
              item !== null && budgetIds.has(item.budgetId),
          )
      : [];

    return {
      version: 1,
      budgets,
      expenses,
    };
  } catch {
    return {
      version: 1,
      budgets: [],
      expenses: [],
    };
  }
}

export function writeTravelBudgetStore(
  store: TravelBudgetStore,
): boolean {
  try {
    const budgets = store.budgets
      .map(normalizeBudget)
      .filter((item): item is TravelBudget => item !== null);

    const budgetIds = new Set(budgets.map((item) => item.id));

    const expenses = store.expenses
      .map(normalizeExpense)
      .filter(
        (item): item is TravelExpense =>
          item !== null && budgetIds.has(item.budgetId),
      );

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        budgets,
        expenses,
      }),
    );

    return true;
  } catch {
    return false;
  }
}

export function createTravelBudget(input: {
  itineraryId: string | null;
  name: string;
  currency: TravelCurrency;
  limit: number;
}): TravelBudget {
  const now = new Date().toISOString();

  return {
    id: createId(),
    itineraryId: input.itineraryId,
    name: input.name.trim().slice(0, 120),
    currency: input.currency,
    limit: roundMoney(input.limit),
    createdAt: now,
    updatedAt: now,
  };
}

export function createTravelExpense(input: {
  budgetId: string;
  description: string;
  category: TravelExpenseCategory;
  amount: number;
  date: string;
}): TravelExpense {
  return {
    id: createId(),
    budgetId: input.budgetId,
    description: input.description.trim().slice(0, 160),
    category: input.category,
    amount: roundMoney(input.amount),
    date: input.date,
    createdAt: new Date().toISOString(),
  };
}

export function updateTravelBudget(
  budgets: TravelBudget[],
  id: string,
  changes: Partial<
    Pick<TravelBudget, "name" | "limit">
  >,
): TravelBudget[] {
  return budgets.map((budget) => {
    if (budget.id !== id) return budget;

    return {
      ...budget,
      name: changes.name === undefined
        ? budget.name
        : changes.name.trim().slice(0, 120),
      limit: changes.limit === undefined
        ? budget.limit
        : roundMoney(changes.limit),
      updatedAt: new Date().toISOString(),
    };
  });
}

export function deleteTravelBudget(
  store: TravelBudgetStore,
  id: string,
): TravelBudgetStore {
  return {
    version: 1,
    budgets: store.budgets.filter((item) => item.id !== id),
    expenses: store.expenses.filter((item) => item.budgetId !== id),
  };
}

export function deleteTravelExpense(
  expenses: TravelExpense[],
  id: string,
): TravelExpense[] {
  return expenses.filter((item) => item.id !== id);
}

export function getTravelBudgetSnapshot(
  budget: TravelBudget,
  allExpenses: TravelExpense[],
): TravelBudgetSnapshot {
  const expenses = allExpenses
    .filter((item) => item.budgetId === budget.id)
    .sort((a, b) =>
      b.date.localeCompare(a.date) ||
      b.createdAt.localeCompare(a.createdAt),
    );

  const spent = roundMoney(
    expenses.reduce((sum, item) => sum + item.amount, 0),
  );

  const remaining = roundMoney(budget.limit - spent);

  const percentage = budget.limit > 0
    ? Math.round((spent / budget.limit) * 100)
    : 0;

  return {
    budget,
    expenses,
    spent,
    remaining,
    percentage,
    expenseCount: expenses.length,
  };
}

export function formatTravelMoney(
  amount: number,
  currency: TravelCurrency,
): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function travelExpenseCategoryLabel(
  category: TravelExpenseCategory,
): string {
  const labels: Record<TravelExpenseCategory, string> = {
    transport: "Transport",
    accommodation: "Accommodation",
    food: "Food and drinks",
    activities: "Activities",
    shopping: "Shopping",
    other: "Other",
  };

  return labels[category];
}

export function exportTravelBudgetJson(
  store: TravelBudgetStore,
): string {
  return JSON.stringify(
    {
      application: "E Marks the Spot",
      exportType: "travel-budget-and-expenses",
      version: 1,
      exportedAt: new Date().toISOString(),
      budgets: store.budgets,
      expenses: store.expenses,
    },
    null,
    2,
  );
}

function csvCell(value: string | number): string {
  const text = String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function exportTravelExpensesCsv(
  store: TravelBudgetStore,
): string {
  const budgetById = new Map(
    store.budgets.map((budget) => [budget.id, budget]),
  );

  const rows = [
    [
      "Date",
      "Budget",
      "Currency",
      "Description",
      "Category",
      "Amount",
    ],
    ...store.expenses.map((expense) => {
      const budget = budgetById.get(expense.budgetId);

      return [
        expense.date,
        budget?.name ?? "Unknown budget",
        budget?.currency ?? "",
        expense.description,
        travelExpenseCategoryLabel(expense.category),
        expense.amount.toFixed(2),
      ];
    }),
  ];

  return rows
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}

// File: web/src/lib/travel-budget.ts
// End of file
