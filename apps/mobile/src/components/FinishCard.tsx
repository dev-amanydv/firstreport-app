import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { CATEGORY_SHORT_LABELS, FEED_PROGRESS_WINDOW_HOURS } from "@fr/shared";
import { useQuiz } from "../api/client";
import { isFinished, score } from "../lib/quiz";
import { useQuizAnswers } from "../quiz";
import { fonts, metrics, type Palette } from "../theme/tokens";
import type { FeedCategory } from "./CategoryStrip";
import { CheckIcon } from "./icons";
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
        <View style={[styles.check, { backgroundColor: palette.neutral }]}>
          <CheckIcon color={palette.onNeutral} size={30} />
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
              played ? { backgroundColor: palette.actionPill } : { backgroundColor: palette.neutral },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={[styles.buttonText, { color: played ? palette.ink : palette.onNeutral }]}>
              {played ? `Quiz: ${score(quiz.data, answers)}/${quiz.data.questions.length} · See result` : "Test yourself: today's quiz"}
            </Text>
          </Pressable>
        ) : null}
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
  line: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 8 },
  badge: { alignSelf: "stretch", marginTop: 24 },
  button: { alignSelf: "stretch", marginTop: 12, borderRadius: 16, paddingVertical: 15, alignItems: "center" },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16 },
  more: { position: "absolute", bottom: 20, alignSelf: "center", fontFamily: fonts.medium, fontSize: 13 },
});
