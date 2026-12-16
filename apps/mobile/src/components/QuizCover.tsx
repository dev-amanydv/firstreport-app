import { useEffect, useRef, useState } from "react";
import { Alert, Image, PixelRatio, Platform, Share, StyleSheet, Text, View, type HostInstance } from "react-native";
import * as Sharing from "expo-sharing";
import { captureRef } from "react-native-view-shot";
import type { Quiz } from "@fr/shared";
import { editionDate, score, shareResult } from "../lib/quiz";
import { dark, fonts, light, type Palette, sans } from "../theme/tokens";
import { useOverlay } from "../overlays";

const city = require("../../assets/images/quiz-city.png");
const night = require("../../assets/images/quiz-city-dark.png");
const masthead = require("../../assets/images/splash-logo.png");

export function QuizScore({
  points,
  total,
  palette,
  cover = false,
  onLoad,
  onError,
}: {
  points: number;
  total: number;
  palette: Palette;
  cover?: boolean;
  onLoad?: () => void;
  onError?: () => void;
}) {
  return (
    <View accessible accessibilityLabel={`${points} out of ${total}`}>
      <View style={[styles.score, cover && styles.centre]}>
        <Text allowFontScaling={false} style={[styles.figure, { fontSize: cover ? 132 : 112, color: palette.ink }]}>
          {points}
        </Text>
        <Text allowFontScaling={false} style={[styles.outOf, { fontSize: cover ? 56 : 44, color: palette.body }]}>
          out of {total}
        </Text>
      </View>
      <Image accessible={false} source={palette === dark ? night : city} onLoad={onLoad} onError={onError} style={styles.city} />
    </View>
  );
}

// Mounted only while sharing. The app shell awaits Newsreader before displaying routes.
export function QuizCover({ quiz, answers, onDone }: { quiz: Quiz; answers: number[]; onDone: () => void }) {
  useOverlay(true);
  const ref = useRef<HostInstance>(null);
  const [ready, setReady] = useState(0);
  const failed = () => setReady(-1);
  useEffect(() => {
    if (ready >= 0 && ready !== 3) {
      const timer = setTimeout(failed, 3000);
      return () => clearTimeout(timer);
    }
    let active = true;
    const frame = requestAnimationFrame(async () => {
      try {
        if (ready !== 3 || !(await Sharing.isAvailableAsync())) throw new Error("Image unavailable");
        // ViewShot's iOS renderer uses points, Android uses output pixels.
        const scale = Platform.OS === "ios" ? PixelRatio.get() : 1;
        const uri = await captureRef(ref, { format: "png", result: "tmpfile", width: 1080 / scale, height: 1350 / scale });
        if (active) await Sharing.shareAsync(uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: "Daily quiz" });
      } catch {
        if (active)
          Alert.alert("Couldn't share the image", "Try Share result again or share your score as text.", [
            { text: "Cancel", style: "cancel" },
            { text: "Share text", onPress: () => void Share.share({ message: shareResult(quiz, answers) }).catch(() => {}) },
          ]);
      } finally {
        if (active) onDone();
      }
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [ready, quiz, answers, onDone]);

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.offscreen}>
      <View ref={ref} collapsable={false} style={styles.paper}>
        <View style={styles.masthead}>
          <Image source={masthead} style={styles.logo} onLoad={() => setReady((v) => v | 1)} onError={failed} />
          <Text allowFontScaling={false} style={styles.date}>
            {editionDate(quiz.date)}
          </Text>
        </View>
        <Text allowFontScaling={false} style={styles.title}>
          Daily quiz
        </Text>
        <QuizScore
          cover
          palette={light}
          points={score(quiz, answers)}
          total={quiz.questions.length}
          onLoad={() => setReady((v) => v | 2)}
          onError={failed}
        />
        <View style={styles.footer}>
          <Text allowFontScaling={false} style={styles.caption}>
            How would you score?
          </Text>
          <Text allowFontScaling={false} style={styles.caption}>
            firstreport.in
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: "absolute", left: -10000, top: 0, width: 360 },
  paper: { width: 360, height: 450, backgroundColor: light.canvas },
  masthead: {
    height: 64,
    marginHorizontal: 20,
    paddingTop: 6,
    borderBottomWidth: 1.5,
    borderColor: light.ink,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  logo: { width: 126, height: 29, resizeMode: "contain" },
  date: { fontSize: 14, color: light.body },
  title: { height: 58, paddingTop: 16, textAlign: "center", fontFamily: fonts.headline, fontSize: 36, letterSpacing: -1.4, color: light.ink },
  score: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 22, height: 102 },
  centre: { justifyContent: "center", height: 122 },
  figure: { fontFamily: fonts.headline, letterSpacing: -5, includeFontPadding: false },
  outOf: { fontFamily: fonts.headline, letterSpacing: -2, includeFontPadding: false },
  city: { width: "100%", height: undefined, aspectRatio: 360 / 165 },
  footer: {
    height: 41,
    backgroundColor: light.ink,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  caption: { ...sans.medium, color: light.canvas, fontSize: 13 },
});
