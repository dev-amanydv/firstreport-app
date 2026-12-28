import { Pressable, StyleSheet, View } from "react-native";
import type { AppRelease } from "@fr/shared";
import { APP_VERSION, openStore } from "../appUpdate";
import { t } from "../lib/i18n";
import { type Palette, sans } from "../theme/tokens";
import { showToast } from "../toast";
import { Sheet } from "./Sheet";
import { Text } from "./Text";
import { AppIcon, UpdateNotes } from "./UpdateNotes";

type Props = { palette: Palette; release: AppRelease; visible: boolean; onClose: () => void };

// "What's new" in the version waiting in the store. Opened by the feed, at most twice per version, and from Account.
export function UpdateSheet({ palette, release, visible, onClose }: Props) {
  const update = async () => {
    onClose();
    if (!(await openStore(release.url))) showToast({ message: t("Couldn't open the store. Try again later.") });
  };

  return (
    <Sheet
      palette={palette}
      visible={visible}
      title={t("FirstReport {v} is ready", { v: release.version })}
      subtitle={t("You have {v}", { v: APP_VERSION })}
      top={<AppIcon size={52} />}
      onClose={onClose}
    >
      <View style={styles.notes}>
        <UpdateNotes palette={palette} notes={release.notes} />
      </View>
      <Pressable
        onPress={() => void update()}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, { backgroundColor: palette.ink }, pressed && { opacity: 0.7 }]}
      >
        <Text style={[styles.buttonText, { color: palette.canvas }]}>{t("Update")}</Text>
      </Pressable>
      <Text onPress={onClose} accessibilityRole="button" suppressHighlighting={false} style={[styles.notNow, { color: palette.ink }]}>
        {t("Not now")}
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  notes: { marginTop: 8 },
  button: { marginTop: 24, minHeight: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  buttonText: { ...sans.semibold, fontSize: 16 },
  notNow: { ...sans.semibold, fontSize: 15, lineHeight: 46, textAlign: "center", marginTop: 4, marginBottom: 4 },
});
