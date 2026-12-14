import { useEffect, useState, type ReactNode } from "react";
import { Keyboard, StyleSheet, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import * as Haptics from "expo-haptics";
import { useAnyOverlayOpen } from "../overlays";

type Navigation = {
  navigate: (name: string) => void;
  getState: () => { routes: { key: string; name: string }[] };
};
type Props = { navigation: Navigation; route: { key: string }; children: ReactNode };

// Only a clear sideways drag: vertical card swipes and scrolling fail it at once, and the horizontal rows
// (RNGH ScrollViews) and the perspective pan (20 px) take their own drags before it activates.
const ACTIVE_X = 28;
const FAIL_Y = 12;
// How far the screen gives under the finger, and how much less at the ends of the bar.
const FOLLOW = 0.3;
const FOLLOW_AT_END = 0.1;
const MAX_SHIFT = 48;
// A switch takes a quarter of the screen's width, or a flick.
const COMMIT_SHARE = 0.25;
const FLICK_VELOCITY = 500;
const RETURN = { duration: 200, easing: Easing.out(Easing.cubic) };

// A shortcut between Explore, Today and You: swipe left for the tab to the right in the bar, right for the
// one to the left. The bar stays the main way to switch. Off while a sheet is open or the keyboard is up.
export function TabSwipe({ navigation, route, children }: Props) {
  const { width } = useWindowDimensions();
  const overlayOpen = useAnyOverlayOpen();
  const keyboard = useKeyboardVisible();
  const shift = useSharedValue(0);

  const routes = navigation.getState().routes;
  const at = routes.findIndex((r) => r.key === route.key);
  // "Previous" sits to the left in the bar and comes in with a swipe to the right.
  const previous = routes[at - 1]?.name ?? null;
  const next = routes[at + 1]?.name ?? null;

  const go = (name: string) => {
    void Haptics.selectionAsync();
    navigation.navigate(name);
  };

  const pan = usePanGesture({
    enabled: !overlayOpen && !keyboard,
    activeOffsetX: [-ACTIVE_X, ACTIVE_X],
    failOffsetY: [-FAIL_Y, FAIL_Y],
    onUpdate: (event) => {
      const t = event.translationX;
      const target = t > 0 ? previous : next;
      const moved = t * (target ? FOLLOW : FOLLOW_AT_END);
      shift.value = Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, moved));
    },
    onDeactivate: (event) => {
      const t = event.translationX;
      const target = t > 0 ? previous : next;
      const flick = Math.abs(event.velocityX) > FLICK_VELOCITY && Math.sign(event.velocityX) === Math.sign(t);
      shift.value = withTiming(0, RETURN);
      if (target && (Math.abs(t) > width * COMMIT_SHARE || flick)) scheduleOnRN(go, target);
    },
  });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: shift.value }],
    opacity: 1 - (Math.abs(shift.value) / MAX_SHIFT) * 0.12,
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.fill, style]} collapsable={false}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

function useKeyboardVisible() {
  const [visible, setVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => setVisible(true));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setVisible(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return visible;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
