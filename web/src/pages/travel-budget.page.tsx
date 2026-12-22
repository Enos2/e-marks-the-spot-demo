
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/travel-budget.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Travel Budget and Expense Tracking dashboard at /travel-budget.
 *
 * DETAILED EXPLANATION:
 *   - Creates budgets linked to saved itineraries or standalone trips.
 *   - Records expenses under the correct budget and currency.
 *   - Displays spending, remaining balances and budget utilization.
 *   - Supports budget editing and expense deletion.
 *   - Exports JSON backups and CSV expense reports.
 *
 * STORAGE:
 *   Budgets and expenses are stored in browser-local storage.
 *   No payment is initiated and no financial account is connected.
 */

import { useEffect, useMemo, useState, type FormEvent } from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
} from "../components/ui";

import TravelBudgetCard from "../components/TravelBudgetCard";

import {
  createTravelBudget,
  createTravelExpense,
  deleteTravelBudget,
  deleteTravelExpense,
  exportTravelBudgetJson,
  exportTravelExpensesCsv,
  getTravelBudgetSnapshot,
  readTravelBudgetStore,
  writeTravelBudgetStore,
  type TravelBudget,
  type TravelCurrency,
  type TravelExpenseCategory,
} from "../lib/travel-budget";

import { readTravelItineraries } from "../lib/travel-planner";

import type { PageRoute } from "../lib/page-registry";

import "../styles/travel-budget.css";

export const route: PageRoute = {
  path: "/travel-budget",
  access: "auth",
  title: "Travel Budget",
  nav: {
    label: "Travel Budget",
    order: 51,
  },
};

const CURRENCY_OPTIONS: Array<{
  value: TravelCurrency;
  label: string;
}> = [
  { value: "KES", label: "Kenyan Shilling (KES)" },
  { value: "USD", label: "US Dollar (USD)" },
  { value: "GBP", label: "British Pound (GBP)" },
  { value: "EUR", label: "Euro (EUR)" },
];

const CATEGORY_OPTIONS: Array<{
  value: TravelExpenseCategory;
  label: string;
}> = [
  { value: "transport", label: "Transport" },
  { value: "accommodation", label: "Accommodation" },
  { value: "food", label: "Food and drinks" },
  { value: "activities", label: "Activities" },
  { value: "shopping", label: "Shopping" },
  { value: "other", label: "Other" },
];

function localToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function downloadFile(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TravelBudgetPage() {
  const [store, setStore] = useState(() => readTravelBudgetStore());

  const [budgetName, setBudgetName] = useState("");
  const [budgetLimit, setBudgetLimit] = useState("");
  const [budgetCurrency, setBudgetCurrency] =
    useState<TravelCurrency>("KES");
  const [budgetItineraryId, setBudgetItineraryId] = useState("");

  const [expenseBudgetId, setExpenseBudgetId] = useState("");
  const [expenseDescription, setExpenseDescription] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] =
    useState<TravelExpenseCategory>("transport");
  const [expenseDate, setExpenseDate] = useState(localToday());

  const [notice, setNotice] = useState<{
    kind: "ok" | "error" | "warn" | "info";
    message: string;
  } | null>(null);

  const [storageAvailable, setStorageAvailable] = useState(true);

  const itineraries = useMemo(
    () => readTravelItineraries(),
    [],
  );

  useEffect(() => {
    setStorageAvailable(writeTravelBudgetStore(store));
  }, [store]);

  const snapshots = useMemo(
    () => store.budgets.map((budget) =>
      getTravelBudgetSnapshot(budget, store.expenses),
    ),
    [store],
  );

  const totalsByCurrency = useMemo(() => {
    const totals = new Map<
      TravelCurrency,
      { budget: number; spent: number; remaining: number }
    >();

    for (const snapshot of snapshots) {
      const current = totals.get(snapshot.budget.currency) ?? {
        budget: 0,
        spent: 0,
        remaining: 0,
      };

      current.budget += snapshot.budget.limit;
      current.spent += snapshot.spent;
      current.remaining += snapshot.remaining;

      totals.set(snapshot.budget.currency, current);
    }

    return Array.from(totals.entries()).map(([currency, values]) => ({
      currency,
      budget: values.budget,
      spent: values.spent,
      remaining: values.remaining,
    }));
  }, [snapshots]);

  const totalExpenses = store.expenses.length;

  function handleCreateBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanName = budgetName.trim();
    const limit = Number(budgetLimit);

    if (!cleanName) {
      setNotice({
        kind: "error",
        message: "Enter a name for this travel budget.",
      });
      return;
    }

    if (!Number.isFinite(limit) || limit <= 0) {
      setNotice({
        kind: "error",
        message: "Enter a budget amount greater than zero.",
      });
      return;
    }

    if (limit > 1_000_000_000_000) {
      setNotice({
        kind: "error",
        message: "The budget amount is too large.",
      });
      return;
    }

    const itinerary = itineraries.find(
      (item) => item.id === budgetItineraryId,
    );

    const budget = createTravelBudget({
      itineraryId: itinerary?.id ?? null,
      name: cleanName,
      currency: budgetCurrency,
      limit,
    });

    setStore((current) => ({
      ...current,
      budgets: [budget, ...current.budgets],
    }));

    setBudgetName("");
    setBudgetLimit("");
    setBudgetItineraryId("");

    setNotice({
      kind: "ok",
      message: "Travel budget created.",
    });
  }

  function handleCreateExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const budget = store.budgets.find(
      (item) => item.id === expenseBudgetId,
    );

    const amount = Number(expenseAmount);
    const description = expenseDescription.trim();

    if (!budget) {
      setNotice({
        kind: "error",
        message: "Select a valid travel budget.",
      });
      return;
    }

    if (!description) {
      setNotice({
        kind: "error",
        message: "Enter an expense description.",
      });
      return;
    }

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 1_000_000_000_000
    ) {
      setNotice({
        kind: "error",
        message: "Enter a valid expense amount greater than zero.",
      });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      setNotice({
        kind: "error",
        message: "Select a valid expense date.",
      });
      return;
    }

    const expense = createTravelExpense({
      budgetId: budget.id,
      description,
      category: expenseCategory,
      amount,
      date: expenseDate,
    });

    setStore((current) => ({
      ...current,
      expenses: [expense, ...current.expenses],
    }));

    setExpenseDescription("");
    setExpenseAmount("");
    setExpenseCategory("transport");
    setExpenseDate(localToday());

    setNotice({
      kind: "ok",
      message: `Expense recorded in ${budget.currency}.`,
    });
  }

  function handleDeleteBudget(id: string) {
    setStore((current) => deleteTravelBudget(current, id));

    if (expenseBudgetId === id) {
      setExpenseBudgetId("");
    }

    setNotice({
      kind: "ok",
      message: "Budget and its expenses deleted.",
    });
  }

  function handleDeleteExpense(id: string) {
    setStore((current) => ({
      ...current,
      expenses: deleteTravelExpense(current.expenses, id),
    }));

    setNotice({
      kind: "ok",
      message: "Expense deleted.",
    });
  }

  function handleUpdateBudget(
    id: string,
    changes: { name: string; limit: number },
  ) {
    setStore((current) => ({
      ...current,
      budgets: current.budgets.map((budget) =>
        budget.id === id
          ? {
              ...budget,
              name: changes.name.trim().slice(0, 120),
              limit: Math.round(
                (changes.limit + Number.EPSILON) * 100,
              ) / 100,
              updatedAt: new Date().toISOString(),
            }
          : budget,
      ),
    }));

    setNotice({
      kind: "ok",
      message: "Budget updated.",
    });
  }

  function handleExportJson() {
    try {
      downloadFile(
        exportTravelBudgetJson(store),
        `e-marks-travel-budget-${localToday()}.json`,
        "application/json;charset=utf-8",
      );

      setNotice({
        kind: "ok",
        message: "Travel budget backup downloaded.",
      });
    } catch {
      setNotice({
        kind: "error",
        message: "Could not export the travel budget backup.",
      });
    }
  }

  function handleExportCsv() {
    try {
      downloadFile(
        exportTravelExpensesCsv(store),
        `e-marks-travel-expenses-${localToday()}.csv`,
        "text/csv;charset=utf-8",
      );

      setNotice({
        kind: "ok",
        message: "Expense report downloaded.",
      });
    } catch {
      setNotice({
        kind: "error",
        message: "Could not export the expense report.",
      });
    }
  }

  const selectedExpenseBudget = store.budgets.find(
    (budget) => budget.id === expenseBudgetId,
  );

  return (
    <div className="stack travel-budget-page">
      <PageHeader
        title="Travel Budget & Expenses"
        subtitle="Set trip budgets, record what you spend and monitor what remains."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExportJson}
              disabled={store.budgets.length === 0}
            >
              Export backup
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExportCsv}
              disabled={store.expenses.length === 0}
            >
              Export CSV
            </button>
          </>
        }
      />

      {notice ? (
        <Notice kind={notice.kind}>
          {notice.message}
        </Notice>
      ) : null}

      {!storageAvailable ? (
        <Notice kind="warn">
          Browser storage is unavailable or full. Your latest changes
          may not survive a page refresh. Export a backup if possible.
        </Notice>
      ) : null}

      <section className="travel-budget-storage-note">
        <span aria-hidden="true">🔒</span>
        <div>
          <strong>Local budget records</strong>
          <p>
            These are personal planning records stored in this browser.
            They do not connect to your bank, process payments or sync
            across devices.
          </p>
        </div>
      </section>

      <section className="travel-budget-overview">
        <article>
          <span>Budgets created</span>
          <strong>{store.budgets.length}</strong>
        </article>
        <article>
          <span>Expenses recorded</span>
          <strong>{totalExpenses}</strong>
        </article>
      </section>

      {totalsByCurrency.length > 0 ? (
        <section className="travel-budget-currency-summary">
          <div className="travel-budget-section-heading">
            <div>
              <h2>Spending overview</h2>
              <p>
                Totals are grouped by currency. No exchange conversion
                is applied.
              </p>
            </div>
          </div>

          <div className="travel-budget-currency-grid">
            {totalsByCurrency.map((total) => (
              <article key={total.currency}>
                <span>{total.currency}</span>
                <strong>
                  {total.spent.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}
                </strong>
                <small>
                  of{" "}
                  {total.budget.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}{" "}
                  budgeted
                </small>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <div className="travel-budget-forms-grid">
        <section className="card travel-budget-form-card">
          <div className="travel-budget-section-heading">
            <div>
              <span className="travel-budget-eyebrow">
                CREATE A BUDGET
              </span>
              <h2>Set your trip budget</h2>
              <p>
                Create a spending limit for a saved itinerary or
                a standalone trip.
              </p>
            </div>
          </div>

          <form
            className="travel-budget-form"
            onSubmit={handleCreateBudget}
          >
            <div className="field">
              <label htmlFor="travel-budget-name">Budget name</label>
              <input
                id="travel-budget-name"
                value={budgetName}
                maxLength={120}
                onChange={(event) =>
                  setBudgetName(event.target.value)
                }
                placeholder="Mombasa weekend"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="travel-budget-itinerary">
                Link to itinerary
              </label>
              <select
                id="travel-budget-itinerary"
                value={budgetItineraryId}
                onChange={(event) =>
                  setBudgetItineraryId(event.target.value)
                }
              >
                <option value="">Standalone budget</option>
                {itineraries.map((itinerary) => (
                  <option key={itinerary.id} value={itinerary.id}>
                    {itinerary.title} — {itinerary.place}
                  </option>
                ))}
              </select>
            </div>

            <div className="travel-budget-form-row">
              <div className="field">
                <label htmlFor="travel-budget-limit">
                  Budget amount
                </label>
                <input
                  id="travel-budget-limit"
                  type="number"
                  min="0.01"
                  max="1000000000000"
                  step="0.01"
                  value={budgetLimit}
                  onChange={(event) =>
                    setBudgetLimit(event.target.value)
                  }
                  placeholder="25000"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="travel-budget-currency">
                  Currency
                </label>
                <select
                  id="travel-budget-currency"
                  value={budgetCurrency}
                  onChange={(event) =>
                    setBudgetCurrency(
                      event.target.value as TravelCurrency,
                    )
                  }
                >
                  {CURRENCY_OPTIONS.map((currency) => (
                    <option
                      key={currency.value}
                      value={currency.value}
                    >
                      {currency.value}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={
                !budgetName.trim() ||
                !Number.isFinite(Number(budgetLimit)) ||
                Number(budgetLimit) <= 0
              }
            >
              Create budget
            </button>
          </form>
        </section>

        <section className="card travel-budget-form-card">
          <div className="travel-budget-section-heading">
            <div>
              <span className="travel-budget-eyebrow">
                RECORD SPENDING
              </span>
              <h2>Add an expense</h2>
              <p>
                Record actual spending against one of your budgets.
              </p>
            </div>
          </div>

          <form
            className="travel-budget-form"
            onSubmit={handleCreateExpense}
          >
            <div className="field">
              <label htmlFor="travel-expense-budget">
                Select budget
              </label>
              <select
                id="travel-expense-budget"
                value={expenseBudgetId}
                onChange={(event) =>
                  setExpenseBudgetId(event.target.value)
                }
                required
              >
                <option value="">Choose a budget</option>
                {store.budgets.map((budget) => (
                  <option key={budget.id} value={budget.id}>
                    {budget.name} ({budget.currency})
                  </option>
                ))}
              </select>
            </div>

            {selectedExpenseBudget ? (
              <p className="travel-budget-selected-currency">
                This expense will be recorded in{" "}
                <strong>{selectedExpenseBudget.currency}</strong>.
              </p>
            ) : null}

            <div className="field">
              <label htmlFor="travel-expense-description">
                Description
              </label>
              <input
                id="travel-expense-description"
                value={expenseDescription}
                maxLength={160}
                onChange={(event) =>
                  setExpenseDescription(event.target.value)
                }
                placeholder="Train ticket, hotel, lunch..."
                required
              />
            </div>

            <div className="travel-budget-form-row">
              <div className="field">
                <label htmlFor="travel-expense-amount">
                  Amount
                </label>
                <input
                  id="travel-expense-amount"
                  type="number"
                  min="0.01"
                  max="1000000000000"
                  step="0.01"
                  value={expenseAmount}
                  onChange={(event) =>
                    setExpenseAmount(event.target.value)
                  }
                  placeholder="1500"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="travel-expense-category">
                  Category
                </label>
                <select
                  id="travel-expense-category"
                  value={expenseCategory}
                  onChange={(event) =>
                    setExpenseCategory(
                      event.target.value as TravelExpenseCategory,
                    )
                  }
                >
                  {CATEGORY_OPTIONS.map((category) => (
                    <option
                      key={category.value}
                      value={category.value}
                    >
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="travel-expense-date">Expense date</label>
              <input
                id="travel-expense-date"
                type="date"
                value={expenseDate}
                onChange={(event) =>
                  setExpenseDate(event.target.value)
                }
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={
                !expenseBudgetId ||
                !expenseDescription.trim() ||
                !Number.isFinite(Number(expenseAmount)) ||
                Number(expenseAmount) <= 0
              }
            >
              Record expense
            </button>
          </form>
        </section>
      </div>

      <section className="travel-budget-saved">
        <div className="travel-budget-section-heading">
          <div>
            <h2>Your travel budgets</h2>
            <p>
              Monitor each trip separately and review its expense history.
            </p>
          </div>
        </div>

        {snapshots.length === 0 ? (
          <EmptyState
            icon="💰"
            title="No travel budgets yet"
          >
            Create a budget above to start tracking your trip spending.
            You can link it to an itinerary from your Travel Planner.
          </EmptyState>
        ) : (
          <div className="travel-budget-list">
            {snapshots.map((snapshot) => {
              const linkedItinerary = snapshot.budget.itineraryId
                ? itineraries.find(
                    (item) => item.id === snapshot.budget.itineraryId,
                  )
                : null;

              return (
                <div key={snapshot.budget.id}>
                  {linkedItinerary ? (
                    <p className="travel-budget-linked-trip">
                      Linked itinerary:{" "}
                      <strong>{linkedItinerary.title}</strong>
                      {" · "}
                      {linkedItinerary.place}
                    </p>
                  ) : null}

                  <TravelBudgetCard
                    snapshot={snapshot}
                    onDeleteBudget={handleDeleteBudget}
                    onDeleteExpense={handleDeleteExpense}
                    onUpdateBudget={handleUpdateBudget}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

// File: web/src/pages/travel-budget.page.tsx
// End of file
