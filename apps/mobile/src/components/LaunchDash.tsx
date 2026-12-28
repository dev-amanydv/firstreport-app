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
// The splash logo's pixels.
const ART = { width: 1040, height: 216 };
// The width app.json gives the splash screen, so the first frame here lands exactly on the last one there.
const LOGO_WIDTH = Platform.OS === "ios" ? 260 : 184;
const LOGO_HEIGHT = (LOGO_WIDTH * ART.height) / ART.width;

const DASH_MS = 650;
const FADE_MS = 200;
// Never keep the splash screen up for a logo that is slow to decode.
const LOAD_WAIT_MS = 300;

// The app opening: the splash logo draws back a little, then dashes off to the right with its speed lines behind it,
// and the news is there. Once per cold start. It waits for nothing but its own first frame and never takes a touch.
// Opened from a notification, the card comes straight up instead.
export function LaunchDash() {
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
      // Android fades its splash screen out over 400 ms, which would leave a second logo standing over the dash.
      SplashScreen.setOptions({ duration: 0 });
      void SplashScreen.hideAsync();
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          const timing = reduceMotion ? { duration: FADE_MS } : { duration: DASH_MS, easing: Easing.bezier(0.3, 0, 0.1, 1) };
          t.value = withTiming(1, timing, () => scheduleOnRN(setRunning, false));
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [drawn, reduceMotion, t]);

  const paper = useAnimatedStyle(() => ({ opacity: reduceMotion ? 1 - t.value : interpolate(t.value, [0, 0.4, 0.85, 1], [1, 1, 0, 0]) }));
  // Past the right edge, stretched included.
  const away = (width + LOGO_WIDTH) / 2 + 60;
  const logo = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: 1 - t.value }
      : {
          transform: [
            { translateX: interpolate(t.value, [0, 0.25, 1], [0, -14, away]) },
            { skewX: `${interpolate(t.value, [0, 0.25, 0.6, 1], [0, 4, -14, -14])}deg` },
            { scaleX: interpolate(t.value, [0, 0.25, 0.6, 1], [1, 0.97, 1.2, 1.2]) },
          ],
        },
  );

  if (!running) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: palette.canvas }, paper]} />
      <View style={styles.centre}>
        <Animated.View style={logo}>
          <Image source={palette === dark ? LOGO_DARK : LOGO_LIGHT} fadeDuration={0} onLoad={() => setDrawn(true)} style={styles.logo} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  logo: { width: LOGO_WIDTH, height: LOGO_HEIGHT },
});
