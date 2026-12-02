import { Fragment, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import type { Quiz } from "@fr/shared";
import { useQuiz } from "../src/api/client";
import { BackIcon, CheckIcon, CloseIcon, ShareIcon } from "../src/components/icons";
import { SheetMessage } from "../src/components/Sheet";
import { StreakBadge } from "../src/components/StreakBadge";
import { isFinished, quizDateLabel, score, shareResult } from "../src/lib/quiz";
import { answerQuestion, useQuizAnswers } from "../src/quiz";
import { recordQuizDone } from "../src/streak";
import { fonts, metrics, type Palette } from "../src/theme/tokens";
import { usePalette } from "../src/theme/useTheme";

const openEvent = (id: string) => router.push({ pathname: "/event/[id]", params: { id } });

// The daily quiz: one question at a time, the answer shown at once with a link to its story, then the score.
// A played quiz opens on its result.
export default function QuizScreen() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const quiz = useQuiz();

  let content;
  if (quiz.isPending) content = <ActivityIndicator style={styles.loading} color={palette.muted} />;
  else if (quiz.isError)
    content = <SheetMessage palette={palette} text="Couldn't load the quiz." action={{ label: "Try again", onPress: () => void quiz.refetch() }} />;
  else if (!quiz.data) content = <SheetMessage palette={palette} text="Today's quiz isn't out yet. It comes out every morning at 7." />;
  else content = <Play palette={palette} quiz={quiz.data} />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: palette.canvas }]}>
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={8}
        style={({ pressed }) => [styles.back, pressed && { opacity: 0.5 }]}
      >
        <BackIcon color={palette.ink} />
      </Pressable>
      <View style={styles.head}>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          Daily quiz
        </Text>
        {quiz.data ? (
          <Text style={[styles.meta, { color: palette.muted }]}>
            {quizDateLabel(quiz.data.date)} · {quiz.data.questions.length} questions on the day's news
          </Text>
        ) : null}
      </View>
      {content}
    </View>
  );
}

