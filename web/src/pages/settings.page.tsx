/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/settings.page.tsx
 * STATUS: UPDATED - Improved account privacy dashboard.
 *
 * PURPOSE:
 *   Manage profile information, privacy defaults, blocked accounts,
 *   emergency contacts, helper mode, security and personal data.
 *
 * PRIVACY:
 *   - Default visibility for newly created marks.
 *   - Follow approval policy.
 *   - Blocked account management.
 *
 * CONNECTS TO:
 *   lib/endpoints.ts, lib/collections-api.ts, lib/api.ts,
 *   lib/auth.tsx, components/ui.tsx.
 */
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Avatar, Notice, PageHeader, Spinner, Tabs } from "../components/ui";
import { authApi, describeError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { collectionsApi } from "../lib/collections-api";
import {
  socialApi,
  uploadAvatar,
  usersApi,
  type ContactInput,
  type EmergencyContact,
  type HelpKind,
  type MyProfile,
  type Visibility,
} from "../lib/endpoints";
import { VISIBILITY_LABEL, formatDateTime, timeAgo } from "../lib/format";
import { getBrowserPosition, useAsync } from "../lib/hooks";
import type { PageRoute } from "../lib/page-registry";
import "../styles/pages.css";

export const route: PageRoute = {
  path: "/settings",
  access: "auth",
  title: "Settings",
};

type TabId = "profile" | "privacy" | "safety" | "security" | "data";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "profile", label: "Profile" },
  { id: "privacy", label: "Privacy" },
  { id: "safety", label: "Safety" },
  { id: "security", label: "Security" },
  { id: "data", label: "My data" },
];

const KINDS: Array<{ kind: HelpKind; label: string }> = [
  { kind: "lost", label: "I am lost" },
  { kind: "directions", label: "Directions" },
  { kind: "medical", label: "Medical" },
  { kind: "safety", label: "Safety" },
];

/* ------------------------------------------------------------------ */
/* Profile                                                              */
/* ------------------------------------------------------------------ */

