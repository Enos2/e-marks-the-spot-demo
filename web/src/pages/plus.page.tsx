
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/plus.page.tsx
 * STATUS: UPDATED FILE - adds live plan usage, capacity indicators and payment refresh.
 *
 * PURPOSE:
 *   The Plus page (/plus): membership status, plan usage, M-Pesa checkout,
 *   payment receipts and Plus-only extended creator insights.
 *
 * DETAILED EXPLANATION:
 *   - STATUS: whether Plus is active and when it expires.
 *   - USAGE: shows actual collection usage against current Free or Plus limits.
 *   - CAPACITY: displays collections used, remaining collections,
 *     largest collection size and total mark associations.
 *   - BUYING: choose a plan, enter a Safaricom number and initiate
 *     an M-Pesa prompt. The page tracks the payment automatically.
 *   - REFRESH: successful payments refresh membership status and usage.
 *   - RECEIPTS: shows recent payment records and M-Pesa receipt numbers.
 *   - INSIGHTS: Plus members can view 60 or 90 days of creator metrics
 *     and download the data as CSV.
 *
 * SECURITY:
 *   Usage is returned by the authenticated server endpoint.
 *   The browser never calculates or decides the member's entitlements.
 *
 * CONNECTS TO:
 *   lib/payments-api.ts, lib/insights-api.ts, lib/format.ts,
 *   components/ui.tsx, styles/admin.css and styles/pages.css.
 */

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link } from "react-router-dom";
import {
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";
import { describeError } from "../lib/api";
import {
  formatDate,
  formatDateTime,
} from "../lib/format";
import { useAsync } from "../lib/hooks";
import type {
  InsightDay,
  InsightMetric,
} from "../lib/insights-api";
import type { PageRoute } from "../lib/page-registry";
import {
  paymentsApi,
  type PaymentView,
  type PlanCode,
} from "../lib/payments-api";
import "../styles/admin.css";
import "../styles/pages.css";

export const route: PageRoute = {
  path: "/plus",
  access: "auth",
  title: "Plus",
  nav: {
    label: "Plus",
    order: 70,
  },
};

const STATUS_TEXT: Record<string, string> = {
  pending: "Waiting for your M-Pesa PIN",
  succeeded: "Paid",
  failed: "Not paid",
  cancelled: "Cancelled",
  expired: "Timed out",
};

function statusBadge(status: string) {
  if (status === "succeeded") {
    return <span className="badge">Paid</span>;
  }

  if (status === "pending") {
    return (
      <span className="badge badge-warn">
        Waiting
      </span>
    );
  }

  return (
    <span className="badge badge-neutral">
      {STATUS_TEXT[status] ?? status}
    </span>
  );
}

const METRICS: Array<{
  key: InsightMetric;
  label: string;
}> = [
  { key: "views", label: "Shown in feeds" },
  { key: "opens", label: "Opened from feeds" },
  { key: "likes", label: "Likes" },
  { key: "comments", label: "Comments" },
  { key: "reshares", label: "Reshares" },
  { key: "saves", label: "Saves" },
  { key: "newFollowers", label: "New followers" },
];

function toCsv(series: InsightDay[]): string {
  const header =
    "day,shown_in_feeds,opened_from_feeds,likes,comments,reshares,saves,new_followers";

  return [
    header,
    ...series.map((day) =>
      [
        day.day,
        day.views,
        day.opens,
        day.likes,
        day.comments,
        day.reshares,
        day.saves,
        day.newFollowers,
      ].join(","),
    ),
  ].join("\n");
}

function usagePercent(
  used: number,
  limit: number,
): number {
  if (limit <= 0) return 0;

  return Math.min(
    100,
    Math.max(
      0,
      Math.round((used / limit) * 100),
    ),
  );
}

function UsageProgress({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number;
}) {
  const percentage = usagePercent(used, limit);
  const overLimit = used > limit;

  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="spread">
        <strong>{label}</strong>
        <span className="muted small">
          {used.toLocaleString()} / {limit.toLocaleString()}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-valuetext={`${used} of ${limit} used`}
        style={{
          height: 10,
          overflow: "hidden",
          borderRadius: 999,
          background: "var(--border)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${percentage}%`,
            borderRadius: 999,
            background: overLimit
              ? "var(--danger, #dc2626)"
              : "var(--brand)",
            transition: "width 180ms ease",
          }}
        />
      </div>

      {overLimit ? (
        <span className="muted small">
          This collection is above your current plan limit.
          Existing marks remain available, but additional
          marks are blocked until capacity is available.
        </span>
      ) : null}
    </div>
  );
}

