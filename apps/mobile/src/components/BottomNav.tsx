import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Tabs } from "expo-router";
import { metrics } from "../theme/tokens";
import { usePalette } from "../theme/useTheme";
import { CompassIcon, HomeIcon, PersonIcon } from "./icons";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

// Icon-only; each tab still has a spoken label.
const LABELS: Record<string, string> = { explore: "Explore", index: "Today", account: "You" };
// Reads the theme itself: the navigator does not re-render its tab bar when the theme changes.
export function BottomNav({ state, emitter, navigateToTab, descriptors }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  // On Today the bar shares the grey behind the framed card.
  const background = state.routes[state.index]?.name === "index" ? palette.feedCanvas : palette.canvas;

  return (
    <View style={[styles.nav, { paddingBottom: insets.bottom, height: metrics.navHeight + insets.bottom, backgroundColor: background }]}>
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
            accessibilityLabel={LABELS[route.name] ?? descriptors[route.key]?.options.title ?? route.name}
            style={styles.item}
          >
            {route.name === "index" ? (
              <HomeIcon color={colour} filled={focused} cutout={background} />
            ) : route.name === "explore" ? (
              <CompassIcon color={colour} />
            ) : (
              <PersonIcon color={colour} />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row" },
  item: { flex: 1, alignItems: "center", justifyContent: "center" },
});
