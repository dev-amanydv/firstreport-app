import { useEffect, useState } from "react";
import { AppState, BackHandler, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { setStatusBarStyle } from "expo-status-bar";
import type { AppRelease } from "@fr/shared";
import { useAppConfig } from "../api/client";
import { openStore, useAppUpdate } from "../appUpdate";
import { t } from "../lib/i18n";
import { useAnyOverlayOpen, useOverlay } from "../overlays";
import { dark, fonts, sans } from "../theme/tokens";
import { usePalette } from "../theme/useTheme";
import { Text } from "./Text";
import { AppIcon, UpdateNotes } from "./UpdateNotes";

// Covers the app when this version is below the oldest one allowed (/admin/updates). It waits for
// whatever is open to close first: the launch animation, driving mode, the quiz or a sheet.
export function UpdateGate() {
  const { status, release } = useAppUpdate();
  const required = status === "required";
  const covered = useAnyOverlayOpen();
  // Once open it stays, because it counts as an overlay itself.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!required) setOpen(false);
    else if (!covered) setOpen(true);
  }, [required, covered]);
  return required && open ? <Required release={release!} /> : null;
}

function Required({ release }: { release: AppRelease }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const { refetch } = useAppConfig();
  useOverlay(true);

  // Asked again on every return to the app, so a minimum set by mistake and taken back lets readers in at once.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refetch();
    });
    return () => subscription.remove();
  }, [refetch]);

  return (
    // Android back leaves the app, as it would from the first screen.
    // On a cold start its window opens with the splash screen's white status bar icons, so they are set again once it shows.
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={() => setStatusBarStyle(palette === dark ? "light" : "dark")}
      onRequestClose={() => BackHandler.exitApp()}
    >
      <View style={[styles.screen, { backgroundColor: palette.canvas, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <AppIcon size={64} />
          <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
            {t("Update to keep reading")}
          </Text>
          <Text style={[styles.lead, { color: palette.body }]}>
            {t("This version of FirstReport no longer works. The new one is free, and your saved stories and streak stay.")}
          </Text>
          <UpdateNotes palette={palette} notes={release.notes} />
        </ScrollView>
        {failed ? (
          <Text style={[styles.error, { color: palette.muted }]} accessibilityLiveRegion="polite">
            {t("Couldn't open the store. Try again later.")}
          </Text>
        ) : null}
        <Pressable
          onPress={() => void openStore(release.url).then((opened) => setFailed(!opened))}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { backgroundColor: palette.ink }, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.buttonText, { color: palette.canvas }]}>{t("Update")}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24 },
  content: { flexGrow: 1, justifyContent: "center", paddingBottom: 24 },
  title: { fontFamily: fonts.headline, fontSize: 30, lineHeight: 34, letterSpacing: -0.45, marginTop: 24 },
  lead: { ...sans.regular, fontSize: 16, lineHeight: 23, marginTop: 10, marginBottom: 28 },
  error: { ...sans.regular, fontSize: 14, lineHeight: 20, textAlign: "center", marginBottom: 12 },
  button: { minHeight: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  buttonText: { ...sans.semibold, fontSize: 16 },
});
