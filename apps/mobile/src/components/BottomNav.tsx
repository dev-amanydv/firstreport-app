import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Tabs } from "expo-router";
import { metrics, sans } from "../theme/tokens";
import { usePalette } from "../theme/useTheme";
import { PersonIcon, SearchIcon, TodayIcon } from "./icons";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

// Each tab has its icon and a short label (Apple's HIG labels tab bar items).
const LABELS: Record<string, string> = { explore: "Explore", index: "Today", account: "You" };
// Reads the theme itself: the navigator does not re-render its tab bar when the theme changes.
export function BottomNav({ state, emitter, navigateToTab, descriptors }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();

  return (
    <View style={[styles.nav, { paddingBottom: insets.bottom, height: metrics.navHeight + insets.bottom, backgroundColor: palette.canvas, borderTopColor: palette.hairline }]}>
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
              <TodayIcon color={colour} filled={focused} cutout={palette.canvas} />
            ) : route.name === "explore" ? (
              <SearchIcon color={colour} size={24} />
            ) : (
              <PersonIcon color={colour} />
            )}
            <Text style={[styles.label, { color: colour }]}>{LABELS[route.name] ?? route.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  item: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { ...sans.medium, fontSize: 10.5, letterSpacing: 0.1, includeFontPadding: false },
});
