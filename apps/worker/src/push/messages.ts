import type { ExpoPushMessage } from "expo-server-sdk";
import {
  CATEGORY_SHORT_LABELS,
  PUSH_BODY_MAX_CHARS,
  PUSH_CHANNEL_BREAKING,
  PUSH_CHANNEL_DAILY,
  PUSH_QUIET_END_HOUR,
  PUSH_QUIET_START_HOUR,
  PUSH_TTL_BREAKING_SECONDS,
  PUSH_TTL_QUIZ_SECONDS,
  QUIZ_QUESTIONS,
  TIMEZONE_UTC_OFFSET_MINUTES,
  type PushData,
} from "@fr/shared";

// Pure message building, so the copy and the delivery options are tested without Expo.

// The hour of the day in TIMEZONE (India has no daylight saving).
export function localHour(now: Date) {
  return new Date(now.getTime() + TIMEZONE_UTC_OFFSET_MINUTES * 60_000).getUTCHours();
}

// Midnight in TIMEZONE of the day `now` falls on, as an instant.
export function localDayStart(now: Date) {
  const offset = TIMEZONE_UTC_OFFSET_MINUTES * 60_000;
  const local = new Date(now.getTime() + offset);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - offset);
}

// Quiet hours wrap midnight: 22:00 until 07:00.
export function inQuietHours(now: Date) {
  const hour = localHour(now);
  return PUSH_QUIET_START_HOUR > PUSH_QUIET_END_HOUR
    ? hour >= PUSH_QUIET_START_HOUR || hour < PUSH_QUIET_END_HOUR
    : hour >= PUSH_QUIET_START_HOUR && hour < PUSH_QUIET_END_HOUR;
}

// The card's first sentence, cut at a word to fit a notification body.
export function firstSentence(text: string, max = PUSH_BODY_MAX_CHARS) {
  const clean = text.replace(/\s+/g, " ").trim();
  // A full stop that ends a sentence: not one inside a number ("5.25%") or an initial ("U.S.").
  const end = /[.!?](?=\s+[A-Z"‘“(]|$)/.exec(clean);
  const sentence = end ? clean.slice(0, end.index + 1) : clean;
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[,;:\s]+$/, "")}…`;
}

export type BreakingCard = {
  id: string;
  headline: string;
  neutral: string;
  category: string | null;
  imageUrl: string | null;
};

export function breakingMessage(card: BreakingCard): Omit<ExpoPushMessage, "to"> {
  const label = CATEGORY_SHORT_LABELS[card.category as keyof typeof CATEGORY_SHORT_LABELS];
  const image = card.imageUrl?.startsWith("https://") ? card.imageUrl : null;
  const data: PushData = { kind: "breaking", url: `/event/${card.id}`, ...(image ? { image } : {}) };
  return {
    title: card.headline,
    // iOS shows it under the title; Android ignores it.
    subtitle: label ? `Breaking · ${label}` : "Breaking",
    body: firstSentence(card.neutral),
    data,
    channelId: PUSH_CHANNEL_BREAKING,
    priority: "high",
    sound: "default",
    ttl: PUSH_TTL_BREAKING_SECONDS,
    // A newer push about the same card replaces the old one instead of stacking.
    collapseId: card.id,
    tag: card.id,
    ...(image ? { richContent: { image } } : {}),
  };
}

export function quizMessage(quizDate: string): Omit<ExpoPushMessage, "to"> {
  const data: PushData = { kind: "quiz", url: "/quiz" };
  return {
    title: "Today's quiz is ready",
    body: `${QUIZ_QUESTIONS} questions on the stories every outlet covered. Can you get ${QUIZ_QUESTIONS}/${QUIZ_QUESTIONS}?`,
    data,
    channelId: PUSH_CHANNEL_DAILY,
    priority: "normal",
    ttl: PUSH_TTL_QUIZ_SECONDS,
    collapseId: `quiz-${quizDate}`,
    tag: `quiz-${quizDate}`,
  };
}
