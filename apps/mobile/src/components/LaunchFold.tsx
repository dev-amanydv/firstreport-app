import { useEffect, useState } from "react";
import { Image, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { openedFromNotification } from "../notifications";
import { useOverlay } from "../overlays";
import { dark } from "../theme/tokens";
import { usePalette } from "../theme/useTheme";

const LOGO_LIGHT = require("../../assets/images/splash-logo.png");
const LOGO_DARK = require("../../assets/images/splash-logo-dark.png");
// The splash logo's pixels, and the gaps that part the left page, the right page and the name.
const ART = { width: 1529, height: 350, leftEnd: 181, rightEnd: 395 };
// The width app.json gives the splash screen, so the first frame here lands exactly on the last one there.
const LOGO_WIDTH = Platform.OS === "ios" ? 260 : 184;
const K = LOGO_WIDTH / ART.width;

const OPEN_MS = 650;
const FADE_MS = 200;
// Never keep the splash screen up for a logo that is slow to decode.
const LOAD_WAIT_MS = 300;

// The app opening: the splash logo lets go of its name, and its two pages swing past the reader like a cover,
// with the news behind them (packages/designs/branding). Once per cold start. It waits for nothing but its own
// first frame and never takes a touch. Opened from a notification, the card comes straight up instead.
export function LaunchFold() {
  const palette = usePalette();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const [running, setRunning] = useState(() => !openedFromNotification());
  const [drawn, setDrawn] = useState(false);
  const t = useSharedValue(0);
  // The tour, the sign-in and notification asks and the in-app banner wait until it is over.
  useOverlay(running);

  useEffect(() => {
    if (!running) {
      void SplashScreen.hideAsync();
      return;
    }
    const timer = setTimeout(() => setDrawn(true), LOAD_WAIT_MS);
    return () => clearTimeout(timer);
  }, [running]);

  useEffect(() => {
    if (!drawn) return;
    // The clock starts two frames after the splash screen goes, so a busy first render cannot eat the opening.
    let frame = requestAnimationFrame(() => {
      void SplashScreen.hideAsync();
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          const timing = reduceMotion ? { duration: FADE_MS } : { duration: OPEN_MS, easing: Easing.bezier(0.3, 0, 0.1, 1) };
          t.value = withTiming(1, timing, () => scheduleOnRN(setRunning, false));
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [drawn, reduceMotion, t]);

  // Each page first moves to the middle of the screen, then past its own edge, turning on its outer side.
  const logoLeft = (width - LOGO_WIDTH) / 2;
  const reach = 88 * K * 4;
  const leftStops = [0, width / 2 - reach - logoLeft, -(logoLeft + 80)];
  const rightEdge = logoLeft + 350 * K;
  const rightStops = [0, width / 2 + reach - rightEdge, width + 80 - rightEdge];

  const paper = useAnimatedStyle(() => ({ opacity: reduceMotion ? 1 - t.value : interpolate(t.value, [0, 0.4, 0.85, 1], [1, 1, 0, 0]) }));
  const name = useAnimatedStyle(() => ({ opacity: reduceMotion ? 1 - t.value : interpolate(t.value, [0, 0.3, 1], [1, 0, 0]) }));
  // The clock is read in each useAnimatedStyle, not here: Reanimated only follows shared values it sees there.
  const page = (now: number, stops: number[], turn: number) => {
    "worklet";
    if (reduceMotion) return { opacity: 1 - now };
    return {
      opacity: interpolate(now, [0, 0.8, 1], [1, 1, 0]),
      transform: [
        { perspective: 900 },
        { translateX: interpolate(now, [0, 0.35, 1], stops) },
        { scale: interpolate(now, [0, 0.35, 1], [1, 1.5, 6]) },
        { rotateY: `${interpolate(now, [0, 0.35, 1], [0, 0, turn])}deg` },
      ],
    };
  };
  const leftPage = useAnimatedStyle(() => page(t.value, leftStops, -72));
  const rightPage = useAnimatedStyle(() => page(t.value, rightStops, 72));

  if (!running) return null;

  const source = palette === dark ? LOGO_DARK : LOGO_LIGHT;
  // One picture, seen through three windows, so the parts always line up.
  const part = (from: number, to: number, onLoad?: () => void) => (
    <Image source={source} fadeDuration={0} onLoad={onLoad} style={[styles.art, { left: -from * K }]} key={`${from}-${to}`} />
  );
  const box = (from: number, to: number) => ({ left: from * K, width: (to - from) * K });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: palette.canvas }, paper]} />
      <View style={styles.centre}>
        <View style={styles.logo}>
          <Animated.View style={[styles.part, box(ART.rightEnd, ART.width), name]}>{part(ART.rightEnd, ART.width)}</Animated.View>
          <Animated.View style={[styles.part, styles.hingeLeft, box(0, ART.leftEnd), leftPage]}>{part(0, ART.leftEnd, () => setDrawn(true))}</Animated.View>
          <Animated.View style={[styles.part, styles.hingeRight, box(ART.leftEnd, ART.rightEnd), rightPage]}>{part(ART.leftEnd, ART.rightEnd)}</Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  logo: { width: LOGO_WIDTH, height: ART.height * K },
  part: { position: "absolute", top: 0, bottom: 0, overflow: "hidden" },
  hingeLeft: { transformOrigin: "left center" },
  hingeRight: { transformOrigin: "right center" },
  art: { position: "absolute", top: 0, width: LOGO_WIDTH, height: ART.height * K },
});
