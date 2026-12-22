import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { apiUrl } from "../api/client";
import { initials } from "../lib/sources";
import { type Palette, sans } from "../theme/tokens";
import { Text } from "./Text";

type Props = { palette: Palette; picture: string | null; name: string; size: number };

// The reader's photo (Google's, an uploaded one on the API, or a local preview), or their initials on green
// when there is none or it fails to load.
export function Avatar({ palette, picture, name, size }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (picture && failed !== picture)
    return (
      <Image
        source={{ uri: apiUrl(picture) }}
        style={[round, { backgroundColor: palette.hairline }]}
        transition={180}
        onError={() => setFailed(picture)}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  return (
    <View style={[round, styles.empty, { backgroundColor: palette.neutral }]}>
      <Text style={[styles.monogram, { color: palette.onNeutral, fontSize: Math.round(size * 0.34) }]} allowFontScaling={false}>
        {initials(name.trim() || "?")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: "center", justifyContent: "center" },
  monogram: { ...sans.semibold, includeFontPadding: false },
});
