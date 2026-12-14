import { Fragment, useEffect, type ReactNode, type RefObject } from "react";
import { Pressable, StyleSheet, Text, View, type HostInstance } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import type { TourTarget } from "../lib/tour";
import { useTour } from "../tour";
import { metrics, type Palette, sans } from "../theme/tokens";
import { ClockIcon, ExternalIcon, ShareNodesIcon, SummaryIcon } from "./icons";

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
const PILL_HEIGHT = 52;
const ACTION_WIDTH = 60;
const ICON_SIZE = 24;

type ActionSpec = { key: string; label: string; icon: ReactNode; badge?: number; onPress: () => void; tourTarget?: TourTarget };

export function ActionBar({ palette, visible, eventCount, onHistory, onSummary, onSource, onShare }: Props) {
  // Starts where it should be, so a card that mounts with the bar shown does not slide it in.
  const shown = useSharedValue(visible ? 1 : 0);
  const tour = useTour();
  useEffect(() => {
    shown.value = withTiming(visible ? 1 : 0, REVEAL);
  }, [visible, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * metrics.actionBarHeight }],
  }));

  // Icons only, so each one carries its meaning in its spoken label.
  const actions: ActionSpec[] = [];
  if (eventCount > 1) {
    actions.push({
      key: "history",
      label: `Timeline, ${eventCount} updates`,
      icon: <ClockIcon color={palette.ink} size={ICON_SIZE} />,
      badge: eventCount,
      onPress: onHistory,
      tourTarget: "history",
    });
    actions.push({ key: "summary", label: "Story so far", icon: <SummaryIcon color={palette.ink} size={ICON_SIZE} />, onPress: onSummary, tourTarget: "summary" });
  }
  if (onSource) {
    actions.push({ key: "source", label: "Open source article", icon: <ExternalIcon color={palette.ink} size={ICON_SIZE} />, onPress: onSource });
  }
  actions.push({ key: "share", label: "Share", icon: <ShareNodesIcon color={palette.ink} size={ICON_SIZE} />, onPress: onShare });

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      accessibilityRole="toolbar"
      accessibilityLabel="Story actions"
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      style={[styles.bar, { backgroundColor: palette.card }, style]}
    >
      <View style={[styles.pill, { backgroundColor: palette.actionPill }]}>
        {actions.map((action, i) => (
          <Fragment key={action.key}>
            {i > 0 ? <View style={[styles.pipe, { backgroundColor: palette.actionDivider }]} /> : null}
            <Action palette={palette} {...action} targetRef={action.tourTarget ? tour?.targets[action.tourTarget] : undefined} />
          </Fragment>
        ))}
      </View>
    </Animated.View>
  );
}

function Action({ palette, label, icon, badge, onPress, targetRef }: ActionSpec & { palette: Palette; targetRef?: RefObject<HostInstance | null> }) {
  return (
    <Pressable
      ref={targetRef}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.5 }]}
    >
      <View>
        {icon}
        {badge ? (
          <View style={[styles.badge, { backgroundColor: palette.neutral, borderColor: palette.actionPill }]}>
            <Text style={[styles.badgeText, { color: palette.onNeutral }]}>{badge > 99 ? "99+" : badge}</Text>
          </View>
        ) : null}
      </View>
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
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  action: { width: ACTION_WIDTH, height: PILL_HEIGHT, alignItems: "center", justifyContent: "center" },
  pipe: { width: StyleSheet.hairlineWidth * 2, height: 22, borderRadius: 1 },
  badge: {
    position: "absolute",
    top: -9,
    right: -12,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { ...sans.semibold, fontSize: 11, lineHeight: 13, includeFontPadding: false },
});
