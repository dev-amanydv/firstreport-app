import { useRef, useState, type ComponentProps } from "react";
import { type HostInstance, AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Svg, { Path } from "react-native-svg";
import type { Quiz, QuizQuestion } from "@fr/shared";
import { reviewGroups } from "../lib/quiz";
import { fonts, type Palette, sans } from "../theme/tokens";
import { CheckIcon, ChevronIcon } from "./icons";

type Reveal = { onReveal: (node: HostInstance) => void };

// Measure once on opening. Expanding a nested answer should reveal only that answer.
function RevealedView({ onReveal, ...props }: Reveal & ComponentProps<typeof View>) {
  const ref = useRef<HostInstance>(null);
  const measured = useRef(false);
  return (
    <View
      {...props}
      ref={ref}
      collapsable={false}
      onLayout={() => {
        if (!measured.current && ref.current) {
          measured.current = true;
          onReveal(ref.current);
        }
      }}
    />
  );
}
type ItemProps = { q: QuizQuestion; palette: Palette };

export function StoryLink({ q, palette }: ItemProps) {
  return (
    <Pressable accessibilityRole="link" style={s.story} onPress={() => router.push({ pathname: "/event/[id]", params: { id: q.eventId } })}>
      <Text style={[s.link, { color: palette.ink }]}>Read the story</Text>
    </Pressable>
  );
}

function Disclosure({ open, palette }: { open: boolean; palette: Palette }) {
  return (
    <View style={open && s.down}>
      <ChevronIcon color={palette.body} size={17} />
    </View>
  );
}

function QuestionDetails({ q, palette, summaryVisible = false, onReveal }: ItemProps & Reveal & { summaryVisible?: boolean }) {
  return (
    <RevealedView style={s.details} onReveal={onReveal}>
      {(summaryVisible || q.topic) && <Text style={[s.body, { color: palette.body }]}>{q.question}</Text>}
      <Text style={[s.answer, { color: palette.ink }]}>{q.options[q.answerIndex]}</Text>
      {!summaryVisible && q.explanation && <Text style={[s.body, { color: palette.body }]}>{q.explanation}</Text>}
      <StoryLink q={q} palette={palette} />
    </RevealedView>
  );
}

function Turn({ next, disabled, palette, onPress }: { next: boolean; disabled: boolean; palette: Palette; onPress: () => void }) {
  const primary = next && !disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={next ? "Next takeaway" : "Previous takeaway"}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.turn,
        { backgroundColor: primary ? palette.ink : palette.actionPill, opacity: disabled ? 0.46 : pressed ? 0.7 : 1 },
      ]}
    >
      <Svg width={21} height={21} viewBox="0 0 24 24">
        <Path
          d={next ? "M4 12h16m-7-7 7 7-7 7" : "M20 12H4m7-7-7 7 7 7"}
          fill="none"
          stroke={primary ? palette.canvas : palette.ink}
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

type Rows = ReturnType<typeof reviewGroups>["missed"];

function Takeaways({ rows, palette, onReveal }: Reveal & { rows: Rows; palette: Palette }) {
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const { q, index } = rows[page]!;
  const go = (to: number) => {
    const item = rows[to];
    if (!item) return;
    setOpen(false);
    setPage(to);
    AccessibilityInfo.announceForAccessibility(
      `${to + 1} of ${rows.length}. ${item.q.reviewTitle ?? item.q.topic ?? item.q.question}. ${item.q.explanation ?? item.q.options[item.q.answerIndex]}`,
    );
  };
  return (
    <View style={[s.card, { backgroundColor: palette.card }]}>
      <Text style={[s.meta, { color: palette.body }]}>{q.reviewTitle && q.topic ? q.topic : `Question ${index + 1}`}</Text>
      <Text accessibilityRole="header" style={[s.headline, { color: palette.ink }]}>
        {q.reviewTitle ?? (q.explanation ? q.topic : null) ?? q.question}
      </Text>
      <Text style={[s.body, { color: palette.body }]}>{q.explanation ?? q.options[q.answerIndex]}</Text>
      {q.explanation ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={s.disclosure}>
            <Text style={[s.control, { color: palette.ink }]}>{open ? "Hide question" : "Review question"}</Text>
            <Disclosure open={open} palette={palette} />
          </Pressable>
          {open && <QuestionDetails onReveal={onReveal} q={q} palette={palette} summaryVisible />}
        </>
      ) : (
        <StoryLink q={q} palette={palette} />
      )}
      {rows.length > 1 && (
        <View style={[s.navigation, { borderColor: palette.hairline }]}>
          <Text style={[s.meta, { flex: 1, color: palette.body }]}>
            {page + 1} of {rows.length}
          </Text>
          <Turn next={false} disabled={page === 0} palette={palette} onPress={() => go(page - 1)} />
          <Turn next disabled={page === rows.length - 1} palette={palette} onPress={() => go(page + 1)} />
        </View>
      )}
    </View>
  );
}

