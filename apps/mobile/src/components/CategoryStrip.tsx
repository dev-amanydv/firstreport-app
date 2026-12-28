import type { Words } from "../lib/i18n";
import { useEffect, useRef } from "react";
import { Image, Pressable, StyleSheet, View, type ScrollViewInstance } from "react-native";
// A sideways drag on this row scrolls the row; elsewhere it moves between the tabs (see app/(tabs)/_layout.tsx).
import { ScrollView } from "react-native-gesture-handler";
import { CATEGORY_SHORT_LABELS } from "@fr/shared";
import { dark, metrics, type Palette, sans } from "../theme/tokens";
import { t } from "../lib/i18n";
import { CarIcon, PinIcon } from "./icons";
import { Text } from "./Text";

// The categories a reader can pick; null is "Top stories", every category together.
export type FeedCategory = keyof typeof CATEGORY_SHORT_LABELS;

// The local tab stands beside the categories.
export type FeedTab = FeedCategory | "local";

const TABS: { id: FeedCategory | null; label: Words }[] = [
  { id: null, label: "Top stories" },
  ...(Object.keys(CATEGORY_SHORT_LABELS) as FeedCategory[]).map((id) => ({ id, label: CATEGORY_SHORT_LABELS[id] })),
];

const NAME_LIGHT = require("../../assets/images/wordmark.png");
const NAME_DARK = require("../../assets/images/wordmark-dark.png");
const NAME_WIDTH = 104;

type Props = {
  palette: Palette;
  value: FeedTab | null;
  onChange: (tab: FeedTab | null) => void;
  onHome: () => void;
  // The local tab: the chosen place's name, or null until one is chosen (a tap then opens the picker). Left out while
  // the server has no local news.
  local?: { name: string | null; onPick: () => void };
  // Opens driving mode; left out while the server has no voice.
  onListen?: () => void;
};

export function CategoryStrip({ palette, value, onChange, onHome, local, onListen }: Props) {
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef(new Map<FeedTab | null, number>());

  // Keep the active tab in view, with a little of the previous one showing.
  useEffect(() => {
    const x = offsets.current.get(value);
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - 56), animated: true });
  }, [value]);

  // Second, right after Top stories.
  const tabs: { id: FeedTab | null; label: string }[] = TABS.map((tab) => ({ id: tab.id, label: t(tab.label) }));
  if (local) tabs.splice(1, 0, { id: "local", label: local.name ?? t("Near you") });

  return (
    <View style={[styles.strip, { borderBottomColor: palette.hairline }]}>
      {/* The FirstReport name, always in view; the categories scroll under its edge. */}
      <Pressable
        onPress={onHome}
        accessibilityRole="button"
        accessibilityLabel={t("FirstReport, go to the newest story")}
        style={({ pressed }) => [styles.home, pressed && { opacity: 0.5 }]}
      >
        <Image source={palette === dark ? NAME_DARK : NAME_LIGHT} style={styles.name} fadeDuration={0} />
        <View style={[styles.divider, { backgroundColor: palette.actionDivider }]} />
      </Pressable>
      <View style={styles.scroller}>
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.content}
          accessibilityRole="tablist"
          accessibilityLabel={t("Categories")}
        >
          {tabs.map((tab) => {
            const selected = tab.id === value;
            return (
              <Pressable
                key={tab.id ?? "top"}
                onPress={() => (tab.id === "local" && !local?.name ? local?.onPick() : onChange(tab.id))}
                onLayout={(event) => offsets.current.set(tab.id, event.nativeEvent.layout.x)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                style={styles.tab}
              >
                {tab.id === "local" && !local?.name ? <PinIcon color={palette.navInactive} size={15} /> : null}
                {/* One line, broken simply: some Android phones measure a label narrower than they draw it, and its last
                    word then wraps out of sight. */}
                <Text numberOfLines={1} textBreakStrategy="simple" style={[styles.label, selected ? { color: palette.ink, ...sans.semibold } : { color: palette.navInactive }]}>
                  {tab.label}
                </Text>
                {selected ? <View style={[styles.underline, { backgroundColor: palette.ink }]} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        <View
          pointerEvents="none"
          style={[styles.fade, { backgroundImage: `linear-gradient(to right, ${palette.feedCanvas}, ${palette.feedCanvas}00)` }]}
        />
        {onListen ? (
          <View
            pointerEvents="none"
            style={[styles.fadeEnd, { backgroundImage: `linear-gradient(to left, ${palette.feedCanvas}, ${palette.feedCanvas}00)` }]}
          />
        ) : null}
      </View>
      {onListen ? (
        <Pressable
          onPress={onListen}
          accessibilityRole="button"
          accessibilityLabel={t("Driving mode, hear the headlines")}
          style={({ pressed }) => [styles.listen, pressed && { opacity: 0.5 }]}
        >
          <CarIcon color={palette.ink} size={24} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", height: metrics.stripHeight, borderBottomWidth: StyleSheet.hairlineWidth },
  home: { height: metrics.stripHeight, paddingLeft: 14, paddingRight: 13 },
  // Stands on the same baseline as the category labels.
  name: { width: NAME_WIDTH, height: (NAME_WIDTH * 281) / 1769, marginTop: 14.1 },
  divider: { position: "absolute", right: 0, top: 14, width: 1, height: 16 },
  scroller: { flex: 1 },
  fade: { position: "absolute", left: 0, top: 0, bottom: 0, width: 14 },
  fadeEnd: { position: "absolute", right: 0, top: 0, bottom: 0, width: 28 },
  listen: { width: 52, height: metrics.stripHeight, alignItems: "center", justifyContent: "center" },
  content: { paddingLeft: 14, paddingRight: 20, gap: 22 },
  tab: { height: metrics.stripHeight, flexDirection: "row", alignItems: "center", gap: 4 },
  label: { ...sans.regular, flexShrink: 0, fontSize: 15, letterSpacing: -0.1, includeFontPadding: false },
  // The active tab is underlined, as wide as its label.
  underline: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
});
