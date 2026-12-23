import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { CATEGORY_SHORT_LABELS, type Category } from "@fr/shared";
import { fonts, type Palette } from "../../theme/tokens";
import { NewsImage } from "../NewsImage";
import { Text } from "../Text";

type Props = { palette: Palette; uri: string | null; category: Category; width: number; height: number; radius?: number };

// A small hotlinked image; the category's initial on a quiet fill when there is none or it fails.
export function Thumb({ palette, uri, category, width, height, radius = 10 }: Props) {
  const [failed, setFailed] = useState(false);
  const label = category === "other" ? "F" : CATEGORY_SHORT_LABELS[category].charAt(0);
  return (
    <View style={[styles.frame, { width, height, borderRadius: radius, backgroundColor: palette.imageFallback }]}>
      {uri && !failed ? (
        <NewsImage
          uri={uri}
          style={StyleSheet.absoluteFill}
          transition={150}
          onError={() => setFailed(true)}
          accessible={false}
        />
      ) : (
        <Text style={[styles.initial, { color: palette.placeholderInk, fontSize: Math.round(height * 0.5) }]} accessible={false}>
          {label}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
  initial: { fontFamily: fonts.headline },
});
