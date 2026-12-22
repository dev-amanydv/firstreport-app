import { Pressable, StyleSheet, View } from "react-native";
import { BREAKING_DAILY_MAX } from "@fr/shared";
import { requestPermission, useNotifications } from "../notifications";
import { metrics, type Palette, sans } from "../theme/tokens";
import { showToast } from "../toast";
import { BellIcon } from "./icons";
import { t } from "../lib/i18n";
import { Text } from "./Text";

// The quiet ask, on the quiz result and the "all caught up" page: one row, no sheet. Shown only while the phone can
// still ask; it disappears once notifications are on.
export function NotifyRow({ palette }: { palette: Palette }) {
  const { permission } = useNotifications();
  if (permission !== "undetermined") return null;

  const turnOn = async () => {
    const result = await requestPermission();
    showToast({ message: result === "granted" ? t("Notifications on. See you at 7.") : t("Notifications are off. Turn them on any time in Account.") });
  };

  return (
    <Pressable
      onPress={() => void turnOn()}
      accessibilityRole="button"
      accessibilityLabel={t("Get tomorrow's quiz at 7 am, and breaking news. Turn on notifications.")}
      style={({ pressed }) => [styles.row, { backgroundColor: palette.card, borderColor: palette.hairline }, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.icon, { backgroundColor: palette.segment }]}>
        <BellIcon color={palette.accent} size={18} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: palette.ink }]}>{t("Get tomorrow's quiz at 7 am")}</Text>
        <Text style={[styles.sub, { color: palette.muted }]}>{t("And breaking news, up to {n} a day", { n: BREAKING_DAILY_MAX })}</Text>
      </View>
      <Text style={[styles.action, { color: palette.accent }]}>{t("Turn on")}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: metrics.cardRadius - 6,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  text: { flex: 1 },
  title: { ...sans.medium, fontSize: 15, lineHeight: 20 },
  sub: { ...sans.regular, fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  action: { ...sans.semibold, fontSize: 15 },
});
