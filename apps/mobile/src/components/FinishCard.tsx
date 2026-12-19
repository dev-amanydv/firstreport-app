import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { CATEGORY_SHORT_LABELS, FEED_PROGRESS_WINDOW_HOURS } from "@fr/shared";
import { useQuiz } from "../api/client";
import { isFinished, quizDateLabel, quizEntryLine } from "../lib/quiz";
import { useQuizAnswers } from "../quiz";
import { fonts, metrics, type Palette, sans } from "../theme/tokens";
import type { FeedCategory } from "./CategoryStrip";
import { CheckIcon } from "./icons";
import { NotifyRow } from "./NotifyRow";
import { StreakBadge } from "./StreakBadge";

type Props = { palette: Palette; category: FeedCategory | null; total: number; more: boolean };

// The page after the last card of the past day: the feed can be finished, and finishing it is worth a moment.
export function FinishCard({ palette, category, total, more }: Props) {
  const quiz = useQuiz();
  const answers = useQuizAnswers(quiz.data?.date);
  const where = category ? ` in ${CATEGORY_SHORT_LABELS[category]}` : "";
  const played = quiz.data && isFinished(quiz.data, answers);

  return (
    <View style={[styles.frame, { backgroundColor: palette.card }]}>
      <View style={styles.body}>
        <View style={[styles.check, { backgroundColor: palette.ink }]}>
          <CheckIcon color={palette.canvas} size={30} />
        </View>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          You're all caught up
        </Text>
        <Text style={[styles.line, { color: palette.muted }]}>
          That's all {total === 1 ? "1 story" : `${total} stories`}
          {where} from the last {FEED_PROGRESS_WINDOW_HOURS} hours.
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
      {more ? <Text style={[styles.more, { color: palette.muted }]}>Older stories continue below</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, borderRadius: metrics.cardRadius, overflow: "hidden", justifyContent: "center" },
  body: { paddingHorizontal: 24, alignItems: "center" },
  check: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  title: { fontFamily: fonts.headline, fontSize: 28, lineHeight: 32, letterSpacing: -0.4, textAlign: "center" },
  line: { ...sans.regular, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 8 },
  badge: { alignSelf: "stretch", marginTop: 24 },
  button: { alignSelf: "stretch", marginTop: 12, borderRadius: 12, paddingVertical: 15, alignItems: "center" },
  buttonText: { ...sans.semibold, fontSize: 16, textAlign: "center", paddingHorizontal: 12 },
  notify: { alignSelf: "stretch", marginTop: 12 },
  more: { position: "absolute", bottom: 20, alignSelf: "center", ...sans.medium, fontSize: 13 },
});
