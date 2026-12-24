
/**
 * PROJECT: E Marks the Spot
 * FILE: mobile/app/(tabs)/create-mark.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Create a location memory from the mobile app using the existing marks
 *   API and signed Cloudinary image-upload workflow.
 *
 * DETAILED EXPLANATION:
 *   - Requests foreground location permission only after user interaction.
 *   - Captures GPS coordinates and accuracy.
 *   - Collects title, description, place name, category and transport mode.
 *   - Supports private, friends and public visibility.
 *   - Supports approximate-location privacy.
 *   - Accepts up to five selected photos.
 *   - Creates the mark first, then uploads and attaches each selected photo.
 *   - Reports photo-upload failures separately so a saved memory is not
 *     mistakenly reported as unsaved.
 *
 * SECURITY:
 *   - Uses the authenticated marks API.
 *   - Does not expose API secrets or Cloudinary credentials.
 *   - Location is requested only after the user taps the location button.
 *   - Private visibility is the default.
 */

import { useState } from "react";
import {
  Image,
  Pressable,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";

import {
  AppText,
  Button,
  Card,
  ErrorBanner,
  Screen,
  TextField,
} from "../../src/components/ui";

import {
  marksApi,
  uploadMarkPhoto,
  type Category,
  type TransportMode,
  type Visibility,
} from "../../src/lib/endpoints";

import { describeError } from "../../src/lib/api";
import { spacing, useTheme } from "../../src/lib/theme";

type CurrentLocation = {
  lat: number;
  lng: number;
  accuracy: number | null;
};

type SelectedPhoto = {
  uri: string;
  name: string;
  type: string;
};

const CATEGORIES: Array<{ value: Category; label: string }> = [
  { value: "general", label: "General" },
  { value: "nature", label: "Nature" },
  { value: "adventure", label: "Adventure" },
  { value: "food", label: "Food" },
  { value: "city", label: "City" },
  { value: "culture", label: "Culture" },
  { value: "event", label: "Event" },
];

const TRANSPORT_MODES: Array<{
  value: TransportMode;
  label: string;
}> = [
  { value: "walking", label: "Walking" },
  { value: "running", label: "Running" },
  { value: "cycling", label: "Cycling" },
  { value: "motorbike", label: "Motorbike" },
  { value: "car", label: "Car" },
  { value: "matatu", label: "Matatu" },
  { value: "bus", label: "Bus" },
  { value: "train", label: "Train" },
  { value: "boat", label: "Boat" },
  { value: "flight", label: "Flight" },
  { value: "other", label: "Other" },
];

const VISIBILITIES: Array<{
  value: Visibility;
  label: string;
  description: string;
}> = [
  {
    value: "private",
    label: "Private",
    description: "Only you can see this memory.",
  },
  {
    value: "friends",
    label: "Friends",
    description: "Visible to accepted friends.",
  },
  {
    value: "public",
    label: "Public",
    description: "Discoverable by other explorers.",
  },
];

export default function CreateMarkScreen() {
  const router = useRouter();
  const c = useTheme();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [placeName, setPlaceName] = useState("");
  const [category, setCategory] =
    useState<Category>("general");
  const [transportMode, setTransportMode] =
    useState<TransportMode | "">("");
  const [visibility, setVisibility] =
    useState<Visibility>("private");
  const [hideExactLocation, setHideExactLocation] =
    useState(false);
  const [tagsText, setTagsText] = useState("");

  const [location, setLocation] =
    useState<CurrentLocation | null>(null);
  const [locationLoading, setLocationLoading] =
    useState(false);

  const [photos, setPhotos] =
    useState<SelectedPhoto[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoWarning, setPhotoWarning] =
    useState<string | null>(null);
  const [createdMarkId, setCreatedMarkId] =
    useState<string | null>(null);

  async function captureLocation() {
    setError(null);
    setLocationLoading(true);

    try {
      const permission =
        await Location.requestForegroundPermissionsAsync();

      if (permission.status !== "granted") {
        setError(
          "Location permission is required to save a location memory.",
        );
        return;
      }

      const position =
        await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });

      setLocation({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
      });
    } catch (err) {
      setError(
        "Unable to determine your location. Check that GPS is enabled and try again.",
      );
    } finally {
      setLocationLoading(false);
    }
  }

  async function choosePhotos() {
    setError(null);

    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      setError(
        "Allow photo-library access to add pictures to your memory.",
      );
      return;
    }

    const remaining = 5 - photos.length;

    if (remaining <= 0) {
      setError("You can select up to five photos for this memory.");
      return;
    }

    const result =
      await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 0.85,
      });

    if (result.canceled) return;

    const selected = result.assets.map((asset, index) => ({
      uri: asset.uri,
      name:
        asset.fileName ??
        `memory-photo-${Date.now()}-${index}.jpg`,
      type: asset.mimeType ?? "image/jpeg",
    }));

    setPhotos((current) =>
      [...current, ...selected].slice(0, 5),
    );
  }

  function removePhoto(index: number) {
    setPhotos((current) =>
      current.filter((_, itemIndex) => itemIndex !== index),
    );
  }

  function parseTags(): string[] | null {
    const tags = [
      ...new Set(
        tagsText
          .split(",")
          .map((tag) => tag.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];

    if (tags.length > 10) {
      setError("A memory can have a maximum of ten tags.");
      return null;
    }

    const invalid = tags.find(
      (tag) =>
        tag.length > 30 ||
        !/^[a-z0-9][a-z0-9_-]*$/.test(tag),
    );

    if (invalid) {
      setError(
        `The tag "${invalid}" is invalid. Use letters, numbers, hyphens and underscores.`,
      );
      return null;
    }

    return tags;
  }

  async function saveMemory() {
    setError(null);
    setPhotoWarning(null);

    if (title.trim().length === 0) {
      setError("Enter a title for this memory.");
      return;
    }

    if (title.trim().length > 120) {
      setError("The title cannot exceed 120 characters.");
      return;
    }

    if (description.trim().length > 2000) {
      setError("The description cannot exceed 2,000 characters.");
      return;
    }

    if (!location) {
      setError("Capture your location before saving this memory.");
      return;
    }

    const tags = parseTags();
    if (!tags) return;

    setSaving(true);

    try {
      const result = await marksApi.create({
        title: title.trim(),
        description: description.trim() || undefined,
        placeName: placeName.trim() || undefined,
        location: {
          lat: location.lat,
          lng: location.lng,
          ...(location.accuracy !== null
            ? { accuracy: location.accuracy }
            : {}),
        },
        category,
        ...(transportMode ? { transportMode } : {}),
        visibility,
        hideExactLocation,
        shareTrail: false,
        visitedAt: new Date().toISOString(),
        tags,
      });

      const markId = result.mark.id;
      setCreatedMarkId(markId);

      let uploadedCount = 0;
      let failedCount = 0;

      for (const photo of photos) {
        try {
          await uploadMarkPhoto(markId, {
            uri: photo.uri,
            name: photo.name,
            type: photo.type,
          });
          uploadedCount += 1;
        } catch {
          failedCount += 1;
        }
      }

      if (failedCount > 0) {
        setPhotoWarning(
          `Your memory was saved, but ${failedCount} photo upload(s) failed. You can retry adding photos later.`,
        );
      } else if (uploadedCount > 0) {
        setPhotoWarning(
          `${uploadedCount} photo(s) uploaded successfully.`,
        );
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  function renderChoice<T extends string>(
    options: Array<{ value: T; label: string }>,
    selected: T,
    onSelect: (value: T) => void,
  ) {
    return (
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: spacing.sm,
        }}
      >
        {options.map((option) => {
          const active = selected === option.value;

          return (
            <Pressable
              key={option.value}
              onPress={() => onSelect(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: active ? c.brand : c.border,
                backgroundColor: active
                  ? c.brand
                  : c.background,
              }}
            >
              <AppText
                style={{
                  color: active ? c.onBrand : c.text,
                  fontWeight: active ? "800" : "500",
                }}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    );
  }

  if (createdMarkId) {
    return (
      <Screen>
        <Card>
          <AppText variant="title">Memory saved! 🎉</AppText>
          <AppText variant="muted">
            Your location memory has been created successfully.
          </AppText>

          {photoWarning ? (
            <AppText
              variant={
                photoWarning.includes("failed")
                  ? "error"
                  : "body"
              }
            >
              {photoWarning}
            </AppText>
          ) : null}

          <AppText variant="hint">
            Memory ID: {createdMarkId}
          </AppText>

          <Button
            title="Return to Home"
            onPress={() => router.replace("/(tabs)/home")}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="title">Create a memory</AppText>
        <AppText variant="muted">
          Save this place as part of your personal journey.
        </AppText>
      </View>

      <ErrorBanner message={error} />

      <Card>
        <AppText variant="heading">📍 Location</AppText>

        {location ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="body">
              Latitude: {location.lat.toFixed(6)}
            </AppText>
            <AppText variant="body">
              Longitude: {location.lng.toFixed(6)}
            </AppText>
            <AppText variant="hint">
              {location.accuracy !== null
                ? `GPS accuracy: approximately ${Math.round(location.accuracy)} metres`
                : "GPS accuracy unavailable"}
            </AppText>
          </View>
        ) : (
          <AppText variant="muted">
            Your location has not been captured yet.
          </AppText>
        )}

        <Button
          title={
            location
              ? "Refresh current location"
              : "Capture current location"
          }
          onPress={captureLocation}
          loading={locationLoading}
        />
      </Card>

      <Card>
        <AppText variant="heading">Memory details</AppText>

        <TextField
          label="Memory title"
          placeholder="e.g. An afternoon at Karura Forest"
          value={title}
          onChangeText={setTitle}
          maxLength={120}
          returnKeyType="next"
        />

        <TextField
          label="Description"
          placeholder="Describe what happened and what made this place special..."
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={2000}
          style={{
            minHeight: 110,
            textAlignVertical: "top",
          }}
        />

        <TextField
          label="Place name (optional)"
          placeholder="e.g. Karura Forest, Nairobi"
          value={placeName}
          onChangeText={setPlaceName}
          maxLength={160}
        />

        <TextField
          label="Tags (comma separated)"
          placeholder="nature, weekend, friends"
          value={tagsText}
          onChangeText={setTagsText}
          hint="Up to ten tags. Use letters, numbers, hyphens and underscores."
        />
      </Card>

      <Card>
        <AppText variant="heading">Category</AppText>
        {renderChoice(
          CATEGORIES,
          category,
          setCategory,
        )}
      </Card>

      <Card>
        <AppText variant="heading">How did you get here?</AppText>
        <AppText variant="hint">
          This is optional.
        </AppText>
        {renderChoice(
          TRANSPORT_MODES,
          transportMode,
          setTransportMode,
        )}
      </Card>

      <Card>
        <AppText variant="heading">Who can see this memory?</AppText>

        {VISIBILITIES.map((option) => {
          const active = visibility === option.value;

          return (
            <Pressable
              key={option.value}
              onPress={() => setVisibility(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={{
                borderWidth: 1,
                borderColor: active ? c.brand : c.border,
                backgroundColor: active
                  ? c.brandBg
                  : c.background,
                borderRadius: 12,
                padding: spacing.md,
                gap: spacing.xs,
              }}
            >
              <AppText
                style={{
                  fontWeight: "800",
                  color: active ? c.brand : c.text,
                }}
              >
                {active ? "● " : "○ "}
                {option.label}
              </AppText>
              <AppText variant="hint">
                {option.description}
              </AppText>
            </Pressable>
          );
        })}

        <Pressable
          onPress={() =>
            setHideExactLocation((current) => !current)
          }
          accessibilityRole="checkbox"
          accessibilityState={{ checked: hideExactLocation }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            paddingVertical: spacing.sm,
          }}
        >
          <AppText
            style={{
              fontSize: 22,
              color: c.brand,
            }}
          >
            {hideExactLocation ? "☑" : "□"}
          </AppText>
          <View style={{ flex: 1 }}>
            <AppText variant="body">
              Hide my exact location from other people
            </AppText>
            <AppText variant="hint">
              Other viewers receive an approximate location where supported.
            </AppText>
          </View>
        </Pressable>
      </Card>

      <Card>
        <AppText variant="heading">📸 Photos</AppText>
        <AppText variant="muted">
          Add up to five photos to this memory.
        </AppText>

        <Button
          title="Choose photos"
          variant="secondary"
          onPress={choosePhotos}
          disabled={photos.length >= 5}
        />

        {photos.length > 0 ? (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: spacing.sm,
            }}
          >
            {photos.map((photo, index) => (
              <View
                key={`${photo.uri}-${index}`}
                style={{
                  width: 92,
                  gap: spacing.xs,
                }}
              >
                <Image
                  source={{ uri: photo.uri }}
                  style={{
                    width: 92,
                    height: 92,
                    borderRadius: 10,
                  }}
                />
                <Pressable
                  onPress={() => removePhoto(index)}
                  accessibilityRole="button"
                >
                  <AppText
                    variant="hint"
                    style={{ color: c.dangerText }}
                  >
                    Remove photo
                  </AppText>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <AppText variant="hint">
          Photos are uploaded after the memory is created.
        </AppText>
      </Card>

      <Button
        title="Save memory"
        onPress={saveMemory}
        loading={saving}
        disabled={!location || !title.trim()}
      />

      <Button
        title="Cancel"
        variant="ghost"
        onPress={() => router.back()}
        disabled={saving}
      />
    </Screen>
  );
}

// File: mobile/app/(tabs)/create-mark.tsx
// End of file
