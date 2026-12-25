import { memo } from "react";
import { Linking, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import type { AdPayload } from "@fr/shared";
import { recordAdTap } from "../ads";
import { fonts, metrics, type Palette, sans } from "../theme/tokens";
import { ArrowRightIcon, PhoneIcon } from "./icons";
import { Text } from "./Text";

type Props = { ad: AdPayload; palette: Palette; width: number; height: number };

const CONTENT_PADDING = 20;
// Kicker, a two-line headline, two lines of text and the button row: the creative gets the rest.
// The text part grows with the phone's font size; the padding and the button row do not.
const TEXT_LINES = 124;
const TEXT_CHROME = 112;
const PILL_HEIGHT = 52;
const PILL_PAD = 4;
const SEGMENT_HEIGHT = PILL_HEIGHT - PILL_PAD * 2;

// A house ad (Taxila) in the feed. Built like a news card so it reads as part of the feed: the same rounded white
// card, the creative edge to edge where a photo would be, our own type under it, and the action pill's shape with
// one filled button. Marked "Sponsored" where a news card has its kicker. No motion, no timers.
export const AdCard = memo(function AdCard({ ad, palette, width, height }: Props) {
  const { fontScale } = useWindowDimensions();
  // The creative keeps its own shape: full width when it fits, otherwise shown whole on the card's white.
  const natural = (width * ad.imageHeight) / ad.imageWidth;
  const imageHeight = Math.round(Math.max(0, Math.min(natural, height - TEXT_CHROME - TEXT_LINES * fontScale)));

  const open = () => {
    recordAdTap(ad.id);
    void WebBrowser.openBrowserAsync(ad.ctaUrl);
  };
  const call = ad.phone
    ? () => {
        recordAdTap(ad.id);
        void Linking.openURL(`tel:${ad.phone!.replace(/\s+/g, "")}`);
      }
    : null;

  return (
    <View style={[styles.card, { height, backgroundColor: palette.card }]} accessibilityLabel={`Sponsored. ${ad.advertiser}. ${ad.headline}`}>
      <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={`${ad.headline}. ${ad.ctaLabel}`} style={styles.top}>
        <Image
          source={{ uri: ad.imageUrl }}
          style={{ width, height: imageHeight, backgroundColor: palette.card }}
          contentFit="contain"
          transition={0}
          recyclingKey={ad.id}
          accessibilityLabel={ad.altText}
        />
        <View style={styles.header}>
          <Text style={[styles.kicker, { color: palette.muted }]} numberOfLines={1}>
            Sponsored  ·  <Text style={[styles.advertiser, { color: palette.ink }]}>{ad.advertiser}</Text>
          </Text>
          <Text style={[styles.headline, { color: palette.ink }]} numberOfLines={2} textBreakStrategy="highQuality" lineBreakStrategyIOS="standard">
            {ad.headline}
          </Text>
          {ad.body ? (
            <Text style={[styles.body, { color: palette.body }]} numberOfLines={2}>
              {ad.body}
            </Text>
          ) : null}
        </View>
      </Pressable>

      <View style={styles.bar} pointerEvents="box-none">
        <View style={[styles.pill, { backgroundColor: palette.actionPill }]}>
          <Pressable
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={ad.ctaLabel}
            style={({ pressed }) => [styles.cta, { backgroundColor: palette.ink }, pressed && { opacity: 0.8 }]}
          >
            <Text style={[styles.ctaText, { color: palette.card }]} numberOfLines={1}>
              {ad.ctaLabel}
            </Text>
            <ArrowRightIcon color={palette.card} size={18} />
          </Pressable>
          {call ? (
            <>
              <View style={[styles.pipe, { backgroundColor: palette.actionDivider }]} />
              <Pressable onPress={call} accessibilityRole="button" accessibilityLabel={`Call ${ad.advertiser}`} style={({ pressed }) => [styles.icon, pressed && { opacity: 0.5 }]}>
                <PhoneIcon color={palette.ink} size={22} />
              </Pressable>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: metrics.cardRadius, overflow: "hidden" },
  top: { flex: 1 },
  header: { paddingTop: 16, paddingHorizontal: CONTENT_PADDING },
  kicker: { ...sans.medium, fontSize: 13, lineHeight: 16, marginBottom: 6, includeFontPadding: false },
  advertiser: { ...sans.semibold },
  headline: { fontFamily: fonts.headline, fontSize: 27, lineHeight: 31, letterSpacing: -0.45, includeFontPadding: false },
  body: { ...sans.regular, fontSize: 16, lineHeight: 23, marginTop: 8 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, height: metrics.actionBarHeight, alignItems: "center", justifyContent: "center" },
  pill: { height: PILL_HEIGHT, borderRadius: PILL_HEIGHT / 2, flexDirection: "row", alignItems: "center", paddingHorizontal: PILL_PAD },
  cta: {
    height: SEGMENT_HEIGHT,
    borderRadius: SEGMENT_HEIGHT / 2,
    paddingLeft: 20,
    paddingRight: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ctaText: { ...sans.semibold, fontSize: 15, lineHeight: 18, includeFontPadding: false },
  pipe: { width: StyleSheet.hairlineWidth * 2, height: 22, borderRadius: 1, marginLeft: 4 },
  icon: { width: 54, height: PILL_HEIGHT, alignItems: "center", justifyContent: "center" },
});
