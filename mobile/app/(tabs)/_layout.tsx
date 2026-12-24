
/**
 * PROJECT: E Marks the Spot
 * FILE: mobile/app/(tabs)/_layout.tsx
 * STATUS: UPDATED FEATURE
 *
 * PURPOSE:
 *   Register signed-in mobile navigation routes.
 *
 * DETAILED EXPLANATION:
 *   - Preserves the visible application tabs.
 *   - Registers Network and Create Memory as hidden navigation routes.
 *   - Both hidden routes remain accessible through Expo Router.
 */

import { Text } from "react-native";
import { Tabs } from "expo-router";
import { useTheme } from "../../src/lib/theme";

function tabIcon(emoji: string) {
  return function TabIcon({ focused }: { focused: boolean }) {
    return (
      <Text
        style={{
          fontSize: 19,
          opacity: focused ? 1 : 0.55,
        }}
      >
        {emoji}
      </Text>
    );
  };
}

export default function TabsLayout() {
  const c = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.brand,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.border,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: tabIcon("📍"),
        }}
      />

      <Tabs.Screen
        name="explore"
        options={{
          title: "Explore",
          tabBarIcon: tabIcon("🧭"),
        }}
      />

      <Tabs.Screen
        name="hunts"
        options={{
          title: "Hunts",
          tabBarIcon: tabIcon("🗺️"),
        }}
      />

      <Tabs.Screen
        name="safety"
        options={{
          title: "Safety",
          tabBarIcon: tabIcon("🛡️"),
        }}
      />

      <Tabs.Screen
        name="contacts"
        options={{
          title: "Contacts",
          tabBarIcon: tabIcon("👥"),
        }}
      />

      <Tabs.Screen
        name="help"
        options={{
          title: "Help",
          tabBarIcon: tabIcon("🆘"),
          tabBarLabelStyle: {
            fontSize: 10,
            fontWeight: "900",
          },
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: tabIcon("👤"),
        }}
      />

      <Tabs.Screen
        name="network"
        options={{
          href: null,
        }}
      />

      <Tabs.Screen
        name="create-mark"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}

// File: mobile/app/(tabs)/_layout.tsx
// End of file
