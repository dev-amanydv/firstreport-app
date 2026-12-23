import { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { Image } from "expo-image";
import { usePathname } from "expo-router";
import { hideBanner, useBanner, type Banner } from "../banner";
import { openNotification } from "../feedLead";
import { useAnyOverlayOpen } from "../overlays";
import { fonts, sans } from "../theme/tokens";
import { usePalette } from "../theme/useTheme";
import { Glass, glassShadow } from "./Glass";
import { ChevronIcon } from "./icons";

const SHOW_MS = 6000;
const IN = { duration: 260, easing: Easing.out(Easing.cubic) };
const OUT = { duration: 180, easing: Easing.in(Easing.quad) };
const DISMISS_UP = -24;

// A breaking-news push that arrives while the app is open: frosted glass sliding down from the top, with the
// card's photo and headline. Tap opens the story first in the feed; a swipe up dismisses it; it leaves on its own after 6 seconds
// (the hairline shows the time left). Hidden during the tour and under sheets. Rendered once, in the root layout.
export function InAppBanner() {
  const banner = useBanner();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const overlayOpen = useAnyOverlayOpen();
  const [shown, setShown] = useState<Banner | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  const timer = useSharedValue(1);

  useEffect(() => {
    if (banner) {
      setShown(banner);
      drag.value = 0;
      progress.value = withTiming(1, IN);
      timer.value = 1;
      timer.value = withTiming(0, { duration: SHOW_MS, easing: Easing.linear });
      AccessibilityInfo.announceForAccessibility(`Breaking: ${banner.headline}`);
      const timeout = setTimeout(() => hideBanner(banner.id), SHOW_MS);
      return () => clearTimeout(timeout);
    }
    progress.value = withTiming(0, OUT, (done) => {
      if (done) scheduleOnRN(setShown, null);
    });
  }, [banner, progress, drag, timer]);

  const pan = usePanGesture({
    activeOffsetY: [-6, 6],
    onUpdate: (event) => {
      drag.value = Math.min(0, event.translationY);
    },
    onDeactivate: (event) => {
      if (event.translationY < DISMISS_UP || event.velocityY < -500) {
        if (shown) scheduleOnRN(hideBanner, shown.id);
      } else drag.value = withTiming(0, IN);
    },
  });

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * -90 + drag.value }],
  }));
  const timerStyle = useAnimatedStyle(() => ({ width: `${timer.value * 100}%` }));

  if (!shown || pathname === "/tour" || overlayOpen) return null;

  const open = () => {
    hideBanner(shown.id);
    openNotification(shown.url);
  };
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
  };

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 6 }]}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.banner, glassShadow, style]} onLayout={onLayout}>
          {size.width ? <Glass palette={palette} width={size.width} height={size.height} radius={22} /> : null}
          <Pressable
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={`Breaking news: ${shown.headline}. Opens the story.`}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            {shown.image ? (
              <Image source={shown.image} style={[styles.thumb, { backgroundColor: palette.imageFallback }]} contentFit="cover" />
            ) : null}
            <View style={styles.text}>
              <View style={styles.kicker}>
                <View style={[styles.dot, { backgroundColor: palette.accent }]} />
                <Text style={[styles.kickerText, { color: palette.accent }]}>BREAKING</Text>
                <Text style={[styles.when, { color: palette.muted }]}>· now</Text>
              </View>
              <Text style={[styles.headline, { color: palette.ink }]} numberOfLines={2}>
                {shown.headline}
              </Text>
            </View>
            <ChevronIcon color={palette.muted} size={18} />
          </Pressable>
          <View style={[styles.track, { backgroundColor: palette.hairline }]}>
            <Animated.View style={[styles.fill, { backgroundColor: palette.muted }, timerStyle]} />
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 10, right: 10 },
  banner: { borderRadius: 22 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingLeft: 11, paddingRight: 12 },
  thumb: { width: 50, height: 50, borderRadius: 13 },
  text: { flex: 1 },
  kicker: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  kickerText: { ...sans.semibold, fontSize: 11, letterSpacing: 1 },
  when: { ...sans.regular, fontSize: 12 },
  headline: { fontFamily: fonts.headline, fontSize: 16.5, lineHeight: 20.5, letterSpacing: -0.2, marginTop: 3 },
  track: { position: "absolute", left: 22, right: 22, bottom: 5, height: 2, borderRadius: 1, overflow: "hidden" },
  fill: { height: 2, opacity: 0.5 },
});
