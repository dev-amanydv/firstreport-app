import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Newsreader_400Regular } from "@expo-google-fonts/newsreader";
import { router, Stack, type Href } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { startTourPrefetch } from "../src/api/client";
import { loadSession } from "../src/auth/session";
import { loadCardsSeen } from "../src/authPrompt";
import { loadHintCount } from "../src/hints";
import { InAppBanner } from "../src/components/InAppBanner";
import { LaunchFold } from "../src/components/LaunchFold";
import { ToastHost } from "../src/components/ToastHost";
import { handleNotificationTaps, setupNotifications } from "../src/notifications";
import { loadQuizAnswers } from "../src/quiz";
import { loadSaved } from "../src/saved";
import { loadStreak } from "../src/streak";
import { loadTourDue } from "../src/tour";
import { dark, fonts } from "../src/theme/tokens";
import { loadAppearance, usePalette } from "../src/theme/useTheme";

// Keep the tabs underneath deep links so Android Back and swipe-back have a destination.
export const unstable_settings = { anchor: "(tabs)" };

void SplashScreen.preventAutoHideAsync();
// Read while the fonts load, so the first card already knows whether to hint.
void loadHintCount();
void loadCardsSeen();
void loadSession();
void loadSaved();
void loadStreak();
void loadQuizAnswers();
void loadTourDue();
// Channels, permission state, the push token and the streak reminder. Asks the reader for nothing.
void setupNotifications();
const appearanceReady = loadAppearance();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 2 } },
});

// The tour's card, timeline, summary and photo are fetched in the background, so it can open with no wait.
startTourPrefetch(queryClient);

// TanStack Query's "window focus" is the app coming to the foreground.
AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));

export default function RootLayout() {
  const palette = usePalette();
  const [themed, setThemed] = useState(false);
  const [loaded, error] = useFonts({
    // Newsreader at opsz 26, weight 600: the optical size the artboard's 26px headline renders at.
    [fonts.headline]: require("../assets/fonts/Newsreader-Headline-600.ttf"),
    // Newsreader 400 for reading text; the rest of the UI uses the system font.
    [fonts.reading]: Newsreader_400Regular,
  });

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.canvas);
  }, [palette.canvas]);

  useEffect(() => {
    void appearanceReady.then(() => setThemed(true));
  }, []);

  // LaunchFold takes over from the splash screen and hides it.
  const ready = (loaded || error) && themed;

  // A tapped notification opens its card or the quiz, once the navigator is mounted.
  useEffect(() => {
    if (!ready) return;
    let unsubscribe: (() => void) | undefined;
    const frame = requestAnimationFrame(() => {
      unsubscribe = handleNotificationTaps((target) => router.push(target as Href));
    });
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe?.();
    };
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.canvas }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          {/* Follows the app's theme choice, which may differ from the phone's. */}
          <StatusBar style={palette === dark ? "light" : "dark"} />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.canvas } }}>
            <Stack.Screen name="event/[id]" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
            <Stack.Screen name="profile" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
            <Stack.Screen name="tour" options={{ presentation: "fullScreenModal", animation: "fade", gestureEnabled: false }} />
          </Stack>
          <ToastHost />
          <InAppBanner />
          <LaunchFold />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