function ProfileSection({
  profile,
  onChanged,
}: {
  profile: MyProfile;
  onChanged: () => void;
}) {
  const { refreshUser } = useAuth();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      await usersApi.updateMe({
        displayName: displayName.trim(),
        bio: bio.trim() ? bio.trim() : null,
      });

      setMessage("Your profile has been updated.");
      onChanged();
      void refreshUser();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function changePicture(file: File | undefined) {
    if (!file) return;

    setError(null);
    setBusy(true);

    try {
      await uploadAvatar(file);
      setMessage("Profile picture updated.");
      onChanged();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);

    try {
      await authApi.resendVerification();
      setResent(true);
    } catch (err) {
      setError(describeError(err));
    }
  }

  return (
    <div className="card settings-card">
      <h2>Your profile</h2>

      {message ? <Notice kind="ok">{message}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      <div className="avatar-edit">
        <Avatar
          person={{
            displayName: profile.displayName,
            avatarUrl: profile.avatarUrl,
          }}
          size={80}
        />

        <div className="field">
          <label htmlFor="avatar-file">Profile picture</label>
          <input
            id="avatar-file"
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              void changePicture(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <form className="form" onSubmit={save}>
        <div className="field">
          <label htmlFor="set-name">Display name</label>
          <input
            id="set-name"
            type="text"
            maxLength={60}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="set-bio">About you</label>
          <textarea
            id="set-bio"
            rows={3}
            maxLength={500}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={busy || !displayName.trim()}
        >
          {busy ? "Saving..." : "Save changes"}
        </button>
      </form>

      <div className="settings-row">
        <div>
          <strong>Username</strong>
          <div className="muted">@{profile.username}</div>
        </div>

        <Link to={`/u/${profile.username}`} className="btn btn-secondary">
          View my profile
        </Link>
      </div>

      <div className="settings-row">
        <div>
          <strong>Email</strong>
          <div className="muted">{profile.email}</div>
        </div>

        {profile.emailVerified ? (
          <span className="badge">Verified</span>
        ) : resent ? (
          <span className="muted small">Sent! Check your inbox.</span>
        ) : (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void resend()}
          >
            Verify email
          </button>
        )}
      </div>

      <div className="settings-row">
        <div>
          <strong>Appearance</strong>
          <div className="muted">
            Choose Heritage, Sunrise, Midnight or Auto.
          </div>
        </div>

        <Link to="/appearance" className="btn btn-secondary">
          Change theme
        </Link>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Privacy dashboard                                                    */
/* ------------------------------------------------------------------ */

function PrivacySection({
  profile,
  onChanged,
}: {
  profile: MyProfile;
  onChanged: () => void;
}) {
  const [visibility, setVisibility] = useState<Visibility>(
    profile.defaultVisibility,
  );

  const [followPolicy, setFollowPolicy] = useState<"open" | "approval">(
    profile.followPolicy,
  );

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const blocks = useAsync(() => socialApi.blocks(), []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      await usersApi.updateMe({
        defaultVisibility: visibility,
        followPolicy,
      });

      setMessage("Your privacy preferences have been saved.");
      onChanged();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function unblock(id: string) {
    setError(null);

    try {
      await socialApi.unblock(id);
      setMessage("Account unblocked.");
      blocks.reload();
    } catch (err) {
      setError(describeError(err));
    }
  }

  const visibilityOptions: Array<{
    value: Visibility;
    title: string;
    description: string;
  }> = [
    {
      value: "private",
      title: "Only me",
      description: "New marks are private to your account.",
    },
    {
      value: "friends",
      title: "Friends",
      description: "New marks are visible to your friends.",
    },
    {
      value: "public",
      title: "Everyone",
      description: "New marks can be discovered publicly.",
    },
  ];

  return (
    <div className="stack">
      <div className="card settings-card">
        <h2>Privacy dashboard</h2>

        <p className="muted">
          Control how people interact with you and the default visibility of
          places and memories you share.
        </p>

        {message ? <Notice kind="ok">{message}</Notice> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}

        <form className="form" onSubmit={save}>
          <div className="stack">
            <div>
              <h3>Default mark visibility</h3>
              <p className="muted small">
                This applies to new marks only. Existing marks keep their
                individual visibility settings.
              </p>
            </div>

            <div className="stack">
              {visibilityOptions.map((option) => (
                <label
                  className="settings-row"
                  key={option.value}
                  style={{
                    cursor: "pointer",
                    alignItems: "center",
                    gap: "1rem",
                  }}
                >
                  <input
                    type="radio"
                    name="default-visibility"
                    value={option.value}
                    checked={visibility === option.value}
                    onChange={() => setVisibility(option.value)}
                  />

                  <div style={{ flex: 1 }}>
                    <strong>{option.title}</strong>
                    <div className="muted small">
                      {option.description}
                    </div>
                  </div>

                  {visibility === option.value ? (
                    <span className="badge">Selected</span>
                  ) : null}
                </label>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="set-follow">
              Who can follow your account?
            </label>

            <select
              id="set-follow"
              value={followPolicy}
              onChange={(e) =>
                setFollowPolicy(e.target.value as "open" | "approval")
              }
            >
              <option value="approval">Only people I approve</option>
              <option value="open">Anyone</option>
            </select>

            <span className="hint">
              Approval mode lets you review follow requests before someone
              becomes your follower.
            </span>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy}
          >
            {busy ? "Saving..." : "Save privacy settings"}
          </button>
        </form>
      </div>

      <div className="card settings-card">
        <h2>Blocked accounts</h2>

        <p className="muted">
          Blocked accounts cannot interact with you normally or view your
          content through the app. Blocking also removes existing follow
          relationships.
        </p>

        {blocks.loading && !blocks.data ? (
          <Spinner label="Loading blocked accounts..." />
        ) : null}

        {blocks.error ? (
          <Notice kind="error">{blocks.error}</Notice>
        ) : null}

        {blocks.data && blocks.data.items.length === 0 ? (
          <div className="empty-state">
            <h3>No blocked accounts</h3>
            <p className="muted">
              Accounts you block will appear here. You can unblock them at
              any time.
            </p>
          </div>
        ) : null}

        {blocks.data?.items.map((person) => (
          <div className="person-row" key={person.id}>
            <Avatar person={person} size={42} />

            <div style={{ flex: 1 }}>
              <strong>{person.displayName}</strong>
              <div className="muted small">@{person.username}</div>
              <div className="muted small">
                Blocked {timeAgo(person.blockedAt)}
              </div>
            </div>

            <Link
              to={`/u/${person.username}`}
              className="btn btn-ghost"
            >
              Profile
            </Link>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void unblock(person.id)}
            >
              Unblock
            </button>
          </div>
        ))}
      </div>

      <div className="card settings-card">
        <h2>More privacy controls</h2>

        <div className="settings-row">
          <div>
            <strong>Your followers and following</strong>
            <div className="muted small">
              Manage follow relationships and pending requests.
            </div>
          </div>

          <Link to="/connections" className="btn btn-secondary">
            Manage connections
          </Link>
        </div>

        <div className="settings-row">
          <div>
            <strong>Location sharing</strong>
            <div className="muted small">
              Individual marks have their own location visibility controls.
            </div>
          </div>

          <Link to="/map" className="btn btn-secondary">
            Explore map
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Safety: emergency contacts and helper mode                           */
/* ------------------------------------------------------------------ */

function ContactForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial?: EmergencyContact;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [relationship, setRelationship] = useState(
    initial?.relationship ?? "",
  );
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [linked, setLinked] = useState(initial?.linkedUsername ?? "");
  const [kinds, setKinds] = useState<HelpKind[]>(
    initial?.notifyKinds ?? ["lost", "medical", "safety"],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleKind(kind: HelpKind) {
    setKinds((previous) =>
      previous.includes(kind)
        ? previous.filter((item) => item !== kind)
        : [...previous, kind],
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Please enter the contact's name.");
      return;
    }

    if (!phone.trim() && !email.trim() && !linked.trim()) {
      setError("Add a phone number, an email or an app username.");
      return;
    }

    if (kinds.length === 0) {
      setError("Choose at least one kind of alert.");
      return;
    }

    const input: ContactInput = {
      name: name.trim(),
      ...(relationship.trim()
        ? { relationship: relationship.trim() }
        : {}),
      ...(phone.trim()
        ? { phone: phone.trim().replace(/[\s-]/g, "") }
        : {}),
      ...(email.trim() ? { email: email.trim() } : {}),
      ...(linked.trim()
        ? { linkedUsername: linked.trim().replace(/^@/, "") }
        : {}),
      notifyKinds: kinds,
    };

    setBusy(true);

    try {
      if (initial) {
        await usersApi.updateContact(initial.id, input);
      } else {
        await usersApi.addContact(input);
      }

      onSaved();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} noValidate>
      <strong>{initial ? "Edit contact" : "Add an emergency contact"}</strong>

      {error ? <Notice kind="error">{error}</Notice> : null}

      <div className="row">
        <div className="field grow">
          <label htmlFor="c-name">Name</label>
          <input
            id="c-name"
            type="text"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="field grow">
          <label htmlFor="c-rel">Relationship (optional)</label>
          <input
            id="c-rel"
            type="text"
            maxLength={40}
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            placeholder="Sister, friend..."
          />
        </div>
      </div>

      <div className="row">
        <div className="field grow">
          <label htmlFor="c-phone">Phone</label>
          <input
            id="c-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+254712345678"
          />
        </div>

        <div className="field grow">
          <label htmlFor="c-email">Email</label>
          <input
            id="c-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field grow">
          <label htmlFor="c-linked">App username</label>
          <input
            id="c-linked"
            type="text"
            value={linked}
            onChange={(e) => setLinked(e.target.value)}
            placeholder="their username"
          />
        </div>
      </div>

      <div className="stack">
        <span className="small">Send this person alerts for:</span>

        <div className="row">
          {KINDS.map((item) => (
            <label className="checkbox-row" key={item.kind}>
              <input
                type="checkbox"
                checked={kinds.includes(item.kind)}
                onChange={() => toggleKind(item.kind)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="row">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={busy}
        >
          {busy ? "Saving..." : "Save contact"}
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function ContactsPanel() {
  const contacts = useAsync(() => usersApi.contacts(), []);
  const [editing, setEditing] = useState<EmergencyContact | "new" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  async function remove(id: string) {
    if (!window.confirm("Remove this contact?")) return;

    try {
      await usersApi.deleteContact(id);
      contacts.reload();
    } catch (err) {
      setError(describeError(err));
    }
  }

  return (
    <div className="card settings-card">
      <h2>Emergency contacts</h2>

      <p className="muted">
        When you press the "I am lost" button, these people are alerted first.
        Phone numbers and emails are stored encrypted.
      </p>

      {error ? <Notice kind="error">{error}</Notice> : null}

      {contacts.loading && !contacts.data ? (
        <Spinner label="Loading..." />
      ) : null}

      {contacts.data?.items.map((contact) => (
        <div className="settings-row" key={contact.id}>
          <div>
            <strong>{contact.name}</strong>

            {contact.relationship ? (
              <span className="muted"> · {contact.relationship}</span>
            ) : null}

            <div className="muted small">
              {[
                contact.phone,
                contact.email,
                contact.linkedUsername
                  ? `@${contact.linkedUsername} (in the app)`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>

            <div className="muted small">
              Alerts: {contact.notifyKinds.join(", ")}
            </div>
          </div>

          <div className="row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setEditing(contact)}
            >
              Edit
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void remove(contact.id)}
            >
              Remove
            </button>
          </div>
        </div>
      ))}

      {contacts.data && contacts.data.items.length === 0 && editing === null ? (
        <p className="muted">No contacts yet. Add at least one person you trust.</p>
      ) : null}

      {editing ? (
        <ContactForm
          key={editing === "new" ? "new" : editing.id}
          {...(editing !== "new" ? { initial: editing } : {})}
          onSaved={() => {
            setEditing(null);
            contacts.reload();
          }}
          onCancel={() => setEditing(null)}
        />
      ) : contacts.data && contacts.data.items.length < contacts.data.max ? (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setEditing("new")}
        >
          + Add a contact
        </button>
      ) : null}
    </div>
  );
}

function HelperPanel() {
  const helper = useAsync(() => usersApi.helper(), []);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [radius, setRadius] = useState<number | null>(null);
  const [trained, setTrained] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const current = helper.data?.helper;
  const isEnabled = enabled ?? current?.enabled ?? false;
  const radiusM = radius ?? current?.radiusM ?? 3000;
  const isTrained = trained ?? current?.medicalTrained ?? false;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      await usersApi.setHelper({
        enabled: isEnabled,
        radiusM,
        medicalTrained: isTrained,
      });

      setMessage(isEnabled ? "Helper mode is on." : "Helper mode is off.");
      helper.reload();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function shareLocation() {
    setError(null);
    setMessage(null);

    try {
      const position = await getBrowserPosition();

      await usersApi.helperLocation({
        lat: position.lat,
        lng: position.lng,
        accuracy: position.accuracy,
      });

      setMessage(
        "Your location was shared. Alerts near you can now reach you for the next 30 minutes.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : describeError(err),
      );
    }
  }

  return (
    <form className="card settings-card" onSubmit={save}>
      <h2>Helper mode</h2>

      <p className="muted">
        Turn this on to be told when someone nearby needs help. You see only
        an approximate position until that person accepts your offer. It is
        OFF by default and you can turn it off at any time.
      </p>

      {message ? <Notice kind="ok">{message}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />

        <span>
          <strong>I am willing to help people nearby</strong>
        </span>
      </label>

      {isEnabled ? (
        <>
          <div className="field">
            <label htmlFor="helper-radius">
              Alert me for people within
            </label>

            <select
              id="helper-radius"
              value={radiusM}
              onChange={(e) => setRadius(Number(e.target.value))}
            >
              {[1000, 3000, 5000, 10_000, 20_000].map((meters) => (
                <option key={meters} value={meters}>
                  {meters / 1000} km
                </option>
              ))}
            </select>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isTrained}
              onChange={(e) => setTrained(e.target.checked)}
            />
            <span>I have first-aid training</span>
          </label>
        </>
      ) : null}

      <div className="row">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={busy}
        >
          {busy ? "Saving..." : "Save helper settings"}
        </button>

        {isEnabled && current?.enabled ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void shareLocation()}
          >
            Share my location now
          </button>
        ) : null}
      </div>

      {current?.lastSeenAt ? (
        <span className="muted small">
          Last location shared {timeAgo(current.lastSeenAt)}.
        </span>
      ) : null}
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Security                                                             */
/* ------------------------------------------------------------------ */

function TwoFactorPanel() {
  const { refreshUser } = useAuth();
  const status = useAsync(() => authApi.twoFactorStatus(), []);
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);

  async function run(action: "disable" | "codes", event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      if (action === "disable") {
        await authApi.twoFactorDisable(password, otp.trim());
        setMessage("Two-factor login is now off.");
        void refreshUser();
      } else {
        setCodes(
          (await authApi.newRecoveryCodes(password, otp.trim()))
            .recoveryCodes,
        );

        setMessage(
          "New backup codes created. The old ones no longer work. Save these now: they are shown only once.",
        );
      }

      setPassword("");
      setOtp("");
      status.reload();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card settings-card">
      <h2>Two-factor login</h2>

      {status.loading && !status.data ? (
        <Spinner label="Loading..." />
      ) : null}

      {message ? <Notice kind="ok">{message}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      {status.data && !status.data.enabled ? (
        <>
          <p className="muted">
            Add a second step when you sign in: a 6-digit code from an
            authenticator app on your phone. It protects your account even
            if your password leaks.
          </p>

          <Link
            to="/two-factor-setup"
            className="btn btn-primary"
            style={{ justifySelf: "start" }}
          >
            Turn on two-factor login
          </Link>
        </>
      ) : null}

      {status.data?.enabled ? (
        <>
          <p className="muted">
            Two-factor login is ON. You have {status.data.recoveryCodesLeft}{" "}
            backup code{status.data.recoveryCodesLeft === 1 ? "" : "s"} left.
            {status.data.requiredForYou
              ? " It is required for your admin account."
              : ""}
          </p>

          <div className="stack">
            <div className="row">
              <div className="field grow">
                <label htmlFor="tf-password">Your password</label>
                <input
                  id="tf-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="field grow">
                <label htmlFor="tf-otp">
                  Code from your app (or a backup code)
                </label>
                <input
                  id="tf-otp"
                  type="text"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
              </div>
            </div>

            <div className="row">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || !password || otp.trim().length < 6}
                onClick={(e) => void run("codes", e)}
              >
                Get new backup codes
              </button>

              {!status.data.requiredForYou ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy || !password || otp.trim().length < 6}
                  onClick={(e) => void run("disable", e)}
                >
                  Turn off two-factor login
                </button>
              ) : null}
            </div>
          </div>

          {codes ? (
            <div className="recovery-grid">
              {codes.map((code) => (
                <span className="code-box" key={code}>
                  {code}
                </span>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function PasswordPanel({ twoFactor }: { twoFactor: boolean }) {
  const { acceptSession } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (next.length < 10) {
      setError("The new password must be at least 10 characters long.");
      return;
    }

    if (next !== confirm) {
      setError("The two new passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      const session = await authApi.changePassword({
        currentPassword: current,
        newPassword: next,
        ...(twoFactor && otp.trim() ? { otp: otp.trim() } : {}),
      });

      acceptSession(session);
      setMessage("Password changed. You were signed out of your other devices.");
      setCurrent("");
      setNext("");
      setConfirm("");
      setOtp("");
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card settings-card" onSubmit={submit} noValidate>
      <h2>Change password</h2>

      {message ? <Notice kind="ok">{message}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      <div className="field">
        <label htmlFor="pw-current">Current password</label>
        <input
          id="pw-current"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
      </div>

      <div className="field">
        <label htmlFor="pw-new">New password</label>
        <input
          id="pw-new"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
        />
        <span className="hint">
          At least 10 characters. Avoid common passwords and your own name.
        </span>
      </div>

      <div className="field">
        <label htmlFor="pw-confirm">Confirm new password</label>
        <input
          id="pw-confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
      </div>

      {twoFactor ? (
        <div className="field">
          <label htmlFor="pw-otp">Code from your authenticator app</label>
          <input
            id="pw-otp"
            type="text"
            autoComplete="one-time-code"
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            required
          />
        </div>
      ) : null}

      <button
        type="submit"
        className="btn btn-primary"
        disabled={busy || !current || !next}
      >
        {busy ? "Saving..." : "Change password"}
      </button>
    </form>
  );
}

function DevicesPanel() {
  const { logout } = useAuth();
  const sessions = useAsync(() => usersApi.sessions(), []);
  const [error, setError] = useState<string | null>(null);

  async function revoke(id: string) {
    try {
      await usersApi.revokeSession(id);
      sessions.reload();
    } catch (err) {
      setError(describeError(err));
    }
  }

  async function everywhere() {
    if (!window.confirm("Sign out of every device, including this one?")) {
      return;
    }

    try {
      await authApi.logoutAll();
    } catch {
      // Signing out locally still happens below.
    }

    await logout();
  }

  return (
    <div className="card settings-card">
      <h2>Devices signed in</h2>

      {error ? <Notice kind="error">{error}</Notice> : null}

      {sessions.loading && !sessions.data ? (
        <Spinner label="Loading..." />
      ) : null}

      {sessions.data?.items.map((session) => (
        <div className="settings-row" key={session.id}>
          <div>
            <strong>
              {(session.device ?? "Unknown device").slice(0, 70)}
            </strong>

            <div className="muted small">
              {session.ipHint ? `${session.ipHint} · ` : ""}
              last active {timeAgo(session.lastActive)} (
              {formatDateTime(session.lastActive)})
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void revoke(session.id)}
          >
            Sign out this device
          </button>
        </div>
      ))}

      <button
        type="button"
        className="btn btn-danger"
        style={{ justifySelf: "start" }}
        onClick={() => void everywhere()}
      >
        Sign out everywhere
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* My data                                                              */
/* ------------------------------------------------------------------ */

function DataSection() {
  const { logout } = useAuth();
  const [exportPassword, setExportPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const data = await usersApi.exportData(exportPassword);

      let collections: unknown = [];

      try {
        collections = (await collectionsApi.exportMine()).collections;
      } catch {
        collections = [];
      }

      const file = {
        ...(data as Record<string, unknown>),
        collections,
      };

      const blob = new Blob([JSON.stringify(file, null, 2)], {
        type: "application/json",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "emarksthespot-my-data.json";
      link.click();

      URL.revokeObjectURL(url);

      setMessage("Your data file was downloaded.");
      setExportPassword("");
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    try {
      await usersApi.deleteAccount(deletePassword);
      await logout();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <>
      {message ? <Notice kind="ok">{message}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      <form className="card settings-card" onSubmit={download}>
        <h2>Download my data</h2>

        <p className="muted">
          Get a file with everything E Marks the Spot holds about you:
          your profile, marks and trails, collections, comments, likes,
          follows, contacts and hunt activity.
        </p>

        <div className="field">
          <label htmlFor="export-password">Your password</label>
          <input
            id="export-password"
            type="password"
            autoComplete="current-password"
            value={exportPassword}
            onChange={(e) => setExportPassword(e.target.value)}
            required
          />
        </div>

        <button
          type="submit"
          className="btn btn-secondary"
          style={{ justifySelf: "start" }}
          disabled={busy || !exportPassword}
        >
          Download my data
        </button>
      </form>

      <form
        className="card settings-card danger-zone"
        onSubmit={deleteAccount}
      >
        <h2>Delete my account</h2>

        <p className="muted">
          Your account and everything you shared is hidden at once, and you
          are signed out everywhere. After 30 days it is erased for good,
          including your photos. Admin accounts must be removed by a super
          admin.
        </p>

        <div className="field">
          <label htmlFor="delete-password">Your password</label>
          <input
            id="delete-password"
            type="password"
            autoComplete="current-password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="delete-typed">Type DELETE to confirm</label>
          <input
            id="delete-typed"
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          className="btn btn-danger"
          style={{ justifySelf: "start" }}
          disabled={busy || typed !== "DELETE" || !deletePassword}
        >
          Delete my account
        </button>
      </form>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export default function SettingsPage() {
  const [tab, setTab] = useState<TabId>("profile");
  const me = useAsync(() => usersApi.me(), []);

  if (me.loading && !me.data) {
    return <Spinner label="Loading your settings..." />;
  }

  if (me.error || !me.data) {
    return (
      <Notice kind="error">
        {me.error ?? "Your settings could not be loaded."}
      </Notice>
    );
  }

  const profile = me.data.user;

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Your profile, privacy, safety and security."
      />

      <Tabs<TabId> tabs={TABS} active={tab} onChange={setTab} />

      {tab === "profile" ? (
        <ProfileSection
          key={profile.displayName + (profile.avatarUrl ?? "")}
          profile={profile}
          onChanged={me.reload}
        />
      ) : null}

      {tab === "privacy" ? (
        <PrivacySection profile={profile} onChanged={me.reload} />
      ) : null}

      {tab === "safety" ? (
        <>
          <ContactsPanel />
          <HelperPanel />
        </>
      ) : null}

      {tab === "security" ? (
        <>
          <TwoFactorPanel />
          <PasswordPanel twoFactor={profile.twoFactorEnabled} />
          <DevicesPanel />
        </>
      ) : null}

      {tab === "data" ? <DataSection /> : null}
    </>
  );
}

// File: web/src/pages/settings.page.tsx
// End of file