
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/collections-api.ts
 * STATUS: UPDATED - collection activity timeline, collaboration and permissions.
 *
 * PURPOSE:
 *   Typed API calls for collections, marks, activity, invitations and collaborators.
 *
 * FEATURES:
 *   - Retrieve and paginate collection activity.
 *   - Retrieve collections and their marks.
 *   - Create, update, delete and report collections.
 *   - Retrieve invitations and manage collaborators.
 *
 * AI NOTE:
 *   Keep this file free of UI code.
 *   Every collection backend route should have a corresponding API method.
 */

import { apiRequest } from "./api";
import type {
  Moderation,
  Page,
  PageParams,
  PersonSummary,
  PublicMark,
  Visibility,
} from "./endpoints";

const A = { auth: true } as const;

/* ------------------------------------------------------------------ */
/* Collection types                                                    */
/* ------------------------------------------------------------------ */

export interface Collection {
  id: string;
  owner: PersonSummary;
  title: string;
  description: string | null;
  visibility: Visibility;
  moderationStatus: Moderation;
  markCount: number;
  covers: string[];
  containsMark: boolean;
  isMine: boolean;
  isCollaborator: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionInput {
  title: string;
  description?: string;
  visibility: Visibility;
}

export interface CollectionPatch {
  title?: string;
  description?: string | null;
  visibility?: Visibility;
}

export interface CollectionExport {
  id: string;
  title: string;
  description: string | null;
  visibility: Visibility;
  moderationStatus: Moderation;
  createdAt: string;
  updatedAt: string;
  marks: Array<{
    markId: string;
    addedAt: string;
  }>;
}

/* ------------------------------------------------------------------ */
/* Collection activity types                                           */
/* ------------------------------------------------------------------ */

export type CollectionActivityType =
  | "collection_created"
  | "collection_updated"
  | "mark_added"
  | "mark_removed"
  | "collaborator_invited"
  | "invitation_accepted"
  | "invitation_declined"
  | "collaborator_removed";

export interface CollectionActivityItem {
  id: string;
  type: CollectionActivityType;
  actor: {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
  } | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface CollectionActivityPage {
  items: CollectionActivityItem[];
  nextCursor: string | null;
}

/* ------------------------------------------------------------------ */
/* Collaboration types                                                 */
/* ------------------------------------------------------------------ */

export type CollaborationStatus =
  | "pending"
  | "accepted"
  | "declined";

export interface CollectionCollaborator {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  status: CollaborationStatus;
  invitedAt: string;
  respondedAt: string | null;
}

export interface CollectionInvitation {
  id: string;
  collection: {
    id: string;
    title: string;
  };
  owner: PersonSummary;
  invitedAt: string;
}

/* ------------------------------------------------------------------ */
/* API                                                                  */
/* ------------------------------------------------------------------ */

export const collectionsApi = {
  /* Collection retrieval */

  mine: (params: PageParams & { markId?: string } = {}) =>
    apiRequest<Page<Collection>>(
      "/collections/mine",
      { ...A, query: params },
    ),

  byUser: (userId: string, params: PageParams = {}) =>
    apiRequest<Page<Collection>>(
      `/collections/by-user/${userId}`,
      { ...A, query: params },
    ),

  get: (id: string) =>
    apiRequest<{ collection: Collection }>(
      `/collections/${id}`,
      A,
    ),

  marks: (id: string, params: PageParams = {}) =>
    apiRequest<Page<PublicMark>>(
      `/collections/${id}/marks`,
      { ...A, query: params },
    ),

  activity: (
    id: string,
    params: PageParams = {},
  ) =>
    apiRequest<CollectionActivityPage>(
      `/collections/${id}/activity`,
      { ...A, query: params },
    ),

  exportMine: () =>
    apiRequest<{ collections: CollectionExport[] }>(
      "/collections/export",
      A,
    ),

  /* Collection management */

  create: (input: CollectionInput) =>
    apiRequest<{ collection: Collection }>(
      "/collections",
      {
        ...A,
        method: "POST",
        body: input,
      },
    ),

  update: (id: string, patch: CollectionPatch) =>
    apiRequest<{ collection: Collection }>(
      `/collections/${id}`,
      {
        ...A,
        method: "PATCH",
        body: patch,
      },
    ),

  remove: (id: string) =>
    apiRequest<{ deleted: boolean }>(
      `/collections/${id}`,
      {
        ...A,
        method: "DELETE",
      },
    ),

  report: (id: string, reason: string) =>
    apiRequest<{ reported: boolean }>(
      `/collections/${id}/report`,
      {
        ...A,
        method: "POST",
        body: { reason },
      },
    ),

  /* Collection marks */

  addMark: (id: string, markId: string) =>
    apiRequest<{ added: boolean }>(
      `/collections/${id}/marks`,
      {
        ...A,
        method: "POST",
        body: { markId },
      },
    ),

  removeMark: (id: string, markId: string) =>
    apiRequest<{ removed: boolean }>(
      `/collections/${id}/marks/${markId}`,
      {
        ...A,
        method: "DELETE",
      },
    ),

  setForMark: (
    markId: string,
    change: {
      add?: string[];
      remove?: string[];
    },
  ) =>
    apiRequest<{ added: number; removed: number }>(
      `/collections/by-mark/${markId}`,
      {
        ...A,
        method: "POST",
        body: change,
      },
    ),

  /* Collaboration invitations */

  invitations: () =>
    apiRequest<{ invitations: CollectionInvitation[] }>(
      "/collections/collaboration/invitations",
      A,
    ),

  invite: (id: string, username: string) =>
    apiRequest<{
      invitation: {
        id: string;
        status: "pending";
        invitedAt: string;
      };
      member: {
        id: string;
        username: string;
        displayName: string;
        avatarUrl: string | null;
      };
    }>(
      `/collections/collaboration/${id}/invitations`,
      {
        ...A,
        method: "POST",
        body: { username },
      },
    ),

  respondToInvitation: (
    invitationId: string,
    action: "accept" | "decline",
  ) =>
    apiRequest<{
      invitationId: string;
      status: "accepted" | "declined";
    }>(
      `/collections/collaboration/invitations/${invitationId}/respond`,
      {
        ...A,
        method: "POST",
        body: { action },
      },
    ),

  /* Collaborator management */

  collaborators: (id: string) =>
    apiRequest<{ collaborators: CollectionCollaborator[] }>(
      `/collections/collaboration/${id}/collaborators`,
      A,
    ),

  removeCollaborator: (id: string, userId: string) =>
    apiRequest<{ removed: boolean }>(
      `/collections/collaboration/${id}/collaborators/${userId}`,
      {
        ...A,
        method: "DELETE",
      },
    ),
};

// File: web/src/lib/collections-api.ts
// End of file
