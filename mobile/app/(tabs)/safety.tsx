
/**
 * PROJECT: E Marks the Spot
 * FILE: mobile/app/(tabs)/safety.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Mobile workspace for viewing trip safety plans, managing check-ins
 *   and scheduling local phone reminders.
 *
 * DETAILED EXPLANATION:
 *   - Loads private trip safety plans from the authenticated API.
 *   - Displays upcoming, overdue and completed check-ins.
 *   - Allows check-ins to be completed or reopened.
 *   - Saves changes to the server immediately.
 *   - Allows the user to schedule local phone reminders.
 *
 * SECURITY:
 *   - Requires an authenticated session.
 *   - Only displays plans returned for the signed-in account.
 *   - Does not automatically contact emergency contacts.
 *   - Does not share location or emergency information.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import {
  AppText,
  Badge,
  Button,
  Card,
  ErrorBanner,
  Screen,
} from "../../src/components/ui";

import {
  describeError,
} from "../../src/lib/api";

import {
  scheduleTripSafetyReminders,
  tripSafetyMobileApi,
  type MobileTripCheckIn,
  type MobileTripSafetyPlan,
} from "../../src/lib/trip-safety";

import {
  spacing,
  useTheme,
} from "../../src/lib/theme";

type CheckInStatus = "overdue" | "upcoming" | "completed";

interface CheckInEntry {
  plan: MobileTripSafetyPlan;
  checkIn: MobileTripCheckIn;
  status: CheckInStatus;
}

function getStatus(
  checkIn: MobileTripCheckIn,
  now: number,
): CheckInStatus {
  if (checkIn.completed) return "completed";

  const scheduled = Date.parse(checkIn.scheduledAt);

  if (!Number.isFinite(scheduled)) return "upcoming";

  return scheduled < now ? "overdue" : "upcoming";
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatCountdown(value: string, now: number): string {
  const scheduled = Date.parse(value);

  if (!Number.isFinite(scheduled)) {
    return "Date unavailable";
  }

  const difference = scheduled - now;
  const minutes = Math.floor(Math.abs(difference) / 60_000);

  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainingMinutes = minutes % 60;

  const parts = [
    days > 0 ? `${days}d` : "",
    hours > 0 ? `${hours}h` : "",
    `${remainingMinutes}m`,
  ].filter(Boolean);

  if (difference < 0) {
    return `${parts.join(" ")} overdue`;
  }

  if (difference < 60_000) {
    return "Due now";
  }

  return `In ${parts.join(" ")}`;
}

function getTripLabel(plan: MobileTripSafetyPlan): string {
  return `Trip ${plan.itineraryId.slice(0, 8)}`;
}

export default function SafetyScreen() {
  const c = useTheme();

  const [plans, setPlans] = useState<MobileTripSafetyPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const loadPlans = useCallback(async (refresh = false) => {
    if (refresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError(null);

    try {
      const result = await tripSafetyMobileApi.list();
      setPlans(result.plans);
      setNow(Date.now());
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 30_000);

    return () => clearInterval(interval);
  }, [loadPlans]);

  const entries = useMemo<CheckInEntry[]>(
    () => plans.flatMap((plan) =>
      plan.checkIns.map((checkIn) => ({
        plan,
        checkIn,
        status: getStatus(checkIn, now),
      })),
    ),
    [plans, now],
  );

  const overdue = entries.filter(
    (item) => item.status === "overdue",
  );

  const upcoming = entries.filter(
    (item) => item.status === "upcoming",
  );

  const completed = entries.filter(
    (item) => item.status === "completed",
  );

  async function toggleCheckIn(
    plan: MobileTripSafetyPlan,
    checkIn: MobileTripCheckIn,
  ) {
    const key = `${plan.id}:${checkIn.id}`;

    if (busyId) return;

    setBusyId(key);
    setError(null);
    setNotice("");

    const nextPlan: MobileTripSafetyPlan = {
      ...plan,
      checkIns: plan.checkIns.map((item) =>
        item.id === checkIn.id
          ? { ...item, completed: !item.completed }
          : item,
      ),
      updatedAt: new Date().toISOString(),
    };

    try {
      const result = await tripSafetyMobileApi.update(nextPlan);

      const nextPlans = plans.map((item) =>
        item.id === result.plan.id
          ? result.plan
          : item,
      );

      setPlans(nextPlans);

      if (remindersEnabled) {
        const reminderResult =
          await scheduleTripSafetyReminders(
            nextPlans,
            false,
          );

        if (reminderResult.permission !== "granted") {
          setRemindersEnabled(false);
        }
      }

      setNotice(
        checkIn.completed
          ? "Check-in reopened and saved."
          : "Check-in completed and saved.",
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function enableReminders() {
    setNotice("");
    setError(null);

    const result = await scheduleTripSafetyReminders(
      plans,
      true,
    );

    if (result.permission === "denied") {
      setRemindersEnabled(false);
      setError(
        "Notification permission is blocked. Enable notifications for E Marks the Spot in your phone settings.",
      );
      return;
    }

    if (result.permission !== "granted") {
      setRemindersEnabled(false);
      setError(
        "Could not enable phone reminders on this device.",
      );
      return;
    }

    setRemindersEnabled(true);

    setNotice(
      result.scheduled > 0
        ? `${result.scheduled} trip reminder(s) scheduled on this phone.`
        : "No future incomplete check-ins need reminders.",
    );
  }

  function renderEntry(item: CheckInEntry) {
    const key = `${item.plan.id}:${item.checkIn.id}`;
    const isBusy = busyId === key;

    const statusLabel = item.status === "overdue"
      ? "Overdue"
      : item.status === "completed"
        ? "Completed"
        : "Upcoming";

    const statusColor = item.status === "overdue"
      ? c.dangerText
      : item.status === "completed"
        ? c.okText
        : c.brand;

    return (
      <Card key={key}>
        <View style={styles.entryHeader}>
          <View style={styles.entryTitle}>
            <AppText variant="heading">
              {item.checkIn.title}
            </AppText>
            <AppText variant="hint">
              {getTripLabel(item.plan)}
            </AppText>
          </View>

          <View
            style={[
              styles.statusPill,
              { backgroundColor: item.status === "overdue"
                ? c.dangerBg
                : item.status === "completed"
                  ? c.okBg
                  : c.background },
            ]}
          >
            <AppText
              style={{
                color: statusColor,
                fontSize: 12,
                fontWeight: "800",
              }}
            >
              {statusLabel}
            </AppText>
          </View>
        </View>

        <AppText variant="body">
          {formatDate(item.checkIn.scheduledAt)}
        </AppText>

        {item.status !== "completed" ? (
          <AppText
            style={{
              color: statusColor,
              fontWeight: "700",
            }}
          >
            {formatCountdown(item.checkIn.scheduledAt, now)}
          </AppText>
        ) : null}

        <AppText variant="muted">
          Method: {item.checkIn.method.replace("-", " ")}
        </AppText>

        {item.checkIn.notes ? (
          <AppText variant="muted">
            {item.checkIn.notes}
          </AppText>
        ) : null}

        <Button
          title={item.checkIn.completed
            ? "Reopen check-in"
            : "Mark as completed"}
          variant={item.checkIn.completed
            ? "secondary"
            : "primary"}
          onPress={() =>
            void toggleCheckIn(item.plan, item.checkIn)
          }
          loading={isBusy}
          disabled={Boolean(busyId) && !isBusy}
        />
      </Card>
    );
  }

  return (
    <Screen>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="title">Trip Safety</AppText>
        <AppText variant="muted">
          Keep track of your scheduled check-ins while travelling.
        </AppText>
      </View>

      <ErrorBanner message={error} />

      {notice ? (
        <View
          accessibilityRole="summary"
          style={[
            styles.notice,
            { backgroundColor: c.okBg },
          ]}
        >
          <AppText style={{ color: c.okText }}>
            {notice}
          </AppText>
        </View>
      ) : null}

      <Card>
        <AppText variant="heading">
          Phone reminders
        </AppText>

        <AppText variant="muted">
          Schedule a local notification 15 minutes before each
          upcoming check-in. Reminders are stored on this phone.
        </AppText>

        {remindersEnabled ? (
          <Badge label="Reminders scheduled" />
        ) : null}

        <Button
          title={remindersEnabled
            ? "Reschedule reminders"
            : "Enable check-in reminders"}
          onPress={() => void enableReminders()}
        />
      </Card>

      <View style={styles.stats}>
        <Card style={styles.statCard}>
          <AppText variant="hint">Overdue</AppText>
          <AppText
            variant="title"
            style={{ color: c.dangerText }}
          >
            {overdue.length}
          </AppText>
        </Card>

        <Card style={styles.statCard}>
          <AppText variant="hint">Upcoming</AppText>
          <AppText
            variant="title"
            style={{ color: c.brand }}
          >
            {upcoming.length}
          </AppText>
        </Card>

        <Card style={styles.statCard}>
          <AppText variant="hint">Completed</AppText>
          <AppText
            variant="title"
            style={{ color: c.okText }}
          >
            {completed.length}
          </AppText>
        </Card>
      </View>

      <View style={styles.sectionHeading}>
        <AppText variant="heading">
          Your check-ins
        </AppText>

        <Pressable
          accessibilityRole="button"
          onPress={() => void loadPlans(true)}
          disabled={refreshing}
        >
          <AppText
            style={{
              color: c.brand,
              fontWeight: "700",
            }}
          >
            Refresh
          </AppText>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator
            size="large"
            color={c.brand}
          />
          <AppText variant="muted">
            Loading your trip safety plans...
          </AppText>
        </View>
      ) : plans.length === 0 ? (
        <Card>
          <AppText variant="heading">
            No safety plans yet
          </AppText>
          <AppText variant="muted">
            Create a trip safety plan on the E Marks the Spot
            website. It will appear here when saved to your account.
          </AppText>
        </Card>
      ) : entries.length === 0 ? (
        <Card>
          <AppText variant="heading">
            No check-ins scheduled
          </AppText>
          <AppText variant="muted">
            Your trip safety plans are available, but none
            currently contain scheduled check-ins.
          </AppText>
        </Card>
      ) : (
        <ScrollView
          scrollEnabled={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadPlans(true)}
              tintColor={c.brand}
            />
          }
          contentContainerStyle={{ gap: spacing.md }}
        >
          {overdue.length > 0 ? (
            <>
              <AppText variant="heading">
                Overdue check-ins
              </AppText>
              {overdue
                .sort((a, b) =>
                  Date.parse(a.checkIn.scheduledAt) -
                  Date.parse(b.checkIn.scheduledAt),
                )
                .map(renderEntry)}
            </>
          ) : null}

          {upcoming.length > 0 ? (
            <>
              <AppText variant="heading">
                Upcoming check-ins
              </AppText>
              {upcoming
                .sort((a, b) =>
                  Date.parse(a.checkIn.scheduledAt) -
                  Date.parse(b.checkIn.scheduledAt),
                )
                .map(renderEntry)}
            </>
          ) : null}

          {completed.length > 0 ? (
            <>
              <AppText variant="heading">
                Completed check-ins
              </AppText>
              {completed
                .sort((a, b) =>
                  Date.parse(b.checkIn.scheduledAt) -
                  Date.parse(a.checkIn.scheduledAt),
                )
                .map(renderEntry)}
            </>
          ) : null}
        </ScrollView>
      )}

      <AppText variant="hint">
        Check-in completion is saved to your account. Phone
        reminders require notification permission and are
        scheduled on this device only.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  entryHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  entryTitle: {
    flex: 1,
    gap: spacing.xs,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  notice: {
    borderRadius: 12,
    padding: spacing.md,
  },
  stats: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    padding: spacing.md,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  loading: {
    alignItems: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
});

// File: mobile/app/(tabs)/safety.tsx
// End of file
