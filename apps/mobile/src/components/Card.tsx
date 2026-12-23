import { memo, useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, useTapGesture } from "react-native-gesture-handler";
import { router, useIsFocused } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { CardPayload } from "@fr/shared";
import { useAppConfig, useEvent } from "../api/client";
import { markHintShown, shouldHint } from "../hints";
import { kicker } from "../lib/kicker";
import { useAnyOverlayOpen } from "../overlays";
import { usePlace } from "../place";
import { imageHeight } from "../lib/layout";
import { relativeTime } from "../lib/time";
import { useTour } from "../tour";
import { fonts, metrics, type Palette, sans, TAP_SLOP } from "../theme/tokens";
import { ActionBar } from "./ActionBar";
import { CardImage } from "./CardImage";
import { Perspective, type Pane } from "./Perspective";
import { SaveButton } from "./SaveButton";
import { ShareCard } from "./ShareCard";
import { SpeakerButton } from "./SpeakerButton";
import { SourceLogos } from "./SourceLogos";
import { StorySheet, type StoryTab } from "./StorySheet";
import { t } from "../lib/i18n";
import { Text } from "./Text";

type Props = {
  card: CardPayload;
  palette: Palette;
  width: number;
  height: number;
  active: boolean;
  showAiLabel: boolean;
};

const CONTENT_PADDING = 20;
// Space between the last line of text and the action row.
const TEXT_GAP = 10;

