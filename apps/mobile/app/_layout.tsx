import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Newsreader_400Regular } from "@expo-google-fonts/newsreader";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import { NotoSerifDevanagari_400Regular, NotoSerifDevanagari_600SemiBold } from "@expo-google-fonts/noto-serif-devanagari";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { startTourPrefetch } from "../src/api/client";
import { loadSession } from "../src/auth/session";
import { loadUpdatePrompts } from "../src/appUpdate";
import { loadCardsSeen } from "../src/authPrompt";
import { openNotification } from "../src/feedLead";
import { loadHintCount } from "../src/hints";
import { InAppBanner } from "../src/components/InAppBanner";
import { LanguageAsk } from "../src/components/LanguageAsk";
import { LaunchDash } from "../src/components/LaunchDash";
import { ToastHost } from "../src/components/ToastHost";
import { UpdateGate } from "../src/components/UpdateGate";
import { useKeepRouter } from "../src/keepRouter";
import { loadLanguage, useLang } from "../src/language";
import type { Lang } from "../src/lib/i18n";
import { handleNotificationTaps, setupNotifications } from "../src/notifications";
import { loadPlace } from "../src/place";
import { loadQuizAnswers } from "../src/quiz";
import { loadSaved, syncSaved } from "../src/saved";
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
void loadUpdatePrompts();
// Channels, permission state, the push token and the streak reminder. Asks the reader for nothing.
void setupNotifications();
const languageReady = loadLanguage();
const settingsReady = Promise.all([loadAppearance(), languageReady, loadPlace()]);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 2 } },
});

// The tour's card, timeline, summary and photo are fetched in the background, so it can open with no wait.
// In the chosen language, and again whenever that changes.
void languageReady.then(() => startTourPrefetch(queryClient));

// TanStack Query's "window focus" is the app coming to the foreground.
AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));

export default function RootLayout() {
  useKeepRouter();
  const palette = usePalette();
  const lang = useLang();
  const [themed, setThemed] = useState(false);
  const [loaded, error] = useFonts({
    // Newsreader at opsz 26, weight 600: the optical size the artboard's 26px headline renders at.
    [fonts.headline]: require("../assets/fonts/Newsreader-Headline-600.ttf"),
    // Newsreader 400 for reading text; the rest of the UI uses the system font.
    [fonts.reading]: Newsreader_400Regular,
    [fonts.headlineHindi]: NotoSerifDevanagari_600SemiBold,
    [fonts.readingHindi]: NotoSerifDevanagari_400Regular,
  });

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.canvas);
  }, [palette.canvas]);

  useEffect(() => {
    void settingsReady.then(() => setThemed(true));
  }, []);

  // A changed language needs its own tour and saved headlines.
  const firstLang = useRef<Lang | null>(null);
  useEffect(() => {
    if (!themed) return;
    if (firstLang.current && firstLang.current !== lang) {
      startTourPrefetch(queryClient);
      void syncSaved();
    }
    firstLang.current = lang;
  }, [lang, themed]);

  // LaunchDash takes over from the splash screen and hides it.
  const ready = (loaded || error) && themed;

  // A tapped notification opens its story in the feed, or the quiz, once the navigator is mounted.
  useEffect(() => {
    if (!ready) return;
    let unsubscribe: (() => void) | undefined;
    const frame = requestAnimationFrame(() => {
      unsubscribe = handleNotificationTaps(openNotification);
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
          {/* A new language starts the screens afresh, so every word and the feed change together. */}
          <Stack key={lang} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.canvas } }}>
            <Stack.Screen name="event/[id]" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
            <Stack.Screen name="profile" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
            <Stack.Screen name="place" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
            <Stack.Screen name="drive" options={{ presentation: "fullScreenModal", animation: "fade", gestureEnabled: false }} />
            <Stack.Screen name="tour" options={{ presentation: "fullScreenModal", animation: "fade", gestureEnabled: false }} />
          </Stack>
          <ToastHost />
          <InAppBanner />
          <LanguageAsk />
          <UpdateGate />
          <LaunchDash />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
