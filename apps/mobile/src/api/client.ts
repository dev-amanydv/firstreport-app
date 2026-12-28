import { getLang, type Lang } from "../lib/i18n";
import {
  adsSchema,
  APP_CONFIG_STALE_MS,
  appConfigSchema,
  cardPayloadSchema,
  exploreSchema,
  feedSchema,
  quizSchema,
  LISTEN_QUEUE_MAX,
  SEARCH_QUERY_MIN,
  searchResultSchema,
  summarySchema,
  timelineSchema,
  tourSchema,
  type Category,
  type Tour,
} from "@fr/shared";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { z } from "zod";
import { sizedImage } from "../lib/imageUrl";
import { placeParams } from "../lib/place";
import { getPlace } from "../place";

const BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const PAGE_SIZE = 20;

// An address on the API ("/v1/avatars/...") made absolute; a full URL (Google's photo) is left as it is.
export const apiUrl = (pathOrUrl: string) => (pathOrUrl.startsWith("/") ? `${BASE_URL}${pathOrUrl}` : pathOrUrl);

export class HttpError extends Error {
  status: number;
  constructor(path: string, status: number, method = "GET") {
    super(`${method} ${path} → ${status}`);
    this.status = status;
  }
}

const isNotFound = (error: unknown) => error instanceof HttpError && error.status === 404;

