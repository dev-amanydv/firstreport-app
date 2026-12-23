import { and, desc, eq, events, gte, pushSends, sql, type Db } from "@fr/db";
import {
  BREAKING_DAILY_MAX,
  BREAKING_MAJOR_GAP_MINUTES,
  BREAKING_MAJOR_OUTLETS,
  BREAKING_MAX_AGE_MINUTES,
  BREAKING_MIN_GAP_MINUTES,
  BREAKING_MIN_OUTLETS,
  BREAKING_STORY_COOLDOWN_HOURS,
} from "@fr/shared";
import type { PushClient } from "./client.js";
import { breakingMessage, inQuietHours, localDayStart } from "./messages.js";
import { recipientsFor, sendOnce, type SendCounts } from "./send.js";

export type BreakingPick = {
  id: string;
  headline: string;
  neutral: string;
  category: string | null;
  imageUrl: string | null;
  storyId: string | null;
  outlets: number;
};

// Breaking news with no Gemini call: published cards whose first report is under BREAKING_MAX_AGE_MINUTES old and
// that BREAKING_MIN_OUTLETS or more outlets already cover. Not blocked by the admin, not local-only news, not "other", not pushed yet,
// and not in a Story pushed in the last BREAKING_STORY_COOLDOWN_HOURS. Most outlets first, then newest.
export async function breakingCandidates(db: Db, now: Date, minOutlets = BREAKING_MIN_OUTLETS): Promise<BreakingPick[]> {
  const since = new Date(now.getTime() - BREAKING_MAX_AGE_MINUTES * 60_000);
  const cooldown = new Date(now.getTime() - BREAKING_STORY_COOLDOWN_HOURS * 3600_000);
  const rows = await db.execute<{
    id: string;
    headline: string;
    neutral: string;
    category: string | null;
    image_url: string | null;
    story_id: string | null;
    outlets: number;
  }>(sql`
    select e.id, e.headline, e.neutral, e.category, e.image_url, e.story_id,
           (select count(distinct a.source_id)::int from articles a where a.event_id = e.id) as outlets
    from events e
    where e.status = 'published' and not e.push_blocked and not e.local_only
      and e.headline is not null and e.neutral is not null
      and e.category is not null and e.category <> 'other'
      and e.first_seen_at >= ${since.toISOString()} and e.first_seen_at <= ${now.toISOString()}
      and not exists (select 1 from push_sends s where s.kind = 'breaking' and s.event_id = e.id)
      and (e.story_id is null or not exists (
        select 1 from push_sends s where s.kind = 'breaking' and s.story_id = e.story_id and s.created_at >= ${cooldown.toISOString()}))
      and (select count(distinct a.source_id) from articles a where a.event_id = e.id) >= ${minOutlets}
    order by outlets desc, e.first_seen_at desc
  `);
  return rows.map((r) => ({
    id: r.id,
    headline: r.headline,
    neutral: r.neutral,
    category: r.category,
    imageUrl: r.image_url,
    storyId: r.story_id,
    outlets: Number(r.outlets),
  }));
}

export type BreakingGate = "ok" | "quiet_hours" | "daily_max" | "too_soon";

// The limits on breaking news: quiet hours, BREAKING_DAILY_MAX a day (IST) and BREAKING_MIN_GAP_MINUTES between
// pushes, or BREAKING_MAJOR_GAP_MINUTES when BREAKING_MAJOR_OUTLETS outlets cover the card (`outlets`). Manual sends
// from the admin are held only by quiet hours.
export async function breakingGate(db: Db, now: Date, outlets: number): Promise<BreakingGate> {
  if (inQuietHours(now)) return "quiet_hours";
  const today = await db
    .select({ createdAt: pushSends.createdAt })
    .from(pushSends)
    .where(and(eq(pushSends.kind, "breaking"), gte(pushSends.createdAt, localDayStart(now))))
    .orderBy(desc(pushSends.createdAt));
  if (today.length >= BREAKING_DAILY_MAX) return "daily_max";
  const gap = outlets >= BREAKING_MAJOR_OUTLETS ? BREAKING_MAJOR_GAP_MINUTES : BREAKING_MIN_GAP_MINUTES;
  const last = today[0]?.createdAt;
  if (last && now.getTime() - last.getTime() < gap * 60_000) return "too_soon";
  return "ok";
}

type NotifyResult = { gate: BreakingGate; candidates: number; sent?: { eventId: string; outlets: number } & SendCounts };

// Tick step 13: push at most one breaking card per tick.
export async function notifyBreaking(db: Db, client: PushClient, now = new Date()): Promise<NotifyResult> {
  const candidates = await breakingCandidates(db, now);
  const top = candidates[0];
  if (!top) return { gate: "ok", candidates: 0 };
  // Most outlets first, so if the top card has to wait, every other one does too.
  const gate = await breakingGate(db, now, top.outlets);
  if (gate !== "ok") return { gate, candidates: candidates.length };

  for (const pick of candidates) {
    const counts = await sendOnce(
      db,
      client,
      { kind: "breaking", eventId: pick.id, storyId: pick.storyId },
      await recipientsFor(db, "breaking"),
      breakingMessage(pick),
    );
    if (counts) return { gate, candidates: candidates.length, sent: { eventId: pick.id, outlets: pick.outlets, ...counts } };
  }
  return { gate, candidates: candidates.length };
}

export type ManualPushResult = "sent" | "not_published" | "already_sent" | "quiet_hours" | "blocked";

// Admin "Send as breaking": skips the outlet threshold, the daily cap and the gap (the editor decided), but never
// sends during quiet hours, never a blocked card and never the same card twice.
export async function sendBreakingNow(db: Db, client: PushClient, eventId: string, now = new Date()): Promise<ManualPushResult> {
  const [card] = await db
    .select({
      id: events.id,
      status: events.status,
      headline: events.headline,
      neutral: events.neutral,
      category: events.category,
      imageUrl: events.imageUrl,
      storyId: events.storyId,
      pushBlocked: events.pushBlocked,
    })
    .from(events)
    .where(eq(events.id, eventId));
  if (!card || card.status !== "published" || !card.headline || !card.neutral) return "not_published";
  if (card.pushBlocked) return "blocked";
  if (inQuietHours(now)) return "quiet_hours";
  const counts = await sendOnce(
    db,
    client,
    { kind: "breaking", eventId: card.id, storyId: card.storyId, manual: true },
    await recipientsFor(db, "breaking"),
    breakingMessage({ ...card, headline: card.headline, neutral: card.neutral }),
  );
  return counts ? "sent" : "already_sent";
}
