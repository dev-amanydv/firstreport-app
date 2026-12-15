import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
// A sideways drag on this row scrolls the row; elsewhere it moves between the tabs (see app/(tabs)/_layout.tsx).
import { ScrollView } from "react-native-gesture-handler";
import { CATEGORY_SHORT_LABELS } from "@fr/shared";
import { metrics, type Palette, sans } from "../theme/tokens";

// The categories a reader can pick; null is "Top stories", every category together.
export type FeedCategory = keyof typeof CATEGORY_SHORT_LABELS;

const TABS: { id: FeedCategory | null; label: string }[] = [
  { id: null, label: "Top stories" },
  ...(Object.keys(CATEGORY_SHORT_LABELS) as FeedCategory[]).map((id) => ({ id, label: CATEGORY_SHORT_LABELS[id] })),
];

type Props = { palette: Palette; value: FeedCategory | null; onChange: (category: FeedCategory | null) => void };

export function CategoryStrip({ palette, value, onChange }: Props) {
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef(new Map<FeedCategory | null, number>());

  // Keep the active tab in view, with a little of the previous one showing.
  useEffect(() => {
    const x = offsets.current.get(value);
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - 56), animated: true });
  }, [value]);

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.strip, { borderBottomColor: palette.hairline }]}
      contentContainerStyle={styles.content}
      accessibilityRole="tablist"
      accessibilityLabel="Categories"
    >
      {TABS.map((tab) => {
        const selected = tab.id === value;
        return (
          <Pressable
            key={tab.label}
            onPress={() => onChange(tab.id)}
            onLayout={(event) => offsets.current.set(tab.id, event.nativeEvent.layout.x)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={styles.tab}
          >
            <Text style={[styles.label, selected ? { color: palette.ink, ...sans.semibold } : { color: palette.navInactive }]}>
              {tab.label}
            </Text>
            {selected ? <View style={[styles.underline, { backgroundColor: palette.ink }]} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0, height: metrics.stripHeight, borderBottomWidth: StyleSheet.hairlineWidth },
  content: { paddingHorizontal: 20, gap: 22 },
  tab: { height: metrics.stripHeight, justifyContent: "center" },
  label: { ...sans.regular, fontSize: 15, letterSpacing: -0.1, includeFontPadding: false },
  // The active tab is underlined, as wide as its label.
  underline: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
});
