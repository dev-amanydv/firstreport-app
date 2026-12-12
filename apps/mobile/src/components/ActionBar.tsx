import { useEffect, type ReactNode, type RefObject } from "react";
import { Pressable, StyleSheet, Text, View, type HostInstance } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import type { TourTarget } from "../lib/tour";
import { useTour } from "../tour";
import { metrics, type Palette, sans } from "../theme/tokens";
import { ClockIcon, ExternalIcon, ShareIcon, SummaryIcon } from "./icons";

type Props = {
  palette: Palette;
  visible: boolean;
  // History and Story so far appear only when the Story has more than one Event.
  eventCount: number;
  onHistory: () => void;
  onSummary: () => void;
  onSource: (() => void) | null;
  onShare: () => void;
};

const REVEAL = { duration: 180, easing: Easing.out(Easing.quad) };
const ICON_SIZE = 21;

type ActionSpec = { id: string; label: string; icon: ReactNode; text?: string; count?: number; onPress: () => void; tourTarget?: TourTarget };

// A flat row that closes the card: the Story features on the left, in words (they are what sets FirstReport
// apart), and the universal Source and Share as icons on the right.
export function ActionBar({ palette, visible, eventCount, onHistory, onSummary, onSource, onShare }: Props) {
  // Starts where it should be, so a card that mounts with the bar shown does not slide it in.
  const shown = useSharedValue(visible ? 1 : 0);
  const tour = useTour();
  useEffect(() => {
    shown.value = withTiming(visible ? 1 : 0, REVEAL);
  }, [visible, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * 12 }],
  }));

  const story: ActionSpec[] =
    eventCount > 1
      ? [
          {
            id: "history",
            label: `Timeline, ${eventCount} updates`,
            icon: <ClockIcon color={palette.ink} size={ICON_SIZE} />,
            text: "Timeline",
            count: eventCount,
            onPress: onHistory,
            tourTarget: "history",
          },
          { id: "summary", label: "Story so far", icon: <SummaryIcon color={palette.ink} size={ICON_SIZE} />, text: "Story so far", onPress: onSummary, tourTarget: "summary" },
        ]
      : [];
  const tools: ActionSpec[] = [];
  if (onSource) tools.push({ id: "source", label: "Open source article", icon: <ExternalIcon color={palette.ink} size={ICON_SIZE} />, onPress: onSource });
  tools.push({ id: "share", label: "Share", icon: <ShareIcon color={palette.ink} size={ICON_SIZE} />, onPress: onShare });

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      accessibilityRole="toolbar"
      accessibilityLabel="Story actions"
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      style={[styles.bar, { backgroundColor: palette.canvas, borderTopColor: palette.hairline }, style]}
    >
      {story.map((action) => (
        <Action key={action.id} palette={palette} {...action} targetRef={action.tourTarget ? tour?.targets[action.tourTarget] : undefined} />
      ))}
      <View style={styles.spacer} />
      {tools.map((action) => (
        <Action key={action.id} palette={palette} {...action} />
      ))}
    </Animated.View>
  );
}

function Action({ palette, label, icon, text, count, onPress, targetRef }: ActionSpec & { palette: Palette; targetRef?: RefObject<HostInstance | null> }) {
  return (
    <Pressable
      ref={targetRef}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [text ? styles.labelled : styles.iconOnly, pressed && { opacity: 0.5 }]}
    >
      {icon}
      {text ? (
        <Text style={[styles.text, { color: palette.ink }]}>
          {text}
          {count ? <Text style={{ color: palette.muted }}> {count > 99 ? "99+" : count}</Text> : null}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: metrics.actionBarHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  labelled: { flexDirection: "row", alignItems: "center", gap: 7, height: 44, paddingHorizontal: 10 },
  iconOnly: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  text: { ...sans.medium, fontSize: 14, includeFontPadding: false },
  spacer: { flex: 1 },
});
