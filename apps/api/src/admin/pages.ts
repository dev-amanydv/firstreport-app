import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  and,
  articles,
  asc,
  cardLagByDay,
  cardTextHash,
  count,
  desc,
  eq,
  eventStatus,
  events,
  eventTranslations,
  gte,
  llmCalls,
  nameTranslations,
  pushDevices,
  pushSends,
  rssLagBySource,
  sources,
  sql,
  startOfToday,
  stories,
  storySummaries,
  googleTranslateCalls,
  ttsCalls,
} from "@fr/db";
import {
  ADMIN_PAGE_SIZE,
  categorySchema,
  COST_PAGE_DAYS,
  FRESHNESS_PAGE_DAYS,
  GOOGLE_TRANSLATE_DAILY_CHARS,
  GOOGLE_TRANSLATE_FREE_MONTHLY_CHARS,
  LANGUAGES,
  DAILY_BUDGET_HARD,
  DAILY_BUDGET_SOFT,
  appMode,
  BREAKING_MAJOR_OUTLETS,
  BREAKING_MIN_OUTLETS,
  modeLimits,
  perspectivesEnabled,
  pushEnabled,
  TIMEZONE,
  TTS_CAP_WINDOW_DAYS,
} from "@fr/shared";
import { button, html, layout, time, type Html } from "./html.js";
import type { AdminDeps } from "./routes.js";

const listQuery = z.object({
  status: z.enum(eventStatus.enumValues).optional().or(z.literal("").transform(() => undefined)),
  category: categorySchema.optional().or(z.literal("").transform(() => undefined)),
  page: z.coerce.number().int().min(1).default(1),
  msg: z.string().optional(),
});
const pageQuery = z.object({ page: z.coerce.number().int().min(1).default(1), msg: z.string().optional() });
const namesQuery = pageQuery.extend({ q: z.string().trim().max(100).optional() });
const msgQuery = z.object({ msg: z.string().optional() });
const idParams = z.object({ id: z.uuid() });

function send(reply: FastifyReply, page: string) {
  return reply.type("text/html; charset=utf-8").send(page);
}

function pager(base: string, page: number, hasMore: boolean, params: Record<string, string | undefined> = {}) {
  const link = (to: number) => {
    const search = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)), page: String(to) });
    return `${base}?${search}`;
  };
  return html`<p>
    ${page > 1 ? html`<a href="${link(page - 1)}">← newer</a>` : ""}
    ${hasMore ? html` <a href="${link(page + 1)}">older →</a>` : ""}
  </p>`;
}

function select(name: string, options: readonly string[], current: string | undefined) {
  return html`<select name="${name}">
    <option value="">all ${name}</option>
    ${options.map((option) => html`<option ${option === current ? "selected" : ""}>${option}</option>`)}
  </select>`;
}

function statusLabel(status: string) {
  return html`<span class="status-${status}">${status}</span>`;
}