async function get<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>> {
  const response = await fetch(`${BASE_URL}${path}`);
  if (!response.ok) throw new HttpError(path, response.status);
  return schema.parse(await response.json());
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
type RequestOptions<T extends z.ZodType> = { token?: string; body?: object; schema?: T };

// Per-user calls (sign-in, account). Never cached; the session token goes in the Authorization header.
export async function apiRequest<T extends z.ZodType>(
  method: Method,
  path: string,
  options: RequestOptions<T> & { schema: T },
): Promise<z.infer<T>>;
export async function apiRequest(method: Method, path: string, options?: Omit<RequestOptions<z.ZodType>, "schema">): Promise<void>;
export async function apiRequest<T extends z.ZodType>(method: Method, path: string, { token, body, schema }: RequestOptions<T> = {}) {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body) headers["content-type"] = "application/json";
  const response = await fetch(`${BASE_URL}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new HttpError(path, response.status, method);
  return schema ? schema.parse(await response.json()) : undefined;
}

// A missing row is an answer, not a failure: no retries, no error state.
async function getOrNull<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T> | null> {
  try {
    return await get(path, schema);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

// null is the "Top stories" feed: every category. "local" is the reader's place.
export type FeedTabId = Category | "local" | null;

function feedParams(tab: FeedTabId, limit: number, lang: Lang) {
  const params = new URLSearchParams({ limit: String(limit), lang, ...placeParams(tab, getPlace()) });
  if (tab && tab !== "local") params.set("category", tab);
  return params;
}

export function fetchFeedPage(tab: FeedTabId, cursor: string | null, lang: Lang = getLang()) {
  const params = feedParams(tab, PAGE_SIZE, lang);
  if (cursor) params.set("cursor", cursor);
  return get(`/v1/feed?${params}`, feedSchema);
}

// Driving mode's stories, in one page. In Hindi only the translated ones: a voice speaks one language.
export function fetchListenFeed(tab: FeedTabId, lang: Lang) {
  const params = feedParams(tab, LISTEN_QUEUE_MAX, lang);
  if (lang !== "en") params.set("translated", "1");
  return get(`/v1/feed?${params}`, feedSchema);
}

// The place is part of the key only where it changes the feed, so changing it loads those feeds afresh.
export const feedKey = (tab: FeedTabId, lang: Lang = getLang()) => ["feed", lang, tab ?? "top", placeParams(tab, getPlace()).place ?? ""];

// The feed's first page in a language not chosen yet, so the first-launch screen opens onto a card.
export function prefetchFeed(client: QueryClient, lang: Lang) {
  return client.prefetchInfiniteQuery({
    queryKey: feedKey(null, lang),
    queryFn: () => fetchFeedPage(null, null, lang),
    initialPageParam: null as string | null,
  });
}

// The caller re-renders on a new place (usePlace), which is when the key changes.
export function useFeed(category: FeedTabId) {
  return useInfiniteQuery({
    queryKey: feedKey(category),
    queryFn: ({ pageParam }) => fetchFeedPage(category, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    // A refetch would put new cards on top and move the reader's card; Feed resets after a long absence instead.
    refetchOnWindowFocus: false,
  });
}

// Asked again when the app comes back to the front after APP_CONFIG_STALE_MS; a failed try keeps the last answer.
export function useAppConfig() {
  return useQuery({ queryKey: ["config"], queryFn: () => get("/v1/config", appConfigSchema), staleTime: APP_CONFIG_STALE_MS });
}

// House ads, only while the server says they are on. Their images are fetched ahead, so an ad never pops in.
export function useAds(enabled: boolean) {
  return useQuery({
    queryKey: ["ads"],
    queryFn: async () => {
      const { ads } = await get("/v1/ads", adsSchema);
      if (ads.length) void Image.prefetch(ads.map((ad) => ad.imageUrl), "memory-disk");
      return ads;
    },
    enabled,
    staleTime: 30 * 60_000,
  });
}

const audioSchema = z.object({ url: z.string() });

// Read aloud: the card's MP3 address, voiced by the API on the first tap anyone makes. A 503 (switched off,
// over the month's cap, or an error) throws, and the card's speaker hides. "headline" is driving mode's clip.
export type AudioPart = "card" | "headline";
export async function fetchAudioUrl(eventId: string, part: AudioPart, lang: Lang) {
  return (await get(`/v1/events/${eventId}/audio?${new URLSearchParams({ part, lang })}`, audioSchema)).url;
}

// Fetched only while the sheet is open; the cache keeps it for the closing animation.
export function useTimeline(storyId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["timeline", storyId, getLang()],
    queryFn: () => get(`/v1/stories/${storyId}/timeline?lang=${getLang()}`, timelineSchema),
    enabled,
  });
}

// null when the Story has no summary as of this Event (its first Event, or one not summarised yet).
export function useSummary(storyId: string, asOf: string, enabled: boolean) {
  return useQuery({
    queryKey: ["summary", storyId, asOf, getLang()],
    queryFn: () => getOrNull(`/v1/stories/${storyId}/summary?asOf=${asOf}&lang=${getLang()}`, summarySchema),
    enabled,
  });
}

// null when the Event is gone (hidden or never published). A merged Event redirects to its survivor.
export function useEvent(id: string, lang: Lang = getLang(), enabled = true) {
  return useQuery({ queryKey: ["event", id, lang], queryFn: () => getOrNull(`/v1/events/${id}?lang=${lang}`, cardPayloadSchema), enabled });
}

// The story a tapped notification puts first in the feed. Fetched once and then left alone, so it never changes
// under the reader. null data: the story is gone.
export function useLeadCard(id: string | null) {
  const lang = getLang();
  return useQuery({
    queryKey: ["event", id, lang],
    queryFn: () => getOrNull(`/v1/events/${id}?lang=${lang}`, cardPayloadSchema),
    enabled: id !== null,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

// The onboarding tour: one card of a developing Story with its timeline and story-so-far. Fetching it also fills
// the timeline and summary caches, so the real sheets open without a request, and downloads the photo.
// null when no Story qualifies.
const TOUR_STALE_MS = 10 * 60_000;
// The photo is worth a short wait, not a long one: the card has a placeholder.
const TOUR_IMAGE_WAIT_MS = 1500;

function tourQuery(client: QueryClient) {
  const lang = getLang();
  return {
    queryKey: ["tour", lang],
    staleTime: TOUR_STALE_MS,
    queryFn: async (): Promise<Tour | null> => {
      const tour = await getOrNull(`/v1/tour?lang=${lang}`, tourSchema);
      if (!tour) return null;
      const { card, timeline, summary } = tour;
      if (card.story) {
        client.setQueryData(["timeline", card.story.id, lang], timeline);
        client.setQueryData(["summary", card.story.id, card.id, lang], summary);
      }
      if (card.imageUrl) {
        const wait = new Promise((resolve) => setTimeout(resolve, TOUR_IMAGE_WAIT_MS));
        await Promise.race([Image.prefetch(sizedImage(card.imageUrl), "memory-disk").catch(() => false), wait]);
      }
      return tour;
    },
  };
}

// Started at app launch; resolves to null when there is no tour or no network, never throws.
export function prefetchTour(client: QueryClient): Promise<Tour | null> {
  return client.fetchQuery(tourQuery(client)).catch(() => null);
}

// The launch's prefetch, which Home waits on before it opens the tour for a new reader.
let launchTour: Promise<Tour | null> = Promise.resolve(null);
export function startTourPrefetch(client: QueryClient) {
  launchTour = prefetchTour(client);
}
export const tourAtLaunch = () => launchTour;

export function useTourData() {
  const client = useQueryClient();
  return useQuery({ ...tourQuery(client), retry: 1 });
}

export function useExplore() {
  return useQuery({ queryKey: ["explore", getLang()], queryFn: () => get(`/v1/explore?lang=${getLang()}`, exploreSchema) });
}

// q is already debounced by the caller. The previous results stay on screen while the next ones load.
export function useSearch(q: string) {
  const query = q.trim();
  return useQuery({
    queryKey: ["search", query.toLowerCase(), getLang()],
    queryFn: () => get(`/v1/search?${new URLSearchParams({ q: query, lang: getLang() })}`, searchResultSchema),
    enabled: query.length >= SEARCH_QUERY_MIN,
    placeholderData: keepPreviousData,
  });
}

// Latest available edition from today or yesterday (IST), or null if neither qualified.
export function useQuiz() {
  return useQuery({ queryKey: ["quiz"], queryFn: () => getOrNull("/v1/quiz/today", quizSchema), staleTime: 10 * 60_000 });
}
