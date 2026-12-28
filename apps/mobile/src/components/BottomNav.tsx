import { t, type Words } from "../lib/i18n";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { MaterialTopTabBarProps } from "expo-router/js-top-tabs";
import { useAppUpdate } from "../appUpdate";
import { metrics } from "../theme/tokens";
import { usePalette } from "../theme/useTheme";
import { CompassIcon, HomeIcon, PersonIcon } from "./icons";

// Icon-only; each tab still has a spoken label.
const LABELS: Record<string, Words> = { explore: "Explore", index: "Today", account: "You" };
// Reads the theme itself: the navigator does not re-render its tab bar when the theme changes.
export function BottomNav({ state, emitter, navigateToTab, descriptors, position }: MaterialTopTabBarProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  // A small dot on You while a newer version waits, until the reader has opened that tab.
  const { unseen } = useAppUpdate();
  // On Today the bar shares the grey behind the framed card; it fades with the swipe, page by page.
  const background = state.routes[state.index]?.name === "index" ? palette.feedCanvas : palette.canvas;
  const home = state.routes.findIndex((r) => r.name === "index");
  const animatedBackground = position.interpolate({
    inputRange: state.routes.map((_, i) => i),
    outputRange: state.routes.map((_, i) => (i === home ? palette.feedCanvas : palette.canvas)),
  });

  return (
    <Animated.View
      style={[styles.nav, { paddingBottom: insets.bottom, height: metrics.navHeight + insets.bottom, backgroundColor: animatedBackground }]}
    >
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const colour = focused ? palette.ink : palette.navInactive;
        const onPress = () => {
          const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={
              route.name === "account" && unseen
                ? `${t("You")}, ${t("Update available")}`
                : LABELS[route.name]
                  ? t(LABELS[route.name]!)
                  : (descriptors[route.key]?.options.title ?? route.name)
            }
            style={styles.item}
          >
            {route.name === "index" ? (
              <HomeIcon color={colour} filled={focused} cutout={background} />
            ) : route.name === "explore" ? (
              <CompassIcon color={colour} />
            ) : (
              <View>
                <PersonIcon color={colour} />
                {unseen ? <View style={[styles.dot, { backgroundColor: palette.ink, borderColor: background }]} /> : null}
              </View>
            )}
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row" },
  item: { flex: 1, alignItems: "center", justifyContent: "center" },
  // The ring in the bar's own colour cuts the dot clear of the icon.
  dot: { position: "absolute", top: -3, right: -3, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
