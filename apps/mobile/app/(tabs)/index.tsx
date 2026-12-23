import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useIsFocused } from "expo-router";
import { tourAtLaunch, useAppConfig, useFeed } from "../../src/api/client";
import { CategoryStrip, type FeedTab } from "../../src/components/CategoryStrip";
import { Feed } from "../../src/components/Feed";
import { clearFeedLead, useFeedLead } from "../../src/feedLead";
import { placeName } from "../../src/lib/place";
import { useAnyOverlayOpen } from "../../src/overlays";
import { usePlace } from "../../src/place";
import { takeTourDue } from "../../src/tour";
import { metrics } from "../../src/theme/tokens";
import { usePalette } from "../../src/theme/useTheme";

// The first card gets a moment on its own before the tour fades in.
const TOUR_DELAY_MS = 600;

export default function Home() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const config = useAppConfig().data;
  const canListen = !!config?.tts;
  const [category, setCategory] = useState<FeedTab | null>(null);
  // Bumped by a tap on the FirstReport name: Top stories, from the newest card.
  const [toNewest, setToNewest] = useState(0);
  const goToNewest = () => {
    clearFeedLead();
    setCategory(null);
    setToNewest((n) => n + 1);
  };

  const pickCategory = (next: FeedTab | null) => {
    clearFeedLead();
    setCategory(next);
  };
  // A tapped notification's story goes first in Top stories, whatever category was open.
  const lead = useFeedLead();
  useEffect(() => {
    if (lead) setCategory(null);
  }, [lead]);

  // Choosing a place opens its tab; removing it goes back to Top stories.
  const place = usePlace();
  const lastPlace = useRef(place);
  useEffect(() => {
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    clearFeedLead();
    setCategory((tab) => (place ? "local" : tab === "local" ? null : tab));
  }, [place]);

  // A new reader gets the quick tour once, a moment after the first card shows, and only once its card,
  // timeline, summary and photo are already on the phone, so it never opens to a loading screen. Without
  // them (offline, or no developing story) it stays due for the next launch.
  const feed = useFeed(null);
  const firstCardShown = !!feed.data?.pages[0]?.items.length;
  const focused = useIsFocused();
  const overlayOpen = useAnyOverlayOpen();
  const [tourWanted, setTourWanted] = useState(false);
  useEffect(() => {
    if (!firstCardShown) return;
    let live = true;
    void takeTourDue().then(async (due) => {
      if (due && (await tourAtLaunch()) && live) setTourWanted(true);
    });
    return () => {
      live = false;
    };
  }, [firstCardShown]);
  useEffect(() => {
    if (!tourWanted || !focused || overlayOpen) return;
    const timer = setTimeout(() => {
      setTourWanted(false);
      router.push("/tour");
    }, TOUR_DELAY_MS);
    return () => clearTimeout(timer);
  }, [tourWanted, focused, overlayOpen]);

  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: metrics.navGap, backgroundColor: palette.feedCanvas }}>
      <CategoryStrip
        palette={palette}
        value={category}
        onChange={pickCategory}
        onHome={goToNewest}
        local={config?.local ? { name: place && placeName(place), onPick: () => router.push("/place") } : undefined}
        onListen={canListen ? () => router.push({ pathname: "/drive", params: category ? { category } : {} }) : undefined}
      />
      <Feed palette={palette} category={category} toNewest={toNewest} lead={category ? null : lead} />
    </View>
  );
}
