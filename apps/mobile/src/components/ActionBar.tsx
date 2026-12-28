import { Fragment, useEffect, type ReactNode, type RefObject } from "react";
import { Pressable, StyleSheet, View, type HostInstance } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import type { TourTarget } from "../lib/tour";
import { useTour } from "../tour";
import { metrics, type Palette, sans } from "../theme/tokens";
import { ClockIcon, ExternalIcon, ShareNodesIcon, SummaryIcon } from "./icons";
import { t } from "../lib/i18n";
import { Text } from "./Text";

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
const PILL_PAD = 4;
const SEGMENT_HEIGHT = PILL_HEIGHT - PILL_PAD * 2;
const ACTION_WIDTH = 54;
const ICON_SIZE = 24;
const TIMELINE_ICON_SIZE = 20;

type ActionSpec = { key: string; label: string; icon: ReactNode; onPress: () => void; tourTarget?: TourTarget };

// The split pill (2026-12-15): Timeline, the app's main feature, is a segment one step darker than the pill,
// with its label and update count; Story so far, Source and Share stay as quiet icons beside it.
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

  const hasStory = eventCount > 1;
  // Icons only, so each one carries its meaning in its spoken label.
  const actions: ActionSpec[] = [];
  if (hasStory) {
    actions.push({ key: "summary", label: t("Story so far"), icon: <SummaryIcon color={palette.ink} size={ICON_SIZE} />, onPress: onSummary, tourTarget: "summary" });
  }
  if (onSource) {
    actions.push({ key: "source", label: t("Open source article"), icon: <ExternalIcon color={palette.ink} size={ICON_SIZE} />, onPress: onSource });
  }
  actions.push({ key: "share", label: t("Share"), icon: <ShareNodesIcon color={palette.ink} size={ICON_SIZE} />, onPress: onShare });

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      accessibilityRole="toolbar"
      accessibilityLabel={t("Story actions")}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      style={[styles.bar, { backgroundColor: palette.card }, style]}
    >
      <View style={[styles.pill, { backgroundColor: palette.actionBar, paddingHorizontal: hasStory ? PILL_PAD : 8 }]}>
        {hasStory ? (
          <Pressable
            ref={tour?.targets.history}
            onPress={onHistory}
            accessibilityRole="button"
            accessibilityLabel={t("Timeline, {n} updates", { n: eventCount })}
            style={({ pressed }) => [styles.timeline, { backgroundColor: palette.actionBarOn }, pressed && { opacity: 0.8 }]}
          >
            <ClockIcon color={palette.ink} size={TIMELINE_ICON_SIZE} />
            {/* Capped: the pill is one row and would outgrow the card at the largest phone fonts. */}
            <Text style={[styles.timelineText, { color: palette.ink }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {t("Timeline ·")}{" "}{eventCount > 99 ? "99+" : eventCount}
            </Text>
          </Pressable>
        ) : null}
        {actions.map(({ key, ...action }, i) => (
          <Fragment key={key}>
            {i > 0 || hasStory ? <View style={[styles.pipe, { backgroundColor: palette.actionDivider }]} /> : null}
            <Action {...action} targetRef={action.tourTarget ? tour?.targets[action.tourTarget] : undefined} />
          </Fragment>
        ))}
      </View>
    </Animated.View>
  );
}

function Action({ label, icon, onPress, targetRef }: Omit<ActionSpec, "key"> & { targetRef?: RefObject<HostInstance | null> }) {
  return (
    <Pressable
      ref={targetRef}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.5 }]}
    >
      {icon}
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
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
  },
  timeline: {
    height: SEGMENT_HEIGHT,
    borderRadius: SEGMENT_HEIGHT / 2,
    paddingLeft: 14,
    paddingRight: 16,
    marginRight: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  timelineText: { ...sans.semibold, fontSize: 14, lineHeight: 18, includeFontPadding: false },
  // The icons move closer together on a narrow phone, so the pill stays inside the card.
  action: { flexBasis: ACTION_WIDTH, flexShrink: 1, height: PILL_HEIGHT, alignItems: "center", justifyContent: "center" },
  pipe: { width: StyleSheet.hairlineWidth * 2, height: 22, borderRadius: 1 },
});
