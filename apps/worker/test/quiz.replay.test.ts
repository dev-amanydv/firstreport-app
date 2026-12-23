import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { articles, eq, events, quizzes, sources, sql, todayDate, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { QUIZ_PROMPT_VERSION, QUIZ_QUESTIONS } from "@fr/shared";
import type { Gemini } from "../src/gemini/client.js";
import { quizPool, writeDailyQuiz } from "../src/quiz.js";
import { normalize } from "../src/vector.js";

const centroid = normalize(Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0)));
const gemini = { embed: vi.fn(), askJson: vi.fn() } satisfies Gemini;

let database: Database;
let db: Database["db"];
let counter = 0;

async function addCard(outlets: number, hoursAgo = 1, status: "published" | "collecting" = "published") {
  const at = new Date(Date.now() - hoursAgo * 3_600_000);
  const [event] = await db
    .insert(events)
    .values({
      centroid,
      status,
      headline: `Headline ${++counter}`,
      neutral: `The council in Pune approved proposal ${counter} to expand free bus transfers.`,
      firstSeenAt: at,
      lastArticleAt: at,
    })
    .returning();
  for (let i = 0; i < outlets; i++) {
    const [source] = await db
      .insert(sources)
      .values({ name: `S${++counter}`, domain: `${counter}.test`, rssUrls: [] })
      .returning();
    await db.insert(articles).values({
      sourceId: source!.id,
      url: `https://n.test/${counter}`,
      canonicalUrl: `https://n.test/${counter}`,
      title: "t",
      lede: "l",
      contentHash: `h${counter}`,
      publishedAt: at,
      eventId: event!.id,
      status: "assigned",
    });
  }
  return event!;
}

// A valid answer for whatever pool the prompt lists: each question asks card i, whose answer is "Pune".
function answerFor(count = QUIZ_QUESTIONS, offset = 0) {
  return {
    questions: Array.from({ length: count }, (_, card) => ({
      card,
      question: `Which council approved the transport change ${String.fromCharCode(65 + offset + card)}?`,
      subject: ["courts", "policy", "economy"][(card + offset) % 3]!,
      topic: "Bus fares",
      sentences: [0],
      impact: 2,
      durability: 2,
      insight: 2,
      options: ["Delhi", "Pune", "Agra", "Goa"],
      answer: 1,
    })),
  };
}

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
});

beforeEach(async () => {
  await db.execute(sql`truncate quizzes, articles, events, stories, sources cascade`);
  gemini.askJson.mockReset();
});

afterAll(async () => {
  await database.close();
});

describe("writeDailyQuiz", () => {
  it("skips when there are too few cards", async () => {
    await addCard(1);
    expect(await writeDailyQuiz(db, gemini)).toBe("too_few_cards");
    expect(gemini.askJson).not.toHaveBeenCalled();
  });

  it("writes once per day from the most-covered recent published cards", async () => {
    const top = await addCard(3);
    for (let i = 0; i < QUIZ_QUESTIONS; i++) await addCard(1);
    await addCard(5, 30); // too old
    await addCard(5, 1, "collecting"); // not published
    const local = await addCard(5); // matters to one state only
    await db.update(events).set({ localOnly: true }).where(eq(events.id, local.id));
    gemini.askJson.mockResolvedValue(answerFor());

    const pool = await quizPool(db);
    expect(pool).toHaveLength(QUIZ_QUESTIONS + 1);
    expect(pool[0]!.id).toBe(top.id);

    expect(await writeDailyQuiz(db, gemini)).toBe("written");
    expect(await writeDailyQuiz(db, gemini)).toBe("exists");
    expect(gemini.askJson).toHaveBeenCalledTimes(1);

    const [row] = await db.select().from(quizzes);
    expect(row!.quizDate).toBe(todayDate());
    expect(row!.genVersion).toBe(QUIZ_PROMPT_VERSION);
    expect(row!.questions).toHaveLength(QUIZ_QUESTIONS);
    expect(row!.questions[0]).toMatchObject({ eventId: top.id, answerIndex: 1 });
  });

  it("retries once with the errors, then gives up", async () => {
    for (let i = 0; i < QUIZ_QUESTIONS; i++) await addCard(1);
    gemini.askJson.mockResolvedValueOnce(answerFor(2)).mockResolvedValueOnce(answerFor(3, 2));
    expect(await writeDailyQuiz(db, gemini)).toBe("written");
    expect(gemini.askJson.mock.calls[1]![0]).toBe("validate_retry");
    expect(gemini.askJson.mock.calls[1]![1]).toMatch(/rejected/);

    await db.execute(sql`truncate quizzes`);
    gemini.askJson.mockReset().mockResolvedValue(answerFor(2));
    expect(await writeDailyQuiz(db, gemini)).toBe("failed");
    expect(await db.select().from(quizzes)).toEqual([]);
  });
});
