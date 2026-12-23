
/**
 * PROJECT: E Marks the Spot
 * FILE: mobile/app/(tabs)/help.tsx
 * STATUS: NEW MOBILE FEATURE
 *
 * PURPOSE:
 *   Provide the mobile I Am Lost / I Need Help workflow.
 *
 * DETAILED EXPLANATION:
 *   - Displays verified emergency numbers and safety advice from the API.
 *   - Supports lost, directions, medical and safety help requests.
 *   - Requests foreground location only after the user initiates an alert.
 *   - Sends the alert and coordinates to the authenticated help API.
 *   - Shows which trusted contacts could not be reached automatically.
 *   - Offers direct call and SMS actions for returned phone contacts.
 *   - Displays the user's recent help requests and allows cancellation
 *     or resolution.
 *
 * SAFETY AND PRIVACY:
 *   - The app does not replace emergency services.
 *   - For serious emergencies, call 999 or 112 first.
 *   - Exact location is shared with the server only after an explicit
 *     send-alert action and location permission.
 *   - Nearby helpers receive approximate locations until accepted.
 *   - Never put exact coordinates or personal names in notifications.
 *   - No background location tracking is performed by this screen.
 */

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import * as Location from "expo-location";

import {
  AppText,
  Button,
  Card,
  ErrorBanner,
  Screen,
  TextField,
} from "../../src/components/ui";

import {
  describeError,
} from "../../src/lib/api";

import {
  helpApi,
  type CreateHelpResult,
  type EmergencyNumber,
  type HelpKind,
} from "../../src/lib/endpoints";

import {
  spacing,
  useTheme,
} from "../../src/lib/theme";

type HelpRequestItem = {
  id: string;
  kind: HelpKind;
  status: string;
  message: string | null;
  notifiedContacts: number;
  notifiedHelpers: number;
  responses: number;
  createdAt: string;
  resolvedAt: string | null;
};

const HELP_OPTIONS: Array<{
  kind: HelpKind;
  title: string;
  description: string;
  icon: string;
}> = [
  {
    kind: "lost",
    title: "I am lost",
    description: "I cannot find my way or need someone to locate me.",
    icon: "📍",
  },
  {
    kind: "directions",
    title: "I need directions",
    description: "I need guidance getting to a safe or familiar place.",
    icon: "🧭",
  },
  {
    kind: "medical",
    title: "Medical assistance",
    description: "Someone needs medical help.",
    icon: "🏥",
  },
  {
    kind: "safety",
    title: "I feel unsafe",
    description: "I need assistance because I feel threatened or unsafe.",
    icon: "🆘",
  },
];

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

