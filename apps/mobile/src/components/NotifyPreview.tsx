import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { fonts, type Palette, sans } from "../theme/tokens";
import { MarkIcon } from "./icons";

type Props = {
  palette: Palette;
  // "BREAKING" in the accent, or a plain line ("FirstReport · 7:00").
  kicker: { breaking: true; when: string } | { breaking: false; line: string };
  title: string;
  body?: string;
  image?: string | null;
  // Quiz score tiles, drawn instead of a body.
  tiles?: boolean;
};

// A notification drawn in the app's own style, for the soft ask and the settings page: what the reader would get.
export function NotifyPreview({ palette, kicker, title, body, image, tiles }: Props) {
  return (
    <View style={[styles.card, { backgroundColor: palette.canvas, borderColor: palette.hairline }]}>
      <View style={[styles.app, { borderColor: palette.hairline }]}>
        <MarkIcon size={20} color="#FFFFFF" />
      </View>
      <View style={styles.text}>
        {kicker.breaking ? (
          <Text style={[styles.line, { color: palette.muted }]}>
            <Text style={[styles.breaking, { color: palette.accent }]}>BREAKING</Text> · {kicker.when}
          </Text>
        ) : (
          <Text style={[styles.line, { color: palette.muted }]}>{kicker.line}</Text>
        )}
        <Text style={[styles.title, { color: palette.ink }]} numberOfLines={2}>
          {title}
        </Text>
        {body ? (
          <Text style={[styles.body, { color: palette.body }]} numberOfLines={1}>
            {body}
          </Text>
        ) : null}
        {tiles ? (
          <View style={styles.tiles}>
            {[1, 1, 0, 1, 1].map((right, i) => (
              <View key={i} style={[styles.tile, { backgroundColor: right ? palette.neutral : palette.hairline }]} />
            ))}
          </View>
        ) : null}
      </View>
      {image ? <Image source={image} style={[styles.thumb, { backgroundColor: palette.imageFallback }]} contentFit="cover" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth * 2 },
  // The app icon's own red.
  app: { width: 30, height: 30, borderRadius: 8, backgroundColor: "#BC3B2C", alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth * 2 },
  text: { flex: 1 },
  line: { ...sans.regular, fontSize: 11.5, lineHeight: 15 },
  breaking: { ...sans.semibold, fontSize: 10.5, letterSpacing: 0.8 },
  title: { fontFamily: fonts.headline, fontSize: 15.5, lineHeight: 19.5, letterSpacing: -0.15, marginTop: 2 },
  body: { ...sans.regular, fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  tiles: { flexDirection: "row", gap: 3, marginTop: 6 },
  tile: { width: 14, height: 14, borderRadius: 3 },
  thumb: { width: 48, height: 48, borderRadius: 10 },
});
