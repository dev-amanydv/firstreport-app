import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import type { UpdateNote } from "@fr/shared";
import { groupNotes } from "../lib/appUpdate";
import { getLang, t } from "../lib/i18n";
import { type Palette, sans } from "../theme/tokens";
import { CheckIcon, SparkIcon } from "./icons";
import { Text } from "./Text";

// What a version brings, under "New" and "Fixed". Shared by the sheet and the required-update screen.
export function UpdateNotes({ palette, notes }: { palette: Palette; notes: UpdateNote[] }) {
  return (
    <View style={styles.groups}>
      {groupNotes(notes, getLang()).map(({ kind, lines }) => (
        <View key={kind} style={styles.group}>
          <Text style={[styles.label, { color: palette.muted }]} accessibilityRole="header">
            {kind === "new" ? t("New") : t("Fixed")}
          </Text>
          {lines.map((line, i) => (
            <View key={i} style={styles.line}>
              <View style={[styles.icon, { backgroundColor: palette.segment }]}>
                {kind === "new" ? <SparkIcon color={palette.ink} size={14} /> : <CheckIcon color={palette.ink} size={14} />}
              </View>
              <Text style={[styles.text, { color: palette.body }]}>{line}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// The icon readers know from their home screen, so the notice is plainly about this app.
export function AppIcon({ size }: { size: number }) {
  return <Image source={require("../../assets/images/icon.png")} style={{ width: size, height: size, borderRadius: size * 0.24 }} accessible={false} />;
}

const styles = StyleSheet.create({
  groups: { gap: 18 },
  group: { gap: 10 },
  label: { ...sans.semibold, fontSize: 13, lineHeight: 18 },
  line: { flexDirection: "row", gap: 10 },
  icon: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, ...sans.regular, fontSize: 15.5, lineHeight: 22, paddingTop: 1 },
});