function humanize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function HelpScreen() {
  const c = useTheme();

  const [selectedKind, setSelectedKind] =
    useState<HelpKind>("lost");

  const [message, setMessage] = useState("");
  const [numbers, setNumbers] = useState<EmergencyNumber[]>([]);
  const [advice, setAdvice] = useState<Record<string, string[]>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [requests, setRequests] = useState<HelpRequestItem[]>([]);
  const [lastResult, setLastResult] =
    useState<CreateHelpResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [busyRequestId, setBusyRequestId] =
    useState<string | null>(null);

  const loadHelpData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [numbersResult, mineResult] = await Promise.all([
        helpApi.numbers(),
        helpApi.mine(),
      ]);

      setNumbers(numbersResult.emergencyNumbers);
      setAdvice(numbersResult.advice);
      setRequests(mineResult.items);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHelpData();
  }, [loadHelpData]);

  const selectedAdvice = advice[selectedKind] ?? [];

  async function sendHelpRequest() {
    if (sending) return;

    if (selectedKind === "medical") {
      Alert.alert(
        "Medical emergency",
        "If someone is seriously hurt or unwell, call 999 or 112 now. Do not wait for this app. You can also send an alert to your trusted contacts and nearby helpers.",
        [
          {
            text: "Cancel",
            style: "cancel",
          },
          {
            text: "Continue to send alert",
            onPress: () => void obtainLocationAndSend(),
          },
        ],
      );

      return;
    }

    Alert.alert(
      "Send help alert?",
      "Your current location will be shared with the E Marks the Spot help service and eligible trusted contacts so they can assist you.",
      [
        {
          text: "Not now",
          style: "cancel",
        },
        {
          text: "Get my location and send",
          onPress: () => void obtainLocationAndSend(),
        },
      ],
    );
  }

  async function obtainLocationAndSend() {
    setSending(true);
    setError(null);
    setNotice("");
    setLastResult(null);

    try {
      const permission =
        await Location.requestForegroundPermissionsAsync();

      if (permission.status !== "granted") {
        setError(
          "Location permission is required to send a help alert. You can still call the emergency numbers shown below.",
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const result = await helpApi.create({
        kind: selectedKind,
        message: message.trim() || undefined,
        location: {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy ?? undefined,
        },
      });

      setLastResult(result);
      setMessage("");

      setNotice(
        "Your help alert was sent. Follow the emergency advice below and contact emergency services directly if needed.",
      );

      const mineResult = await helpApi.mine();
      setRequests(mineResult.items);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSending(false);
    }
  }

  async function callNumber(number: string) {
    const safeNumber = number.replace(/[^\d+]/g, "");

    try {
      await Linking.openURL(`tel:${safeNumber}`);
    } catch {
      setError("Could not open the phone application.");
    }
  }

  async function reachContact(
    contact: { name: string; phone: string },
  ) {
    const safePhone = contact.phone.replace(/[^\d+]/g, "");

    Alert.alert(
      `Contact ${contact.name}`,
      "Choose how to reach this person.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Call",
          onPress: () => {
            void callNumber(safePhone);
          },
        },
        {
          text: "Send SMS",
          onPress: () => {
            void Linking.openURL(`sms:${safePhone}`).catch(() => {
              setError("Could not open the messaging application.");
            });
          },
        },
      ],
    );
  }

  async function endRequest(
    request: HelpRequestItem,
    action: "cancel" | "resolve",
  ) {
    if (busyRequestId) return;

    setBusyRequestId(request.id);
    setError(null);
    setNotice("");

    try {
      if (action === "cancel") {
        await helpApi.cancel(request.id);
      } else {
        await helpApi.resolve(request.id);
      }

      setNotice(
        action === "cancel"
          ? "Help alert cancelled."
          : "Help alert marked as resolved.",
      );

      const result = await helpApi.mine();
      setRequests(result.items);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyRequestId(null);
    }
  }

  function confirmEndRequest(
    request: HelpRequestItem,
    action: "cancel" | "resolve",
  ) {
    Alert.alert(
      action === "cancel" ? "Cancel help alert?" : "Resolve help alert?",
      action === "cancel"
        ? "This will end your active help request."
        : "Only resolve this alert if you are safe and no longer need assistance.",
      [
        {
          text: "Go back",
          style: "cancel",
        },
        {
          text: action === "cancel" ? "Cancel alert" : "Resolve alert",
          style: action === "cancel" ? "destructive" : "default",
          onPress: () => void endRequest(request, action),
        },
      ],
    );
  }

  const activeRequests = requests.filter(
    (item) =>
      item.status === "open" ||
      item.status === "acknowledged",
  );

  return (
    <Screen>
      <View style={styles.heading}>
        <AppText variant="title">
          I Need Help 🆘
        </AppText>

        <AppText variant="muted">
          Send an alert when you are lost, need directions or feel unsafe.
        </AppText>
      </View>

      <ErrorBanner message={error} />

      {notice ? (
        <View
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
        <AppText
          variant="heading"
          style={{ color: c.dangerText }}
        >
          Serious emergency?
        </AppText>

        <AppText variant="body">
          Do not wait for this app. Call emergency services directly.
        </AppText>

        {numbers.map((item) => (
          <Pressable
            key={`${item.label}:${item.number}`}
            accessibilityRole="button"
            onPress={() => void callNumber(item.number)}
            style={[
              styles.emergencyNumber,
              { borderColor: c.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="body">
                {item.label}
              </AppText>
            </View>

            <AppText
              style={{
                color: c.dangerText,
                fontWeight: "900",
                fontSize: 20,
              }}
            >
              {item.number}
            </AppText>
          </Pressable>
        ))}
      </Card>

      <Card>
        <AppText variant="heading">
          What do you need help with?
        </AppText>

        <View style={{ gap: spacing.sm }}>
          {HELP_OPTIONS.map((option) => {
            const selected = selectedKind === option.kind;

            return (
              <Pressable
                key={option.kind}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  setSelectedKind(option.kind);
                  setLastResult(null);
                  setNotice("");
                }}
                style={[
                  styles.option,
                  {
                    borderColor: selected ? c.brand : c.border,
                    backgroundColor: selected
                      ? c.okBg
                      : c.background,
                  },
                ]}
              >
                <AppText style={{ fontSize: 24 }}>
                  {option.icon}
                </AppText>

                <View style={{ flex: 1, gap: 3 }}>
                  <AppText variant="body">
                    {option.title}
                  </AppText>

                  <AppText variant="hint">
                    {option.description}
                  </AppText>
                </View>

                <AppText
                  style={{
                    color: selected ? c.brand : c.muted,
                    fontWeight: "900",
                  }}
                >
                  {selected ? "✓" : "○"}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <TextField
          label="Additional details (optional)"
          placeholder="Describe what happened or what assistance you need..."
          value={message}
          onChangeText={setMessage}
          multiline
          textAlignVertical="top"
          maxLength={500}
          style={{ minHeight: 100 }}
        />

        {selectedAdvice.length > 0 ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="heading">
              Helpful steps
            </AppText>

            {selectedAdvice.map((item, index) => (
              <AppText key={`${index}:${item}`} variant="muted">
                {index + 1}. {item}
              </AppText>
            ))}
          </View>
        ) : null}

        <Button
          title="Get my location and send help alert"
          onPress={() => void sendHelpRequest()}
          loading={sending}
          disabled={loading}
        />

        <AppText variant="hint">
          Your location is requested only after you choose to send
          an alert. You can cancel before sharing it.
        </AppText>
      </Card>

      {lastResult ? (
        <Card>
          <AppText variant="heading">
            Alert sent
          </AppText>

          <AppText variant="body">
            Trusted contacts notified: {lastResult.notified.contacts}
          </AppText>

          <AppText variant="body">
            Nearby helpers notified: {lastResult.notified.helpers}
          </AppText>

          {lastResult.advice.map((item, index) => (
            <AppText key={`${index}:${item}`} variant="muted">
              {index + 1}. {item}
            </AppText>
          ))}

          {lastResult.contactsToReach.length > 0 ? (
            <>
              <AppText variant="heading">
                Contacts you can reach directly
              </AppText>

              <AppText variant="hint">
                These contacts could not be reached automatically.
                You can call or text them yourself.
              </AppText>

              {lastResult.contactsToReach.map((contact, index) => (
                <View
                  key={`${contact.phone}:${index}`}
                  style={styles.contactRow}
                >
                  <View style={{ flex: 1 }}>
                    <AppText variant="body">
                      {contact.name}
                    </AppText>
                    <AppText variant="hint">
                      {contact.phone}
                    </AppText>
                  </View>

                  <Button
                    title="Reach"
                    variant="secondary"
                    onPress={() => void reachContact(contact)}
                  />
                </View>
              ))}
            </>
          ) : null}
        </Card>
      ) : null}

      <View style={styles.sectionHeading}>
        <AppText variant="heading">
          My help alerts
        </AppText>

        <Pressable
          accessibilityRole="button"
          onPress={() => void loadHelpData()}
          disabled={loading}
        >
          <AppText style={{ color: c.brand, fontWeight: "700" }}>
            Refresh
          </AppText>
        </Pressable>
      </View>

      {loading ? (
        <Card>
          <AppText variant="muted">
            Loading help information...
          </AppText>
        </Card>
      ) : requests.length === 0 ? (
        <Card>
          <AppText variant="muted">
            You have not sent any help alerts yet.
          </AppText>
        </Card>
      ) : (
        requests.map((request) => {
          const active =
            request.status === "open" ||
            request.status === "acknowledged";

          const busy = busyRequestId === request.id;

          return (
            <Card key={request.id}>
              <View style={styles.requestHeader}>
                <View style={{ flex: 1 }}>
                  <AppText variant="heading">
                    {humanize(request.kind)}
                  </AppText>

                  <AppText variant="hint">
                    {formatDate(request.createdAt)}
                  </AppText>
                </View>

                <View
                  style={[
                    styles.status,
                    {
                      backgroundColor: active
                        ? c.dangerBg
                        : c.okBg,
                    },
                  ]}
                >
                  <AppText
                    style={{
                      color: active ? c.dangerText : c.okText,
                      fontWeight: "700",
                      fontSize: 12,
                    }}
                  >
                    {humanize(request.status)}
                  </AppText>
                </View>
              </View>

              {request.message ? (
                <AppText variant="muted">
                  {request.message}
                </AppText>
              ) : null}

              <AppText variant="hint">
                Trusted contacts notified: {request.notifiedContacts}
              </AppText>

              <AppText variant="hint">
                Nearby helpers notified: {request.notifiedHelpers}
              </AppText>

              <AppText variant="hint">
                Helper responses: {request.responses}
              </AppText>

              {active ? (
                <View style={styles.requestActions}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Resolve"
                      onPress={() =>
                        confirmEndRequest(request, "resolve")
                      }
                      loading={busy}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Button
                      title="Cancel alert"
                      variant="secondary"
                      onPress={() =>
                        confirmEndRequest(request, "cancel")
                      }
                      disabled={busy}
                    />
                  </View>
                </View>
              ) : null}
            </Card>
          );
        })
      )}

      <AppText variant="hint">
        E Marks the Spot is not an emergency-response provider.
        Nearby helpers are volunteers and may not be trained.
        For immediate danger or serious injury, contact emergency
        services directly.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: {
    gap: spacing.xs,
  },
  notice: {
    borderRadius: 12,
    padding: spacing.md,
  },
  emergencyNumber: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  requestHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  status: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  requestActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
});

// File: mobile/app/(tabs)/help.tsx
// End of file
