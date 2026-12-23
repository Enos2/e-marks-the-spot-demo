
/**
 * PROJECT: E Marks the Spot
 * FILE: mobile/app/(tabs)/network.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Community Help Network: volunteer helper mode and trusted-contact
 *   emergency alert inbox.
 *
 * DETAILED EXPLANATION:
 *   VOLUNTEER MODE
 *   - Enable or disable participation.
 *   - Configure a search radius from 500m to 20km.
 *   - Optionally self-declare medical training.
 *   - Explicitly share the current foreground location.
 *   - Discover nearby open and acknowledged help requests.
 *   - Offer assistance with an optional message and ETA.
 *   - Inspect alert details while respecting approximate-location rules.
 *
 *   TRUSTED CONTACT INBOX
 *   - Load alerts from people who listed the signed-in user as a contact.
 *   - Open an alert to inspect its details.
 *   - View the exact location when authorized as a trusted contact.
 *   - Open the location in the phone's map application.
 *   - Call the emergency numbers returned by the server.
 *
 * PRIVACY:
 *   - Helper mode is disabled by default.
 *   - Location is shared only after an explicit user action.
 *   - No background location tracking is implemented here.
 *   - Unaccepted helpers only receive approximate locations.
 *   - Exact requester locations are displayed only when the server
 *     returns them to an authorized viewer.
 *
 * CONNECTS TO:
 *   mobile/src/lib/endpoints.ts
 *   usersApi.helper, usersApi.setHelper, usersApi.helperLocation
 *   helpApi.nearby, helpApi.respond, helpApi.get
 *   helpApi.contactAlerts, helpApi.numbers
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

import { describeError } from "../../src/lib/api";

import {
  helpApi,
  usersApi,
  type EmergencyNumber,
  type HelpKind,
  type HelpRequestView,
  type HelpResponseItem,
  type HelperSettings,
  type NearbyAlert,
} from "../../src/lib/endpoints";

import {
  spacing,
  useTheme,
} from "../../src/lib/theme";

type ContactAlert = {
  id: string;
  kind: HelpKind;
  status: string;
  message: string | null;
  person: string;
  createdAt: string;
};

type AlertDetail = {
  request: HelpRequestView;
  responses: HelpResponseItem[];
  emergencyNumbers: EmergencyNumber[];
};

const RADII = [
  { label: "500 m", value: 500 },
  { label: "1 km", value: 1000 },
  { label: "3 km", value: 3000 },
  { label: "5 km", value: 5000 },
  { label: "10 km", value: 10000 },
  { label: "20 km", value: 20000 },
];

const KIND_LABELS: Record<HelpKind, string> = {
  lost: "Lost",
  directions: "Directions",
  medical: "Medical",
  safety: "Safety",
};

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

function mapUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

function formatLocation(location: HelpRequestView["location"]): string {
  return `${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`;
}

export default function NetworkScreen() {
  const c = useTheme();

  const [helper, setHelper] = useState<HelperSettings | null>(null);
  const [nearby, setNearby] = useState<NearbyAlert[]>([]);
  const [contactAlerts, setContactAlerts] = useState<ContactAlert[]>([]);
  const [numbers, setNumbers] = useState<EmergencyNumber[]>([]);

  const [selectedDetail, setSelectedDetail] =
    useState<AlertDetail | null>(null);

  const [detailSource, setDetailSource] =
    useState<"nearby" | "contact" | null>(null);

  const [offerMessage, setOfferMessage] = useState("");
  const [etaMinutes, setEtaMinutes] = useState("10");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const loadBaseData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [helperResult, contactResult, numberResult] =
        await Promise.all([
          usersApi.helper(),
          helpApi.contactAlerts(),
          helpApi.numbers(),
        ]);

      setHelper(helperResult.helper);
      setContactAlerts(contactResult.items);
      setNumbers(numberResult.emergencyNumbers);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadNearby = useCallback(async () => {
    if (!helper?.enabled) {
      setNearby([]);
      return;
    }

    setLoadingNearby(true);
    setError(null);

    try {
      const result = await helpApi.nearby();
      setNearby(result.items);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoadingNearby(false);
    }
  }, [helper?.enabled]);

  useEffect(() => {
    void loadBaseData();
  }, [loadBaseData]);

  useEffect(() => {
    if (helper?.enabled && helper.lastSeenAt) {
      void loadNearby();
    }
  }, [helper?.enabled, helper?.lastSeenAt, loadNearby]);

  async function changeHelperSettings(
    patch: {
      enabled: boolean;
      radiusM: number;
      medicalTrained: boolean;
    },
  ) {
    setSaving(true);
    setError(null);
    setNotice("");

    try {
      const result = await usersApi.setHelper(patch);
      setHelper(result.helper);

      if (!patch.enabled) {
        setNearby([]);
        setSelectedDetail(null);
        setNotice("Volunteer helper mode is now disabled.");
      } else {
        setNotice("Your volunteer helper settings have been updated.");
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleHelperMode() {
    if (!helper || saving) return;

    const enabling = !helper.enabled;

    if (enabling) {
      Alert.alert(
        "Enable volunteer helper mode?",
        "When enabled, you can share your current location and discover eligible nearby help requests. Your location is not continuously tracked by this screen.",
        [
          { text: "Not now", style: "cancel" },
          {
            text: "Enable helper mode",
            onPress: () => {
              void changeHelperSettings({
                enabled: true,
                radiusM: helper.radiusM,
                medicalTrained: helper.medicalTrained,
              });
            },
          },
        ],
      );

      return;
    }

    Alert.alert(
      "Disable helper mode?",
      "Your saved helper location will be cleared by the server. You will stop appearing as an available nearby helper.",
      [
        { text: "Keep enabled", style: "cancel" },
        {
          text: "Disable",
          style: "destructive",
          onPress: () => {
            void changeHelperSettings({
              enabled: false,
              radiusM: helper.radiusM,
              medicalTrained: helper.medicalTrained,
            });
          },
        },
      ],
    );
  }

  async function updateRadius(radiusM: number) {
    if (!helper || saving) return;

    await changeHelperSettings({
      enabled: helper.enabled,
      radiusM,
      medicalTrained: helper.medicalTrained,
    });
  }

  async function toggleMedicalTraining() {
    if (!helper || saving) return;

    const next = !helper.medicalTrained;

    if (next) {
      Alert.alert(
        "Medical training declaration",
        "Only enable this if you genuinely have relevant first-aid or medical training. This is a self-declaration, not a certification issued by E Marks the Spot.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "I confirm",
            onPress: () => {
              void changeHelperSettings({
                enabled: helper.enabled,
                radiusM: helper.radiusM,
                medicalTrained: true,
              });
            },
          },
        ],
      );

      return;
    }

    await changeHelperSettings({
      enabled: helper.enabled,
      radiusM: helper.radiusM,
      medicalTrained: false,
    });
  }

  async function shareCurrentLocation() {
    if (!helper?.enabled || sharingLocation) return;

    setSharingLocation(true);
    setError(null);
    setNotice("");

    try {
      const permission =
        await Location.requestForegroundPermissionsAsync();

      if (permission.status !== "granted") {
        setError(
          "Location permission was not granted. Enable it in your phone settings before sharing your location with helper mode.",
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      await usersApi.helperLocation({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy ?? undefined,
      });

      const result = await usersApi.helper();
      setHelper(result.helper);

      setNotice(
        "Your helper location was shared. The server will use it to find eligible nearby alerts.",
      );

      const nearbyResult = await helpApi.nearby();
      setNearby(nearbyResult.items);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSharingLocation(false);
    }
  }

  async function openDetail(
    id: string,
    source: "nearby" | "contact",
  ) {
    setLoadingDetail(true);
    setError(null);
    setNotice("");
    setSelectedDetail(null);
    setDetailSource(source);

    try {
      const result = await helpApi.get(id);
      setSelectedDetail(result);
    } catch (err) {
      setError(describeError(err));
      setDetailSource(null);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function offerHelp(alert: NearbyAlert) {
    if (busyAlertId) return;

    const eta = Number(etaMinutes);

    if (
      !Number.isInteger(eta) ||
      eta < 0 ||
      eta > 600
    ) {
      setError("Enter an estimated arrival time from 0 to 600 minutes.");
      return;
    }

    Alert.alert(
      "Offer to help?",
      "Your offer will be sent to the person who requested assistance. They must accept it before you can see their exact location.",
      [
        { text: "Not now", style: "cancel" },
        {
          text: "Send offer",
          onPress: () => {
            void submitOffer(alert.id, eta);
          },
        },
      ],
    );
  }

  async function submitOffer(id: string, eta: number) {
    setBusyAlertId(id);
    setError(null);
    setNotice("");

    try {
      await helpApi.respond(id, {
        message: offerMessage.trim() || undefined,
        etaMinutes: eta,
      });

      setOfferMessage("");
      setNotice(
        "Your offer was sent. Wait for the person requesting help to accept it before travelling to their location.",
      );

      const [nearbyResult, detailResult] = await Promise.all([
        helpApi.nearby(),
        helpApi.get(id),
      ]);

      setNearby(nearbyResult.items);
      setSelectedDetail(detailResult);
      setDetailSource("nearby");
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyAlertId(null);
    }
  }

  async function openMap(lat: number, lng: number) {
    try {
      await Linking.openURL(mapUrl(lat, lng));
    } catch {
      setError("Could not open the map application.");
    }
  }

  async function callEmergencyNumber(number: string) {
    const safeNumber = number.replace(/[^\d+]/g, "");

    try {
      await Linking.openURL(`tel:${safeNumber}`);
    } catch {
      setError("Could not open the phone application.");
    }
  }

  function renderLocation(detail: AlertDetail) {
    const location = detail.request.location;
    const approximate = location.approximate;

    return (
      <Card>
        <AppText variant="heading">
          Request location
        </AppText>

        <AppText variant="body">
          {approximate
            ? "Approximate location"
            : "Exact location shared with you"}
        </AppText>

        <AppText variant="hint">
          {formatLocation(location)}
        </AppText>

        {approximate ? (
          <AppText variant="hint">
            The requester has not accepted your offer yet. The exact
            location is intentionally hidden.
          </AppText>
        ) : (
          <AppText variant="hint">
            This location was shared with you by the server because
            you are an authorized viewer.
          </AppText>
        )}

        <Button
          title={
            approximate
              ? "Open approximate area"
              : "Open location in Maps"
          }
          variant="secondary"
          onPress={() =>
            void openMap(location.lat, location.lng)
          }
        />
      </Card>
    );
  }

  function renderDetail() {
    if (loadingDetail) {
      return (
        <Card>
          <AppText variant="muted">
            Loading alert details...
          </AppText>
        </Card>
      );
    }

    if (!selectedDetail) return null;

    const request = selectedDetail.request;

    return (
      <Card>
        <View style={styles.detailHeader}>
          <View style={{ flex: 1 }}>
            <AppText variant="heading">
              {KIND_LABELS[request.kind]} assistance
            </AppText>

            <AppText variant="hint">
              {formatDate(request.createdAt)}
            </AppText>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setSelectedDetail(null);
              setDetailSource(null);
            }}
          >
            <AppText style={{ color: c.brand, fontWeight: "800" }}>
              Close
            </AppText>
          </Pressable>
        </View>

        <AppText variant="body">
          Status: {request.status}
        </AppText>

        {request.message ? (
          <AppText variant="muted">
            {request.message}
          </AppText>
        ) : null}

        {renderLocation(selectedDetail)}

        {detailSource === "nearby" &&
        request.yourRole !== "requester" ? (
          <>
            <AppText variant="heading">
              Offer assistance
            </AppText>

            <TextField
              label="Message (optional)"
              placeholder="I am nearby and can try to assist..."
              value={offerMessage}
              onChangeText={setOfferMessage}
              multiline
              maxLength={500}
            />

            <TextField
              label="Estimated arrival time (minutes)"
              value={etaMinutes}
              onChangeText={setEtaMinutes}
              keyboardType="number-pad"
              maxLength={3}
            />

            <Button
              title="Send or update my offer"
              onPress={() => {
                const item = nearby.find(
                  (candidate) => candidate.id === request.id,
                );

                if (item) void offerHelp(item);
                else setError("This alert is no longer in your nearby list. Refresh the list.");
              }}
              loading={busyAlertId === request.id}
            />
          </>
        ) : null}

        {detailSource === "nearby" &&
        selectedDetail.responses.length > 0 ? (
          <AppText variant="hint">
            Your offer has been recorded. The requester controls
            whether your offer is accepted.
          </AppText>
        ) : null}

        {detailSource === "contact" ? (
          <>
            <AppText variant="hint">
              You are listed as a trusted contact for this request.
              If the person may be in danger, contact them and use
              the emergency numbers below when appropriate.
            </AppText>

            {selectedDetail.emergencyNumbers.map((item) => (
              <Pressable
                key={`${item.label}:${item.number}`}
                accessibilityRole="button"
                onPress={() =>
                  void callEmergencyNumber(item.number)
                }
                style={[
                  styles.numberRow,
                  { borderColor: c.border },
                ]}
              >
                <AppText variant="body">
                  {item.label}
                </AppText>

                <AppText
                  style={{
                    color: c.dangerText,
                    fontWeight: "900",
                  }}
                >
                  {item.number}
                </AppText>
              </Pressable>
            ))}
          </>
        ) : null}

        {detailSource === "nearby" &&
        request.yourRole === "responder" &&
        !request.location.approximate ? (
          <AppText variant="body">
            The requester accepted your offer. You can now see the
            exact location above. Only proceed if it is safe to do so.
          </AppText>
        ) : null}
      </Card>
    );
  }

  return (
    <Screen>
      <View style={styles.heading}>
        <AppText variant="title">
          Community Help Network
        </AppText>

        <AppText variant="muted">
          Help other explorers or respond when someone has listed
          you as a trusted contact.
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
        <View style={styles.sectionHeader}>
          <View style={{ flex: 1 }}>
            <AppText variant="heading">
              Volunteer helper mode
            </AppText>

            <AppText variant="hint">
              Disabled by default. You decide when to participate.
            </AppText>
          </View>

          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: helper?.enabled
                  ? c.okBg
                  : c.dangerBg,
              },
            ]}
          >
            <AppText
              style={{
                color: helper?.enabled
                  ? c.okText
                  : c.dangerText,
                fontWeight: "800",
                fontSize: 12,
              }}
            >
              {helper?.enabled ? "Enabled" : "Disabled"}
            </AppText>
          </View>
        </View>

        {loading ? (
          <AppText variant="muted">
            Loading helper settings...
          </AppText>
        ) : helper ? (
          <>
            <AppText variant="muted">
              When enabled, you can share your location and receive
              nearby requests within your chosen radius. This screen
              does not track you in the background.
            </AppText>

            <Button
              title={
                helper.enabled
                  ? "Disable volunteer mode"
                  : "Enable volunteer mode"
              }
              variant={helper.enabled ? "secondary" : "primary"}
              onPress={() => void toggleHelperMode()}
              loading={saving}
            />

            <View style={{ gap: spacing.sm }}>
              <AppText variant="body">
                Search radius
              </AppText>

              <View style={styles.radiusGrid}>
                {RADII.map((radius) => {
                  const selected =
                    helper.radiusM === radius.value;

                  return (
                    <Pressable
                      key={radius.value}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      disabled={!helper.enabled || saving}
                      onPress={() =>
                        void updateRadius(radius.value)
                      }
                      style={[
                        styles.radiusOption,
                        {
                          borderColor: selected
                            ? c.brand
                            : c.border,
                          backgroundColor: selected
                            ? c.okBg
                            : c.background,
                          opacity: helper.enabled ? 1 : 0.5,
                        },
                      ]}
                    >
                      <AppText
                        style={{
                          color: selected ? c.brand : c.text,
                          fontWeight: "700",
                        }}
                      >
                        {radius.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{
                checked: helper.medicalTrained,
                disabled: !helper.enabled,
              }}
              disabled={!helper.enabled || saving}
              onPress={() => void toggleMedicalTraining()}
              style={styles.trainingRow}
            >
              <AppText style={{ fontSize: 22 }}>
                {helper.medicalTrained ? "☑" : "☐"}
              </AppText>

              <View style={{ flex: 1 }}>
                <AppText variant="body">
                  I have medical or first-aid training
                </AppText>

                <AppText variant="hint">
                  This is a self-declaration. Do not claim training
                  you do not have.
                </AppText>
              </View>
            </Pressable>

            {helper.enabled ? (
              <>
                <Button
                  title="Share my current location"
                  onPress={() => void shareCurrentLocation()}
                  loading={sharingLocation}
                />

                <AppText variant="hint">
                  {helper.lastSeenAt
                    ? `Last location update: ${formatDate(helper.lastSeenAt)}`
                    : "You have not shared a helper location yet."}
                </AppText>

                <Button
                  title="Find nearby help requests"
                  variant="secondary"
                  onPress={() => void loadNearby()}
                  loading={loadingNearby}
                  disabled={!helper.lastSeenAt}
                />
              </>
            ) : null}
          </>
        ) : (
          <Button
            title="Retry loading helper settings"
            onPress={() => void loadBaseData()}
          />
        )}
      </Card>

      {helper?.enabled ? (
        <View style={{ gap: spacing.md }}>
          <View style={styles.sectionHeader}>
            <View style={{ flex: 1 }}>
              <AppText variant="heading">
                Nearby requests
              </AppText>

              <AppText variant="hint">
                The server only returns requests eligible for your
                helper radius and current location.
              </AppText>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => void loadNearby()}
              disabled={loadingNearby}
            >
              <AppText style={{ color: c.brand, fontWeight: "800" }}>
                Refresh
              </AppText>
            </Pressable>
          </View>

          {nearby.length === 0 ? (
            <Card>
              <AppText variant="muted">
                {helper.lastSeenAt
                  ? "No nearby requests are currently available. Check again later."
                  : "Share your current location to discover eligible requests."}
              </AppText>
            </Card>
          ) : (
            nearby.map((item) => (
              <Card key={item.id}>
                <View style={styles.sectionHeader}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="heading">
                      {KIND_LABELS[item.kind]} request
                    </AppText>

                    <AppText variant="hint">
                      {item.distance} · {formatDate(item.createdAt)}
                    </AppText>
                  </View>

                  {item.medical ? (
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: c.dangerBg },
                      ]}
                    >
                      <AppText
                        style={{
                          color: c.dangerText,
                          fontWeight: "800",
                          fontSize: 11,
                        }}
                      >
                        MEDICAL
                      </AppText>
                    </View>
                  ) : null}
                </View>

                {item.message ? (
                  <AppText variant="muted">
                    {item.message}
                  </AppText>
                ) : null}

                <AppText variant="hint">
                  Status: {item.status}
                </AppText>

                <AppText variant="hint">
                  Responses: {item.responses}
                </AppText>

                {item.iResponded ? (
                  <AppText
                    style={{
                      color: c.okText,
                      fontWeight: "700",
                    }}
                  >
                    You have already offered assistance.
                  </AppText>
                ) : null}

                <Button
                  title="View request and offer help"
                  variant="secondary"
                  onPress={() =>
                    void openDetail(item.id, "nearby")
                  }
                />
              </Card>
            ))
          )}
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <View style={styles.sectionHeader}>
          <View style={{ flex: 1 }}>
            <AppText variant="heading">
              Trusted-contact alerts
            </AppText>

            <AppText variant="hint">
              Alerts from people who listed you as an emergency contact.
            </AppText>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => void loadBaseData()}
            disabled={loading}
          >
            <AppText style={{ color: c.brand, fontWeight: "800" }}>
              Refresh
            </AppText>
          </Pressable>
        </View>

        {contactAlerts.length === 0 ? (
          <Card>
            <AppText variant="muted">
              No recent trusted-contact alerts are available.
            </AppText>
          </Card>
        ) : (
          contactAlerts.map((item) => (
            <Card key={item.id}>
              <AppText variant="heading">
                {item.person}
              </AppText>

              <AppText variant="body">
                {KIND_LABELS[item.kind]} assistance
              </AppText>

              <AppText variant="hint">
                {formatDate(item.createdAt)}
              </AppText>

              <AppText variant="hint">
                Status: {item.status}
              </AppText>

              {item.message ? (
                <AppText variant="muted">
                  {item.message}
                </AppText>
              ) : null}

              <Button
                title="Open trusted-contact alert"
                onPress={() =>
                  void openDetail(item.id, "contact")
                }
              />
            </Card>
          ))
        )}
      </View>

      {selectedDetail ? renderDetail() : null}

      <Card>
        <AppText variant="heading">
          Safety rules
        </AppText>

        <AppText variant="muted">
          • Never enter an unsafe area to reach someone.
        </AppText>

        <AppText variant="muted">
          • Do not treat an approximate map location as an exact address.
        </AppText>

        <AppText variant="muted">
          • Wait for acceptance before using an exact location as a helper.
        </AppText>

        <AppText variant="muted">
          • For immediate danger or serious injury, contact emergency
          services directly.
        </AppText>

        {numbers.map((item) => (
          <Pressable
            key={`${item.label}:${item.number}`}
            accessibilityRole="button"
            onPress={() =>
              void callEmergencyNumber(item.number)
            }
            style={[
              styles.numberRow,
              { borderColor: c.border },
            ]}
          >
            <AppText variant="body">
              {item.label}
            </AppText>

            <AppText
              style={{
                color: c.dangerText,
                fontWeight: "900",
              }}
            >
              {item.number}
            </AppText>
          </Pressable>
        ))}
      </Card>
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
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  radiusGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  radiusOption: {
    minWidth: 75,
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  trainingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  numberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
});

// File: mobile/app/(tabs)/network.tsx
// End of file
