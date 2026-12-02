import { StyleSheet, Text, View } from "react-native";
import { cardsLeftToday, countsToday, visibleStreak } from "../lib/streak";
import { useStreak } from "../streak";
import { fonts, type Palette } from "../theme/tokens";
import { FlameIcon } from "./icons";

// "3-day streak · best 7", with what is left to keep today. Shown on the finish card and the quiz result.
export function StreakBadge({ palette }: { palette: Palette }) {
  const state = useStreak();
  const now = new Date();
  const days = visibleStreak(state, now);
  const done = countsToday(state, now);
  const left = cardsLeftToday(state, now);

  const title = days ? `${days}-day streak` : "Start a streak";
  const note = done
    ? state.best > days
      ? `Today counts. Best: ${state.best} days`
      : "Today counts"
    : `Read ${left} more ${left === 1 ? "story" : "stories"} or finish the quiz to ${days ? "keep it" : "start one"}`;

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
  title: { fontFamily: fonts.semibold, fontSize: 16 },
  note: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
});
