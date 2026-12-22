import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { CATEGORY_SHORT_LABELS, type Category } from "@fr/shared";
import { IMAGE_MIN } from "../lib/layout";
import { fonts, type Palette, sans } from "../theme/tokens";
import { MarkIcon } from "./icons";
import { t } from "../lib/i18n";
import { Text } from "./Text";

type Props = {
  palette: Palette;
  uri: string | null;
  credit: string | null;
  category: Category;
  height: number;
  recyclingKey: string;
  active: boolean;
};

// Hotlinked source image with an outlet credit; a quiet category "section front" when there is none.
export function CardImage({ palette, uri, credit, category, height, recyclingKey, active }: Props) {
  const [failed, setFailed] = useState(false);
  const showImage = uri !== null && !failed;

  return (
    <View style={[styles.frame, { height, backgroundColor: palette.imageFallback }]}>
      {showImage ? (
        <>
          <Image
            source={{ uri }}
            recyclingKey={recyclingKey}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={180}
            cachePolicy="memory-disk"
            priority={active ? "high" : "normal"}
            onError={() => setFailed(true)}
            accessibilityIgnoresInvertColors
            accessible={false}
          />
          {/* A newspaper-style credit: small type on a soft shade, not a chip over the photo. */}
          {credit ? (
            <View style={styles.shade} pointerEvents="none">
              <Text style={styles.creditText} numberOfLines={1}>
                {t("Photo ·")}{" "}{credit}
              </Text>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <View style={styles.ghost} pointerEvents="none">
            <MarkIcon size={276} left={palette.placeholderInk} right={palette.placeholderInk} />
          </View>
          <Text style={[styles.placeholder, { color: palette.placeholderInk }]} accessible={false}>
            {category === "other" ? "FirstReport" : t(CATEGORY_SHORT_LABELS[category])}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // It gives way to long text: the card shrinks the photo, never below IMAGE_MIN, so the text always fits.
  frame: { flexShrink: 1, minHeight: IMAGE_MIN, overflow: "hidden", justifyContent: "flex-end" },
  shade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 52,
    justifyContent: "flex-end",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingBottom: 8,
    backgroundImage: "linear-gradient(to top, rgba(0,0,0,0.42), rgba(0,0,0,0))",
  },
  creditText: { ...sans.regular, fontSize: 10.5, lineHeight: 14, letterSpacing: 0.2, color: "rgba(255,255,255,0.85)", includeFontPadding: false },
  // The FirstReport pages, large and cropped, fainter than the word in front of them.
  ghost: { position: "absolute", top: -34, right: -44, opacity: 0.5 },
  placeholder: { fontFamily: fonts.headline, fontSize: 52, lineHeight: 56, letterSpacing: -1, paddingHorizontal: 16, paddingBottom: 10 },
});
