import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseAnswers, withAnswer, type QuizAnswers } from "./lib/quiz";

// Answers to the daily quiz, on this phone only, so a played quiz shows its result instead of starting over.
const KEY = "fr.quizAnswers";
let answers: QuizAnswers = {};
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function loadQuizAnswers() {
  loading ??= AsyncStorage.getItem(KEY)
    .catch(() => null)
    .then((raw) => {
      answers = { ...parseAnswers(raw), ...answers };
      listeners.forEach((listener) => listener());
    });
  return loading;
}

// Ignored unless it is the next unanswered question, so a double tap cannot answer twice.
export function answerQuestion(date: string, index: number, answer: number) {
  const next = withAnswer(answers, date, index, answer);
  if (next === answers) return;
  answers = next;
  listeners.forEach((listener) => listener());
  void AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const NONE: number[] = [];
export function useQuizAnswers(date: string | undefined) {
  return useSyncExternalStore(subscribe, () => (date ? (answers[date] ?? NONE) : NONE));
}
