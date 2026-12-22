import { useEffect, useState } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchFeed, useAppConfig, useFeed } from "../api/client";
import { chooseLanguage, markLanguageAsked, useLanguageState } from "../language";
import { languageAsk, languageOrder, type Lang } from "../lib/i18n";
import { useAnyOverlayOpen, useOverlay } from "../overlays";
import { fonts, type Palette, sans } from "../theme/tokens";
import { usePalette } from "../theme/useTheme";
import { LANGUAGE_NAMES } from "./LanguagePicker";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

// A new reader whose config is this late starts in English, and gets the small sheet on a later launch instead.
const SCREEN_WAIT_MS = 2000;
// The sheet waits until the reader has settled on a card.
const SHEET_DELAY_MS = 1500;

// The same made-up headline in both, so the choice is shown rather than described.
const SAMPLE: Record<Lang, string> = {
  en: "Monsoon reaches Kerala three days early",
  hi: "केरल में तीन दिन पहले पहुंचा मानसून",
};

// Asks for the language once: a full screen for new readers, a small sheet for those already reading in English.
export function LanguageAsk() {
  const palette = usePalette();
  const config = useAppConfig();
  const state = useLanguageState();
  const ask = languageAsk({ ...state, offered: config.data?.languages });
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), SCREEN_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  // Once open it stays until answered, however long that takes.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (ask === "screen" && !late) setOpen(true);
  }, [ask, late]);

  if (ask === "screen" && open) return <FirstLaunch palette={palette} />;
  if (ask === "sheet") return <SwitchSheet palette={palette} />;
  return null;
}

function FirstLaunch({ palette }: { palette: Palette }) {
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const [order] = useState(() => languageOrder(Intl.DateTimeFormat().resolvedOptions().locale));
  // The tour and the other prompts wait behind it.
  useOverlay(true);
  useEffect(() => {
    void prefetchFeed(client, order[0]!);
    // Android back must not leave the question half answered behind the feed.
    const back = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => back.remove();
  }, [client, order]);

  return (
    <Animated.View
      exiting={FadeOut.duration(220)}
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, styles.screen, { backgroundColor: palette.canvas, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
    >
      <View style={styles.titles}>
        {order.map((lang) => (
          <Text key={lang} style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
            {lang === "hi" ? "खबरें किस भाषा में पढ़ेंगे?" : "Which language do you read news in?"}
          </Text>
        ))}
      </View>
      <View style={styles.options}>
        {order.map((lang) => (
          <Pressable
            key={lang}
            onPress={() => chooseLanguage(lang)}
            accessibilityRole="button"
            accessibilityLabel={LANGUAGE_NAMES[lang]}
            style={({ pressed }) => [styles.option, { backgroundColor: palette.card, borderColor: palette.hairline }, pressed && { opacity: 0.7 }]}
          >
            <Text style={[styles.name, { color: palette.muted }]}>{LANGUAGE_NAMES[lang]}</Text>
            <Text style={[styles.sample, { color: palette.ink }]}>{SAMPLE[lang]}</Text>
          </Pressable>
        ))}
      </View>
      <View>
        {order.map((lang) => (
          <Text key={lang} style={[styles.note, { color: palette.muted }]}>
            {lang === "hi" ? "अकाउंट में कभी भी बदल सकते हैं।" : "You can change this any time in Account."}
          </Text>
        ))}
      </View>
    </Animated.View>
  );
}

function SwitchSheet({ palette }: { palette: Palette }) {
  const covered = useAnyOverlayOpen();
  const reading = !!useFeed(null).data?.pages[0]?.items.length;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (visible || covered || !reading) return;
    const timer = setTimeout(() => setVisible(true), SHEET_DELAY_MS);
    return () => clearTimeout(timer);
  }, [visible, covered, reading]);

  // Answered either way it never comes back; the wait lets the sheet slide away first.
  const close = (then: () => void) => {
    setVisible(false);
    setTimeout(then, 260);
  };

  return (
    <Sheet palette={palette} visible={visible} title="अब हिंदी में पढ़ें" onClose={() => close(markLanguageAsked)}>
      <Text style={[styles.body, { color: palette.body }]}>FirstReport is now in Hindi too. You can change this any time in Account.</Text>
      <Pressable
        onPress={() => close(() => chooseLanguage("hi"))}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, { backgroundColor: palette.ink }, pressed && { opacity: 0.7 }]}
      >
        <Text style={[styles.buttonText, { color: palette.canvas }]}>हिंदी में पढ़ें</Text>
      </Pressable>
      <Pressable
        onPress={() => close(markLanguageAsked)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.5 }]}
      >
        <Text style={[styles.buttonText, { color: palette.ink }]}>Keep English</Text>
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 20, justifyContent: "space-between" },
  titles: { gap: 6, marginTop: 24 },
  title: { fontFamily: fonts.headline, fontSize: 25, lineHeight: 30, letterSpacing: -0.3 },
  options: { gap: 14 },
  option: { borderRadius: 20, borderWidth: 1, padding: 20, minHeight: 136, gap: 10 },
  name: { ...sans.semibold, fontSize: 15, lineHeight: 20 },
  sample: { fontFamily: fonts.headline, fontSize: 24, lineHeight: 29 },
  note: { ...sans.regular, fontSize: 13, lineHeight: 19, textAlign: "center" },
  body: { ...sans.regular, fontSize: 15.5, lineHeight: 22 },
  button: { minHeight: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 12 },
  buttonText: { ...sans.semibold, fontSize: 16, lineHeight: 22 },
});
