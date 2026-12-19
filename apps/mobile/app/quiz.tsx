import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  type ScrollViewInstance,
  type HostInstance,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "react-native-reanimated";
import { router } from "expo-router";
import type { Quiz } from "@fr/shared";
import { useQuiz } from "../src/api/client";
import { BackIcon, CheckIcon, CloseIcon } from "../src/components/icons";
import { QuizReview, StoryLink } from "../src/components/QuizReview";
import { QuizCover, QuizScore } from "../src/components/QuizCover";
import { SheetMessage } from "../src/components/Sheet";
import { isFinished, quizDateLabel, score } from "../src/lib/quiz";
import { answerQuestion, loadQuizAnswers, useQuizAnswers } from "../src/quiz";
import { NotifyRow } from "../src/components/NotifyRow";
import { recordQuizDone } from "../src/streak";
import { fonts, type Palette, sans } from "../src/theme/tokens";
import { usePalette } from "../src/theme/useTheme";

export default function QuizScreen() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const query = useQuiz();
  // Pin the edition across background refreshes, including the 07:00 rollover.
  const [edition, setEdition] = useState<Quiz>();
  useEffect(() => {
    const data = query.data;
    if (!data || edition) return;
    let current = true;
    void loadQuizAnswers().then(() => {
      if (current) setEdition(data);
    });
    return () => {
      current = false;
    };
  }, [query.data, edition]);

  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: palette.canvas }}>
      {edition ? (
        <Play palette={palette} quiz={edition} />
      ) : (
        <>
          <Header palette={palette} meta="" />
          {query.isError ? (
            <SheetMessage
              palette={palette}
              text="Couldn't load the quiz."
              action={{ label: "Try again", onPress: () => void query.refetch() }}
            />
          ) : query.data === null ? (
            <SheetMessage palette={palette} text="There's no quiz available yet." />
          ) : (
            <ActivityIndicator style={{ marginTop: 48 }} color={palette.muted} />
          )}
        </>
      )}
    </View>
  );
}

function Header({ palette, meta }: { palette: Palette; meta: string }) {
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <View style={s.header}>
      <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Back" style={s.back}>
        <BackIcon color={palette.ink} />
      </Pressable>
      <Text accessibilityRole="header" style={[s.title, { color: palette.ink }]}>
        Daily quiz
      </Text>
      <Text style={[s.meta, { color: palette.body }]}>{meta}</Text>
    </View>
  );
}

function Action({ label, onPress, palette, busy }: { label: string; onPress: () => void; palette: Palette; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      accessibilityState={{ busy: !!busy }}
      onPress={onPress}
      style={({ pressed }) => [s.action, { backgroundColor: palette.ink, opacity: pressed || busy ? 0.7 : 1 }]}
    >
      <Text style={[s.buttonText, { color: palette.canvas }]}>{label}</Text>
    </Pressable>
  );
}

function Play({ palette, quiz }: { palette: Palette; quiz: Quiz }) {
  const answers = useQuizAnswers(quiz.date);
  const total = quiz.questions.length;
  const [index, setIndex] = useState(() => (isFinished(quiz, answers) ? total : answers.length));
  const locked = useRef(-1);
  const scroll = useRef<ScrollViewInstance>(null);
  if (index >= total) return <Result palette={palette} quiz={quiz} answers={answers} />;

  const q = quiz.questions[index]!;
  const chosen = answers[index];
  const answered = chosen !== undefined;
  function choose(option: number) {
    if (answered || locked.current === index) return;
    locked.current = index;
    answerQuestion(quiz.date, index, option);
    if (index === total - 1) void recordQuizDone();
    AccessibilityInfo.announceForAccessibility(
      [option === q.answerIndex ? "Correct." : "Correct answer.", q.options[q.answerIndex], q.explanation].join(" "),
    );
  }

  return (
    <>
      <Header palette={palette} meta={`${index + 1} of ${total}`} />
      <View style={s.progress}>
        {quiz.questions.map((item, i) => (
          <View
            key={item.eventId}
            style={{ flex: 1, height: 3, backgroundColor: i === index ? palette.accent : i < index ? palette.ink : palette.hairline }}
          />
        ))}
      </View>
      <ScrollView key={index} ref={scroll} contentContainerStyle={s.page}>
        <Text style={[s.question, { color: palette.ink }]} accessibilityRole="header">
          {q.question}
        </Text>
        <View style={s.options}>
          {q.options.map((option, i) => {
            const right = answered && i === q.answerIndex;
            const wrong = answered && i === chosen && !right;
            const tint = right ? palette.neutral : wrong ? palette.left : undefined;
            return (
              <Pressable
                key={i}
                disabled={answered}
                onPress={() => choose(i)}
                accessibilityRole="button"
                accessibilityState={{ selected: i === chosen, disabled: answered }}
                accessibilityLabel={right ? `${option}, correct answer` : wrong ? `${option}, your answer, incorrect` : option}
                style={({ pressed }) => [
                  s.option,
                  {
                    borderColor: tint ?? palette.actionDivider,
                    backgroundColor: tint ? tint + "12" : pressed ? palette.segment : palette.canvas,
                  },
                ]}
              >
                <View style={s.letter}>
                  {right ? (
                    <CheckIcon color={palette.neutral} size={20} />
                  ) : wrong ? (
                    <CloseIcon color={palette.left} size={20} />
                  ) : (
                    <Text style={[s.label, { color: palette.body }]}>{String.fromCharCode(65 + i)}</Text>
                  )}
                </View>
                <Text style={[s.optionText, { color: palette.ink }]}>{option}</Text>
              </Pressable>
            );
          })}
        </View>
        {answered && (
          <View
            style={s.explanation}
            onLayout={({ nativeEvent: { layout } }) => {
              // Keep the reveal visible when long choices push it below the fold.
              scroll.current?.measure((_x, _y, _w, height) => {
                if (height > 0 && layout.y + layout.height > height)
                  scroll.current?.scrollTo({ y: Math.min(layout.y, layout.y + layout.height - height + 16), animated: false });
              });
            }}
          >
            <Text style={[s.label, { color: palette.ink }]}>{q.topic ?? (chosen === q.answerIndex ? "Correct" : "Correct answer")}</Text>
            <Text style={[s.body, { color: palette.body }]}>{q.explanation ?? q.options[q.answerIndex]}</Text>
            <StoryLink q={q} palette={palette} />
          </View>
        )}
      </ScrollView>
      {answered && (
        <View style={s.bottom}>
          <Action label={index === total - 1 ? "See result" : "Next question"} palette={palette} onPress={() => setIndex(index + 1)} />
        </View>
      )}
    </>
  );
}