function CorrectAnswers({ rows, palette, onReveal }: Reveal & { rows: Rows; palette: Palette }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number>();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={s.correct}>
        <CheckIcon color={palette.ink} size={18} />
        <Text style={[s.control, { color: palette.ink }]}>
          {rows.length} correct {rows.length === 1 ? "answer" : "answers"}
        </Text>
        <Disclosure open={open} palette={palette} />
      </Pressable>
      {open && (
        <RevealedView onReveal={onReveal} style={[s.list, { backgroundColor: palette.card }]}>
          {rows.map(({ q, index }, i) => {
            const active = selected === index;
            return (
              <View key={q.eventId} style={{ borderTopWidth: i ? 1 : 0, borderColor: palette.hairline }}>
                <Pressable
                  style={s.row}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: active }}
                  onPress={() => setSelected(active ? undefined : index)}
                >
                  <Text style={[s.answer, { flex: 1, color: palette.ink }]}>{q.topic ?? q.question}</Text>
                  <Disclosure open={active} palette={palette} />
                </Pressable>
                {active && <QuestionDetails onReveal={onReveal} q={q} palette={palette} />}
              </View>
            );
          })}
        </RevealedView>
      )}
    </>
  );
}

export function QuizReview({ quiz, answers, palette, onReveal }: Reveal & { quiz: Quiz; answers: number[]; palette: Palette }) {
  const { missed, correct } = reviewGroups(quiz, answers);
  return (
    <>
      <View style={s.heading}>
        <Text accessibilityRole="header" style={[s.title, { color: palette.ink }]}>
          Your review
        </Text>
        <Text style={[s.meta, { color: palette.body }]}>{missed.length ? `${missed.length} to revisit` : "All correct"}</Text>
      </View>
      <Takeaways onReveal={onReveal} rows={missed.length ? missed : correct} palette={palette} />
      {missed.length > 0 && correct.length > 0 && <CorrectAnswers onReveal={onReveal} rows={correct} palette={palette} />}
    </>
  );
}

const s = StyleSheet.create({
  heading: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 34,
    marginBottom: 19,
  },
  title: { fontFamily: fonts.headline, fontSize: 29, lineHeight: 34, letterSpacing: -0.8 },
  meta: { ...sans.medium, fontSize: 14, lineHeight: 20, fontVariant: ["tabular-nums"] },
  card: { borderRadius: 20, paddingHorizontal: 20, paddingTop: 21, paddingBottom: 16 },
  headline: { fontFamily: fonts.headline, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, marginTop: 14, marginBottom: 12 },
  body: { fontSize: 16, lineHeight: 24 },
  disclosure: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", minHeight: 48, marginTop: 7 },
  control: { ...sans.semibold, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  navigation: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, paddingTop: 14, marginTop: 9 },
  turn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  correct: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 62, marginTop: 5 },
  list: { borderRadius: 18, paddingHorizontal: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 12 },
  down: { transform: [{ rotate: "90deg" }] },
  details: { gap: 9, paddingBottom: 6 },
  answer: { ...sans.semibold, fontSize: 16, lineHeight: 22 },
  story: { alignSelf: "flex-start", minHeight: 48, justifyContent: "center" },
  link: { ...sans.semibold, fontSize: 15, textDecorationLine: "underline" },
});
