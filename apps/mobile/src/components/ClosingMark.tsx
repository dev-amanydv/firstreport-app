import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import type { Palette } from "../theme/tokens";
import { MarkIcon } from "./icons";

const CLOSE_MS = 520;

// The two pages of the mark coming together, once, when `play` first turns true. Still with Reduce Motion on.
export function ClosingMark({ palette, size, play }: { palette: Palette; size: number; play: boolean }) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) t.value = 1;
    else if (play) t.value = withTiming(1, { duration: CLOSE_MS, easing: Easing.bezier(0.3, 0, 0.1, 1) });
  }, [play, reduceMotion, t]);

  const page = (side: -1 | 1) => {
    "worklet";
    return {
      opacity: t.value,
      transform: [
        { perspective: 420 },
        { translateX: interpolate(t.value, [0, 1], [side * size * 0.25, 0]) },
        { rotateY: `${interpolate(t.value, [0, 1], [side * -48, 0])}deg` },
      ],
    };
  };
  const left = useAnimatedStyle(() => page(-1));
  const right = useAnimatedStyle(() => page(1));

  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Animated.View style={[StyleSheet.absoluteFill, left]}>
        <MarkIcon size={size} left={palette.ink} right="transparent" />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, right]}>
        <MarkIcon size={size} left="transparent" right={palette.accent} />
      </Animated.View>
    </View>
  );
}
