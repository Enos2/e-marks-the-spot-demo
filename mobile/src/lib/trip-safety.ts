
/**
 * PROJECT: E Marks the Spot
 * FILE: mobile/src/lib/trip-safety.ts
 * STATUS: UPDATED FEATURE
 *
 * PURPOSE:
 *   Provide authenticated mobile access to trip safety plans and
 *   schedule local phone reminders for upcoming trip check-ins.
 *
 * DETAILED EXPLANATION:
 *   - Uses the existing authenticated /trip-safety API.
 *   - Keeps mobile plan and check-in types aligned with the server schema.
 *   - Schedules local notifications 15 minutes before check-ins.
 *   - Cancels and replaces only notifications created by this feature.
 *   - Uses Expo's typed DATE notification trigger.
 *
 * SECURITY:
 *   - All server operations require the signed-in account.
 *   - Reminder notifications are stored locally by the operating system.
 *   - No coordinates or live location are collected or transmitted.
 */

import * as Notifications from "expo-notifications";
import { apiRequest } from "./api";

export interface MobileTripEmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  email: string;
  notes: string;
  createdAt: string;
}

export type MobileTripCheckInMethod =
  | "call"
  | "message"
  | "app"
  | "in-person";

export interface MobileTripCheckIn {
  id: string;
  title: string;
  scheduledAt: string;
  method: MobileTripCheckInMethod;
  contactId: string | null;
  completed: boolean;
  notes: string;
  createdAt: string;
}

export interface MobileTripSafetyPlan {
  id: string;
  itineraryId: string;
  emergencyMeetingPoint: string;
  accommodationAddress: string;
  localEmergencyNumbers: string;
  medicalNotes: string;
  safetyNotes: string;
  contacts: MobileTripEmergencyContact[];
  checkIns: MobileTripCheckIn[];
  createdAt: string;
  updatedAt: string;
}

interface TripSafetyListResponse {
  plans: MobileTripSafetyPlan[];
}

interface TripSafetyPlanResponse {
  plan: MobileTripSafetyPlan;
}

const REMINDER_FLAG = "emtsTripSafetyReminder";
const REMINDER_MINUTES = 15;
const MAX_SCHEDULED_REMINDERS = 50;

export const tripSafetyMobileApi = {
  list(): Promise<TripSafetyListResponse> {
    return apiRequest<TripSafetyListResponse>(
      "/trip-safety",
      { auth: true },
    );
  },

  update(
    plan: MobileTripSafetyPlan,
  ): Promise<TripSafetyPlanResponse> {
    return apiRequest<TripSafetyPlanResponse>(
      `/trip-safety/${encodeURIComponent(plan.id)}`,
      {
        method: "PUT",
        body: { plan },
        auth: true,
      },
    );
  },
};

export interface TripReminderResult {
  permission: "granted" | "denied" | "undetermined" | "unsupported";
  scheduled: number;
}

/**
 * Remove only reminders owned by the trip-safety feature.
 * Other app notifications are left untouched.
 */
export async function clearTripSafetyReminders(): Promise<void> {
  try {
    const scheduled =
      await Notifications.getAllScheduledNotificationsAsync();

    const owned = scheduled.filter(
      (item) => item.content.data?.[REMINDER_FLAG] === true,
    );

    await Promise.all(
      owned.map((item) =>
        Notifications.cancelScheduledNotificationAsync(
          item.identifier,
        ),
      ),
    );
  } catch {
    // A reminder cleanup failure must not crash the screen.
  }
}

/**
 * Schedule local reminders for incomplete future check-ins.
 *
 * Permission is requested only when requestPermission is true.
 * Existing trip-safety reminders are replaced after permission is granted.
 */
export async function scheduleTripSafetyReminders(
  plans: MobileTripSafetyPlan[],
  requestPermission = true,
): Promise<TripReminderResult> {
  try {
    const current = await Notifications.getPermissionsAsync();
    let status = current.status;

    if (status !== "granted" && requestPermission) {
      status = (
        await Notifications.requestPermissionsAsync()
      ).status;
    }

    if (status !== "granted") {
      return {
        permission: status === "denied"
          ? "denied"
          : "undetermined",
        scheduled: 0,
      };
    }

    await Notifications.setNotificationChannelAsync(
      "trip-check-ins",
      {
        name: "Trip check-in reminders",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 150, 250],
      },
    );

    await clearTripSafetyReminders();

    const now = Date.now();

    const candidates = plans.flatMap((plan) =>
      plan.checkIns.map((checkIn) => ({
        plan,
        checkIn,
      })),
    )
      .filter(({ checkIn }) => {
        if (checkIn.completed) return false;

        const scheduled = Date.parse(checkIn.scheduledAt);

        if (!Number.isFinite(scheduled)) return false;

        const reminderAt =
          scheduled - REMINDER_MINUTES * 60_000;

        return reminderAt > now;
      })
      .sort((a, b) =>
        Date.parse(a.checkIn.scheduledAt) -
        Date.parse(b.checkIn.scheduledAt),
      )
      .slice(0, MAX_SCHEDULED_REMINDERS);

    let scheduledCount = 0;

    for (const item of candidates) {
      const reminderAt =
        Date.parse(item.checkIn.scheduledAt) -
        REMINDER_MINUTES * 60_000;

      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "Trip check-in reminder",
            body: `${item.checkIn.title} is due in 15 minutes.`,
            sound: true,
            data: {
              [REMINDER_FLAG]: true,
              planId: item.plan.id,
              checkInId: item.checkIn.id,
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(reminderAt),
          },
        });

        scheduledCount += 1;
      } catch {
        // Continue scheduling the remaining valid check-ins.
      }
    }

    return {
      permission: "granted",
      scheduled: scheduledCount,
    };
  } catch {
    return {
      permission: "unsupported",
      scheduled: 0,
    };
  }
}

// File: mobile/src/lib/trip-safety.ts
// End of file
