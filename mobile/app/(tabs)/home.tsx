
/**
 * PROJECT: E Marks the Spot
 * FILE: mobile/app/(tabs)/home.tsx
 * STATUS: UPDATED FEATURE
 *
 * PURPOSE:
 *   Mobile Home screen with location discovery and direct access
 *   to emergency help and the Community Help Network.
 *
 * DETAILED EXPLANATION:
 *   - Retains the existing foreground location discovery.
 *   - Adds a prominent emergency help shortcut.
 *   - Adds direct access to volunteer helper mode and trusted-contact alerts.
 *   - Keeps the mark-saving action disabled until its full workflow exists.
 *
 * PRIVACY:
 *   Location is read only after the user taps Find my location.
 *   This screen does not transmit the coordinates.
 */

import { useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import * as Location from "expo-location";

import {
  AppText,
  Button,
  Card,
  Screen,
} from "../../src/components/ui";

import { useAuth } from "../../src/lib/auth";
import { spacing, useTheme } from "../../src/lib/theme";

type LocationState =
  | { status: "idle" }
  | { status: "locating" }
  | {
      status: "ready";
      lat: number;
      lng: number;
      accuracy: number | null;
    }
  | { status: "denied" }
  | { status: "error" };

export default function HomeScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const c = useTheme();

  const [location, setLocation] =
    useState<LocationState>({ status: "idle" });

  async function findMyLocation() {
    setLocation({ status: "locating" });

    try {
      const permission =
        await Location.requestForegroundPermissionsAsync();

      if (permission.status !== "granted") {
        setLocation({ status: "denied" });
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      setLocation({
        status: "ready",
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
      });
    } catch {
      setLocation({ status: "error" });
    }
  }

  function openHelp() {
    router.push("/help");
  }

  function openNetwork() {
    router.push("/network");
  }

  return (
    <Screen>
      <View style={{ gap: spacing.xs, marginTop: spacing.md }}>
        <AppText variant="title">
          Hello, {user?.displayName ?? "explorer"} 👋
        </AppText>

        <AppText variant="muted">
          Ready to explore, save memories and discover new places?
        </AppText>
      </View>

      <Card>
        <AppText variant="heading">
          📍 Mark this spot
        </AppText>

        <AppText variant="muted">
          Find exactly where you are standing, then keep it as a memory.
        </AppText>

        {location.status === "ready" ? (
          <View
            style={{
              gap: spacing.xs,
              marginVertical: spacing.sm,
            }}
          >
            <AppText variant="body">
              Latitude: {location.lat.toFixed(5)}
            </AppText>

            <AppText variant="body">
              Longitude: {location.lng.toFixed(5)}
            </AppText>

            <AppText variant="hint">
              {location.accuracy !== null
                ? `Accurate to about ${Math.round(location.accuracy)} metres`
                : "Accuracy unknown"}
            </AppText>
          </View>
        ) : null}

        {location.status === "denied" ? (
          <AppText variant="error">
            Location permission was refused. Allow location for this
            app in your phone settings, then try again.
          </AppText>
        ) : null}

        {location.status === "error" ? (
          <AppText variant="error">
            Could not get your location. Make sure GPS is on and
            you have a signal, then try again.
          </AppText>
        ) : null}

        <Button
          title={
            location.status === "ready"
              ? "Refresh my location"
              : "Find my location"
          }
          onPress={findMyLocation}
          loading={location.status === "locating"}
        />

        <Button
          title="Mark this spot (coming soon)"
          onPress={() => undefined}
          variant="secondary"
          disabled
        />

        <AppText variant="hint">
          Finding your location does not send it to the server.
          Saving marks will be enabled through the marks workflow.
        </AppText>
      </Card>

      <Card
        style={{
          borderColor: c.dangerText,
          borderWidth: 1,
        }}
      >
        <AppText
          variant="heading"
          style={{ color: c.dangerText }}
        >
          🆘 Need urgent help?
        </AppText>

        <AppText variant="muted">
          If you are lost, need directions, have a medical emergency
          or feel unsafe, open the help centre.
        </AppText>

        <Button
          title="Open I Need Help"
          onPress={openHelp}
        />

        <AppText variant="hint">
          In a serious emergency, contact emergency services directly.
          Do not wait for an app response.
        </AppText>
      </Card>

      <Card>
        <AppText variant="heading">
          🤝 Community Help Network
        </AppText>

        <AppText variant="muted">
          Volunteer to help other explorers nearby, or check alerts
          from people who have listed you as a trusted contact.
        </AppText>

        <Button
          title="Open Community Help Network"
          variant="secondary"
          onPress={openNetwork}
        />
      </Card>

      <Card>
        <AppText variant="heading">
          Your exploration tools
        </AppText>

        <View style={styles.toolRow}>
          <View style={styles.toolIcon}>
            <AppText style={{ fontSize: 23 }}>👣</AppText>
          </View>

          <View style={{ flex: 1 }}>
            <AppText variant="body">
              Footstep trails
            </AppText>

            <AppText variant="hint">
              Record routes and journeys as memories.
            </AppText>
          </View>
        </View>

        <View style={styles.toolRow}>
          <View style={styles.toolIcon}>
            <AppText style={{ fontSize: 23 }}>📸</AppText>
          </View>

          <View style={{ flex: 1 }}>
            <AppText variant="body">
              Photos and memories
            </AppText>

            <AppText variant="hint">
              Keep photos, descriptions and transport details.
            </AppText>
          </View>
        </View>

        <View style={styles.toolRow}>
          <View style={styles.toolIcon}>
            <AppText style={{ fontSize: 23 }}>🗺️</AppText>
          </View>

          <View style={{ flex: 1 }}>
            <AppText variant="body">
              Treasure hunts
            </AppText>

            <AppText variant="hint">
              Discover challenges and explore with other players.
            </AppText>
          </View>
        </View>
      </Card>

      <Pressable
        accessibilityRole="button"
        onPress={openNetwork}
        style={{
          padding: spacing.sm,
          alignItems: "center",
        }}
      >
        <AppText
          style={{
            color: c.brand,
            fontWeight: "800",
          }}
        >
          Open community assistance →
        </AppText>
      </Pressable>
    </Screen>
  );
}

const styles = {
  toolRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: spacing.md,
  },
  toolIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "#e6f6f0",
  },
};

// File: mobile/app/(tabs)/home.tsx
// End of file
