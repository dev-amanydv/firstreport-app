import { useEffect } from "react";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import type { CardPayload } from "@fr/shared";
import { readingKey, stopReadingCard, toggleReading, useReading } from "../readAloud";
import type { Palette } from "../theme/tokens";
import { PauseIcon, SpeakerIcon } from "./icons";
import { t } from "../lib/i18n";

const ICON = 26;
// A 44 pt target around the icon, like the bookmark beside it.
const SLOP = (44 - ICON) / 2;

// Reads the card's headline and text aloud, in the byline beside the bookmark. `canPlay` is false once the
// card is not the one in front of the reader (swiped away, another tab or screen, a sheet open): it stops then.
export function SpeakerButton({ palette, card, canPlay }: { palette: Palette; card: CardPayload; canPlay: boolean }) {
  const key = readingKey(card);
  const { phase, unavailable } = useReading(key);

  useEffect(() => {
    if (!canPlay) stopReadingCard(key);
  }, [canPlay, key]);
  useEffect(() => () => stopReadingCard(key), [key]);

  // No voice is better than a broken one: the speaker hides when this card's audio could not be had.
  if (unavailable) return null;

  const speaking = phase === "playing";
  const onPress = () => {
    void Haptics.selectionAsync();
    void toggleReading(card);
  };

  return (
    <Pressable
      onPress={onPress}
      hitSlop={SLOP}
      accessibilityRole="button"
      accessibilityLabel={speaking ? t("Pause reading") : phase === "paused" ? t("Resume reading") : t("Read aloud")}
      accessibilityState={{ busy: phase === "loading" }}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.6 }]}
    >
      {phase === "loading" ? (
        <ActivityIndicator size="small" color={palette.ink} />
      ) : speaking ? (
        <PauseIcon color={palette.ink} size={ICON - 4} />
      ) : (
        <SpeakerIcon color={palette.ink} size={ICON} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: ICON, height: ICON, alignItems: "center", justifyContent: "center" },
});
