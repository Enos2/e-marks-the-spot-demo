
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/safety-center.page.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   The authenticated Safety Center for emergency assistance and nearby-helper participation.
 *
 * DETAILED EXPLANATION:
 *   - Allows a member to send a help alert after explicitly sharing GPS location.
 *   - Displays and manages the member's own active and previous help requests.
 *   - Shows approximate nearby alerts and allows voluntary responses.
 *   - Displays alerts received through linked emergency contacts.
 *   - Allows the member to opt into or out of nearby-helper mode.
 *   - Displays emergency numbers supplied by the server.
 *
 * PRIVACY AND SAFETY:
 *   - Never requests location automatically.
 *   - Never displays exact coordinates for nearby alerts.
 *   - Nearby-helper mode is controlled by the member.
 *   - The server remains responsible for authorization and location disclosure.
 *   - This feature does not replace local emergency services.
 */

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  EmptyState,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import { describeError } from "../lib/api";

import {
  helpApi,
  usersApi,
  type HelpKind,
  type HelpResponseItem,
} from "../lib/endpoints";

import { getBrowserPosition } from "../lib/hooks";

import {
  formatSafetyDate,
  helpKindLabel,
  helpStatusLabel,
  isOpenHelpStatus,
  loadSafetyCenter,
  validateHelpMessage,
  type SafetyCenterData,
  type MyHelpRequest,
  type ContactHelpAlert,
} from "../lib/safety-center";

import type { PageRoute } from "../lib/page-registry";

import "../styles/safety-center.css";

export const route: PageRoute = {
  path: "/safety-center",
  access: "auth",
  title: "Safety Center",
  nav: {
    label: "Safety Center",
    order: 42,
  },
};

const HELP_KINDS: Array<{
  value: HelpKind;
  label: string;
}> = [
  { value: "lost", label: "I am lost" },
  { value: "directions", label: "I need directions" },
  { value: "medical", label: "Medical assistance" },
  { value: "safety", label: "Personal safety concern" },
];

function SectionTitle({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="safety-section-title">
      <h2>{title}</h2>
      {description ? (
        <p className="muted small">{description}</p>
      ) : null}
    </div>
  );
}

function RequestCard({
  request,
  busy,
  onOpen,
  onCancel,
  onResolve,
}: {
  request: MyHelpRequest;
  busy: boolean;
  onOpen: (id: string) => void;
  onCancel: (id: string) => void;
  onResolve: (id: string) => void;
}) {
  const open = isOpenHelpStatus(request.status);

  return (
    <article className="safety-request-card">
      <div className="safety-card-heading">
        <div>
          <span className="safety-kind">
            {helpKindLabel(request.kind)}
          </span>

          <h3>{helpStatusLabel(request.status)}</h3>
        </div>

        <span
          className={`safety-status safety-status-${request.status}`}
        >
          {request.status}
        </span>
      </div>

      {request.message ? (
        <p className="safety-message">{request.message}</p>
      ) : null}

      <div className="safety-meta">
        <span>{formatSafetyDate(request.createdAt)}</span>
        <span>
          {request.responses} response
          {request.responses === 1 ? "" : "s"}
        </span>
        <span>
          {request.notifiedContacts} contact
          {request.notifiedContacts === 1 ? "" : "s"} notified
        </span>
        <span>
          {request.notifiedHelpers} helper
          {request.notifiedHelpers === 1 ? "" : "s"} notified
        </span>
      </div>

      <div className="safety-card-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => onOpen(request.id)}
        >
          View details
        </button>

        {open ? (
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => onResolve(request.id)}
            >
              Mark resolved
            </button>

            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() => onCancel(request.id)}
            >
              Cancel alert
            </button>
          </>
        ) : null}
      </div>
    </article>
  );
}

