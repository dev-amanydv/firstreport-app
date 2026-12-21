import { adStats, ads, and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql, todayDate, type Db } from "@fr/db";
import type { AdPayload, AdStatsRequest } from "@fr/shared";

// Ads the app may show now: active, with an image, inside their date window.
export async function activeAds(db: Db, now = new Date()): Promise<AdPayload[]> {
  const rows = await db
    .select()
    .from(ads)
    .where(
      and(
        eq(ads.active, true),
        isNotNull(ads.imageUrl),
        or(isNull(ads.startsAt), lte(ads.startsAt, now)),
        or(isNull(ads.endsAt), gte(ads.endsAt, now)),
      ),
    )
    .orderBy(asc(ads.createdAt));
  return rows.flatMap((row) =>
    row.imageUrl && row.imageWidth && row.imageHeight
      ? [
          {
            id: row.id,
            advertiser: row.advertiser,
            headline: row.headline,
            body: row.body,
            ctaLabel: row.ctaLabel,
            ctaUrl: row.ctaUrl,
            phone: row.phone,
            imageUrl: row.imageUrl,
            imageWidth: row.imageWidth,
            imageHeight: row.imageHeight,
            altText: row.altText,
            weight: Math.max(1, row.weight),
          },
        ]
      : [],
  );
}

// Adds the phone's counts to today's (IST) totals. Ids that are not an ad are skipped.
export async function recordAdStats(db: Db, { items }: AdStatsRequest, now = new Date()) {
  const totals = new Map<string, { views: number; taps: number }>();
  for (const item of items) {
    const total = totals.get(item.adId) ?? { views: 0, taps: 0 };
    total.views += item.views;
    total.taps += item.taps;
    totals.set(item.adId, total);
  }
  const known = await db.select({ id: ads.id }).from(ads).where(inArray(ads.id, [...totals.keys()]));
  const rows = known.flatMap(({ id }) => {
    const total = totals.get(id)!;
    return total.views || total.taps ? [{ adId: id, day: todayDate(now), ...total }] : [];
  });
  if (!rows.length) return;
  await db
    .insert(adStats)
    .values(rows)
    .onConflictDoUpdate({
      target: [adStats.adId, adStats.day],
      set: { views: sql`${adStats.views} + excluded.views`, taps: sql`${adStats.taps} + excluded.taps` },
    });
}

export type AdTotals = { views: number; taps: number };

// Every ad, newest first, with its totals over each of `days` (IST days, today included).
export async function adsWithStats(db: Db, days: number[], now = new Date()) {
  const rows = await db.select().from(ads).orderBy(desc(ads.createdAt));
  const stats = await db.select().from(adStats);
  const today = new Date(`${todayDate(now)}T00:00:00Z`).getTime();
  return rows.map((ad) => {
    const totals = days.map((n) => {
      const since = new Date(today - (n - 1) * 86_400_000).toISOString().slice(0, 10);
      return stats
        .filter((s) => s.adId === ad.id && s.day >= since)
        .reduce<AdTotals>((sum, s) => ({ views: sum.views + s.views, taps: sum.taps + s.taps }), { views: 0, taps: 0 });
    });
    return { ad, totals };
  });
}
