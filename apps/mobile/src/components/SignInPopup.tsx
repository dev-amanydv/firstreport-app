import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import * as WebBrowser from "expo-web-browser";
import type { SavedItem } from "@fr/shared";
import { COPY, LEGAL } from "../auth/copy";
import { firstName, useSignIn } from "../auth/useSignIn";
import { timelineStamp } from "../lib/time";
import { useSaved } from "../saved";
import { dark as darkPalette, fonts, type Palette, sans } from "../theme/tokens";
import { GoogleButton } from "./GoogleButton";
import { BookmarkIcon, CheckIcon, SparkIcon } from "./icons";
import { Sheet } from "./Sheet";
import { t } from "../lib/i18n";
import { Text } from "./Text";

type Props = {
  palette: Palette;
  visible: boolean;
  onClose: () => void;
};

// After a successful sign-in the welcome stays up this long, then the sheet closes itself.
const WELCOME_MS = 1600;
// The reader's newest saves shown as proof of what an account keeps.
const SHOWN_SAVES = 3;

// The sign-in invitation: a bottom sheet over the dimmed feed. With saved stories it shows the newest
// three, since keeping them is what an account does today; with none, two plain benefit lines. "Not now",
// a drag down, the scrim and the back button close it, except while Google is answering.
export function SignInPopup({ palette, visible, onClose }: Props) {
  const isDark = palette === darkPalette;
  const signIn = useSignIn();
  const saved = useSaved();
  const busy = signIn.state.status === "busy";
  const done = signIn.state.status === "done";

  useEffect(() => {
    if (visible) signIn.reset();
    // signIn.reset is a fresh function each render; only a change of `visible` matters here.
  }, [visible]);

  // Signed in: show the welcome, then close. The ref keeps a re-render from restarting the timer.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => closeRef.current(), WELCOME_MS);
    return () => clearTimeout(timer);
  }, [done]);

  const dismiss = () => {
    if (!busy && !done) onClose();
  };

  const count = saved.length;
  const error = signIn.state.status === "error" ? signIn.state.message : null;
  const user = signIn.state.status === "done" ? signIn.state.user : null;

  if (done) {
    return (
      <Sheet
        palette={palette}
        visible={visible}
        title={COPY.welcome(user ? firstName(user) : null)}
        centerTitle
        onClose={dismiss}
        top={
          <Animated.View entering={FadeIn.duration(200)} style={[styles.check, { backgroundColor: palette.ink }]}>
            <CheckIcon color={palette.canvas} />
          </Animated.View>
        }
      >
        <Text style={[styles.lead, styles.center, styles.welcomeBody, { color: palette.body }]} accessibilityLiveRegion="assertive">
          {COPY.welcomeBody(count)}
        </Text>
      </Sheet>
    );
  }

  return (
    <Sheet palette={palette} visible={visible} title={COPY.headline(count)} onClose={dismiss}>
      <Text style={[styles.lead, { color: palette.body }]}>{COPY.lead(count)}</Text>

      {count > 0 ? <SavedPreview palette={palette} items={saved} /> : <Benefits palette={palette} />}

      {error ? (
        <View style={[styles.error, { backgroundColor: palette.segment }]} accessibilityLiveRegion="polite">
          <Text style={[styles.errorMark, { color: palette.accent }]}>!</Text>
          <Text style={[styles.errorText, { color: palette.ink }]}>{error}</Text>
        </View>
      ) : null}

      <View style={error ? styles.buttonAfterError : styles.button}>
        <GoogleButton dark={isDark} busy={busy} onPress={() => void signIn.start()} />
      </View>
      <Text
        onPress={dismiss}
        disabled={busy}
        accessibilityRole="button"
        suppressHighlighting={false}
        style={[styles.notNow, { color: palette.ink, opacity: busy ? 0.35 : 1 }]}
      >
        {COPY.notNow}
      </Text>
      <FinePrint palette={palette} />
    </Sheet>
  );
}