function Play({ palette, quiz }: { palette: Palette; quiz: Quiz }) {
  const answers = useQuizAnswers(quiz.date);
  const total = quiz.questions.length;
  // The question on screen. Starts at the first unanswered one; a finished quiz opens on its result.
  const [showing, setShowing] = useState<number | "result">(() => (isFinished(quiz, answers) ? "result" : answers.length));

  if (showing === "result") return <Result palette={palette} quiz={quiz} answers={answers} />;

  const question = quiz.questions[showing]!;
  const chosen = answers[showing];
  const answered = chosen !== undefined;
  const last = showing === total - 1;

  const choose = (option: number) => {
    if (answered) return;
    answerQuestion(quiz.date, showing, option);
    if (last) void recordQuizDone();
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.dots} accessible accessibilityLabel={`Question ${showing + 1} of ${total}`}>
        {quiz.questions.map((q, i) => {
          const done = answers[i] !== undefined;
          const color = !done ? palette.hairline : answers[i] === q.answerIndex ? palette.neutral : palette.left;
          return <View key={i} style={[styles.dot, { backgroundColor: color }, i === showing && !done && { backgroundColor: palette.muted }]} />;
        })}
      </View>
      <Text style={[styles.question, { color: palette.ink }]}>{question.question}</Text>

      <View style={styles.options}>
        {question.options.map((option, i) => {
          const right = answered && i === question.answerIndex;
          const wrong = answered && i === chosen && i !== question.answerIndex;
          return (
            <Pressable
              key={i}
              onPress={() => choose(i)}
              disabled={answered}
              accessibilityRole="button"
              accessibilityState={{ selected: i === chosen, disabled: answered }}
              accessibilityLabel={right ? `${option}, correct answer` : wrong ? `${option}, your answer, wrong` : option}
              style={({ pressed }) => [
                styles.option,
                { backgroundColor: palette.card, borderColor: palette.card },
                right && { backgroundColor: palette.neutral, borderColor: palette.neutral },
                wrong && { borderColor: palette.left },
                answered && !right && !wrong && { opacity: 0.55 },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={[styles.optionText, { color: right ? palette.onNeutral : palette.ink }]}>{option}</Text>
              {right ? <CheckIcon color={palette.onNeutral} size={20} /> : wrong ? <CloseIcon color={palette.left} size={20} /> : null}
            </Pressable>
          );
        })}
      </View>

      {answered ? (
        <View style={styles.after}>
          <Text style={[styles.verdict, { color: chosen === question.answerIndex ? palette.neutral : palette.left }]}>
            {chosen === question.answerIndex ? "Correct" : "Not quite"}
          </Text>
          <Pressable onPress={() => openEvent(question.eventId)} accessibilityRole="link" hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.5 }}>
            <Text style={[styles.link, { color: palette.ink, textDecorationColor: palette.muted }]}>Read the story</Text>
          </Pressable>
          <Pressable
            onPress={() => setShowing(last ? "result" : showing + 1)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.next, { backgroundColor: palette.ink }, pressed && { opacity: 0.7 }]}
          >
            <Text style={[styles.nextText, { color: palette.canvas }]}>{last ? "See your score" : "Next question"}</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

function verdict(points: number, total: number) {
  if (points === total) return "Perfect. You really know the day's news.";
  if (points >= total - 2) return "Well read. Check the ones you missed below.";
  return "The stories below will catch you up.";
}

function Result({ palette, quiz, answers }: { palette: Palette; quiz: Quiz; answers: number[] }) {
  const points = score(quiz, answers);
  const total = quiz.questions.length;
  const share = () => void Share.share({ message: shareResult(quiz, answers) }).catch(() => {});

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={[styles.panel, styles.scoreBox, { backgroundColor: palette.card }]}>
        <Text style={[styles.score, { color: palette.ink }]} accessibilityLabel={`${points} out of ${total}`}>
          {points}/{total}
        </Text>
        <Text style={[styles.scoreNote, { color: palette.muted }]}>{verdict(points, total)}</Text>
        <Pressable
          onPress={share}
          accessibilityRole="button"
          style={({ pressed }) => [styles.share, { backgroundColor: palette.neutral }, pressed && { opacity: 0.7 }]}
        >
          <ShareIcon color={palette.onNeutral} size={20} />
          <Text style={[styles.shareText, { color: palette.onNeutral }]}>Share your score</Text>
        </Pressable>
      </View>

      <View style={styles.badge}>
        <StreakBadge palette={palette} />
      </View>

      <View style={[styles.panel, { backgroundColor: palette.card }]}>
        {quiz.questions.map((question, i) => {
          const right = answers[i] === question.answerIndex;
          return (
            <Fragment key={i}>
              {i > 0 ? <View style={[styles.divider, { backgroundColor: palette.hairline }]} /> : null}
              <Pressable
                onPress={() => openEvent(question.eventId)}
                accessibilityRole="button"
                accessibilityHint="Opens the story"
                style={({ pressed }) => [styles.review, pressed && { opacity: 0.5 }]}
              >
                {right ? <CheckIcon color={palette.neutral} size={20} /> : <CloseIcon color={palette.left} size={20} />}
                <View style={styles.reviewText}>
                  <Text style={[styles.reviewQuestion, { color: palette.ink }]}>{question.question}</Text>
                  <Text style={[styles.reviewAnswer, { color: palette.muted }]}>{question.options[question.answerIndex]}</Text>
                </View>
              </Pressable>
            </Fragment>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  back: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginLeft: 8 },
  head: { paddingHorizontal: metrics.cardInset * 2 + 4 },
  title: { fontFamily: fonts.headline, fontSize: 30, lineHeight: 34, letterSpacing: -0.45, marginTop: 4 },
  meta: { fontFamily: fonts.medium, fontSize: 13, marginTop: 6 },
  loading: { marginTop: 48 },
  content: { paddingHorizontal: metrics.cardInset * 2, paddingTop: 20, paddingBottom: 32 },
  dots: { flexDirection: "row", gap: 6, paddingHorizontal: 4 },
  dot: { flex: 1, height: 4, borderRadius: 2 },
  question: { fontFamily: fonts.headline, fontSize: 24, lineHeight: 30, letterSpacing: -0.3, marginTop: 22, paddingHorizontal: 4 },
  options: { gap: 10, marginTop: 22 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 2, paddingVertical: 15, paddingHorizontal: 16 },
  optionText: { flex: 1, fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  after: { marginTop: 20, alignItems: "center", gap: 12 },
  verdict: { fontFamily: fonts.semibold, fontSize: 17 },
  link: { fontFamily: fonts.semibold, fontSize: 15, textDecorationLine: "underline" },
  next: { alignSelf: "stretch", borderRadius: 16, paddingVertical: 15, alignItems: "center", marginTop: 4 },
  nextText: { fontFamily: fonts.semibold, fontSize: 16 },
  panel: { borderRadius: metrics.cardRadius, paddingHorizontal: 16 },
  scoreBox: { alignItems: "center", paddingVertical: 24 },
  score: { fontFamily: fonts.headline, fontSize: 56, lineHeight: 62 },
  scoreNote: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 4 },
  share: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 20, marginTop: 18 },
  shareText: { fontFamily: fonts.semibold, fontSize: 15 },
  badge: { marginVertical: 12 },
  divider: { height: StyleSheet.hairlineWidth * 2 },
  review: { flexDirection: "row", gap: 12, paddingVertical: 14, alignItems: "flex-start" },
  reviewText: { flex: 1, gap: 3 },
  reviewQuestion: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  reviewAnswer: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
});
