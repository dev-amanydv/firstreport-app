import { useEffect } from "react";
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import type { Palette } from "../theme/tokens";
import { MarkIcon } from "./icons";

const ARRIVE_MS = 520;

// The logo's F running in from the left and coming to rest, once, when `play` first turns true. Still with Reduce
// Motion on.
export function ArrivingMark({ palette, size, play }: { palette: Palette; size: number; play: boolean }) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) t.value = 1;
    else if (play) t.value = withTiming(1, { duration: ARRIVE_MS, easing: Easing.bezier(0.2, 0, 0, 1) });
  }, [play, reduceMotion, t]);

  const mark = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.5, 1], [0, 1, 1]),
    transform: [{ translateX: interpolate(t.value, [0, 1], [-size, 0]) }, { skewX: `${interpolate(t.value, [0, 0.6, 1], [-14, -8, 0])}deg` }],
  }));

  return (
    <Animated.View style={mark} accessible={false}>
      <MarkIcon size={size} color={palette.accent} />
    </Animated.View>
  );
}