export async function pageRoutes(app: FastifyInstance, { db }: AdminDeps) {
  app.get("/events", async (request, reply) => {
    const perspectives = perspectivesEnabled();
    const query = listQuery.parse(request.query);
    const rows = await db
      .select({
        id: events.id,
        status: events.status,
        category: events.category,
        headline: events.headline,
        contested: events.contested,
        articleCount: events.articleCount,
        firstSeenAt: events.firstSeenAt,
        storyId: events.storyId,
        storyLabel: stories.label,
      })
      .from(events)
      .leftJoin(stories, eq(stories.id, events.storyId))
      .where(
        and(
          query.status ? eq(events.status, query.status) : undefined,
          query.category ? eq(events.category, query.category) : undefined,
        ),
      )
      .orderBy(desc(events.firstSeenAt), desc(events.id))
      .limit(ADMIN_PAGE_SIZE + 1)
      .offset((query.page - 1) * ADMIN_PAGE_SIZE);

    const body = html`
      <form method="get">
        ${select("status", eventStatus.enumValues, query.status)}
        ${select("category", categorySchema.options, query.category)}
        <button>Filter</button>
      </form>
      <table>
        <tr><th>First seen</th><th>Status</th><th>Category</th><th>Headline</th><th>Articles</th><th>Story</th></tr>
        ${rows.slice(0, ADMIN_PAGE_SIZE).map(
          (row) => html`<tr>
            <td>${time(row.firstSeenAt)}</td>
            <td>${statusLabel(row.status)}</td>
            <td>${row.category ?? "—"}${perspectives && row.contested ? " · contested" : ""}</td>
            <td><a href="/admin/events/${row.id}">${row.headline ?? html`<span class="muted">(no card)</span>`}</a></td>
            <td>${row.articleCount}</td>
            <td>${row.storyId ? html`<a href="/admin/stories/${row.storyId}">${row.storyLabel ?? "story"}</a>` : "—"}</td>
          </tr>`,
        )}
      </table>
      ${pager("/admin/events", query.page, rows.length > ADMIN_PAGE_SIZE, { status: query.status, category: query.category })}`;
    return send(reply, layout("Events", body, query.msg));
  });

  app.get("/events/:id", async (request, reply) => {
    const perspectives = perspectivesEnabled();
    const { id } = idParams.parse(request.params);
    const { msg } = msgQuery.parse(request.query);
    const [event] = await db
      .select({ event: events, storyLabel: stories.label, storyEventCount: stories.eventCount })
      .from(events)
      .leftJoin(stories, eq(stories.id, events.storyId))
      .where(eq(events.id, id));
    if (!event) return reply.code(404).send("not found");
    const e = event.event;

    const members = await db
      .select({
        source: sources.name,
        title: articles.title,
        url: articles.url,
        lede: articles.lede,
        publishedAt: articles.publishedAt,
      })
      .from(articles)
      .innerJoin(sources, eq(sources.id, articles.sourceId))
      .where(eq(articles.eventId, id))
      .orderBy(asc(articles.publishedAt));

    const pushes = await db
      .select({ createdAt: pushSends.createdAt, manual: pushSends.manual, recipients: pushSends.recipients, ok: pushSends.okCount, errors: pushSends.errorCount })
      .from(pushSends)
      .where(eq(pushSends.eventId, id));

    const base = `/admin/events/${id}`;
    const translations = await db
      .select({
        lang: eventTranslations.lang,
        status: eventTranslations.status,
        headline: eventTranslations.headline,
        neutral: eventTranslations.neutral,
        errors: eventTranslations.errors,
        createdAt: eventTranslations.createdAt,
        current: sql<boolean>`${eventTranslations.sourceHash} = ${cardTextHash}`,
      })
      .from(eventTranslations)
      .innerJoin(events, eq(events.id, eventTranslations.eventId))
      .where(eq(eventTranslations.eventId, id));
    const translationCards = translations.map(
      (t) => html`<div class="card" lang="${t.lang}">
        <p class="muted">${t.lang} · ${t.status === "ok" ? (t.current ? "shown to readers" : "out of date, readers see English") : "failed the checks, readers see English"} · ${time(t.createdAt)}</p>
        <h3>${t.headline ?? "—"}</h3>
        <p>${t.neutral ?? "—"}</p>
        ${t.errors.length ? html`<p class="status-failed">${t.errors.join("; ")}</p>` : ""}
        ${button(`${base}/retranslate`, "Translate again")}
      </div>`,
    );
    const pushCard = html`
      <div class="card">
        <p><b>Push:</b>
          ${pushes.length
            ? pushes.map((p) => html`sent ${time(p.createdAt)}${p.manual ? " (by hand)" : ""} to ${p.recipients} phones · ${p.ok} ok · ${p.errors} errors`)
            : e.pushBlocked
              ? "never pushed (blocked)"
              : "not pushed"}
          ${pushEnabled() ? "" : html` <span class="muted">· pushes are off (PUSH_ENABLED)</span>`}</p>
        ${e.status === "published" && !pushes.length && !e.pushBlocked ? button(`${base}/push`, "Send as breaking") : ""}
        ${!pushes.length ? button(`${base}/block-push`, e.pushBlocked ? "Allow pushes" : "Never push") : ""}
      </div>`;
    const actions = html`
      <div class="card">
        ${e.status === "published" ? button(`${base}/hide`, "Hide") : ""}
        ${e.status === "hidden" && e.neutral ? button(`${base}/unhide`, "Unhide") : ""}
        ${["published", "failed", "hidden"].includes(e.status) ? button(`${base}/regen`, "Regenerate card") : ""}
        ${perspectives && ["published", "hidden"].includes(e.status)
          ? button(`${base}/flip-contested`, e.contested ? "Make facts-only" : "Make contested (regenerates)")
          : ""}
        ${e.status !== "merged"
          ? html`
            <form method="post" action="${base}/merge">
              <input type="text" name="targetId" placeholder="Event id to merge this one into" required>
              <button>Merge into</button>
            </form>
            <form method="post" action="${base}/move">
              <input type="text" name="storyId" placeholder="Story id to move this Event to" required>
              <button>Move to Story</button>
            </form>`
          : ""}
      </div>`;

    const body = html`
      <p>
        ${statusLabel(e.status)} · ${e.category ?? "no category"} · first seen ${time(e.firstSeenAt)} ·
        ${e.articleCount} articles · prompt v${e.genVersion ?? "—"} · rewrites ${e.regenCount}
        ${e.needsRecheck ? " · needs recheck" : ""}
      </p>
      <p>
        Story: ${e.storyId ? html`<a href="/admin/stories/${e.storyId}">${event.storyLabel ?? e.storyId}</a> (${event.storyEventCount} Events)` : "none"}
        ${e.mergedIntoId ? html` · merged into <a href="/admin/events/${e.mergedIntoId}">${e.mergedIntoId}</a>` : ""}
      </p>
      <p class="muted">id ${e.id}</p>
      ${actions}
      ${pushCard}
      <div class="card">
        <h3>${e.headline ?? "(no card yet)"}</h3>
        ${perspectives
          ? html`<p><b>Neutral:</b> ${e.neutral ?? "—"}</p>
              ${e.contested
                ? html`<p><b>Contested:</b> ${e.contestedReason ?? ""}</p>
                    <p><b>Left:</b> ${e.leftText ?? "—"}</p>
                    <p><b>Right:</b> ${e.rightText ?? "—"}</p>`
                : html`<p class="muted">Facts only</p>`}`
          : html`<p>${e.neutral ?? "—"}</p>`}
        <p class="muted">Places: ${e.places.join(", ") || "none"}${e.localOnly ? " · local only (hidden from other states' feeds, never pushed automatically)" : ""}</p>
        <p class="muted">Entities: ${e.entities.join(", ") || "—"} · label: ${e.storyLabel ?? "—"} · card written ${time(e.cardGeneratedAt)}</p>
      </div>
      ${translationCards}
      <h2>Member articles</h2>
      <table>
        <tr><th>Published</th><th>Source</th><th>Article</th></tr>
        ${members.map(
          (m) => html`<tr>
            <td>${time(m.publishedAt)}</td>
            <td>${m.source}</td>
            <td><a href="${m.url}" rel="noreferrer" target="_blank">${m.title}</a><br><span class="muted">${m.lede}</span></td>
          </tr>`,
        )}
      </table>`;
    return send(reply, layout(e.headline ?? "Event", body, msg));
  });

  // The names list: how each person, place and organisation is spelled in translations.
  app.get("/names", async (request, reply) => {
    const { q, page, msg } = namesQuery.parse(request.query);
    const rows = await db
      .select()
      .from(nameTranslations)
      .where(q ? sql`(${nameTranslations.nameKey} like ${`%${q.toLowerCase()}%`} or ${nameTranslations.name} like ${`%${q}%`})` : undefined)
      .orderBy(desc(nameTranslations.createdAt), asc(nameTranslations.nameKey))
      .limit(ADMIN_PAGE_SIZE + 1)
      .offset((page - 1) * ADMIN_PAGE_SIZE);
    const body = html`
      <p>One spelling per name, used by every new translation. Correcting one also translates the last day's cards that use it again.</p>
      <form method="get"><input type="text" name="q" value="${q ?? ""}" placeholder="Search in either language"><button>Search</button></form>
      <form method="post" action="/admin/names" class="card">
        <select name="lang">${LANGUAGES.filter((lang) => lang !== "en").map((lang) => html`<option>${lang}</option>`)}</select>
        <input type="text" name="english" placeholder="English name" required>
        <input type="text" name="name" placeholder="Spelling to use" required>
        <button>Add</button>
      </form>
      <table>
        <tr><th>Language</th><th>English</th><th>Spelling</th><th></th></tr>
        ${rows.slice(0, ADMIN_PAGE_SIZE).map(
          (row) => html`<tr>
            <td>${row.lang}</td>
            <td>${row.nameKey}</td>
            <td><form method="post" action="/admin/names">
              <input type="hidden" name="lang" value="${row.lang}"><input type="hidden" name="english" value="${row.nameKey}">
              <input type="text" name="name" value="${row.name}" required><button>Save</button>
            </form></td>
            <td class="muted">${row.edited ? "corrected" : ""}</td>
          </tr>`,
        )}
      </table>
      ${pager("/admin/names", page, rows.length > ADMIN_PAGE_SIZE, { q })}`;
    return send(reply, layout("Names", body, msg));
  });

  app.get("/stories", async (request, reply) => {
    const query = pageQuery.parse(request.query);
    const rows = await db
      .select()
      .from(stories)
      .orderBy(desc(stories.lastEventAt), desc(stories.id))
      .limit(ADMIN_PAGE_SIZE + 1)
      .offset((query.page - 1) * ADMIN_PAGE_SIZE);

    const body = html`
      <table>
        <tr><th>Last Event</th><th>Label</th><th>Events</th><th>Status</th><th>Id</th></tr>
        ${rows.slice(0, ADMIN_PAGE_SIZE).map(
          (row) => html`<tr>
            <td>${time(row.lastEventAt)}</td>
            <td><a href="/admin/stories/${row.id}">${row.label}</a></td>
            <td>${row.eventCount}</td>
            <td>${row.status}</td>
            <td class="muted">${row.id}</td>
          </tr>`,
        )}
      </table>
      ${pager("/admin/stories", query.page, rows.length > ADMIN_PAGE_SIZE)}`;
    return send(reply, layout("Stories", body, query.msg));
  });

  app.get("/stories/:id", async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { msg } = msgQuery.parse(request.query);
    const [story] = await db.select().from(stories).where(eq(stories.id, id));
    if (!story) return reply.code(404).send("not found");

    const storyEvents = await db
      .select({ id: events.id, status: events.status, headline: events.headline, firstSeenAt: events.firstSeenAt })
      .from(events)
      .where(eq(events.storyId, id))
      .orderBy(asc(events.firstSeenAt));
    const summaries = await db
      .select({ asOfEventId: storySummaries.asOfEventId, summary: storySummaries.summary, createdAt: storySummaries.createdAt })
      .from(storySummaries)
      .where(eq(storySummaries.storyId, id))
      .orderBy(desc(storySummaries.createdAt));

    const base = `/admin/stories/${id}`;
    const body = html`
      <p>${story.eventCount} published Events · ${story.status} · ${time(story.firstEventAt)} → ${time(story.lastEventAt)}</p>
      <p class="muted">id ${story.id}</p>
      <div class="card">
        <form method="post" action="${base}/rename">
          <input type="text" name="label" value="${story.label}" required>
          <button>Rename</button>
        </form>
        <form method="post" action="${base}/merge">
          <input type="text" name="fromId" placeholder="Story id to merge into this one" required>
          <button>Merge into this Story</button>
        </form>
      </div>
      <h2>Events</h2>
      <table>
        <tr><th>First seen</th><th>Status</th><th>Headline</th></tr>
        ${storyEvents.map(
          (e) => html`<tr>
            <td>${time(e.firstSeenAt)}</td>
            <td>${statusLabel(e.status)}</td>
            <td><a href="/admin/events/${e.id}">${e.headline ?? "(no card)"}</a></td>
          </tr>`,
        )}
      </table>
      <h2>Summaries (newest first)</h2>
      ${summaries.map(
        (s) => html`<div class="card"><p>${s.summary}</p>
          <p class="muted">as of <a href="/admin/events/${s.asOfEventId}">${s.asOfEventId}</a> · ${time(s.createdAt)}</p></div>`,
      )}`;
    return send(reply, layout(story.label, body, msg));
  });

  app.get("/sources", async (request, reply) => {
    const { msg } = msgQuery.parse(request.query);
    const rows = await db.select().from(sources).orderBy(desc(sources.active), asc(sources.name));
    const body = html`
      <table>
        <tr><th>Name</th><th>Active</th><th>Feeds</th><th>Last fetched</th><th>Last new item</th><th></th></tr>
        ${rows.map(
          (row) => html`<tr>
            <td>${row.name}<br><span class="muted">${row.domain}</span></td>
            <td>${row.active ? "yes" : "no"}</td>
            <td>${row.rssUrls.length}</td>
            <td>${time(row.lastFetchedAt)}</td>
            <td>${time(row.lastNewItemAt)}</td>
            <td>${button(`/admin/sources/${row.id}/toggle`, row.active ? "Deactivate" : "Activate")}</td>
          </tr>`,
        )}
      </table>`;
    return send(reply, layout("Sources", body, msg));
  });

  app.get("/cost", async (_request, reply) => {
    const days = await db.execute<{ day: string; purpose: string; calls: number; input: number; output: number; cost: number }>(sql`
      select to_char(created_at at time zone ${TIMEZONE}, 'YYYY-MM-DD') as day, purpose,
        count(*)::int as calls, sum(input_tokens)::int as input, sum(output_tokens)::int as output, sum(cost_usd)::float as cost
      from ${llmCalls}
      where created_at >= ${startOfToday()} - (${COST_PAGE_DAYS - 1}::int * interval '1 day')
      group by 1, 2
      order by 1 desc, 2
    `);
    const today = await db
      .select({ model: llmCalls.model, calls: count(), cost: sql<number>`coalesce(sum(${llmCalls.costUsd}), 0)::float` })
      .from(llmCalls)
      .where(gte(llmCalls.createdAt, startOfToday()))
      .groupBy(llmCalls.model);
    const spentToday = today.reduce((sum, row) => sum + row.cost, 0);
    const mode = appMode();
    const limits = modeLimits();
    const lagDays = await cardLagByDay(db, FRESHNESS_PAGE_DAYS);
    const feedLag = await rssLagBySource(db, FRESHNESS_PAGE_DAYS);
    const minutes = (value: number | null) => (value === null ? "-" : value.toFixed(0));
    const [tts] = await db.execute<{ chars: number; voiced: number; failed: number; cost: number }>(sql`
      select coalesce(sum(chars), 0)::int as chars, (count(*) filter (where ok))::int as voiced,
        (count(*) filter (where not ok))::int as failed, coalesce(sum(cost_usd), 0)::float as cost
      from ${ttsCalls}
      where created_at >= now() - ${TTS_CAP_WINDOW_DAYS}::int * interval '1 day'
    `);

    const [google] = await db.execute<{ chars: number; month: number; failed: number }>(sql`
      select coalesce(sum(chars) filter (where created_at >= ${startOfToday()}), 0)::int as chars, coalesce(sum(chars), 0)::int as month,
        (count(*) filter (where not ok))::int as failed
      from ${googleTranslateCalls}
      where created_at >= date_trunc('month', now())
    `);

    const pushDays = await db.execute<{ day: string; kind: string; sends: number; recipients: number; ok: number; errors: number }>(sql`
      select to_char(created_at at time zone ${TIMEZONE}, 'YYYY-MM-DD') as day, kind::text,
        count(*)::int as sends, sum(recipients)::int as recipients, sum(ok_count)::int as ok, sum(error_count)::int as errors
      from ${pushSends}
      where created_at >= ${startOfToday()} - (${FRESHNESS_PAGE_DAYS - 1}::int * interval '1 day')
      group by 1, 2
      order by 1 desc, 2
    `);
    const [devices] = await db
      .select({
        total: count(),
        breaking: sql<number>`(count(*) filter (where ${pushDevices.breaking}))::int`,
        quiz: sql<number>`(count(*) filter (where ${pushDevices.quiz}))::int`,
        ios: sql<number>`(count(*) filter (where ${pushDevices.platform} = 'ios'))::int`,
      })
      .from(pushDevices);
    // How many cards a day reached the breaking threshold (by their final outlet count), to tune it.
    const qualified = await db.execute<{ day: string; cards: number; major: number }>(sql`
      select to_char(c.first_seen_at at time zone ${TIMEZONE}, 'YYYY-MM-DD') as day, count(*)::int as cards,
             (count(*) filter (where c.outlets >= ${BREAKING_MAJOR_OUTLETS}))::int as major
      from (
        select e.first_seen_at, (select count(distinct a.source_id) from ${articles} a where a.event_id = e.id) as outlets
        from ${events} e
        where e.status = 'published' and e.first_seen_at >= ${startOfToday()} - (${FRESHNESS_PAGE_DAYS - 1}::int * interval '1 day')
      ) c
      where c.outlets >= ${BREAKING_MIN_OUTLETS}
      group by 1
      order by 1 desc
    `);

    const totals = new Map<string, number>();
    for (const row of days) totals.set(row.day, (totals.get(row.day) ?? 0) + row.cost);

    const rowsByDay: Html[] = [];
    for (const [day, total] of totals) {
      const parts = days.filter((row) => row.day === day);
      rowsByDay.push(html`<tr><th colspan="4">${day}</th><th>$${total.toFixed(4)}</th></tr>`);
      for (const row of parts) {
        rowsByDay.push(html`<tr>
          <td></td><td>${row.purpose}</td><td>${row.calls}</td><td>${row.input} in / ${row.output} out</td><td>$${row.cost.toFixed(4)}</td>
        </tr>`);
      }
    }

    const body = html`
      <div class="card">
        <p><b>Today (IST):</b> $${spentToday.toFixed(4)} · soft budget $${DAILY_BUDGET_SOFT.toFixed(2)} (skips rewrites) ·
          hard budget $${DAILY_BUDGET_HARD.toFixed(2)} (pauses cards)</p>
        <p><b>Mode:</b> ${mode}${limits.dailySpendStopUsd === null
          ? " · no caps"
          : ` · every Gemini call stops at $${limits.dailySpendStopUsd.toFixed(2)} today · ${limits.articlesPerDay} articles/day · ${limits.cardsPerTick} cards/tick · no rewrites`}
          <span class="muted">(APP_MODE in .env)</span></p>
        <p class="muted">Costs are estimated at paid prices.</p>
        <p><b>Requests today:</b>
          ${today.map((row) => {
            const cap = limits.dailyRequests[row.model];
            return html`${row.model}: ${row.calls}${cap ? ` / ${cap}` : ""}; `;
          })}
        </p>
        <p><b>Read aloud, last ${TTS_CAP_WINDOW_DAYS} days:</b> ${tts?.chars ?? 0} / ${limits.ttsChars} characters ·
          ${tts?.voiced ?? 0} voiced · ${tts?.failed ?? 0} failed · $${(tts?.cost ?? 0).toFixed(2)} at list price
          (Chirp 3 HD is free up to 1M characters a month; not counted in the budget above)</p>
        <p><b>Google Translate today:</b> ${google?.chars ?? 0} / ${GOOGLE_TRANSLATE_DAILY_CHARS} characters ·
          ${google?.month ?? 0} / ${GOOGLE_TRANSLATE_FREE_MONTHLY_CHARS} free this month · ${google?.failed ?? 0} failed</p>
      </div>
      <h2>Freshness, last ${FRESHNESS_PAGE_DAYS} days</h2>
      <p class="muted">Minutes from the first outlet's publish time to our card. Rewritten cards are left out.</p>
      <table>
        <tr><th>Day</th><th>Cards</th><th>p50</th><th>p90</th><th>Max</th></tr>
        ${lagDays.map((row) => html`<tr><td>${row.day}</td><td>${row.cards}</td><td>${minutes(row.p50)}</td><td>${minutes(row.p90)}</td><td>${minutes(row.max)}</td></tr>`)}
      </table>
      <p class="muted">Feed lag: minutes from each outlet's publish time to when we first fetched the article.</p>
      <table>
        <tr><th>Outlet</th><th>Articles</th><th>p50</th><th>p90</th></tr>
        ${feedLag.map((row) => html`<tr><td>${row.name}</td><td>${row.articles}</td><td>${minutes(row.p50)}</td><td>${minutes(row.p90)}</td></tr>`)}
      </table>
      <h2>Pushes, last ${FRESHNESS_PAGE_DAYS} days</h2>
      <p>${pushEnabled() ? "Pushes are on." : "Pushes are off (PUSH_ENABLED is not true)."}
        ${devices?.total ?? 0} phones registered (${devices?.ios ?? 0} iPhone) · ${devices?.breaking ?? 0} want breaking news ·
        ${devices?.quiz ?? 0} want the quiz</p>
      <p class="muted">Cards with ${BREAKING_MIN_OUTLETS}+ outlets by day, and of those the big stories with ${BREAKING_MAJOR_OUTLETS}+ (any time, so more than were pushable):
        ${qualified.length ? qualified.map((row) => html`${row.day}: ${row.cards} (${row.major} big); `) : "none"}</p>
      <table>
        <tr><th>Day</th><th>Kind</th><th>Pushes</th><th>Phones</th><th>Ok</th><th>Errors</th></tr>
        ${pushDays.map((row) => html`<tr><td>${row.day}</td><td>${row.kind}</td><td>${row.sends}</td><td>${row.recipients}</td><td>${row.ok}</td><td>${row.errors}</td></tr>`)}
      </table>
      <h2>Last ${COST_PAGE_DAYS} days</h2>
      <table>
        <tr><th>Day</th><th>Purpose</th><th>Calls</th><th>Tokens</th><th>Cost (USD)</th></tr>
        ${rowsByDay}
      </table>`;
    return send(reply, layout("Cost", body));
  });
}