// Memoised: on a page swipe only the two cards whose `active` flips re-render.
export const Card = memo(function Card({ card: served, palette, width, height, active, showAiLabel }: Props) {
  // A translated card can be read in the original, for this card only. The translation stays up while it loads.
  const [original, setOriginal] = useState(false);
  const english = useEvent(served.id, "en", original);
  const card = (original && english.data) || served;
  const translated = served.lang !== undefined && served.lang !== "en";
  const [actionsVisible, setActionsVisible] = useState(true);
  const [pane, setPane] = useState<Pane>("neutral");
  const [hint, setHint] = useState(false);
  const [sheet, setSheet] = useState<StoryTab | null>(null);
  // The pane being shared while its picture is captured; null when not sharing.
  const [sharing, setSharing] = useState<Pane | null>(null);

  // The action bar shows on every card; a tap hides it. Moving on resets it to shown and closes the sheet.
  useEffect(() => {
    if (active) return;
    setActionsVisible(true);
    setSheet(null);
  }, [active]);

  // The server leaves out `contested` while perspectives are paused: every card is then plain text,
  // with no tabs, labels, swipe or hint.
  const contested = card.contested === true;

  useEffect(() => {
    if (active && contested && !hint && shouldHint()) {
      markHintShown();
      setHint(true);
    }
  }, [active, contested, hint]);

  const toggleActions = () => setActionsVisible((visible) => !visible);
  const tapConfig = { maxDistance: TAP_SLOP.maxDistance, maxDuration: TAP_SLOP.maxDuration, runOnJS: true, onActivate: toggleActions };
  const tap = useTapGesture(tapConfig);
  const bylineTap = useTapGesture(tapConfig);

  const texts = { neutral: card.neutral, left: card.left ?? card.neutral, right: card.right ?? card.neutral };
  const source = card.sources[0];
  const others = card.sources.length - 1;
  const label = kicker(card, Date.now(), usePlace());
  // In the tour, closing the sheet moves it on (once for each tab that was shown), and Timeline rows
  // stay put rather than open another card.
  const tour = useTour();
  const closeSheet = (seen: StoryTab[]) => {
    for (const tab of seen) tour?.onEvent(tab === "timeline" ? "historyClosed" : "summaryClosed");
    setSheet(null);
  };
  const doneSharing = useCallback(() => setSharing(null), []);

  // Read aloud, when the server offers it; not in the tour, which teaches the other controls. It plays only
  // while this card is the one in front of the reader: not swiped away, not under a sheet, another tab or screen.
  const config = useAppConfig();
  const focused = useIsFocused();
  const overlayOpen = useAnyOverlayOpen();
  // The voice is English, so it is offered only over English text.
  const readAloud = config.data?.tts === true && !tour && (card.lang ?? "en") === "en";
  const canPlay = active && focused && !overlayOpen && sharing === null;

  return (
    <View style={[styles.card, { height, backgroundColor: palette.card }]}>
      <GestureDetector gesture={tap}>
        <View style={styles.top} collapsable={false}>
          <CardImage
            palette={palette}
            uri={card.imageUrl}
            credit={card.imageCredit}
            category={card.category}
            height={imageHeight(height)}
            recyclingKey={card.id}
            active={active}
          />
          <View style={styles.header}>
            {label ? <Kicker palette={palette} live={label.live} text={label.text} /> : null}
            <Text
              style={[styles.headline, { color: palette.ink }]}
              numberOfLines={3}
              accessibilityRole="header"
              textBreakStrategy="highQuality"
              lineBreakStrategyIOS="standard"
            >
              {card.headline}
            </Text>
          </View>
        </View>
      </GestureDetector>

      {/* Who reported it, always in view. The bookmark sits outside the tap areas, so saving never also
          toggles the action bar. */}
      <View style={styles.byline}>
        <GestureDetector gesture={bylineTap}>
          <View style={styles.bylineText} collapsable={false}>
            <SourceLogos palette={palette} sources={card.sources} showMore={false} />
            <Text style={[styles.meta, { color: palette.muted }]} numberOfLines={1}>
              {source ? <Text style={[styles.outlet, { color: palette.ink }]}>{source.name}</Text> : null}
              {others > 0 ? ` +${others}` : ""}
              {source ? "  ·  " : ""}
              {relativeTime(card.firstSeenAt)}
            </Text>
          </View>
        </GestureDetector>
        {readAloud ? <SpeakerButton palette={palette} card={card} canPlay={canPlay} /> : null}
        {translated && !tour ? (
          <Pressable
            onPress={() => setOriginal((on) => !on)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={original ? "हिंदी में पढ़ें" : "Read in English"}
            style={({ pressed }) => pressed && { opacity: 0.6 }}
          >
            <Text style={[styles.switch, { color: palette.ink, textDecorationColor: palette.muted }]}>{original ? "हिंदी" : "English"}</Text>
          </Pressable>
        ) : null}
        <SaveButton palette={palette} card={card} />
      </View>

      <View style={styles.body}>
        <Perspective
          palette={palette}
          width={width - CONTENT_PADDING * 2}
          contested={contested}
          texts={texts}
          showAiLabel={showAiLabel}
          hint={hint}
          onPaneChange={setPane}
          onTap={toggleActions}
        />
      </View>

      <ActionBar
        palette={palette}
        visible={actionsVisible}
        eventCount={card.story?.eventCount ?? 1}
        onHistory={() => setSheet("timeline")}
        onSummary={() => setSheet("summary")}
        onSource={source ? () => void WebBrowser.openBrowserAsync(source.url) : null}
        onShare={() => setSharing((current) => current ?? pane)}
      />

      {sharing ? <ShareCard card={card} pane={sharing} text={texts[sharing]} onDone={doneSharing} /> : null}

      {card.story && card.story.eventCount > 1 ? (
        <StorySheet
          palette={palette}
          tab={sheet}
          onTabChange={setSheet}
          story={card.story}
          title={label?.text ?? t("This story")}
          eventId={card.id}
          eventAt={card.firstSeenAt}
          onClose={closeSheet}
          onOpen={(id) => {
            closeSheet([]);
            if (!tour) router.push({ pathname: "/event/[id]", params: { id } });
          }}
        />
      ) : null}
    </View>
  );
});

// A newspaper rubric, not a badge: a running story is named in ink with a quiet "Ongoing"; any other card
// shows its category. Sentence case, no dot, no signal colour.
function Kicker({ palette, live, text }: { palette: Palette; live: boolean; text: string | null }) {
  if (!text) return null;
  return (
    <Text style={[styles.kicker, { color: palette.muted }]} numberOfLines={1}>
      {live ? <Text style={[styles.kickerStory, { color: palette.ink }]}>{text}</Text> : text}
      {live ? `  ·  ${t("Ongoing")}` : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: metrics.cardRadius, overflow: "hidden" },
  // The photo shrinks first when the text is long (see CardImage); everything below keeps its height.
  top: { flexShrink: 1 },
  header: { paddingTop: 16, paddingHorizontal: CONTENT_PADDING },
  kicker: { ...sans.medium, fontSize: 13, lineHeight: 16, marginBottom: 6, includeFontPadding: false },
  kickerStory: { ...sans.semibold },
  headline: {
    fontFamily: fonts.headline,
    fontSize: 27,
    lineHeight: 31,
    letterSpacing: -0.45,
    includeFontPadding: false,
  },
  // The headline's tap area ends at its last line; the byline's own starts right below it.
  byline: { paddingTop: 12, paddingHorizontal: CONTENT_PADDING, flexDirection: "row", alignItems: "center", gap: 14 },
  bylineText: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  meta: { ...sans.regular, flexShrink: 1, fontSize: 13, lineHeight: 18, includeFontPadding: false },
  switch: { ...sans.medium, fontSize: 13, lineHeight: 18, textDecorationLine: "underline", includeFontPadding: false },
  outlet: { ...sans.medium },
  // The action row covers the bottom of the card, so the text stops above it.
  body: { flexGrow: 1, flexShrink: 0, paddingHorizontal: CONTENT_PADDING, paddingBottom: metrics.actionBarHeight + TEXT_GAP },
});
