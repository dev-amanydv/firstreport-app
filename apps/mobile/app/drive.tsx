import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import { StatusBar } from "expo-status-bar";
import { CATEGORY_SHORT_LABELS, categorySchema, FEED_PROGRESS_WINDOW_HOURS, type CardPayload } from "@fr/shared";
import { useAppConfig } from "../src/api/client";
import { AgainIcon, BookmarkIcon, CloseIcon, MoreTextIcon, NextTrackIcon, PauseIcon, PlayIcon, PreviousTrackIcon } from "../src/components/icons";
import { Text } from "../src/components/Text";
import { t, type Lang } from "../src/lib/i18n";
import { headlineSize, type ListenMode } from "../src/lib/listen";
import {
  checkForNew,
  isOver,
  nextStory,
  previousStory,
  setListenLang,
  setListenMode,
  startListening,
  stopListening,
  tellMeMore,
  toggleListening,
  useListening,
} from "../src/listen";
import { useOverlay } from "../src/overlays";
import { toggleSaved, useIsSaved } from "../src/saved";
import { dark, fonts, sans } from "../src/theme/tokens";
import { showToast } from "../src/toast";

// Driving mode (design: packages/designs/driving-mode): the day's headlines read aloud one after another. Few,
// very large controls, always dark whatever the app's theme, and nothing on it that has to be read. Leaving
// the app keeps it playing; closing this screen stops it.
export default function DriveScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ category?: string }>();
  const category = params.category === "local" ? "local" : (categorySchema.safeParse(params.category).data ?? null);
  const { phase, mode, lang, cards, index, more } = useListening();
  const card = cards[index];
  const hindi = useAppConfig().data?.languages?.includes("hi") === true || lang === "hi";

  // No sign-in, notification or language sheet over it, and no banner.
  useOverlay(true);
  useEffect(() => {
    void startListening(category);
    return stopListening;
  }, [category]);

  const over = isOver(phase);
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <StatusBar style="light" />
      {over ? null : <StayAwake />}
      <View style={styles.top}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t("Close driving mode")}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <CloseIcon color={dark.ink} size={28} />
        </Pressable>
        <View style={styles.modes} accessibilityRole="tablist">
          <Segment selected={mode === "headlines"} label={t("Headlines")} onPress={() => setListenMode("headlines")} />
          <Segment selected={mode === "full"} label={t("Full stories")} onPress={() => setListenMode("full")} />
        </View>
        {hindi ? <LanguageButton lang={lang} /> : null}
      </View>
      {phase === "untranslated" ? (
        <NoHindi />
      ) : over ? (
        <Ending ok={phase === "done"} count={cards.length} mode={mode} onRetry={() => void startListening(category)} />
      ) : (
        <>
          <NowReading card={card} phase={phase} index={index} total={cards.length} more={more} />
          <View style={styles.deck}>
            <Pressable onPress={press(previousStory)} accessibilityRole="button" accessibilityLabel={t("Previous story")} style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
              <PreviousTrackIcon color={dark.ink} size={40} />
            </Pressable>
            <Pressable
              onPress={press(toggleListening)}
              accessibilityRole="button"
              accessibilityLabel={phase === "paused" ? t("Play") : t("Pause")}
              accessibilityState={{ busy: phase === "loading" || phase === "waiting" }}
              style={({ pressed }) => [styles.main, pressed && styles.mainPressed]}
            >
              {phase === "loading" || phase === "waiting" ? (
                <ActivityIndicator size="large" color={dark.canvas} />
              ) : phase === "paused" ? (
                <PlayIcon color={dark.canvas} size={64} />
              ) : (
                <PauseIcon color={dark.canvas} size={64} />
              )}
            </Pressable>
            <Pressable onPress={press(nextStory)} accessibilityRole="button" accessibilityLabel={t("Next story")} style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
              <NextTrackIcon color={dark.ink} size={40} />
            </Pressable>
          </View>
          <View style={styles.low}>
            {mode === "headlines" ? (
              <BigButton
                wide
                lit={more}
                disabled={!card || phase === "waiting"}
                label={t("Tell me more")}
                icon={<MoreTextIcon color={dark.ink} size={26} />}
                onPress={() => void tellMeMore().then((ok) => ok || showToast({ message: t("Couldn't get the full story") }))}
              />
            ) : null}
            <SaveStory card={phase === "waiting" ? undefined : card} />
          </View>
        </>
      )}
    </View>
  );
}