function PlusUsagePanel({
  refreshKey,
}: {
  refreshKey: number;
}) {
  const usage = useAsync(
    () => paymentsApi.entitlements(),
    [refreshKey],
  );

  const data = usage.data;

  if (usage.loading && !data) {
    return (
      <div className="card settings-card">
        <h2>Your plan usage</h2>
        <Spinner label="Loading your usage..." />
      </div>
    );
  }

  if (usage.error && !data) {
    return (
      <div className="card settings-card">
        <h2>Your plan usage</h2>
        <Notice kind="error">
          {usage.error}
        </Notice>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => usage.reload()}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { entitlements, usage: counts } = data;

  const collectionPercentage = usagePercent(
    counts.collectionsUsed,
    entitlements.collectionsMax,
  );

  const markPercentage = usagePercent(
    counts.largestCollectionMarkCount,
    entitlements.collectionMarksMax,
  );

  const approachingLimit =
    collectionPercentage >= 80 ||
    markPercentage >= 80;

  return (
    <div className="card settings-card">
      <div className="spread">
        <div>
          <h2>Your plan usage</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Live limits and usage from your account.
          </p>
        </div>

        <span className="badge">
          {entitlements.plus ? "Plus plan" : "Free plan"}
        </span>
      </div>

      <div className="kpi-grid">
        <div className="card kpi">
          <span className="muted small">
            Collections created
          </span>
          <strong>
            {counts.collectionsUsed.toLocaleString()}
          </strong>
        </div>

        <div className="card kpi">
          <span className="muted small">
            Collections remaining
          </span>
          <strong>
            {counts.collectionsRemaining.toLocaleString()}
          </strong>
        </div>

        <div className="card kpi">
          <span className="muted small">
            Total mark associations
          </span>
          <strong>
            {counts.markAssociations.toLocaleString()}
          </strong>
        </div>

        <div className="card kpi">
          <span className="muted small">
            Marks available in largest collection
          </span>
          <strong>
            {counts.marksRemainingInLargestCollection.toLocaleString()}
          </strong>
        </div>
      </div>

      <UsageProgress
        label="Collections"
        used={counts.collectionsUsed}
        limit={entitlements.collectionsMax}
      />

      <UsageProgress
        label="Largest collection"
        used={counts.largestCollectionMarkCount}
        limit={entitlements.collectionMarksMax}
      />

      {approachingLimit && !entitlements.plus ? (
        <Notice kind="warn">
          You are approaching a Free plan capacity limit.
          Plus increases your collection allowance to 200
          collections and 2,000 marks per collection.
          You can upgrade in the section below.
        </Notice>
      ) : null}

      <p className="muted small" style={{ margin: 0 }}>
        Your plan allows{" "}
        {entitlements.collectionsMax.toLocaleString()}
        {" "}collections and{" "}
        {entitlements.collectionMarksMax.toLocaleString()}
        {" "}marks in each collection. Removing a mark from
        a collection frees that collection's capacity.
      </p>

      <div className="row">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => usage.reload()}
          disabled={usage.loading}
        >
          {usage.loading ? "Refreshing..." : "Refresh usage"}
        </button>
      </div>
    </div>
  );
}

