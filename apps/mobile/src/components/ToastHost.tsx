import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { hideToast, useToast, type Toast } from "../toast";
import { metrics, sans } from "../theme/tokens";
import { usePalette } from "../theme/useTheme";
import { BookmarkIcon } from "./icons";
import { Text } from "./Text";

const SHOW_MS = 2600;
const HEIGHT = 50;
const IN = { duration: 220, easing: Easing.out(Easing.cubic) };
const OUT = { duration: 160, easing: Easing.in(Easing.quad) };
// Toasts come from the card's bookmark, so the bar sits just above the card's action row, never over it.
const GAP = 8;

// A solid snackbar: one line, an optional icon and one text action. Rendered once, in the root layout.
export function ToastHost() {
  const toast = useToast();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  // Keeps the last toast on screen while it animates out.
  const [shown, setShown] = useState<Toast | null>(null);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (toast) {
      setShown(toast);
      progress.value = 0;
      progress.value = withTiming(1, IN);
      AccessibilityInfo.announceForAccessibility(toast.message);
      const timer = setTimeout(() => hideToast(toast.id), SHOW_MS);
      return () => clearTimeout(timer);
    }
    progress.value = withTiming(0, OUT, (done) => {
      if (done) scheduleOnRN(setShown, null);
    });
  }, [toast, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 12 }],
  }));

  if (!shown) return null;
  const saved = shown.icon === "saved";

  return (
    <View
      pointerEvents="box-none"
      style={[styles.host, { bottom: insets.bottom + metrics.navHeight + metrics.actionBarHeight + GAP }]}
    >
      <Animated.View
        style={[styles.toast, { backgroundColor: palette.toastBg, borderColor: palette.toastEdge }, style]}
        accessibilityLiveRegion="polite"
      >
        {shown.icon ? <BookmarkIcon color={palette.toastText} size={18} filled={saved} /> : null}
        <Text style={[styles.message, { color: palette.toastText }]} numberOfLines={1}>
          {shown.message}
        </Text>
        {shown.action ? (
          <Pressable
            onPress={() => {
              shown.action!.onPress();
              hideToast(shown.id);
            }}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => [styles.action, pressed && { opacity: 0.5 }]}
          >
            <Text style={[styles.actionText, { color: palette.toastText }]}>{shown.action.label}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 12, right: 12 },
  toast: {
    height: HEIGHT,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    paddingRight: 4,
    gap: 12,
    // A soft lift on iOS; Android uses elevation, which works here because the bar is opaque.
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
      default: { elevation: 6 },
    }),
  },
  message: { flex: 1, ...sans.medium, fontSize: 14, lineHeight: 18, includeFontPadding: false },
  action: { height: HEIGHT, paddingHorizontal: 14, justifyContent: "center" },
  actionText: { ...sans.semibold, fontSize: 14, letterSpacing: 0.1, includeFontPadding: false },
});