const press = (action: () => void) => () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  action();
};

function StayAwake() {
  useKeepAwake("drive");
  return null;
}

// Names the language it switches to, in that language, like the switch on a translated card.
function LanguageButton({ lang }: { lang: Lang }) {
  const toHindi = lang === "en";
  return (
    <Pressable
      onPress={press(() => setListenLang(toHindi ? "hi" : "en"))}
      accessibilityRole="button"
      accessibilityLabel={toHindi ? t("Listen in Hindi") : t("Listen in English")}
      style={({ pressed }) => [styles.language, pressed && styles.pressed]}
    >
      <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={styles.languageText}>
        {toHindi ? "हिंदी" : "EN"}
      </Text>
    </Pressable>
  );
}

function Segment({ selected, label, onPress }: { selected: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={press(onPress)}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      style={[styles.mode, selected && styles.modeOn]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2} style={[styles.modeText, selected && styles.modeTextOn]}>
        {label}
      </Text>
    </Pressable>
  );
}

type NowReadingProps = { card: CardPayload | undefined; phase: string; index: number; total: number; more: boolean };

// The headline pauses too: a target the size of half the screen.
function NowReading({ card, phase, index, total, more }: NowReadingProps) {
  const { height } = useWindowDimensions();
  const waiting = phase === "waiting";
  const headline = waiting ? t("Waiting for signal") : (card?.headline ?? t("Getting your headlines"));
  const size = headlineSize(headline, height);
  const note = waiting
    ? t("Your news carries on by itself when the connection is back.")
    : more
      ? t("Reading the full story")
      : null;
  return (
    <Pressable onPress={press(toggleListening)} accessible={false} style={styles.story}>
      {card ? (
        <View style={styles.where}>
          <Text style={styles.category}>{card.category === "other" ? "" : t(CATEGORY_SHORT_LABELS[card.category])}</Text>
          <Text style={styles.count}>{t("{n} of {total}", { n: index + 1, total })}</Text>
        </View>
      ) : null}
      <Text
        maxFontSizeMultiplier={1.15}
        accessibilityRole="header"
        style={[styles.headline, { fontSize: size, lineHeight: Math.round(size * 1.1) }, phase === "paused" && styles.dimmed]}
      >
        {headline}
      </Text>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </Pressable>
  );
}

type BigButtonProps = { label: string; icon: ReactNode; onPress: () => void; lit?: boolean; wide?: boolean; disabled?: boolean };

function BigButton({ label, icon, onPress, lit = false, wide = false, disabled = false }: BigButtonProps) {
  return (
    <Pressable
      onPress={press(onPress)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: lit, disabled }}
      style={({ pressed }) => [styles.big, wide && styles.bigWide, lit && styles.bigLit, disabled && styles.off, pressed && styles.pressed]}
    >
      {icon}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.bigText}>
        {label}
      </Text>
    </Pressable>
  );
}

function SaveStory({ card }: { card: CardPayload | undefined }) {
  const saved = useIsSaved(card?.id ?? "");
  return (
    <BigButton
      lit={saved}
      disabled={!card}
      label={saved ? t("Saved") : t("Save")}
      icon={<BookmarkIcon color={dark.ink} size={26} filled={saved} />}
      onPress={() => card && toggleSaved(card)}
    />
  );
}

// Hindi is chosen, and none of the past day's stories is translated yet.
function NoHindi() {
  return (
    <>
      <View style={styles.story}>
        <Text accessibilityRole="header" style={[styles.headline, { fontSize: 40, lineHeight: 44 }]}>
          {t("No Hindi stories yet")}
        </Text>
        <Text style={styles.note}>{t("New ones come in through the day. You can listen in English meanwhile.")}</Text>
      </View>
      <View style={styles.end}>
        <Pressable onPress={press(() => setListenLang("en"))} accessibilityRole="button" style={({ pressed }) => [styles.endButton, pressed && styles.mainPressed]}>
          <Text style={[styles.endText, { color: dark.canvas }]}>{t("Listen in English")}</Text>
        </Pressable>
      </View>
    </>
  );
}