function ExtendedInsights() {
  const [days, setDays] = useState<60 | 90>(90);
  const [metric, setMetric] =
    useState<InsightMetric>("likes");

  const insights = useAsync(
    () => paymentsApi.plusInsights(days),
    [days],
  );

  const data = insights.data;

  const max = data
    ? Math.max(
        1,
        ...data.series.map((day) => day[metric]),
      )
    : 1;

  function download() {
    if (!data) return;

    const blob = new Blob(
      [toCsv(data.series)],
      {
        type: "text/csv;charset=utf-8",
      },
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download =
      `emarksthespot-insights-${days}-days.csv`;

    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="card settings-card">
      <div className="spread">
        <h2>Extended insights</h2>

        <div className="row">
          <div className="field">
            <label htmlFor="plus-days">
              Period
            </label>

            <select
              id="plus-days"
              value={days}
              onChange={(event) =>
                setDays(
                  Number(event.target.value) as 60 | 90,
                )
              }
            >
              <option value={60}>Last 60 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={download}
            disabled={!data}
          >
            Download CSV
          </button>
        </div>
      </div>

      {insights.loading && !data ? (
        <Spinner label="Counting..." />
      ) : null}

      {insights.error ? (
        <Notice kind="error">
          {insights.error}
        </Notice>
      ) : null}

      {data ? (
        <>
          <div className="kpi-grid">
            {METRICS.map((item) => (
              <button
                type="button"
                key={item.key}
                className="card kpi"
                aria-pressed={metric === item.key}
                onClick={() => setMetric(item.key)}
                style={{
                  textAlign: "left",
                  cursor: "pointer",
                  font: "inherit",
                  color: "inherit",
                  borderColor:
                    metric === item.key
                      ? "var(--brand)"
                      : undefined,
                }}
              >
                <span className="muted small">
                  {item.label}
                </span>
                <strong>
                  {data.totals[item.key]}
                </strong>
              </button>
            ))}
          </div>

          <div>
            <div
              className="bar-chart"
              role="img"
              aria-label={`${metric} per day`}
            >
              {data.series.map((day) => (
                <div
                  className="bar-col"
                  key={day.day}
                  title={`${day.day}: ${day[metric]}`}
                >
                  <div
                    className="bar"
                    style={{
                      height: `${
                        (day[metric] / max) * 100
                      }%`,
                    }}
                  />
                </div>
              ))}
            </div>

            <div
              className="spread small muted"
              style={{ marginTop: 6 }}
            >
              <span>{data.series[0]?.day}</span>
              <span>
                {data.series[data.series.length - 1]?.day}
              </span>
            </div>
          </div>

          <p className="muted small" style={{ margin: 0 }}>
            Counts about your own marks only, never who.
            For shorter periods and per-mark tips, see{" "}
            <Link to="/insights">Insights</Link>.
          </p>
        </>
      ) : null}
    </div>
  );
}

export default function PlusPage() {
  const plans = useAsync(
    () => paymentsApi.plans(),
    [],
  );

  const me = useAsync(
    () => paymentsApi.me(),
    [],
  );

  const [usageRefreshKey, setUsageRefreshKey] =
    useState(0);

  const [selected, setSelected] =
    useState<PlanCode | null>(null);

  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] =
    useState<string | null>(null);

  const [watching, setWatching] = useState<{
    id: string;
    startedAt: number;
  } | null>(null);

  const [live, setLive] =
    useState<PaymentView | null>(null);

  const [timedOut, setTimedOut] = useState(false);

  const timer = useRef<number | null>(null);

  function refreshMembershipData() {
    me.reload();
    setUsageRefreshKey((current) => current + 1);
  }

  useEffect(() => {
    if (!watching) return;

    let cancelled = false;

    async function poll() {
      if (!watching || cancelled) return;

      try {
        const result = await paymentsApi.get(
          watching.id,
        );

        if (cancelled) return;

        setLive(result.payment);

        if (result.payment.status !== "pending") {
          setWatching(null);
          refreshMembershipData();
          return;
        }
      } catch {
        // Continue polling until the payment check times out.
      }

      if (
        Date.now() - watching.startedAt > 120_000
      ) {
        setWatching(null);
        setTimedOut(true);
        return;
      }

      timer.current = window.setTimeout(
        () => void poll(),
        3000,
      );
    }

    timer.current = window.setTimeout(
      () => void poll(),
      2000,
    );

    return () => {
      cancelled = true;

      if (timer.current) {
        window.clearTimeout(timer.current);
      }
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watching?.id]);

  async function pay(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!selected) return;

    setBusy(true);
    setError(null);
    setTimedOut(false);
    setLive(null);

    try {
      const started = await paymentsApi.checkout(
        selected,
        phone.trim(),
      );

      setWatching({
        id: started.id,
        startedAt: Date.now(),
      });

      setPhone("");
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function simulate(
    outcome: "success" | "cancel",
  ) {
    if (!watching) return;

    try {
      const result = await paymentsApi.simulate(
        watching.id,
        outcome,
      );

      if (result.payment) {
        setLive(result.payment);
        setWatching(null);
        refreshMembershipData();
      }
    } catch (err) {
      setError(describeError(err));
    }
  }

  const info = plans.data;
  const status = me.data?.plus;

  return (
    <>
      <PageHeader
        title="E Marks the Spot Plus"
        subtitle="Support the app and get extra insights. A one-off payment: nothing renews by itself."
      />

      {plans.loading && !info ? (
        <Spinner label="Loading..." />
      ) : null}

      {plans.error ? (
        <Notice kind="error">
          {plans.error}
        </Notice>
      ) : null}

      {status ? (
        <div className="card settings-card">
          <h2>Your Plus</h2>

          {status.active ? (
            <Notice kind="ok">
              Plus is active until{" "}
              <strong>
                {status.until
                  ? formatDate(status.until)
                  : ""}
              </strong>
              {status.grantedByAdmin
                ? " (including a gift from the team)"
                : ""}
              . You can extend it any time: the new time
              is added to what you have left.
            </Notice>
          ) : (
            <p
              className="muted"
              style={{ margin: 0 }}
            >
              You do not have Plus right now.
            </p>
          )}
        </div>
      ) : null}

      <PlusUsagePanel
        refreshKey={usageRefreshKey}
      />

      {info ? (
        <div className="card settings-card">
          <h2>What Plus gives you</h2>

          <ul
            style={{
              margin: 0,
              paddingLeft: 20,
              display: "grid",
              gap: 6,
            }}
          >
            {info.perks.map((perk) => (
              <li key={perk}>{perk}</li>
            ))}
          </ul>

          <p
            className="muted small"
            style={{ margin: 0 }}
          >
            Safety and privacy are never for sale: the
            help button, hidden locations, blocking,
            reporting and downloading your data are free
            for everyone, always.
          </p>
        </div>
      ) : null}

      {info && !info.enabled ? (
        <EmptyState
          icon="🚧"
          title="Plus is not available yet"
        >
          Payments are being set up. Please check again soon.
        </EmptyState>
      ) : null}

      {info && info.enabled ? (
        <div
          id="get-plus"
          className="card settings-card"
        >
          <h2>Get Plus</h2>

          {error ? (
            <Notice kind="error">
              {error}
            </Notice>
          ) : null}

          <div className="cards-grid">
            {info.plans.map((plan) => (
              <button
                type="button"
                key={plan.code}
                className="card"
                aria-pressed={
                  selected === plan.code
                }
                onClick={() =>
                  setSelected(plan.code)
                }
                disabled={watching !== null}
                style={{
                  textAlign: "left",
                  cursor: "pointer",
                  font: "inherit",
                  color: "inherit",
                  borderColor:
                    selected === plan.code
                      ? "var(--brand)"
                      : undefined,
                }}
              >
                <strong>{plan.title}</strong>

                <div
                  style={{
                    fontSize: "1.6rem",
                    fontWeight: 800,
                  }}
                >
                  KES {plan.priceKes}
                </div>

                <span className="muted small">
                  {plan.months === 12
                    ? "One payment for a whole year"
                    : "One payment for a month"}
                </span>
              </button>
            ))}
          </div>

          {selected && !watching ? (
            <form
              className="stack"
              onSubmit={pay}
            >
              <div className="field">
                <label htmlFor="plus-phone">
                  Your Safaricom number (the M-Pesa prompt goes here)
                </label>

                <input
                  id="plus-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0712 345 678"
                  value={phone}
                  onChange={(event) =>
                    setPhone(event.target.value)
                  }
                  required
                />

                <span className="hint">
                  We use the number once to send the prompt
                  and do not keep it. We keep only the last
                  4 digits for your receipt.
                </span>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={
                  busy || phone.trim().length < 9
                }
                style={{
                  justifySelf: "start",
                }}
              >
                {busy
                  ? "Sending the prompt..."
                  : `Pay KES ${
                      info.plans.find(
                        (plan) =>
                          plan.code === selected,
                      )?.priceKes
                    } with M-Pesa`}
              </button>
            </form>
          ) : null}

          {watching ? (
            <div className="stack">
              <Notice kind="info">
                <strong>Check your phone.</strong>{" "}
                An M-Pesa prompt is waiting: enter your
                PIN to finish. This page updates by itself.
              </Notice>

              <Spinner label="Waiting for M-Pesa..." />

              {info.mode === "simulated" ? (
                <div
                  className="card stack"
                  style={{
                    borderColor: "var(--warn-text)",
                  }}
                >
                  <strong>
                    Simulated mode (development only)
                  </strong>

                  <span className="muted small">
                    No real money moves. Play the customer:
                  </span>

                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        void simulate("success")
                      }
                    >
                      Approve payment
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() =>
                        void simulate("cancel")
                      }
                    >
                      Cancel payment
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {live && live.status === "succeeded" ? (
            <Notice kind="ok">
              🎉 Paid. Thank you! Your Plus is active.
              {live.receipt
                ? ` M-Pesa receipt: ${live.receipt}.`
                : ""}
            </Notice>
          ) : null}

          {live &&
          (
            live.status === "cancelled" ||
            live.status === "failed" ||
            live.status === "expired"
          ) ? (
            <Notice kind="warn">
              The payment was not completed (
              {STATUS_TEXT[live.status]}). You were not
              charged. You can try again.
            </Notice>
          ) : null}

          {timedOut ? (
            <Notice kind="warn">
              We did not hear back yet. If you entered your
              PIN, your receipt will appear below within a
              few minutes. If not, you can try again.
            </Notice>
          ) : null}
        </div>
      ) : null}

      <div className="card settings-card">
        <h2>Your receipts</h2>

        {me.loading && !me.data ? (
          <Spinner label="Loading..." />
        ) : null}

        {me.data &&
        me.data.payments.length === 0 ? (
          <p
            className="muted"
            style={{ margin: 0 }}
          >
            No payments yet.
          </p>
        ) : null}

        {me.data?.payments.map((payment) => (
          <div
            className="settings-row"
            key={payment.id}
          >
            <div>
              <strong>
                KES {payment.amountKes}
              </strong>
              {" · "}
              {payment.planCode === "plus_year"
                ? "12 months"
                : "1 month"}
              {" "}
              {statusBadge(payment.status)}

              <div className="muted small">
                {formatDateTime(payment.createdAt)}
                {payment.receipt
                  ? ` · M-Pesa receipt ${payment.receipt}`
                  : ""}
              </div>
            </div>
          </div>
        ))}
      </div>

      {status?.active ? (
        <ExtendedInsights />
      ) : info ? (
        <div className="card settings-card">
          <h2>Extended insights</h2>

          <p
            className="muted"
            style={{ margin: 0 }}
          >
            See how your marks did over the last 60 or
            90 days, and download the numbers as a
            spreadsheet. Free members see the last
            30 days in Insights.
          </p>
        </div>
      ) : null}
    </>
  );
}

// File: web/src/pages/plus.page.tsx
// End of file
