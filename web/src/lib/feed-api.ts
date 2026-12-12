/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/lib/feed-api.ts
 * STATUS: UPDATED FILE - fixes query parameter typing while retaining the E-Rank feed, search, feedback and interests API.
 *
 * PURPOSE:
 *   Typed calls to the server's feed routes (/api/v1/feed): Home, Following, Trending, Search, feed events, personalisation feedback and interests.
 *
 * DETAILED EXPLANATION:
 *   - home(), following(), trending() and search() return ranked feed items and pagination cursors.
 *   - FeedItem contains the mark and its privacy-safe recommendation explanation.
 *   - FeedParams supports pagination and optional rough coordinates supplied only after a member requests location-based discovery.
 *   - SearchParams supports text, category, tag and pagination.
 *   - events() records impressions and opens for recommendation analytics.
 *   - feedback supports hiding marks, authors, categories and tags.
 *   - interests supports reading learned preferences, saving explicit choices, skipping the picker and forgetting learned preferences.
 *   - Query parameters are copied into plain objects before being passed to apiRequest, satisfying its Record<string, QueryValue> contract.
 *
 * CONNECTS TO:
 *   web/src/lib/api.ts,
 *   web/src/lib/endpoints.ts,
 *   server/src/modules/feed/feed.ts.
 *
 * AI NOTE:
 *   Never send exact coordinates unless the member explicitly requests location-based discovery.
 *   Never expose private recommendation data to another member.
 */

import { apiRequest } from "./api";
import type { Category, Page, PublicMark } from "./endpoints";

const A = { auth: true } as const;

export interface FeedItem {
  mark: PublicMark;
  /** Short reason this mark is shown, or null. */
  why: string | null;
}

export interface FeedPage {
  items: FeedItem[];
  nextCursor: string | null;
}

export interface FeedParams {
  limit?: number;
  cursor?: string;
  lat?: number;
  lng?: number;
}

export interface SearchParams {
  q: string;
  limit?: number;
  cursor?: string;
  category?: Category;
  tag?: string;
}

export type FeedbackKind = "hide_mark" | "less_author" | "less_category" | "less_tag";

export interface FeedbackChoice {
  kind: FeedbackKind;
  target: string;
}

export interface FeedbackItem extends FeedbackChoice {
  id: string;
  authorUsername: string | null;
  markTitle: string | null;
  createdAt: string;
}

export interface InterestEntry {
  key: string;
  weight: number;
}

export interface InterestsInfo {
  categories: InterestEntry[];
  tags: InterestEntry[];
  explicit: {
    categories: string[];
    tags: string[];
  };
  pickerDone: boolean;
  needsPicker: boolean;
  resetAt: string | null;
}

export const feedApi = {
  home: (params: FeedParams = {}) =>
    apiRequest<FeedPage>("/feed/home", {
      ...A,
      query: { ...params },
    }),

  following: (params: FeedParams = {}) =>
    apiRequest<FeedPage>("/feed/following", {
      ...A,
      query: { ...params },
    }),

  trending: (params: FeedParams = {}) =>
    apiRequest<FeedPage>("/feed/trending", {
      ...A,
      query: { ...params },
    }),

  search: (params: SearchParams) =>
    apiRequest<FeedPage>("/feed/search", {
      ...A,
      query: { ...params },
    }),

  events: (events: { impressions: string[]; opens: string[] }) =>
    apiRequest<{ accepted: boolean }>("/feed/events", {
      ...A,
      method: "POST",
      body: events,
    }),

  feedback: {
    list: () =>
      apiRequest<{ items: FeedbackItem[] }>("/feed/feedback", A),

    add: (choice: FeedbackChoice) =>
      apiRequest<{ saved: boolean }>("/feed/feedback", {
        ...A,
        method: "POST",
        body: choice,
      }),

    undo: (choice: FeedbackChoice) =>
      apiRequest<{ removed: boolean }>("/feed/feedback/undo", {
        ...A,
        method: "POST",
        body: choice,
      }),
  },

  interests: {
    get: () =>
      apiRequest<InterestsInfo>("/feed/interests", A),

    setExplicit: (picks: { categories: string[]; tags: string[] }) =>
      apiRequest<{ saved: boolean }>("/feed/interests/explicit", {
        ...A,
        method: "PUT",
        body: picks,
      }),

    skip: () =>
      apiRequest<{ skipped: boolean }>("/feed/interests/skip", {
        ...A,
        method: "POST",
      }),

    forget: () =>
      apiRequest<{ forgotten: boolean }>("/feed/interests", {
        ...A,
        method: "DELETE",
      }),
  },
};

export type { Category, Page };

// File: web/src/lib/feed-api.ts
// End of file