function Ending({ ok, count, mode, onRetry }: { ok: boolean; count: number; mode: ListenMode; onRetry: () => void }) {
  const stories = count === 1 ? t("1 story") : t("{n} stories", { n: count });
  return (
    <>
      <View style={styles.story}>
        <Text accessibilityRole="header" style={[styles.headline, { fontSize: 40, lineHeight: 44 }]}>
          {ok ? t("You're all caught up") : t("Can't play right now")}
        </Text>
        <Text style={styles.note}>
          {ok
            ? t("That was {stories} from the past {hours} hours.", { stories, hours: FEED_PROGRESS_WINDOW_HOURS })
            : t("Check your connection, or try again in a while.")}
        </Text>
      </View>
      <View style={styles.end}>
        <Pressable
          onPress={press(ok ? () => void checkForNew().then((found) => found || showToast({ message: t("No new stories yet") })) : onRetry)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.endButton, pressed && styles.mainPressed]}
        >
          <AgainIcon color={dark.canvas} size={28} />
          <Text style={[styles.endText, { color: dark.canvas }]}>{ok ? t("Check for new stories") : t("Try again")}</Text>
        </Pressable>
        {ok && mode === "headlines" ? (
          <Pressable
            onPress={press(() => setListenMode("full"))}
            accessibilityRole="button"
            style={({ pressed }) => [styles.endButton, styles.endQuiet, pressed && styles.pressed]}
          >
            <Text style={styles.endText}>{t("Hear them in full")}</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: dark.canvas },
  pressed: { opacity: 0.6 },
  top: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 8, paddingLeft: 8, paddingRight: 20 },
  close: { width: 60, height: 60, alignItems: "center", justifyContent: "center" },
  modes: { flex: 1, flexDirection: "row", padding: 4, borderRadius: 16, backgroundColor: dark.segment },
  mode: { flex: 1, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  modeOn: { backgroundColor: dark.segmentOn },
  language: { width: 60, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: dark.segment },
  languageText: { ...sans.semibold, fontSize: 17, color: dark.ink },
  modeText: { ...sans.medium, fontSize: 17, color: dark.body },
  modeTextOn: { ...sans.semibold, color: dark.ink },
  story: { flex: 1, justifyContent: "center", paddingHorizontal: 24, overflow: "hidden" },
  where: { flexDirection: "row", justifyContent: "space-between", marginBottom: 14 },
  category: { ...sans.semibold, fontSize: 18, color: dark.ink },
  count: { ...sans.regular, fontSize: 18, color: dark.body, fontVariant: ["tabular-nums"] },
  // The padding takes no space; it is room for the marks above a Hindi line, which iOS cuts off at the edge.
  headline: { fontFamily: fonts.headline, letterSpacing: -0.8, color: dark.ink, paddingTop: 12, marginTop: -12 },
  dimmed: { opacity: 0.5 },
  note: { ...sans.regular, fontSize: 18, lineHeight: 25, color: dark.body, marginTop: 16 },
  deck: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
  // 96 wide, less on a narrow phone.
  skip: { flexBasis: 96, flexShrink: 1, height: 120, alignItems: "center", justifyContent: "center" },
  main: { width: 148, height: 148, borderRadius: 74, alignItems: "center", justifyContent: "center", backgroundColor: dark.ink },
  mainPressed: { opacity: 0.8 },
  low: { flexDirection: "row", gap: 10, paddingTop: 24, paddingHorizontal: 16 },
  big: { flex: 1, height: 72, borderRadius: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: dark.actionPill },
  bigWide: { flex: 1.5 },
  bigLit: { backgroundColor: "#4A4640" },
  bigText: { ...sans.semibold, fontSize: 18, color: dark.ink },
  off: { opacity: 0.4 },
  end: { gap: 12, paddingHorizontal: 16 },
  endButton: { height: 88, borderRadius: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: dark.ink },
  endQuiet: { backgroundColor: dark.actionPill },
  endText: { ...sans.semibold, fontSize: 20, color: dark.ink },
});
