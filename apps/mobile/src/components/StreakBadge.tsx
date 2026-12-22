import { StyleSheet, View } from "react-native";
import { cardsLeftToday, countsToday, visibleStreak } from "../lib/streak";
import { useStreak } from "../streak";
import { type Palette, sans } from "../theme/tokens";
import { FlameIcon } from "./icons";
import { t } from "../lib/i18n";
import { Text } from "./Text";

// "3-day streak · best 7", with what is left to keep today. Shown on the finish card and the quiz result.
export function StreakBadge({ palette }: { palette: Palette }) {
  const state = useStreak();
  const now = new Date();
  const days = visibleStreak(state, now);
  const done = countsToday(state, now);
  const left = cardsLeftToday(state, now);

  const title = days ? t("{n}-day streak", { n: days }) : t("Start a streak");
  const note = done
    ? state.best > days
      ? t("Today counts. Best: {n} days", { n: state.best })
      : t("Today counts")
    : t(days ? "Read {n} more to keep it, or finish the quiz" : "Read {n} more to start one, or finish the quiz", { n: left });

  return (
    <View style={[styles.badge, { backgroundColor: palette.actionPill }]} accessible accessibilityLabel={`${title}. ${note}`}>
      <FlameIcon color={done ? palette.neutral : palette.muted} filled={done} size={26} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: palette.ink }]}>{title}</Text>
        <Text style={[styles.note, { color: palette.muted }]}>{note}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  text: { flex: 1, gap: 2 },
  title: { ...sans.semibold, fontSize: 16 },
  note: { ...sans.regular, fontSize: 13, lineHeight: 18 },
});
