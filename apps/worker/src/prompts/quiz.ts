import { QUIZ_OPTION_MAX_WORDS, QUIZ_OPTIONS, QUIZ_QUESTION_MAX_WORDS, QUIZ_QUESTIONS } from "@fr/shared";

// One published card the quiz may ask about. `n` is its number in the prompt.
export type QuizSource = { id: string; headline: string; neutral: string };
export type RawQuestion = { card: number; question: string; options: string[]; answer: number };

export const quizSchema = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          card: { type: "integer" },
          question: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          answer: { type: "integer" },
        },
        required: ["card", "question", "options", "answer"],
      },
    },
  },
  required: ["questions"],
};

export function quizPrompt(cards: QuizSource[]) {
  const lines = cards.map((card, i) => `${i}. ${card.headline}\n${card.neutral}`);
  return `You write a short daily news quiz for an Indian news app. Readers play it in about a minute.

Write exactly ${QUIZ_QUESTIONS} multiple-choice questions, each about a different numbered card below.
Rules:
- Ask about the main fact of the card: who, what, where, or a number the card states. Not trivia from the edges.
- The correct answer must be stated in that card, in the card's own words or numbers. Never use outside knowledge.
- Exactly ${QUIZ_OPTIONS} options, all short (at most ${QUIZ_OPTION_MAX_WORDS} words), the same kind of thing (four places, four numbers, four parties), and only one correct. Wrong options must be plausible but clearly wrong to someone who read the card.
- The question must not give away the answer. At most ${QUIZ_QUESTION_MAX_WORDS} words, plain Indian English, neutral wording, no loaded adjectives.
- Prefer cards a wide audience cares about, and mix topics (politics, economy, world, sports, courts).
- Never ask about deaths, victims or casualty counts in a playful way; skip tragedies if other cards are available.
- Vary where the correct answer sits among the options.

Answer with "card" = the card's number, "options", and "answer" = the index (0-${QUIZ_OPTIONS - 1}) of the correct option.

Cards:
${lines.join("\n\n")}`;
}

export function retryQuizPrompt(prompt: string, previous: unknown, errors: string[]) {
  return `${prompt}

Your previous answer was rejected:
- ${errors.join("\n- ")}
Previous answer: ${JSON.stringify(previous)}`;
}

export function parseQuiz(value: unknown): RawQuestion[] {
  const questions = (value as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(questions)) throw new Error(`quiz returned ${JSON.stringify(value).slice(0, 200)}`);
  return questions.map((q: Partial<RawQuestion> | null) => ({
    card: typeof q?.card === "number" ? q.card : -1,
    question: typeof q?.question === "string" ? q.question.trim() : "",
    options: Array.isArray(q?.options) ? q.options.map((option) => (typeof option === "string" ? option.trim() : "")) : [],
    answer: typeof q?.answer === "number" ? q.answer : -1,
  }));
}
