
/**
 * PROJECT: E Marks the Spot
 * FILE: mobile/app/(tabs)/contacts.tsx
 * STATUS: NEW FEATURE
 *
 * PURPOSE:
 *   Manage the signed-in user's trusted emergency contacts from the
 *   mobile app.
 *
 * DETAILED EXPLANATION:
 *   - Retrieves contacts from the authenticated users API.
 *   - Adds, edits and deletes emergency contacts.
 *   - Supports direct phone calls, SMS and email.
 *   - Displays the contact limit supplied by the server.
 *   - Refreshes the list after every successful change.
 *
 * SECURITY:
 *   - Contacts are managed through authenticated API endpoints.
 *   - No contact information is stored in this screen's persistent storage.
 *   - Contact actions require an explicit user tap.
 *   - The app does not automatically contact anyone.
 */

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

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
  usersApi,
  type ContactInput,
  type EmergencyContact,
} from "../../src/lib/endpoints";

import {
  spacing,
  useTheme,
} from "../../src/lib/theme";

interface ContactForm {
  name: string;
  relationship: string;
  phone: string;
  email: string;
}

const EMPTY_FORM: ContactForm = {
  name: "",
  relationship: "",
  phone: "",
  email: "",
};

export default function ContactsScreen() {
  const c = useTheme();

  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [maxContacts, setMaxContacts] = useState(10);
  const [form, setForm] = useState<ContactForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const loadContacts = useCallback(async (refresh = false) => {
    if (refresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError(null);

    try {
      const result = await usersApi.contacts();
      setContacts(result.items);
      setMaxContacts(result.max);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  function updateField(
    field: keyof ContactForm,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  function startEditing(contact: EmergencyContact) {
    setEditingId(contact.id);

    setForm({
      name: contact.name,
      relationship: contact.relationship ?? "",
      phone: contact.phone ?? "",
      email: contact.email ?? "",
    });

    setNotice("");
    setError(null);
  }

  async function saveContact() {
    const name = form.name.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();

    if (!name) {
      setError("Enter the contact's name.");
      return;
    }

    if (!phone && !email) {
      setError("Enter at least a phone number or email address.");
      return;
    }

    if (phone && !/^[+0-9\s().-]{5,30}$/.test(phone)) {
      setError("Enter a valid phone number.");
      return;
    }

    if (
      email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      setError("Enter a valid email address.");
      return;
    }

    const input: ContactInput = {
      name,
      relationship: form.relationship.trim(),
      phone,
      email,
    };

    setSaving(true);
    setError(null);
    setNotice("");

    try {
      if (editingId) {
        await usersApi.updateContact(editingId, input);
        setNotice("Emergency contact updated.");
      } else {
        await usersApi.addContact(input);
        setNotice("Emergency contact added.");
      }

      resetForm();
      await loadContacts(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(contact: EmergencyContact) {
    Alert.alert(
      "Delete emergency contact",
      `Remove ${contact.name} from your emergency contacts?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void deleteContact(contact),
        },
      ],
    );
  }

  async function deleteContact(contact: EmergencyContact) {
    setError(null);
    setNotice("");

    try {
      await usersApi.deleteContact(contact.id);

      if (editingId === contact.id) {
        resetForm();
      }

      setNotice(`${contact.name} was removed.`);
      await loadContacts(true);
    } catch (err) {
      setError(describeError(err));
    }
  }

  async function openContactAction(
    kind: "call" | "sms" | "email",
    contact: EmergencyContact,
  ) {
    const value = kind === "email"
      ? contact.email
      : contact.phone;

    if (!value) {
      setError(
        kind === "email"
          ? "This contact has no email address."
          : "This contact has no phone number.",
      );
      return;
    }

    const safePhone = value.replace(/[^\d+]/g, "");

    const url = kind === "call"
      ? `tel:${safePhone}`
      : kind === "sms"
        ? `sms:${safePhone}`
        : `mailto:${value.trim()}`;

    try {
      await Linking.openURL(url);
    } catch {
      setError(
        `Your phone could not open the ${kind} application.`,
      );
    }
  }

  const atLimit = contacts.length >= maxContacts && !editingId;

  return (
    <Screen>
      <View style={styles.heading}>
        <AppText variant="title">
          Emergency Contacts
        </AppText>

        <AppText variant="muted">
          People you trust and may need to reach while travelling.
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
        <View style={styles.formHeading}>
          <AppText variant="heading">
            {editingId ? "Edit contact" : "Add a contact"}
          </AppText>

          <AppText variant="hint">
            {contacts.length} of {maxContacts} contacts
          </AppText>
        </View>

        <TextField
          label="Full name"
          placeholder="e.g. Jane Doe"
          value={form.name}
          onChangeText={(value) => updateField("name", value)}
          autoCapitalize="words"
          maxLength={120}
        />

        <TextField
          label="Relationship"
          placeholder="e.g. Sister, Friend, Parent"
          value={form.relationship}
          onChangeText={(value) =>
            updateField("relationship", value)
          }
          autoCapitalize="words"
          maxLength={80}
        />

        <TextField
          label="Phone number"
          placeholder="+254 7XX XXX XXX"
          value={form.phone}
          onChangeText={(value) => updateField("phone", value)}
          keyboardType="phone-pad"
          maxLength={30}
        />

        <TextField
          label="Email address"
          placeholder="contact@example.com"
          value={form.email}
          onChangeText={(value) => updateField("email", value)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={160}
        />

        <Button
          title={editingId ? "Save changes" : "Add emergency contact"}
          onPress={() => void saveContact()}
          loading={saving}
          disabled={atLimit}
        />

        {editingId ? (
          <Button
            title="Cancel editing"
            variant="secondary"
            onPress={resetForm}
            disabled={saving}
          />
        ) : null}

        {atLimit ? (
          <AppText variant="hint">
            You have reached your account's emergency-contact limit.
          </AppText>
        ) : null}
      </Card>

      <View style={styles.listHeading}>
        <AppText variant="heading">
          Your trusted contacts
        </AppText>

        <Pressable
          accessibilityRole="button"
          onPress={() => void loadContacts(true)}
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
        <Card>
          <AppText variant="muted">
            Loading emergency contacts...
          </AppText>
        </Card>
      ) : contacts.length === 0 ? (
        <Card>
          <AppText variant="heading">
            No emergency contacts yet
          </AppText>

          <AppText variant="muted">
            Add someone you trust so their contact details are
            available when you need them.
          </AppText>
        </Card>
      ) : (
        contacts.map((contact) => (
          <Card key={contact.id}>
            <View style={styles.contactHeader}>
              <View style={styles.contactIdentity}>
                <AppText variant="heading">
                  {contact.name}
                </AppText>

                {contact.relationship ? (
                  <AppText variant="muted">
                    {contact.relationship}
                  </AppText>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => startEditing(contact)}
                hitSlop={10}
              >
                <AppText
                  style={{
                    color: c.brand,
                    fontWeight: "700",
                  }}
                >
                  Edit
                </AppText>
              </Pressable>
            </View>

            {contact.phone ? (
              <AppText variant="body">
                Phone: {contact.phone}
              </AppText>
            ) : null}

            {contact.email ? (
              <AppText variant="body">
                Email: {contact.email}
              </AppText>
            ) : null}

            <View style={styles.actions}>
              {contact.phone ? (
                <>
                  <View style={styles.action}>
                    <Button
                      title="Call"
                      onPress={() =>
                        void openContactAction("call", contact)
                      }
                    />
                  </View>

                  <View style={styles.action}>
                    <Button
                      title="SMS"
                      variant="secondary"
                      onPress={() =>
                        void openContactAction("sms", contact)
                      }
                    />
                  </View>
                </>
              ) : null}

              {contact.email ? (
                <View style={styles.action}>
                  <Button
                    title="Email"
                    variant="secondary"
                    onPress={() =>
                      void openContactAction("email", contact)
                    }
                  />
                </View>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => confirmDelete(contact)}
              style={styles.deleteAction}
            >
              <AppText
                style={{
                  color: c.dangerText,
                  fontWeight: "700",
                }}
              >
                Remove contact
              </AppText>
            </Pressable>
          </Card>
        ))
      )}

      <AppText variant="hint">
        Emergency contacts are private to your account. Calling,
        messaging and emailing always require your confirmation.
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
  formHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  listHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  contactHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  contactIdentity: {
    flex: 1,
    gap: spacing.xs,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: "28%",
  },
  deleteAction: {
    alignSelf: "flex-start",
    paddingVertical: spacing.xs,
  },
});

// File: mobile/app/(tabs)/contacts.tsx
// End of file
