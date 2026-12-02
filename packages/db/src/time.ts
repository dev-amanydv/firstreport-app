import { sql } from "drizzle-orm";
import { TIMEZONE } from "@fr/shared";

export function startOfToday() {
  return sql`date_trunc('day', now() at time zone ${TIMEZONE}) at time zone ${TIMEZONE}`;
}

// Today's date in TIMEZONE as "YYYY-MM-DD" (the en-CA locale writes dates that way).
export function todayDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(now);
}