function ContactAlertCard({
  alert,
  onOpen,
}: {
  alert: ContactHelpAlert;
  onOpen: (id: string) => void;
}) {
  return (
    <article className="safety-request-card">
      <div className="safety-card-heading">
        <div>
          <span className="safety-kind">
            {helpKindLabel(alert.kind)}
          </span>

          <h3>{alert.person}</h3>
        </div>

        <span className="safety-status safety-status-open">
          {alert.status}
        </span>
      </div>

      {alert.message ? (
        <p className="safety-message">{alert.message}</p>
      ) : null}

      <div className="safety-meta">
        <span>{formatSafetyDate(alert.createdAt)}</span>
      </div>

      <div className="safety-card-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => onOpen(alert.id)}
        >
          View alert
        </button>
      </div>
    </article>
  );
}

export default function SafetyCenterPage() {
  const [data, setData] = useState<SafetyCenterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [kind, setKind] = useState<HelpKind>("lost");
  const [message, setMessage] = useState("");

  const [helperEnabled, setHelperEnabled] = useState(false);
  const [medicalTrained, setMedicalTrained] = useState(false);
  const [helperRadius, setHelperRadius] = useState(3000);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<{
    request: Awaited<ReturnType<typeof helpApi.get>>["request"];
    responses: HelpResponseItem[];
    emergencyNumbers: Awaited<ReturnType<typeof helpApi.get>>["emergencyNumbers"];
  } | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [responseMessage, setResponseMessage] = useState("");
  const [responseEta, setResponseEta] = useState("15");

  const refresh = useCallback(async (quiet = false) => {
    if (quiet) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError(null);

    try {
      const result = await loadSafetyCenter();

      setData(result);

      if (result.helper) {
        setHelperEnabled(result.helper.enabled);
        setMedicalTrained(result.helper.medicalTrained);
        setHelperRadius(result.helper.radiusM);
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openDetails = useCallback(async (id: string) => {
    setSelectedId(id);
    setSelectedRequest(null);
    setDetailLoading(true);
    setError(null);

    try {
      const result = await helpApi.get(id);
      setSelectedRequest(result);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  async function submitHelp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const messageError = validateHelpMessage(message);

    if (messageError) {
      setError(messageError);
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      // Location is read only after the member submits this form.
      const position = await getBrowserPosition();

      const result = await helpApi.create({
        kind,
        ...(message.trim() ? { message: message.trim() } : {}),
        location: {
          lat: position.lat,
          lng: position.lng,
        },
      });

      setMessage("");

      const contactPhones = result.contactsToReach.length;

      setNotice(
        `Your alert was created. ${result.notified.contacts} contacts and ${result.notified.helpers} nearby helpers were notified.${
          contactPhones > 0
            ? ` You also have ${contactPhones} contact to reach directly.`
            : ""
        }`,
      );

      await refresh(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function changeRequestStatus(
    id: string,
    action: "cancel" | "resolve",
  ) {
    const confirmed = window.confirm(
      action === "cancel"
        ? "Cancel this help alert?"
        : "Mark this help request as resolved?",
    );

    if (!confirmed) return;

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      if (action === "cancel") {
        await helpApi.cancel(id);
        setNotice("Your help alert has been cancelled.");
      } else {
        await helpApi.resolve(id);
        setNotice("Your help request has been marked as resolved.");
      }

      if (selectedId === id) {
        setSelectedId(null);
        setSelectedRequest(null);
      }

      await refresh(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveHelperSettings() {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const result = await usersApi.setHelper({
        enabled: helperEnabled,
        radiusM: helperRadius,
        medicalTrained,
      });

      setHelperEnabled(result.helper.enabled);
      setMedicalTrained(result.helper.medicalTrained);
      setHelperRadius(result.helper.radiusM);

      setNotice(
        result.helper.enabled
          ? "Nearby-helper mode is enabled."
          : "Nearby-helper mode is disabled.",
      );

      await refresh(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function respondToAlert(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      await helpApi.respond(id, {
        ...(responseMessage.trim()
          ? { message: responseMessage.trim() }
          : {}),
        etaMinutes: Number(responseEta),
      });

      setResponseMessage("");
      setNotice("Your response has been sent.");

      await openDetails(id);
      await refresh(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function acceptResponder(
    requestId: string,
    responderId: string,
  ) {
    setBusy(true);
    setError(null);

    try {
      await helpApi.acceptResponder(requestId, responderId);

      setNotice("The responder has been accepted.");
      await openDetails(requestId);
      await refresh(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const ownRequests = data?.myRequests ?? [];
  const activeRequests = ownRequests.filter((item) =>
    isOpenHelpStatus(item.status),
  );

  const selectedIsOwnRequest = ownRequests.some(
    (item) => item.id === selectedId,
  );

  if (loading && !data) {
    return <Spinner label="Loading your Safety Center..." />;
  }

  return (
    <div className="stack safety-page">
      <PageHeader
        title="Safety Center"
        subtitle="Emergency assistance, trusted contacts and community help."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refresh(true)}
            disabled={refreshing}
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        }
      />

      <div className="safety-emergency-banner">
        <div>
          <span className="safety-emergency-icon" aria-hidden="true">
            !
          </span>
        </div>

        <div>
          <h2>Immediate danger?</h2>
          <p>
            Do not wait for an in-app response. Contact local emergency
            services or go to the nearest safe public place.
          </p>

          <div className="safety-emergency-numbers">
            {data?.emergencyNumbers.map((item) => (
              <a
                key={`${item.label}-${item.number}`}
                href={`tel:${item.number.replace(/[^\d+]/g, "")}`}
              >
                {item.label}: {item.number}
              </a>
            ))}
          </div>
        </div>
      </div>

      {error ? <Notice kind="error">{error}</Notice> : null}
      {notice ? <Notice kind="ok">{notice}</Notice> : null}

      {data?.errors.emergencyNumbers ? (
        <Notice kind="warn">
          Emergency numbers could not be loaded. Use your local emergency
          service number if you need immediate assistance.
        </Notice>
      ) : null}

      <section className="safety-panel safety-create-panel">
        <SectionTitle
          title="Request assistance"
          description="Share your current location with the help system and the contacts or helpers who are eligible to receive your alert."
        />

        <form className="safety-form" onSubmit={(event) => void submitHelp(event)}>
          <div className="field">
            <label htmlFor="safety-kind">What do you need?</label>

            <select
              id="safety-kind"
              value={kind}
              onChange={(event) =>
                setKind(event.target.value as HelpKind)
              }
              disabled={busy}
            >
              {HELP_KINDS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="safety-message">
              Additional information (optional)
            </label>

            <textarea
              id="safety-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Describe what is happening and what kind of help you need."
              disabled={busy}
            />

            <span className="muted small">
              {message.length}/500 characters
            </span>
          </div>

          <Notice kind="info">
            Your browser will ask for location permission when you submit.
            Your location is not read automatically.
          </Notice>

          <button
            type="submit"
            className="btn btn-danger"
            disabled={busy}
          >
            {busy ? "Sending alert..." : "Share location and request help"}
          </button>
        </form>
      </section>

      <section className="safety-stats">
        <article>
          <strong>{activeRequests.length}</strong>
          <span>Active requests</span>
        </article>

        <article>
          <strong>{data?.nearbyAlerts.length ?? 0}</strong>
          <span>Nearby alerts</span>
        </article>

        <article>
          <strong>{data?.contactAlerts.length ?? 0}</strong>
          <span>Contact alerts</span>
        </article>
      </section>

      <section className="safety-panel">
        <SectionTitle
          title="My help requests"
          description="Review your alerts and manage requests that are still active."
        />

        {data?.errors.myRequests ? (
          <Notice kind="warn">{data.errors.myRequests}</Notice>
        ) : null}

        {ownRequests.length === 0 ? (
          <EmptyState
            icon="🛟"
            title="No help requests yet"
          >
            Your help requests will appear here when you create one.
          </EmptyState>
        ) : (
          <div className="safety-card-list">
            {ownRequests.map((request) => (
              <RequestCard
                key={request.id}
                request={request}
                busy={busy}
                onOpen={(id) => void openDetails(id)}
                onCancel={(id) =>
                  void changeRequestStatus(id, "cancel")
                }
                onResolve={(id) =>
                  void changeRequestStatus(id, "resolve")
                }
              />
            ))}
          </div>
        )}
      </section>

      <section className="safety-panel">
        <SectionTitle
          title="Nearby people who need help"
          description="These alerts use approximate locations. Respond only when you can do so safely."
        />

        {data?.errors.nearbyAlerts ? (
          <Notice kind="warn">{data.errors.nearbyAlerts}</Notice>
        ) : null}

        {(data?.nearbyAlerts.length ?? 0) === 0 ? (
          <EmptyState
            icon="🤝"
            title="No nearby alerts"
          >
            There are no available nearby help alerts at the moment.
          </EmptyState>
        ) : (
          <div className="safety-card-list">
            {data?.nearbyAlerts.map((alert) => (
              <article
                className="safety-request-card"
                key={alert.id}
              >
                <div className="safety-card-heading">
                  <div>
                    <span className="safety-kind">
                      {helpKindLabel(alert.kind)}
                    </span>
                    <h3>
                      {alert.medical
                        ? "Medical assistance requested"
                        : "Community assistance requested"}
                    </h3>
                  </div>

                  <span className="safety-status safety-status-open">
                    {alert.status}
                  </span>
                </div>

                {alert.message ? (
                  <p className="safety-message">{alert.message}</p>
                ) : null}

                <div className="safety-meta">
                  <span>{alert.distance} away</span>
                  <span>{formatSafetyDate(alert.createdAt)}</span>
                  <span>
                    {alert.responses} response
                    {alert.responses === 1 ? "" : "s"}
                  </span>
                </div>

                <p className="safety-approximate">
                  Approximate location only. The exact location is not
                  shown unless the requester accepts your response.
                </p>

                <div className="safety-card-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void openDetails(alert.id)}
                  >
                    View details
                  </button>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || alert.iResponded}
                    onClick={() => {
                      setResponseMessage("");
                      setSelectedId(alert.id);
                      void openDetails(alert.id);
                    }}
                  >
                    {alert.iResponded
                      ? "Response sent"
                      : "Offer help"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="safety-panel">
        <SectionTitle
          title="Alerts from your contacts"
          description="Requests shared with you by people who have linked you as an emergency contact."
        />

        {data?.errors.contactAlerts ? (
          <Notice kind="warn">{data.errors.contactAlerts}</Notice>
        ) : null}

        {(data?.contactAlerts.length ?? 0) === 0 ? (
          <EmptyState
            icon="📞"
            title="No contact alerts"
          >
            Alerts from linked emergency contacts will appear here.
          </EmptyState>
        ) : (
          <div className="safety-card-list">
            {data?.contactAlerts.map((alert) => (
              <ContactAlertCard
                key={alert.id}
                alert={alert}
                onOpen={(id) => void openDetails(id)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="safety-panel">
        <SectionTitle
          title="Nearby-helper mode"
          description="Choose whether you want to receive eligible nearby help requests."
        />

        {data?.errors.helper ? (
          <Notice kind="warn">{data.errors.helper}</Notice>
        ) : null}

        <div className="safety-helper-settings">
          <label className="safety-toggle">
            <input
              type="checkbox"
              checked={helperEnabled}
              onChange={(event) =>
                setHelperEnabled(event.target.checked)
              }
              disabled={busy}
            />

            <span>
              <strong>Enable nearby-helper mode</strong>
              <small>
                Allow the system to consider you for nearby assistance.
              </small>
            </span>
          </label>

          <label className="safety-toggle">
            <input
              type="checkbox"
              checked={medicalTrained}
              onChange={(event) =>
                setMedicalTrained(event.target.checked)
              }
              disabled={busy || !helperEnabled}
            />

            <span>
              <strong>First-aid training</strong>
              <small>
                Enable this only if you have relevant first-aid training.
              </small>
            </span>
          </label>

          <div className="field">
            <label htmlFor="safety-radius">
              Helper search radius: {(
                helperRadius / 1000
              ).toFixed(1)} km
            </label>

            <input
              id="safety-radius"
              type="range"
              min={500}
              max={20000}
              step={500}
              value={helperRadius}
              onChange={(event) =>
                setHelperRadius(Number(event.target.value))
              }
              disabled={busy || !helperEnabled}
            />
          </div>

          <Notice kind="info">
            Helper mode does not make your live location public. Location
            sharing is handled through the authenticated helper system.
          </Notice>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void saveHelperSettings()}
            disabled={busy}
          >
            Save helper preferences
          </button>
        </div>
      </section>

      {selectedId ? (
        <section className="safety-detail-panel">
          <div className="safety-detail-heading">
            <div>
              <h2>Help request details</h2>
              <p className="muted small">
                Information available to your account for this request.
              </p>
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setSelectedId(null);
                setSelectedRequest(null);
              }}
            >
              Close
            </button>
          </div>

          {detailLoading ? (
            <Spinner label="Loading request details..." />
          ) : null}

          {selectedRequest ? (
            <>
              <div className="safety-detail-summary">
                <strong>
                  {helpKindLabel(selectedRequest.request.kind)}
                </strong>

                <span>
                  {helpStatusLabel(selectedRequest.request.status)}
                </span>

                {selectedRequest.request.message ? (
                  <p>{selectedRequest.request.message}</p>
                ) : null}

                <span className="muted small">
                  Created {formatSafetyDate(
                    selectedRequest.request.createdAt,
                  )}
                </span>
              </div>

              {selectedRequest.request.location.approximate ? (
                <Notice kind="info">
                  This is an approximate location. The requester has not
                  shared their exact position with you.
                </Notice>
              ) : null}

              <h3>Responses</h3>

              {selectedRequest.responses.length === 0 ? (
                <p className="muted small">
                  No responses have been received yet.
                </p>
              ) : (
                <div className="safety-card-list">
                  {selectedRequest.responses.map((response) => (
                    <article
                      className="safety-response-card"
                      key={response.responderId}
                    >
                      <strong>{response.displayName}</strong>

                      {response.message ? (
                        <p>{response.message}</p>
                      ) : null}

                      <div className="safety-meta">
                        <span>
                          {response.etaMinutes !== null
                            ? `Estimated arrival: ${response.etaMinutes} minutes`
                            : "Arrival time not provided"}
                        </span>

                        {response.medicalTrained ? (
                          <span>First-aid trained</span>
                        ) : null}
                      </div>

                      {selectedIsOwnRequest &&
                      !response.accepted &&
                      isOpenHelpStatus(
                        selectedRequest.request.status,
                      ) ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() =>
                            void acceptResponder(
                              selectedId,
                              response.responderId,
                            )
                          }
                        >
                          Accept responder
                        </button>
                      ) : null}

                      {response.accepted ? (
                        <span className="safety-accepted">
                          Accepted responder
                        </span>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}

              {!selectedIsOwnRequest &&
              isOpenHelpStatus(selectedRequest.request.status) ? (
                <div className="safety-offer-form">
                  <h3>Offer assistance</h3>

                  <div className="field">
                    <label htmlFor="safety-response-message">
                      Message (optional)
                    </label>

                    <textarea
                      id="safety-response-message"
                      rows={2}
                      maxLength={300}
                      value={responseMessage}
                      onChange={(event) =>
                        setResponseMessage(event.target.value)
                      }
                      placeholder="Tell the person how you can help."
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="safety-response-eta">
                      Estimated arrival time
                    </label>

                    <select
                      id="safety-response-eta"
                      value={responseEta}
                      onChange={(event) =>
                        setResponseEta(event.target.value)
                      }
                    >
                      <option value="5">5 minutes</option>
                      <option value="10">10 minutes</option>
                      <option value="15">15 minutes</option>
                      <option value="20">20 minutes</option>
                      <option value="30">30 minutes</option>
                      <option value="45">45 minutes</option>
                      <option value="60">60 minutes</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void respondToAlert(selectedId)}
                  >
                    Send offer to help
                  </button>
                </div>
              ) : null}

              <p className="muted small">
                Never put yourself in danger. If the situation is unsafe,
                contact emergency services instead of approaching.
              </p>
            </>
          ) : null}
        </section>
      ) : null}

      <p className="safety-footer-note">
        E Marks the Spot community assistance is not a replacement for
        emergency services. Always use your judgement and prioritise
        personal safety.
      </p>
    </div>
  );
}

// File: web/src/pages/safety-center.page.tsx
// End of file
