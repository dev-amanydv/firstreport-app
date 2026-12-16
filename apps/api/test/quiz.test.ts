import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { quizzes, sql, todayDate, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { PUBLIC_CACHE_SECONDS, quizSchema } from "@fr/shared";
import { buildServer } from "../src/server.js";

let database: Database;
let db: Database["db"];
let app: ReturnType<typeof buildServer>;

const daysAgo = (days: number) => todayDate(new Date(Date.now() - days * 86_400_000));
const question = { eventId: "00000000-0000-4000-8000-000000000001", question: "Where?", options: ["A", "B", "C", "D"], answerIndex: 2 };
const addQuiz = (quizDate: string) => db.insert(quizzes).values({ quizDate, questions: [question], genVersion: 1 });
const get = () => app.inject({ method: "GET", url: "/v1/quiz/today" });

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
  app = buildServer({ db, queue: { send: async () => null }, admin: null });
});

beforeEach(async () => {
  await db.execute(sql`truncate quizzes`);
});

afterAll(async () => {
  await app.close();
  await database.close();
});

describe("GET /v1/quiz/today", () => {
  it("serves the topic and source explanation from a v2 edition", async () => {
    const item = { ...question, topic: "Bus transfers", explanation: "The first ticket now covers a second bus within an hour." };
    await db.insert(quizzes).values({ quizDate: daysAgo(0), questions: [item], genVersion: 2 });
    expect(quizSchema.parse((await get()).json()).questions).toEqual([item]);
  });

  it("is 404 without a recent quiz", async () => {
    await addQuiz(daysAgo(2));
    expect((await get()).statusCode).toBe(404);
  });

  it("serves yesterday's quiz until today's exists, then today's, cacheable", async () => {
    await addQuiz(daysAgo(1));
    expect(quizSchema.parse((await get()).json()).date).toBe(daysAgo(1));

    await addQuiz(daysAgo(0));
    const response = await get();
    expect(response.headers["cache-control"]).toBe(`public, s-maxage=${PUBLIC_CACHE_SECONDS}`);
    expect(quizSchema.parse(response.json())).toEqual({ date: daysAgo(0), questions: [question] });
  });
});
