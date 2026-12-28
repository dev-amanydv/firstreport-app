import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { CATEGORY_SHORT_LABELS, FEED_PROGRESS_WINDOW_HOURS, type Place } from "@fr/shared";
import { placeName } from "../lib/place";
import { useQuiz } from "../api/client";
import { isFinished, quizDateLabel, quizEntryLine } from "../lib/quiz";
import { useQuizAnswers } from "../quiz";
import { fonts, metrics, type Palette, sans } from "../theme/tokens";
import type { FeedTab } from "./CategoryStrip";
import { ArrivingMark } from "./ArrivingMark";
import { NotifyRow } from "./NotifyRow";
import { StreakBadge } from "./StreakBadge";
import { t } from "../lib/i18n";
import { Text } from "./Text";

type Props = { palette: Palette; category: FeedTab | null; place: Place | null; total: number; more: boolean; active: boolean };

// The page after the last card of the past day: the feed can be finished, and finishing it is worth a moment.
export function FinishCard({ palette, category, place, total, more, active }: Props) {
  const quiz = useQuiz();
  const answers = useQuizAnswers(quiz.data?.date);
  const count = { stories: total === 1 ? t("1 story") : t("{n} stories", { n: total }), hours: FEED_PROGRESS_WINDOW_HOURS };
  const name = category === "local" ? place && placeName(place) : category && t(CATEGORY_SHORT_LABELS[category]);
  const line = name
    ? t("That's all {stories} in {category} from the last {hours} hours.", { ...count, category: name })
    : t("That's all {stories} from the last {hours} hours.", count);
  const played = quiz.data && isFinished(quiz.data, answers);

  return (
    <View style={[styles.frame, { backgroundColor: palette.card }]}>
      <View style={styles.body}>
        <View style={styles.mark}>
          <ArrivingMark palette={palette} size={76} play={active} />
        </View>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          {t("You're all caught up")}
        </Text>
        <Text style={[styles.line, { color: palette.muted }]}>
          {line}
        </Text>

        <View style={styles.badge}>
          <StreakBadge palette={palette} />
        </View>

        {quiz.data ? (
          <Pressable
            onPress={() => router.push("/quiz")}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              played ? { backgroundColor: palette.segment } : { backgroundColor: palette.ink },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={[styles.buttonText, { color: played ? palette.ink : palette.canvas }]}>
              Quiz · {quizDateLabel(quiz.data.date)} · {quizEntryLine(quiz.data, answers)}
            </Text>
          </Pressable>
        ) : null}

        <View style={styles.notify}>
          <NotifyRow palette={palette} />
        </View>
      </View>
      {more ? <Text style={[styles.more, { color: palette.muted }]}>{t("Older stories continue below")}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, borderRadius: metrics.cardRadius, overflow: "hidden", justifyContent: "center" },
  body: { paddingHorizontal: 24, alignItems: "center" },
  mark: { marginBottom: 14 },
  title: { fontFamily: fonts.headline, fontSize: 28, lineHeight: 32, letterSpacing: -0.4, textAlign: "center" },
  line: { ...sans.regular, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 8 },
  badge: { alignSelf: "stretch", marginTop: 24 },
  button: { alignSelf: "stretch", marginTop: 12, borderRadius: 12, paddingVertical: 15, alignItems: "center" },
  buttonText: { ...sans.semibold, fontSize: 16, textAlign: "center", paddingHorizontal: 12 },
  notify: { alignSelf: "stretch", marginTop: 12 },
  more: { position: "absolute", bottom: 20, alignSelf: "center", ...sans.medium, fontSize: 13 },
});
