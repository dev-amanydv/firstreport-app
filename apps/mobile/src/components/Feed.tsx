import { showToast } from "../toast";
import { takeEnglishNote } from "../language";
import { getLang } from "../lib/i18n";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import PagerView from "react-native-pager-view";
import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import { AD_VIEW_MIN_MS, CATEGORY_SHORT_LABELS, type AdPayload, type Feed as FeedPage } from "@fr/shared";
import { getAdHistory, loadAdHistory, recordAdView } from "../ads";
import { feedKey, fetchFeedPage, useAds, useAppConfig, useFeed, useLeadCard } from "../api/client";
import { signInOffered } from "../auth/offered";
import { useSession } from "../auth/session";
import { markUpdatePrompted, updatePrompts, useAppUpdate } from "../appUpdate";
import { markCardSeen } from "../authPrompt";
import { clearFeedLead, type FeedLead } from "../feedLead";
import { adBudget, adsAllowedToday, feedPages, nextAdSlots, shownToday, type AdSlot } from "../lib/ads";
import { sizedImage } from "../lib/imageUrl";
import { finishPosition, imageHeight, IMAGE_PREFETCH_AHEAD, isRendered, RENDER_AHEAD, withLead } from "../lib/layout";
import { placeName } from "../lib/place";
import { updatePromptDue } from "../lib/appUpdate";
import { softAskDue } from "../lib/notifications";
import { getNotifyState, markAsked } from "../notifications";
import { useAnyOverlayOpen } from "../overlays";
import { usePlace } from "../place";
import { recordCardRead } from "../streak";
import { fonts, metrics, type Palette, sans } from "../theme/tokens";
import { AdCard } from "./AdCard";
import { Card } from "./Card";
import { FinishCard } from "./FinishCard";
import { NotifyPrompt } from "./NotifyPrompt";
import { Bone, Shimmer } from "./Skeleton";
import type { FeedTab } from "./CategoryStrip";
import { SignInPopup } from "./SignInPopup";
import { UpdateSheet } from "./UpdateSheet";
import { t } from "../lib/i18n";
import { Text } from "./Text";

const PREFETCH_FROM_END = 5;
// Coming back after this long starts again from the newest card.
const STALE_AFTER_MS = 10 * 60_000;
// The sign-in box waits until the reader has rested on a card this long, so it never cuts into a swipe.
const PROMPT_SETTLE_MS = 450;
const NO_SLOTS: AdSlot[] = [];

// toNewest goes up each time the reader taps the FirstReport name. lead is a tapped notification's story, shown first.
type Props = { palette: Palette; category: FeedTab | null; toNewest: number; lead: FeedLead | null };

