
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/pages/collection-detail.page.tsx
 * STATUS: UPDATED - collection activity timeline integrated.
 *
 * PURPOSE:
 *   Displays a collection, its marks, its activity timeline, and the tools
 *   available to its owner and accepted collaborators.
 *
 * FEATURES:
 *   - Owners and accepted collaborators can add and remove marks.
 *   - Only owners can edit or delete collections.
 *   - Only owners can manage collaborators.
 *   - Non-owners can report collections.
 *   - Public collections can be shared.
 *   - Supports mark pagination and search when adding marks.
 *   - Displays paginated collection activity.
 *   - Preserves moderation notices and collection privacy.
 *
 * CONNECTS TO:
 *   lib/collections-api.ts
 *   lib/endpoints.ts
 *   components/MarkCard.tsx
 *   components/CollectionForm.tsx
 *   components/CollectionCollaboration.tsx
 *   components/CollectionActivity.tsx
 *   components/ui.tsx
 */

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";

import CollectionForm, {
  buildCollectionPatch,
  valuesFromCollection,
  type CollectionFormValues,
} from "../components/CollectionForm";

import MarkCard from "../components/MarkCard";

import {
  CollectionCollaborationPanel,
} from "../components/CollectionCollaboration";

import CollectionActivity from "../components/CollectionActivity";

import {
  EmptyState,
  LoadMore,
  Modal,
  Notice,
  PageHeader,
  Spinner,
} from "../components/ui";

import { describeError } from "../lib/api";

import {
  collectionsApi,
  type Collection,
} from "../lib/collections-api";

import {
  marksApi,
  type PublicMark,
} from "../lib/endpoints";

import {
  VISIBILITY_LABEL,
  categoryEmoji,
} from "../lib/format";

import type { PageRoute } from "../lib/page-registry";

import "../styles/collections.css";

export const route: PageRoute = {
  path: "/collections/:id",
  access: "auth",
  title: "Collection",
};

type CollaborationCollection = Collection & {
  isCollaborator?: boolean;
};