function Result({ palette, quiz, answers }: { palette: Palette; quiz: Quiz; answers: number[] }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const viewport = useRef(0);
  const offset = useRef(0);
  const reducedMotion = useReducedMotion();

  // Scroll just enough to reveal newly opened details, keeping the question in context.
  function reveal(node: HostInstance) {
    const content = scroll.current?.getInnerViewRef();
    if (!content) return;
    node.measureLayout(content, (_x, y, _w, height) => {
      if (!viewport.current) return;
      const target = Math.min(y - 12, y + height + 20 - viewport.current);
      if (target > offset.current) scroll.current?.scrollTo({ y: target, animated: !reducedMotion });
    });
  }
  const [sharing, setSharing] = useState(false);
  const done = useCallback(() => setSharing(false), []);
  return (
    <>
      <Header meta={quizDateLabel(quiz.date)} palette={palette} />
      <ScrollView
        ref={scroll}
        onLayout={(e) => {
          viewport.current = e.nativeEvent.layout.height;
        }}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <QuizScore palette={palette} points={score(quiz, answers)} total={quiz.questions.length} />
        <View style={s.review}>
          <View style={s.notify}>
            <NotifyRow palette={palette} />
          </View>
          <Action palette={palette} busy={sharing} label="Share result" onPress={() => setSharing(true)} />
          <QuizReview onReveal={reveal} quiz={quiz} answers={answers} palette={palette} />
        </View>
      </ScrollView>
      {sharing && <QuizCover quiz={quiz} answers={answers} onDone={done} />}
    </>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", minHeight: 60, paddingHorizontal: 8 },
  back: { flex: 1, minWidth: 48, minHeight: 48, justifyContent: "center", alignItems: "flex-start", paddingLeft: 10 },
  title: { ...sans.semibold, fontSize: 17, textAlign: "center", flexShrink: 1 },
  meta: { flex: 1, textAlign: "right", paddingRight: 14, fontSize: 14 },
  progress: { flexDirection: "row", gap: 5, marginHorizontal: 22 },
  page: { paddingHorizontal: 22, paddingBottom: 16 },
  question: { fontFamily: fonts.headline, fontSize: 28, lineHeight: 33, letterSpacing: -0.55, marginVertical: 28 },
  options: { gap: 10 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 12,
  },
  letter: { alignItems: "center", minWidth: 20 },
  label: { ...sans.semibold, fontSize: 16, lineHeight: 22 },
  optionText: { ...sans.medium, fontSize: 16, lineHeight: 22, flex: 1 },
  explanation: { marginTop: 24, gap: 6 },
  body: { fontSize: 16, lineHeight: 23 },
  bottom: { paddingHorizontal: 22, paddingVertical: 12 },
  action: { borderRadius: 15, paddingVertical: 14, minHeight: 50, alignItems: "center", justifyContent: "center" },
  buttonText: { ...sans.semibold, fontSize: 16 },
  review: { paddingHorizontal: 22, paddingTop: 18 },
  notify: { marginBottom: 12 },
});