export function Feed({ palette, category, toNewest, lead }: Props) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [generation, setGeneration] = useState(0);
  // The page in front, known before the re-render that follows a swipe.
  const position = useRef(0);
  const place = usePlace();
  const feed = useFeed(category);
  const leadCard = useLeadCard(lead?.id ?? null);
  const config = useAppConfig();
  const queryClient = useQueryClient();

  useEffect(() => {
    position.current = 0;
    setIndex(0);
  }, [category, place]);

  // Rather than shuffle cards under the reader, a long absence resets the feed to the top.
  const backgroundedAt = useRef<number | null>(null);
  const leadRef = useRef(lead);
  leadRef.current = lead;
  // The first card of this visit (app opened, or back after a long absence): the sign-in prompt never
  // opens on it, so nobody is asked before they have read anything. A prompt due there waits a card.
  const visitFirstCard = useRef<string | null>(null);
  // Cards seen in this visit, and whether the sign-in or update sheet opened in it: the notifications ask comes
  // after PUSH_ASK_AFTER_CARDS of them, and neither it nor the update sheet follows another sheet in one visit.
  const visitCards = useRef(new Set<string>());
  const sheetShownThisVisit = useRef(false);
  // House ads seen in this visit (for AD_MAX_PER_VISIT), and which ad pages have counted a view.
  const adsShownThisVisit = useRef(0);
  const adPagesViewed = useRef(new Set<string>());
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        backgroundedAt.current ??= Date.now();
        return;
      }
      const leftAt = backgroundedAt.current;
      const away = leftAt ? Date.now() - leftAt : 0;
      backgroundedAt.current = null;
      if (away > STALE_AFTER_MS) {
        // The notification that brought the reader back may be handled before this: its story stays.
        if (leftAt && leadRef.current && leadRef.current.at < leftAt) clearFeedLead();
        void queryClient.resetQueries({ queryKey: ["feed"] });
        setIndex(0);
        setGeneration((n) => n + 1);
        visitFirstCard.current = null;
        visitCards.current = new Set();
        sheetShownThisVisit.current = false;
        adsShownThisVisit.current = 0;
        adPagesViewed.current = new Set();
      }
    });
    return () => subscription.remove();
  }, [queryClient]);

  // Back to the first card at once, then the newest stories if they arrive before the reader swipes on. The
  // loaded cards stay until then, so a tap while offline never empties the feed. It is the same visit, so the
  // ad and prompt limits carry on. A notification's story starts over the same way, with the newest stories
  // loaded behind it; so does leaving that story for the normal feed.
  const leadTap = lead?.n ?? 0;
  const start = `${toNewest}:${leadTap}`;
  const started = useRef("0:0");
  useEffect(() => {
    if (started.current === start) return;
    started.current = start;
    if (category) return;
    if (leadTap) {
      // Nothing opens over the story the reader came for, and it counts as the first card of a visit.
      setPromptOpen(false);
      setAskOpen(false);
      setUpdateOpen(false);
      visitFirstCard.current = null;
    }
    const queryKey = feedKey(null);
    let live = true;
    const toTop = () => {
      position.current = 0;
      setIndex(0);
      setGeneration((n) => n + 1);
    };
    toTop();
    if (!queryClient.getQueryData(queryKey)) {
      // Still loading (a cold start), or failed earlier.
      if (queryClient.getQueryState(queryKey)?.status === "error") void queryClient.refetchQueries({ queryKey });
      return;
    }
    fetchFeedPage(null, null)
      .then((page) => {
        const loaded = queryClient.getQueryData<InfiniteData<FeedPage, string | null>>(queryKey);
        const fresh = page.items[0] && page.items[0].id !== loaded?.pages[0]?.items[0]?.id;
        if (!live || !loaded || !fresh || position.current !== 0) return;
        queryClient.setQueryData(queryKey, { pages: [page], pageParams: [null] });
        // The notification's story is already in front and stays; only the cards after it change.
        if (!leadTap) toTop();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [start, leadTap, category, queryClient]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((old) => (old?.width === width && old.height === height ? old : { width, height }));
  };

  // While a notification's story loads (or has failed to) there are no cards, so none flashes up or counts as read.
  const leadMissing = lead !== null && leadCard.data === undefined;
  const { items, windowTotal } = useMemo(() => {
    if (leadMissing) return { items: [], windowTotal: 0 };
    const loaded = feed.data?.pages.flatMap((page) => page.items) ?? [];
    return withLead(loaded, feed.data?.pages[0]?.windowTotal ?? 0, lead ? (leadCard.data ?? null) : null, new Date());
  }, [feed.data, lead, leadMissing, leadCard.data]);
  const leadGone = lead !== null && leadCard.data === null;
  useEffect(() => {
    if (!leadGone) return;
    showToast({ message: t("This story is no longer available.") });
    clearFeedLead();
  }, [leadGone]);
  // The "all caught up" page goes after the past day's last card. It only ever appears at or after the end of
  // what is loaded, so it never shifts the card being read.
  const finishAt = finishPosition(items.length, windowTotal, feed.hasNextPage);

  // House ads, while the server has them on. Their slots belong to this pager (category and visit): once placed
  // they stay, and new ones only go beyond the mounted pages (src/lib/ads.ts), so nothing moves under the reader.
  const pagerKey = `${category ?? "top"}-${place?.id ?? ""}-${generation}`;
  const ads = useAds(config.data?.ads === true);
  const [adHistoryReady, setAdHistoryReady] = useState(false);
  useEffect(() => {
    void loadAdHistory().then(() => setAdHistoryReady(true));
  }, []);
  const [placed, setPlaced] = useState<{ key: string; slots: AdSlot[] }>({ key: pagerKey, slots: [] });
  const slots = placed.key === pagerKey ? placed.slots : NO_SLOTS;
  // Every ad payload seen, so a placed slot keeps its ad even if a later fetch drops it.
  const adById = useRef(new Map<string, AdPayload>());
  for (const ad of ads.data ?? []) adById.current.set(ad.id, ad);

  const cardIds = useMemo(() => items.map((card) => card.id), [items]);
  const pages = useMemo(() => feedPages(cardIds, finishAt, slots), [cardIds, finishAt, slots]);
  const pageCount = pages.length;
  const currentPage = pages[Math.min(index, pageCount - 1)];
  const onAd = currentPage?.kind === "ad";
  const cardIndex = currentPage?.card ?? 0;
  const currentId = currentPage?.kind === "card" ? items[cardIndex]?.id : undefined;

  useEffect(() => {
    const list = ads.data ?? [];
    if (!adHistoryReady || !list.length || !cardIds.length) return;
    const now = new Date();
    const history = getAdHistory();
    if (!adsAllowedToday(history, now)) return;
    const budget = adBudget({ shownThisVisit: adsShownThisVisit.current, shownToday: shownToday(history, now) });
    const added = nextAdSlots({ cardCount: cardIds.length, currentCard: cardIndex, placed: slots, finishAfter: finishAt, budget, ads: list, recent: history.recent });
    if (added.length) setPlaced({ key: pagerKey, slots: [...slots, ...added] });
  }, [adHistoryReady, ads.data, cardIds.length, cardIndex, finishAt, pagerKey, slots]);

  // Every card the reader rests on counts towards today's streak, signed in or not.
  useEffect(() => {
    if (currentId) void recordCardRead(currentId);
  }, [currentId]);

  // The first English card met while reading in Hindi says once why it is there.
  const currentLang = currentPage?.kind === "card" ? items[cardIndex]?.lang : undefined;
  useEffect(() => {
    if (currentLang !== "en" || getLang() !== "hi") return;
    void takeEnglishNote().then((due) => {
      if (due) showToast({ message: "कुछ खबरें अभी अंग्रेज़ी में हैं" });
    });
  }, [currentLang]);

  // Signed-out readers are invited to sign in after their 3rd, 5th and 7th card, then every 7th
  // (or on the card after, when that falls on the first card of a visit). Never where sign-in is not offered.
  const session = useSession();
  const signedOut = signInOffered && session.status === "signedOut";
  const focused = useIsFocused();
  const overlayOpen = useAnyOverlayOpen();
  const [promptDue, setPromptDue] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);

  useEffect(() => {
    if (!currentId) return;
    visitFirstCard.current ??= currentId;
    if (!signedOut) return;
    let live = true;
    void markCardSeen(currentId).then((due) => {
      if (due && live) setPromptDue(true);
    });
    return () => {
      live = false;
    };
  }, [signedOut, currentId]);

  // Opens once the reader pauses: not mid-swipe, not over another sheet, not while another screen is on top.
  useEffect(() => {
    if (currentId) visitFirstCard.current ??= currentId;
    if (!promptDue || !signedOut || !focused || overlayOpen || onAd || leadMissing || currentId === visitFirstCard.current) return;
    const timer = setTimeout(() => {
      setPromptDue(false);
      setPromptOpen(true);
      sheetShownThisVisit.current = true;
    }, PROMPT_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [promptDue, signedOut, focused, overlayOpen, onAd, leadMissing, currentId]);

  // The notifications ask (soft, before the system dialog): on a later day than the first launch, after enough
  // cards in a visit, and never where the sign-in sheet is due or has been shown this visit.
  const [askDue, setAskDue] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  useEffect(() => {
    if (!currentId) return;
    visitCards.current.add(currentId);
    const due = softAskDue({
      ask: getNotifyState().ask,
      permission: getNotifyState().permission,
      now: new Date(),
      visitCards: visitCards.current.size,
      sheetShownThisVisit: sheetShownThisVisit.current,
    });
    if (due) setAskDue(true);
  }, [currentId]);

  useEffect(() => {
    if (!askDue || promptDue || promptOpen || sheetShownThisVisit.current || !focused || overlayOpen || onAd || leadMissing) return;
    const timer = setTimeout(() => {
      setAskDue(false);
      markAsked();
      setAskOpen(true);
    }, PROMPT_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [askDue, promptDue, promptOpen, focused, overlayOpen, onAd, leadMissing, currentId]);

  // A newer version is in the store: "What's new" opens once the reader has settled into a visit, and gives way to
  // the sign-in sheet. How often is in src/lib/appUpdate.ts; the notice in Account is there all along.
  const update = useAppUpdate();
  const newVersion = update.status === "available" ? update.release!.version : null;
  const [updateOpen, setUpdateOpen] = useState(false);
  useEffect(() => {
    if (!newVersion || !currentId || promptDue || promptOpen || sheetShownThisVisit.current || !focused || overlayOpen || leadMissing) return;
    if (!updatePromptDue(updatePrompts(newVersion), visitCards.current.size, new Date())) return;
    const timer = setTimeout(() => {
      markUpdatePrompted(newVersion);
      sheetShownThisVisit.current = true;
      setUpdateOpen(true);
    }, PROMPT_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [newVersion, currentId, promptDue, promptOpen, focused, overlayOpen, leadMissing]);

  // An ad counts as seen once it has been in front of the reader for AD_VIEW_MIN_MS, once per ad page.
  const adPage = currentPage?.kind === "ad" ? currentPage : null;
  useEffect(() => {
    if (!adPage || !focused || overlayOpen) return;
    const pageKey = `${pagerKey}:${adPage.key}`;
    if (adPagesViewed.current.has(pageKey)) return;
    const timer = setTimeout(() => {
      adPagesViewed.current.add(pageKey);
      adsShownThisVisit.current += 1;
      recordAdView(adPage.adId);
    }, AD_VIEW_MIN_MS);
    return () => clearTimeout(timer);
  }, [adPage?.key, adPage?.adId, pagerKey, focused, overlayOpen]);

  // The next cards' photos are downloaded before they are swiped in: the mounted cards' first, then the ones after.
  useEffect(() => {
    let live = true;
    const load = async (from: number, to: number) => {
      const urls = items.slice(cardIndex + from, cardIndex + to).flatMap((card) => (card.imageUrl ? [sizedImage(card.imageUrl)] : []));
      if (urls.length) await Image.prefetch(urls, "memory-disk").catch(() => false);
    };
    void load(1, 1 + RENDER_AHEAD).then(() => {
      if (live) void load(1 + RENDER_AHEAD, 1 + IMAGE_PREFETCH_AHEAD);
    });
    return () => {
      live = false;
    };
  }, [cardIndex, items]);

  // Nothing here may hold up the pager while it settles: the re-render is a transition,
  // and the next page is requested after the frame.
  const onPageSelected = (page: number) => {
    position.current = page;
    startTransition(() => setIndex(page));
    if (page >= pageCount - PREFETCH_FROM_END && feed.hasNextPage && !feed.isFetchingNextPage) {
      requestAnimationFrame(() => void feed.fetchNextPage());
    }
  };

  let content;
  if (!size) content = null;
  else if (leadMissing && leadCard.isError) {
    const retry = () => {
      void leadCard.refetch();
      if (feed.isError) void feed.refetch();
    };
    content = <Message palette={palette} title={t("Couldn't load this story.")} action={{ label: t("Try again"), onPress: retry }} />;
  } else if (leadMissing || (feed.isPending && !items.length)) content = <Skeleton palette={palette} height={size.height} />;
  else if (feed.isError && !items.length)
    content = (
      <Message palette={palette} title={t("Couldn't load the news.")} action={{ label: t("Try again"), onPress: () => void feed.refetch() }} />
    );
  else if (!items.length && category === "local" && place)
    content = (
      <Message
        palette={palette}
        title={t("Nothing new in {category} yet.", { category: placeName(place) })}
        action={{ label: t("Change location"), onPress: () => router.push("/place") }}
      />
    );
  else if (!items.length)
    content = <Message palette={palette} title={category && category !== "local" ? t("Nothing new in {category} yet.", { category: t(CATEGORY_SHORT_LABELS[category]) }) : t("Nothing new yet.")} />;
  else
    content = (
      <PagerView
        key={pagerKey}
        style={StyleSheet.absoluteFill}
        orientation="vertical"
        offscreenPageLimit={1}
        pageMargin={metrics.cardInset}
        onPageSelected={(event) => onPageSelected(event.nativeEvent.position)}
      >
        {/* Every item keeps its page; only the ones next to the current card are mounted. */}
        {pages.map((entry, page) => {
          const mounted = isRendered(page, index);
          if (entry.kind === "finish")
            return (
              <View key={entry.key} style={styles.page}>
                {mounted ? (
                  <FinishCard palette={palette} category={category} place={place} total={Math.min(windowTotal, items.length)} more={feed.hasNextPage || entry.card + 1 < items.length} active={page === index} />
                ) : null}
              </View>
            );
          if (entry.kind === "ad") {
            const ad = adById.current.get(entry.adId);
            return (
              <View key={entry.key} style={styles.page}>
                {mounted && ad ? <AdCard ad={ad} palette={palette} width={size.width - metrics.cardInset * 2} height={size.height} /> : null}
              </View>
            );
          }
          const card = items[entry.card]!;
          return (
            <View key={entry.key} style={styles.page}>
              {mounted ? (
                <Card
                  card={card}
                  palette={palette}
                  width={size.width - metrics.cardInset * 2}
                  height={size.height}
                  active={page === index}
                  showAiLabel={config.data?.showAiLabel ?? false}
                />
              ) : null}
            </View>
          );
        })}
      </PagerView>
    );

  // The card being read is the soft ask's sample breaking alert, so the preview shows real news.
  const askCard = useMemo(() => {
    const card = items[cardIndex];
    return card ? { headline: card.headline, imageUrl: card.imageUrl } : null;
    // Frozen when the sheet opens, so it does not change under the reader.
  }, [askOpen]);

  return (
    <View style={styles.feed}>
      <View style={styles.pager} onLayout={onLayout}>
        {content}
      </View>
      <SignInPopup palette={palette} visible={promptOpen} onClose={() => setPromptOpen(false)} />
      <NotifyPrompt palette={palette} visible={askOpen} onClose={() => setAskOpen(false)} card={askCard} />
      {update.release ? <UpdateSheet palette={palette} release={update.release} visible={updateOpen} onClose={() => setUpdateOpen(false)} /> : null}
    </View>
  );
}

function Frame({ palette, children }: { palette: Palette; children: React.ReactNode }) {
  return <View style={[styles.frame, { backgroundColor: palette.card }]}>{children}</View>;
}

// Shimmering blocks in the exact layout of a real card (photo, kicker, headline, byline, then the text),
// so nothing jumps when it arrives.
export function Skeleton({ palette, height }: { palette: Palette; height: number }) {
  return (
    <Frame palette={palette}>
      <Shimmer palette={palette} label={t("Loading the news")}>
        <Bone height={imageHeight(height)} radius={0} />
        <View style={styles.skeletonBody}>
          <Bone height={10} width={132} />
          <Bone height={24} style={{ marginTop: 14 }} />
          <Bone height={24} width="70%" style={{ marginTop: 8 }} />
          <View style={styles.skeletonByline}>
            {[0, 1].map((i) => (
              <Bone key={i} height={21} width={21} radius={11} style={{ marginLeft: i ? -5 : 0, borderWidth: 1.5, borderColor: palette.card }} />
            ))}
            <Bone height={12} width={128} style={{ marginLeft: 8 }} />
          </View>
          {[100, 96, 100, 88, 100, 62].map((w, i) => (
            <Bone key={i} height={15} width={`${w}%`} style={{ marginTop: i === 0 ? 24 : 10 }} />
          ))}
        </View>
      </Shimmer>
    </Frame>
  );
}

type MessageProps = { palette: Palette; title: string; action?: { label: string; onPress: () => void } };

export function Message({ palette, title, action }: MessageProps) {
  return (
    <Frame palette={palette}>
      <View style={styles.message}>
        <Text style={[styles.messageTitle, { color: palette.ink }]}>{title}</Text>
        {action ? (
          <Pressable onPress={action.onPress} accessibilityRole="button" hitSlop={12} style={({ pressed }) => pressed && { opacity: 0.5 }}>
            <Text style={[styles.messageAction, { color: palette.ink, textDecorationColor: palette.muted }]}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  feed: { flex: 1 },
  pager: { flex: 1 },
  page: { flex: 1, paddingHorizontal: metrics.cardInset },
  frame: { flex: 1, marginHorizontal: metrics.cardInset, borderRadius: metrics.cardRadius, overflow: "hidden" },
  skeletonBody: { paddingTop: 18, paddingHorizontal: 20 },
  skeletonByline: { marginTop: 14, flexDirection: "row", alignItems: "center" },
  message: { flex: 1, justifyContent: "center", paddingHorizontal: 24, gap: 14 },
  messageTitle: { fontFamily: fonts.headline, fontSize: 26, lineHeight: 30, letterSpacing: -0.39 },
  messageAction: { ...sans.semibold, fontSize: 15, textDecorationLine: "underline" },
});