function AddMarksModal({
  collectionId,
  onClose,
  onAdded,
}: {
  collectionId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<PublicMark[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());

  async function load(cursor?: string) {
    setLoading(true);

    try {
      const page = await marksApi.mine({
        limit: 20,
        ...(q ? { q } : {}),
        ...(cursor ? { cursor } : {}),
      });

      setItems((previous) =>
        cursor
          ? [...previous, ...page.items]
          : page.items,
      );

      setNext(page.nextCursor);
      setError(null);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setItems([]);
    setNext(null);
    void load();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  async function add(markId: string) {
    setError(null);

    try {
      await collectionsApi.addMark(collectionId, markId);

      setAdded((previous) => {
        const updated = new Set(previous);
        updated.add(markId);
        return updated;
      });

      onAdded();
    } catch (err) {
      setError(describeError(err));
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQ(input.trim());
  }

  return (
    <Modal
      open
      title="Add marks"
      onClose={onClose}
      wide
    >
      <div className="stack">
        <form
          className="row"
          onSubmit={search}
          style={{ flexWrap: "nowrap" }}
        >
          <input
            type="search"
            className="grow"
            value={input}
            onChange={(event) =>
              setInput(event.target.value)
            }
            placeholder="Search your marks"
            aria-label="Search your marks"
          />

          <button
            type="submit"
            className="btn btn-secondary"
          >
            Search
          </button>
        </form>

        {error ? (
          <Notice kind="error">
            {error}
          </Notice>
        ) : null}

        {loading && items.length === 0 ? (
          <Spinner label="Loading your marks..." />
        ) : null}

        {!loading && items.length === 0 && !error ? (
          <p className="muted">
            No marks found.
          </p>
        ) : null}

        <div>
          {items.map((mark) => (
            <div
              className="collection-pick"
              key={mark.id}
            >
              <span style={{ fontSize: "1.4rem" }}>
                {categoryEmoji(mark.category)}
              </span>

              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <strong>{mark.title}</strong>
                <br />
                <span className="muted small">
                  {VISIBILITY_LABEL[mark.visibility]}
                </span>
              </span>

              {added.has(mark.id) ? (
                <span className="badge">
                  Added ✓
                </span>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void add(mark.id)}
                >
                  Add
                </button>
              )}
            </div>
          ))}
        </div>

        <LoadMore
          hasMore={next !== null}
          loading={loading}
          onClick={() =>
            void load(next ?? undefined)
          }
        />
      </div>
    </Modal>
  );
}

function ReportModal({
  collectionId,
  onClose,
}: {
  collectionId: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setError(null);

    if (reason.trim().length < 3) {
      setError(
        "Please explain the problem in a few words.",
      );
      return;
    }

    setBusy(true);

    try {
      await collectionsApi.report(
        collectionId,
        reason.trim(),
      );

      setSent(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Report this collection"
      onClose={onClose}
    >
      {sent ? (
        <div className="stack">
          <Notice kind="ok">
            Thank you. The moderators will look at it.
            The owner is not told who reported it.
          </Notice>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={submit}
          noValidate
        >
          {error ? (
            <Notice kind="error">
              {error}
            </Notice>
          ) : null}

          <div className="field">
            <label htmlFor="col-report">
              What is wrong with it?
            </label>

            <textarea
              id="col-report"
              rows={4}
              maxLength={1000}
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
              }
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy}
          >
            {busy ? "Sending..." : "Send report"}
          </button>
        </form>
      )}
    </Modal>
  );
}

export default function CollectionDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();

  const [collection, setCollection] =
    useState<Collection | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] =
    useState<string | null>(null);

  const [message, setMessage] =
    useState<string | null>(null);

  const [marks, setMarks] = useState<PublicMark[]>([]);
  const [marksNext, setMarksNext] =
    useState<string | null>(null);

  const [marksLoading, setMarksLoading] =
    useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] =
    useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadCollection = useCallback(async () => {
    try {
      const result = await collectionsApi.get(id);

      setCollection(result.collection);
      setError(null);
    } catch (err) {
      setCollection(null);
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadMarks = useCallback(async (
    cursor?: string,
  ) => {
    setMarksLoading(true);

    try {
      const page = await collectionsApi.marks(id, {
        limit: 12,
        ...(cursor ? { cursor } : {}),
      });

      setMarks((previous) =>
        cursor
          ? [...previous, ...page.items]
          : page.items,
      );

      setMarksNext(page.nextCursor);
    } catch (err) {
      setMessage(describeError(err));
    } finally {
      setMarksLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    setMarks([]);
    setMarksNext(null);
    setMessage(null);

    void loadCollection();
    void loadMarks();
  }, [id, loadCollection, loadMarks]);

  async function saveEdit(
    values: CollectionFormValues,
  ) {
    setEditError(null);
    setEditBusy(true);

    try {
      const result = await collectionsApi.update(
        id,
        buildCollectionPatch(values),
      );

      setCollection(result.collection);
      setEditOpen(false);
    } catch (err) {
      setEditError(describeError(err));
    } finally {
      setEditBusy(false);
    }
  }

  async function deleteCollection() {
    if (
      !collection ||
      !window.confirm(
        `Delete the collection "${collection.title}"? Your marks are kept.`,
      )
    ) {
      return;
    }

    try {
      await collectionsApi.remove(id);
      navigate("/collections", { replace: true });
    } catch (err) {
      setMessage(describeError(err));
    }
  }

  async function removeMark(markId: string) {
    try {
      await collectionsApi.removeMark(id, markId);

      setMarks((previous) =>
        previous.filter(
          (mark) => mark.id !== markId,
        ),
      );

      void loadCollection();
    } catch (err) {
      setMessage(describeError(err));
    }
  }

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);

      window.setTimeout(
        () => setCopied(false),
        2500,
      );
    } catch {
      setMessage(
        "Unable to copy the link. Please copy it manually.",
      );
    }
  }

  if (loading && !collection) {
    return (
      <Spinner label="Opening the collection..." />
    );
  }

  if (error || !collection) {
    return (
      <EmptyState
        icon="📂"
        title="Collection not found"
        action={
          <Link
            to="/collections"
            className="btn btn-primary"
          >
            Back to collections
          </Link>
        }
      >
        {error ??
          "It may be private, or it may have been deleted."}
      </EmptyState>
    );
  }

  const collaborationCollection =
    collection as CollaborationCollection;

  const isOwner = collection.isMine;

  const isCollaborator =
    collaborationCollection.isCollaborator === true;

  const canManageMarks =
    isOwner || isCollaborator;

  const link =
    `${window.location.origin}/collections/${collection.id}`;

  return (
    <div className="stack">
      <PageHeader
        title={collection.title}
        subtitle={`${VISIBILITY_LABEL[collection.visibility]} · ${collection.markCount} mark${collection.markCount === 1 ? "" : "s"} · by @${collection.owner.username}`}
        actions={
          <div className="row">
            {canManageMarks ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setAddOpen(true)}
              >
                + Add marks
              </button>
            ) : null}

            {isOwner ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditOpen(true)}
                >
                  Edit
                </button>

                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    void deleteCollection()
                  }
                >
                  Delete
                </button>
              </>
            ) : !isCollaborator ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setReportOpen(true)}
              >
                Report
              </button>
            ) : null}
          </div>
        }
      />

      {message ? (
        <Notice kind="info">
          {message}
        </Notice>
      ) : null}

      {isOwner &&
      collection.moderationStatus !== "ok" ? (
        <Notice kind="warn">
          A moderator{" "}
          {collection.moderationStatus === "hidden"
            ? "hid"
            : "removed"}{" "}
          this collection because it broke the community
          rules. Nobody else can see it. Check your
          notifications for the reason.
        </Notice>
      ) : null}

      {isCollaborator ? (
        <Notice kind="info">
          You are a collaborator on this collection.
          You can add and remove marks, but only the
          owner can change collection details or manage
          collaborators.
        </Notice>
      ) : null}

      {collection.description ? (
        <p
          className="pre-wrap"
          style={{ margin: 0 }}
        >
          {collection.description}
        </p>
      ) : null}

      {isOwner ? (
        <CollectionCollaborationPanel
          collectionId={collection.id}
        />
      ) : null}

      {isOwner &&
      collection.visibility === "public" &&
      collection.moderationStatus === "ok" ? (
        <div className="card row">
          <span className="muted small grow">
            Share this collection: {link}
          </span>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void copyLink(link)}
          >
            {copied ? "Copied!" : "Copy link"}
          </button>
        </div>
      ) : null}

      <CollectionActivity
        collectionId={collection.id}
      />

      {marks.length === 0 && !marksLoading ? (
        <EmptyState
          icon="📍"
          title="No marks to show here"
        >
          {canManageMarks
            ? "Use Add marks to include places in this collection."
            : "This collection does not contain any marks you can view."}
        </EmptyState>
      ) : null}

      <div className="cards-grid">
        {marks.map((mark) => (
          <div
            className="stack"
            key={mark.id}
          >
            <MarkCard mark={mark} />

            {canManageMarks ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  void removeMark(mark.id)
                }
              >
                Remove from collection
              </button>
            ) : null}
          </div>
        ))}
      </div>

      <LoadMore
        hasMore={marksNext !== null}
        loading={marksLoading}
        onClick={() =>
          void loadMarks(marksNext ?? undefined)
        }
      />

      {addOpen ? (
        <AddMarksModal
          collectionId={id}
          onClose={() => setAddOpen(false)}
          onAdded={() => {
            void loadMarks();
            void loadCollection();
          }}
        />
      ) : null}

      {editOpen ? (
        <Modal
          open
          title="Edit collection"
          onClose={() => setEditOpen(false)}
        >
          <CollectionForm
            initial={valuesFromCollection(collection)}
            busy={editBusy}
            error={editError}
            submitLabel="Save changes"
            onSubmit={(values) =>
              void saveEdit(values)
            }
          />
        </Modal>
      ) : null}

      {reportOpen ? (
        <ReportModal
          collectionId={id}
          onClose={() => setReportOpen(false)}
        />
      ) : null}
    </div>
  );
}

// File: web/src/pages/collection-detail.page.tsx
// End of file