function SavedPreview({ palette, items }: { palette: Palette; items: SavedItem[] }) {
  const shown = items.slice(0, SHOWN_SAVES);
  const more = items.length - shown.length;
  return (
    <View style={[styles.kept, { backgroundColor: palette.segment }]}>
      {shown.map((item, i) => (
        <View key={item.id} style={[styles.keptRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.hairline }]}>
          <View style={styles.keptIcon}>
            <BookmarkIcon color={palette.ink} size={14} filled />
          </View>
          <View style={styles.keptText}>
            <Text style={[styles.keptHeadline, { color: palette.ink }]} numberOfLines={1}>
              {item.headline}
            </Text>
            <Text style={[styles.keptMeta, { color: palette.muted }]}>{COPY.savedOn(timelineStamp(item.savedAt).day)}</Text>
          </View>
        </View>
      ))}
      {more > 0 ? (
        <Text style={[styles.more, { color: palette.muted, borderTopColor: palette.hairline }]}>{COPY.more(more)}</Text>
      ) : null}
    </View>
  );
}

function Benefits({ palette }: { palette: Palette }) {
  return (
    <View style={styles.benefits}>
      {COPY.benefits.map((benefit) => (
        <View key={benefit.title} style={styles.benefit}>
          <View style={[styles.benefitIcon, { backgroundColor: palette.segment }]}>
            {benefit.soon ? <SparkIcon color={palette.ink} size={16} /> : <BookmarkIcon color={palette.ink} size={15} filled={false} />}
          </View>
          <View style={styles.keptText}>
            <View style={styles.benefitTitleRow}>
              <Text style={[styles.benefitTitle, { color: palette.ink }]}>{benefit.title}</Text>
              {benefit.soon ? (
                <Text style={[styles.soon, { color: palette.muted, borderColor: palette.hairline }]}>{COPY.account.soon}</Text>
              ) : null}
            </View>
            <Text style={[styles.benefitBody, { color: palette.muted }]}>{benefit.body}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function FinePrint({ palette }: { palette: Palette }) {
  const link = (label: string, url: string) =>
    url ? (
      <Text style={styles.link} onPress={() => void WebBrowser.openBrowserAsync(url)} accessibilityRole="link">
        {label}
      </Text>
    ) : (
      label
    );
  return (
    <Text style={[styles.finePrint, { color: palette.muted }]}>
      {t("By continuing, you agree to our")}{" "}{link(t("Terms"), LEGAL.termsUrl)}{" "}{t("and")}{" "}{link(t("Privacy Policy"), LEGAL.privacyUrl)}.
    </Text>
  );
}

const styles = StyleSheet.create({
  lead: { ...sans.regular, fontSize: 15.5, lineHeight: 22, marginTop: -4 },
  center: { textAlign: "center" },
  welcomeBody: { marginTop: 0, marginBottom: 20 },
  check: { alignSelf: "center", width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", marginTop: 6 },

  kept: { marginTop: 18, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 2 },
  keptRow: { flexDirection: "row", gap: 10, paddingVertical: 11 },
  keptIcon: { paddingTop: 3 },
  keptText: { flex: 1 },
  keptHeadline: { fontFamily: fonts.reading, fontSize: 15.5, lineHeight: 20 },
  keptMeta: { ...sans.regular, fontSize: 12, lineHeight: 16, marginTop: 2 },
  more: { ...sans.regular, fontSize: 13, lineHeight: 18, paddingVertical: 10, paddingLeft: 24, borderTopWidth: StyleSheet.hairlineWidth },

  benefits: { marginTop: 14 },
  benefit: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  benefitIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  benefitTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  benefitTitle: { ...sans.semibold, fontSize: 15, lineHeight: 20 },
  benefitBody: { ...sans.regular, fontSize: 13, lineHeight: 18, marginTop: 1 },
  soon: { ...sans.semibold, fontSize: 10.5, letterSpacing: 0.5, textTransform: "uppercase", borderWidth: 1, borderRadius: 4, paddingHorizontal: 5, overflow: "hidden" },

  error: { flexDirection: "row", gap: 8, alignItems: "flex-start", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginTop: 16 },
  errorMark: { ...sans.semibold, fontSize: 14, lineHeight: 19 },
  errorText: { ...sans.regular, flex: 1, fontSize: 13.5, lineHeight: 19 },
  button: { marginTop: 22 },
  buttonAfterError: { marginTop: 12 },
  notNow: { ...sans.semibold, fontSize: 15, lineHeight: 46, textAlign: "center", marginTop: 4 },
  finePrint: { ...sans.regular, fontSize: 11.5, lineHeight: 16, textAlign: "center", marginTop: 2, marginBottom: 4 },
  link: { textDecorationLine: "underline" },
});
