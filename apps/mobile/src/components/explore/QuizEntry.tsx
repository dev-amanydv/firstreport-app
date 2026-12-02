import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuiz } from "../../api/client";
import { isFinished, quizDateLabel, score } from "../../lib/quiz";
import { useQuizAnswers } from "../../quiz";
import { fonts, metrics, type Palette } from "../../theme/tokens";
import { ChevronIcon, QuizIcon } from "../icons";

// The daily quiz's slot at the top of Explore. Nothing shows until there is a quiz.
export function QuizEntry({ palette }: { palette: Palette }) {
  const quiz = useQuiz();
  const answers = useQuizAnswers(quiz.data?.date);
  if (!quiz.data) return null;

  const total = quiz.data.questions.length;
  const played = isFinished(quiz.data, answers);
  const line = played
    ? `You scored ${score(quiz.data, answers)}/${total} · See your result`
    : answers.length
      ? `${total - answers.length} questions left`
      : `${total} questions on the day's news · about a minute`;

  return (
    <Pressable
      onPress={() => router.push("/quiz")}
      accessibilityRole="button"
      accessibilityLabel={`Daily quiz, ${quizDateLabel(quiz.data.date)}. ${line}`}
      style={({ pressed }) => [styles.card, { backgroundColor: palette.card }, pressed && { opacity: 0.6 }]}
    >
      <View style={[styles.icon, { backgroundColor: played ? palette.actionPill : palette.neutral }]}>
        <QuizIcon color={played ? palette.ink : palette.onNeutral} size={24} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: palette.ink }]}>Daily quiz · {quizDateLabel(quiz.data.date)}</Text>
        <Text style={[styles.line, { color: palette.muted }]}>{line}</Text>
      </View>
      <ChevronIcon color={palette.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    marginHorizontal: metrics.cardInset * 2,
    borderRadius: metrics.cardRadius,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  icon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: 3 },
  title: { fontFamily: fonts.semibold, fontSize: 16 },
  line: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
});
