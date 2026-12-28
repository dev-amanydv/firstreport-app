import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { adminActions, appReleases, sql } from "@fr/db";
import {
  appReleaseSchema,
  appVersionSchema,
  compareVersions,
  PLAY_STORE_URL,
  UPDATE_NOTE_MAX_CHARS,
  UPDATE_NOTES_MAX,
  UPDATE_PLATFORMS,
  type UpdateNote,
  type UpdatePlatform,
} from "@fr/shared";
import { html, layout, time } from "./html.js";
import type { AdminDeps } from "./routes.js";

const FIX = /^fix(?:ed)?\s*:\s*/i;
const lines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

export const updateForm = z
  .object({
    platform: z.enum(UPDATE_PLATFORMS),
    version: z.string().trim().pipe(appVersionSchema),
    minVersion: z
      .string()
      .default("")
      .transform((value) => value.trim() || undefined)
      .pipe(appVersionSchema.optional()),
    url: z.string().trim().pipe(appReleaseSchema.shape.url),
    notes: z.string().default("").transform(lines),
    notesHi: z.string().default("").transform(lines),
    active: z
      .string()
      .optional()
      .transform((value) => value === "on"),
  })
  // A minimum above the version on offer would lock out readers who have already updated.
  .refine((f) => !f.minVersion || compareVersions(f.minVersion, f.version) <= 0, "the oldest version allowed cannot be newer than this version")
  .refine((f) => f.notes.length >= 1 && f.notes.length <= UPDATE_NOTES_MAX, `write 1 to ${UPDATE_NOTES_MAX} lines on what is new`)
  .refine((f) => !f.notesHi.length || f.notesHi.length === f.notes.length, "the Hindi needs one line for each English line, in the same order")
  .refine(
    (f) => [...f.notes, ...f.notesHi].every((line) => line.replace(FIX, "").length >= 1 && line.replace(FIX, "").length <= UPDATE_NOTE_MAX_CHARS),
    `each line: at most ${UPDATE_NOTE_MAX_CHARS} characters`,
  )
  .transform(({ notes, notesHi, ...rest }) => ({
    ...rest,
    notes: notes.map((line, i): UpdateNote => ({
      kind: FIX.test(line) ? "fix" : "new",
      text: line.replace(FIX, ""),
      ...(notesHi[i] ? { hi: notesHi[i].replace(FIX, "") } : {}),
    })),
  }));

type Row = typeof appReleases.$inferSelect;
const STORES: Record<UpdatePlatform, string> = { android: "Android", ios: "iPhone" };

function releaseForm(platform: UpdatePlatform, row: Row | undefined) {
  const prefix = (note: UpdateNote) => (note.kind === "fix" ? "Fix: " : "");
  const english = row?.notes.map((note) => prefix(note) + note.text).join("\n") ?? "";
  const hindi = row?.notes.every((note) => note.hi) ? row.notes.map((note) => note.hi).join("\n") : "";
  return html`<div class="card">
    <h2>${STORES[platform]}</h2>
    <p>${row
      ? html`${row.active ? html`<strong>Announced: ${row.version}</strong>` : html`${row.version}, not announced`}${row.minVersion ? `, required below ${row.minVersion}` : ""}. <span class="muted">Saved ${time(row.updatedAt)}</span>`
      : html`<span class="muted">Nothing announced yet.</span>`}</p>
    <form method="post" action="/admin/updates" class="release">
      <input type="hidden" name="platform" value="${platform}">
      <label>New version <span class="muted">the "version" in apps/mobile/app.json, like 1.1.0</span>
        <input type="text" name="version" value="${row?.version ?? ""}" required></label>
      <label>What's new <span class="muted">one per line, at most ${UPDATE_NOTES_MAX}. Start a line with "Fix:" to list it under Fixed.</span>
        <textarea name="notes" rows="5" required>${english}</textarea></label>
      <label>In Hindi <span class="muted">optional, the same lines in the same order. Empty = Hindi readers see the English.</span>
        <textarea name="notesHi" rows="5" lang="hi">${hindi}</textarea></label>
      <label>Store page
        <input type="text" name="url" value="${row?.url ?? (platform === "android" ? PLAY_STORE_URL : "")}" required></label>
      <label>Oldest version allowed <span class="muted">normally empty. Anyone below it cannot read until they update: only for a broken or unsafe version.</span>
        <input type="text" name="minVersion" value="${row?.minVersion ?? ""}"></label>
      <label class="check"><input type="checkbox" name="active"${row?.active ? html` checked` : ""}> Tell readers about it</label>
      <button>Save</button>
    </form>
  </div>`;
}

export async function updateRoutes(app: FastifyInstance, { db }: Pick<AdminDeps, "db">) {
  app.get("/updates", async (request, reply) => {
    const { msg } = z.object({ msg: z.string().optional() }).parse(request.query);
    const rows = await db.select().from(appReleases);
    const body = html`<style>
        .release label { display: block; margin: 12px 0; font-weight: 600; } .release .muted { font-weight: 400; }
        .release input[type=text], .release textarea { display: block; width: 100%; box-sizing: border-box; padding: 6px; margin-top: 4px; font: inherit; font-weight: 400; }
      </style>
      <p>Announce a version only once the store offers it to everyone. Readers on an older one then see it in Account, and a "What's new" sheet at most twice.</p>
      ${UPDATE_PLATFORMS.map((platform) => releaseForm(platform, rows.find((row) => row.platform === platform)))}`;
    return reply.type("text/html; charset=utf-8").send(layout("App updates", body, msg));
  });

  app.post("/updates", async (request, reply) => {
    const back = (message: string) => reply.redirect(`/admin/updates?msg=${encodeURIComponent(message)}`, 303);
    const parsed = updateForm.safeParse(request.body);
    if (!parsed.success) return back(`Not saved: ${parsed.error.issues.map((issue) => issue.message).join("; ")}.`);
    const { platform, minVersion = null, ...rest } = parsed.data;
    const fields = { ...rest, minVersion, updatedAt: sql`now()` };
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(appReleases)
        .values({ platform, ...fields })
        .onConflictDoUpdate({ target: appReleases.platform, set: fields })
        .returning({ id: appReleases.id });
      const note = `${platform} ${rest.version}${rest.active ? "" : " (not announced)"}${minVersion ? `, required below ${minVersion}` : ""}`;
      await tx.insert(adminActions).values({ action: "release_update", targetId: row!.id, note });
    });
    return back(rest.active ? `Announced ${rest.version}. Apps see it within a few minutes, or when next opened.` : "Saved, not announced.");
  });
}
