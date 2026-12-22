
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/TravelBudgetCard.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Displays one travel budget and its expense history.
 *
 * DETAILED EXPLANATION:
 *   - Shows budget limit, spending and remaining balance.
 *   - Displays budget utilization and overspending state.
 *   - Lists expenses with their categories and dates.
 *   - Allows expense deletion and budget editing.
 *   - Delegates data changes to the parent page.
 */

import { useState } from "react";

import {
  formatTravelMoney,
  travelExpenseCategoryLabel,
  type TravelBudgetSnapshot,
  type TravelCurrency,
} from "../lib/travel-budget";

interface TravelBudgetCardProps {
  snapshot: TravelBudgetSnapshot;
  onDeleteBudget: (id: string) => void;
  onDeleteExpense: (id: string) => void;
  onUpdateBudget: (
    id: string,
    changes: { name: string; limit: number },
  ) => void;
}

export default function TravelBudgetCard({
  snapshot,
  onDeleteBudget,
  onDeleteExpense,
  onUpdateBudget,
}: TravelBudgetCardProps) {
  const { budget, expenses, spent, remaining, percentage } = snapshot;

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(budget.name);
  const [limit, setLimit] = useState(String(budget.limit));

  const exceeded = spent > budget.limit;
  const progressWidth = Math.min(percentage, 100);

  function saveBudget() {
    const cleanName = name.trim();
    const numericLimit = Number(limit);

    if (
      !cleanName ||
      !Number.isFinite(numericLimit) ||
      numericLimit <= 0
    ) {
      return;
    }

    onUpdateBudget(budget.id, {
      name: cleanName,
      limit: numericLimit,
    });

    setEditing(false);
  }

  function cancelEditing() {
    setName(budget.name);
    setLimit(String(budget.limit));
    setEditing(false);
  }

  function confirmDeleteBudget() {
    const confirmed = window.confirm(
      "Delete this budget and all expenses recorded under it?",
    );

    if (confirmed) onDeleteBudget(budget.id);
  }

  return (
    <article className="travel-budget-card">
      <div className="travel-budget-card-header">
        <div className="travel-budget-card-title">
          {editing ? (
            <div className="travel-budget-edit-fields">
              <div className="field">
                <label htmlFor={`budget-name-${budget.id}`}>
                  Budget name
                </label>
                <input
                  id={`budget-name-${budget.id}`}
                  value={name}
                  maxLength={120}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={`budget-limit-${budget.id}`}>
                  Budget limit ({budget.currency})
                </label>
                <input
                  id={`budget-limit-${budget.id}`}
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={limit}
                  onChange={(event) => setLimit(event.target.value)}
                />
              </div>

              <div className="travel-budget-card-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={saveBudget}
                  disabled={
                    !name.trim() ||
                    !Number.isFinite(Number(limit)) ||
                    Number(limit) <= 0
                  }
                >
                  Save
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={cancelEditing}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <h3>{budget.name}</h3>
              <span className="travel-budget-currency">
                {budget.currency}
              </span>
            </>
          )}
        </div>

        {!editing ? (
          <div className="travel-budget-card-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setEditing(true)}
            >
              Edit
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={confirmDeleteBudget}
            >
              Delete
            </button>
          </div>
        ) : null}
      </div>

      {!editing ? (
        <>
          <div className="travel-budget-figures">
            <div>
              <span>Budget</span>
              <strong>
                {formatTravelMoney(budget.limit, budget.currency)}
              </strong>
            </div>
            <div>
              <span>Spent</span>
              <strong>
                {formatTravelMoney(spent, budget.currency)}
              </strong>
            </div>
            <div>
              <span>{exceeded ? "Over budget" : "Remaining"}</span>
              <strong className={exceeded ? "travel-budget-danger" : ""}>
                {formatTravelMoney(
                  Math.abs(remaining),
                  budget.currency,
                )}
              </strong>
            </div>
          </div>

          <div className="travel-budget-progress-area">
            <div className="travel-budget-progress-label">
              <span>Budget used</span>
              <strong>{percentage}%</strong>
            </div>
            <div
              className="travel-budget-progress-track"
              role="progressbar"
              aria-label={`${budget.name} budget utilization`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(percentage, 100)}
            >
              <div
                className={`travel-budget-progress-fill ${
                  exceeded ? "is-over" : ""
                }`}
                style={{ width: `${progressWidth}%` }}
              />
            </div>
            {exceeded ? (
              <p className="travel-budget-warning">
                You have exceeded this budget by{" "}
                {formatTravelMoney(
                  spent - budget.limit,
                  budget.currency,
                )}.
              </p>
            ) : null}
          </div>

          <div className="travel-budget-expenses-heading">
            <h4>Expenses</h4>
            <span>{expenses.length} recorded</span>
          </div>

          {expenses.length === 0 ? (
            <p className="muted small">
              No expenses recorded for this budget yet.
            </p>
          ) : (
            <div className="travel-budget-expense-list">
              {expenses.map((expense) => (
                <div
                  className="travel-budget-expense-row"
                  key={expense.id}
                >
                  <div className="travel-budget-expense-main">
                    <strong>{expense.description}</strong>
                    <span>
                      {travelExpenseCategoryLabel(expense.category)}
                      {" · "}
                      {expense.date}
                    </span>
                  </div>

                  <div className="travel-budget-expense-value">
                    <strong>
                      {formatTravelMoney(
                        expense.amount,
                        budget.currency as TravelCurrency,
                      )}
                    </strong>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => {
                        if (
                          window.confirm("Delete this expense record?")
                        ) {
                          onDeleteExpense(expense.id);
                        }
                      }}
                      aria-label={`Delete expense ${expense.description}`}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </article>
  );
}

// File: web/src/components/TravelBudgetCard.tsx
// End of file
