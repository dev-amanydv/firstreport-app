import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { BREAKING_DAILY_MAX } from "@fr/shared";
import { requestPermission } from "../notifications";
import { fonts, type Palette, sans } from "../theme/tokens";
import { showToast } from "../toast";
import { BellIcon, CheckIcon, MoonIcon, SlidersIcon } from "./icons";
import { NotifyPreview } from "./NotifyPreview";
import { Sheet } from "./Sheet";
import { t } from "../lib/i18n";
import { Text } from "./Text";

type Props = {
  palette: Palette;
  visible: boolean;
  onClose: () => void;
  // The card being read, drawn as the sample breaking alert, so the preview is real news.
  card?: { headline: string; imageUrl: string | null } | null;
};

const DONE_MS = 1500;
const SAMPLE = { headline: "Kesarganj bridge collapses during evening rush", imageUrl: null };

// The soft ask: what we would send and what we promise, before the system dialog. "Turn on" opens the dialog;
// "Not now", a drag down, the scrim and back close it.
export function NotifyPrompt({ palette, visible, onClose, card }: Props) {
  const [state, setState] = useState<"ask" | "busy" | "done">("ask");
  const sample = card ?? SAMPLE;

  useEffect(() => {
    if (visible) setState("ask");
  }, [visible]);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (state !== "done") return;
    const timer = setTimeout(() => closeRef.current(), DONE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const turnOn = async () => {
    setState("busy");
    const permission = await requestPermission();
    if (permission === "granted") setState("done");
    else {
      onClose();
      showToast({ message: t("Notifications are off. Turn them on any time in Account.") });
    }
  };
  const dismiss = () => {
    if (state !== "busy") onClose();
  };

  if (state === "done") {
    return (
      <Sheet
        palette={palette}
        visible={visible}
        title={t("You're all set")}
        centerTitle
        onClose={dismiss}
        top={
          <Animated.View entering={FadeIn.duration(200)} style={[styles.check, { backgroundColor: palette.ink }]}>
            <CheckIcon color={palette.canvas} />
          </Animated.View>
        }
      >
        <Text style={[styles.lead, styles.center, styles.doneBody, { color: palette.body }]} accessibilityLiveRegion="assertive">
          {t("We'll only send what matters. Change it any time in Account.")}
        </Text>
      </Sheet>
    );
  }

  return (
    <Sheet
      palette={palette}
      visible={visible}
      title={t("Know first when it matters")}
      onClose={dismiss}
      top={
        <View style={styles.fan} accessible accessibilityLabel={t("Examples: a breaking news alert and the daily quiz")}>
          <View style={[styles.back, styles.shadow]}>
            <NotifyPreview palette={palette} kicker={{ breaking: false, line: "FirstReport · 7:00" }} title="Today's quiz is ready" tiles />
          </View>
          <View style={[styles.front, styles.shadow]}>
            <NotifyPreview palette={palette} kicker={{ breaking: true, when: "now" }} title={sample.headline} image={sample.imageUrl} />
          </View>
        </View>
      }
    >
      <Text style={[styles.lead, { color: palette.body }]}>
        {t("Breaking news the moment several outlets confirm it, and your daily quiz at 7.")}
      </Text>
      <View style={styles.promises}>
        <PromiseLine palette={palette} icon={<CheckIcon color={palette.ink} size={14} />} text={t("Up to {n} alerts a day", { n: BREAKING_DAILY_MAX })} />
        <PromiseLine palette={palette} icon={<MoonIcon color={palette.ink} size={14} />} text={t("Never between 10 pm and 7 am")} />
        <PromiseLine palette={palette} icon={<SlidersIcon color={palette.ink} size={14} />} text={t("Choose what you get in Account")} />
      </View>
      <Pressable
        onPress={() => void turnOn()}
        disabled={state === "busy"}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, { backgroundColor: palette.ink }, (pressed || state === "busy") && { opacity: 0.7 }]}
      >
        <BellIcon color={palette.canvas} size={18} />
        <Text style={[styles.buttonText, { color: palette.canvas }]}>{t("Turn on notifications")}</Text>
      </Pressable>
      <Text
        onPress={dismiss}
        disabled={state === "busy"}
        accessibilityRole="button"
        suppressHighlighting={false}
        style={[styles.notNow, { color: palette.ink, opacity: state === "busy" ? 0.35 : 1 }]}
      >
        {t("Not now")}
      </Text>
    </Sheet>
  );
}

function PromiseLine({ palette, icon, text }: { palette: Palette; icon: ReactNode; text: string }) {
  return (
    <View style={styles.promise}>
      <View style={[styles.promiseIcon, { backgroundColor: palette.segment }]}>{icon}</View>
      <Text style={[styles.promiseText, { color: palette.body }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fan: { height: 172, marginHorizontal: -4, marginTop: 4 },
  back: { position: "absolute", left: 0, right: 0, top: 0, transform: [{ rotate: "-2.4deg" }, { translateX: -4 }, { scale: 0.96 }], opacity: 0.94 },
  front: { position: "absolute", left: 0, right: 0, top: 80, transform: [{ rotate: "1.3deg" }, { translateX: 3 }] },
  shadow: { shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 3, borderRadius: 16 },
  lead: { ...sans.regular, fontSize: 15.5, lineHeight: 22, marginTop: -4 },
  center: { textAlign: "center" },
  doneBody: { marginTop: 0, marginBottom: 20 },
  check: { alignSelf: "center", width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", marginTop: 6 },
  promises: { marginTop: 16, gap: 10 },
  promise: { flexDirection: "row", alignItems: "center", gap: 10 },
  promiseIcon: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  promiseText: { ...sans.regular, fontSize: 14.5, lineHeight: 20 },
  button: { marginTop: 22, height: 52, borderRadius: 26, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  buttonText: { ...sans.semibold, fontSize: 16 },
  notNow: { ...sans.semibold, fontSize: 15, lineHeight: 46, textAlign: "center", marginTop: 4, marginBottom: 4 },
});
