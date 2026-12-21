import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { adminActions, ads, eq, sql } from "@fr/db";
import {
  AD_ADVERTISER_MAX_CHARS,
  AD_ALT_MAX_CHARS,
  AD_BODY_MAX_WORDS,
  AD_CTA_MAX_CHARS,
  AD_HEADLINE_MAX_WORDS,
  AD_IMAGE_CACHE_SECONDS,
  AD_IMAGE_MAX_BYTES,
  AD_STATS_DAYS,
  adsEnabled,
  TIMEZONE_UTC_OFFSET_MINUTES,
} from "@fr/shared";
import { adsWithStats, type AdTotals } from "../ads/queries.js";
import { imageInfo } from "../ads/image.js";
import type { R2Put } from "../tts/clients.js";
import { button, html, layout, time } from "./html.js";
import type { AdminDeps } from "./routes.js";

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const blankToNull = (value: string) => (value.trim() === "" ? null : value.trim());

// <input type="datetime-local"> values are India time; stored as timestamptz.
const IST = `+${String(Math.floor(TIMEZONE_UTC_OFFSET_MINUTES / 60)).padStart(2, "0")}:${String(TIMEZONE_UTC_OFFSET_MINUTES % 60).padStart(2, "0")}`;
const localTime = z
  .string()
  .default("")
  .transform(blankToNull)
  .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "use the date picker").nullable())
  .transform((value) => (value ? new Date(`${value}:00${IST}`) : null));

function toLocalInput(date: Date | null) {
  if (!date) return "";
  return new Date(date.getTime() + TIMEZONE_UTC_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16);
}

// The base64 the page's script puts in the form from the chosen file ("" when none was chosen).
const MAX_BASE64 = Math.ceil((AD_IMAGE_MAX_BYTES * 4) / 3) + 4;

export const adForm = z
  .object({
    advertiser: z.string().trim().min(1, "advertiser is required").max(AD_ADVERTISER_MAX_CHARS),
    headline: z
      .string()
      .trim()
      .min(1, "headline is required")
      .refine((t) => words(t) <= AD_HEADLINE_MAX_WORDS, `headline: at most ${AD_HEADLINE_MAX_WORDS} words`),
    body: z
      .string()
      .default("")
      .transform(blankToNull)
      .refine((t) => !t || words(t) <= AD_BODY_MAX_WORDS, `body: at most ${AD_BODY_MAX_WORDS} words`),
    ctaLabel: z.string().trim().min(1, "button label is required").max(AD_CTA_MAX_CHARS),
    ctaUrl: z
      .string()
      .trim()
      .refine((t) => /^https:\/\/[^\s/]+\.[^\s]+$/.test(t), "button link must start with https://"),
    phone: z
      .string()
      .default("")
      .transform(blankToNull)
      .refine((t) => !t || /^\+?[0-9 ]{6,20}$/.test(t), "phone: digits, spaces and a leading + only"),
    altText: z.string().trim().min(1, "image description is required").max(AD_ALT_MAX_CHARS),
    startsAt: localTime,
    endsAt: localTime,
    weight: z.coerce.number().int().min(1).max(10).default(1),
    active: z
      .string()
      .optional()
      .transform((v) => v === "on"),
    imageBase64: z.string().max(MAX_BASE64, "image is too large").default(""),
  })
  .refine((f) => !f.startsAt || !f.endsAt || f.startsAt < f.endsAt, { message: "the end must be after the start" });

const idParams = z.object({ id: z.uuid() });
const msgQuery = z.object({ msg: z.string().optional() });

type AdRow = typeof ads.$inferSelect;

function send(reply: FastifyReply, page: string) {
  return reply.type("text/html; charset=utf-8").send(page);
}

function back(reply: FastifyReply, path: string, message: string) {
  return reply.redirect(`${path}?msg=${encodeURIComponent(message)}`, 303);
}

function rate({ views, taps }: AdTotals) {
  return views ? `${((taps / views) * 100).toFixed(1)}%` : "—";
}

function windowLabel(ad: AdRow) {
  if (!ad.startsAt && !ad.endsAt) return "always";
  return `${ad.startsAt ? time(ad.startsAt) : "now"} → ${ad.endsAt ? time(ad.endsAt) : "no end"}`;
}

const previewStyle = html`<style>
  .ad-grid { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 28px; align-items: start; }
  .ad-grid label { display: block; margin: 10px 0 2px; font-weight: 600; }
  .ad-grid input[type=text], .ad-grid input[type=url], .ad-grid input[type=tel], .ad-grid textarea { width: 100%; box-sizing: border-box; padding: 6px; }
  .hint { color: #777; font-weight: 400; font-size: 12px; }
  .phone { background: #e6e6e6; border-radius: 28px; padding: 8px; position: sticky; top: 16px; }
  .ad-card { background: #fff; border-radius: 20px; overflow: hidden; font-family: system-ui, sans-serif; }
  .ad-card img { display: block; width: 100%; height: auto; background: #f2f0eb; min-height: 120px; }
  .ad-body { padding: 16px 20px 20px; }
  .ad-kicker { color: #77716a; font-size: 12px; }
  .ad-headline { font-family: Georgia, serif; font-size: 22px; line-height: 1.18; margin: 8px 0 6px; color: #1b1814; }
  .ad-text { color: #4a453f; font-size: 15px; line-height: 1.4; margin: 0 0 16px; }
  .ad-actions { display: flex; gap: 8px; }
  .ad-cta { background: #1b1814; color: #fff; border-radius: 999px; padding: 10px 18px; font-weight: 600; font-size: 14px; }
  .ad-call { border: 1px solid #ddd; border-radius: 999px; padding: 10px 16px; font-size: 14px; color: #1b1814; }
</style>`;

function adFormPage(ad: AdRow | null, storageReady: boolean) {
  const action = ad ? `/admin/ads/${ad.id}` : "/admin/ads";
  const value = (v: string | null | undefined) => v ?? "";
  return html`${previewStyle}
    ${storageReady ? "" : html`<p class="msg">R2 is not configured (R2_* in .env), so images cannot be uploaded.</p>`}
    <div class="ad-grid">
      <form method="post" action="${action}" id="ad-form">
        <label>Image <span class="hint">JPEG, PNG or WebP, at most ${Math.round(AD_IMAGE_MAX_BYTES / 1000)} kB. Square or 4:5 portrait (1080×1350) looks best.${ad ? " Leave empty to keep the current one." : ""}</span></label>
        <input type="file" id="image-file" accept="image/jpeg,image/png,image/webp">
        <input type="hidden" name="imageBase64" id="image-data">
        <label>Image description <span class="hint">read out by screen readers</span></label>
        <input type="text" name="altText" maxlength="${AD_ALT_MAX_CHARS}" value="${value(ad?.altText)}" required>
        <label>Advertiser <span class="hint">shown as "Sponsored · …"</span></label>
        <input type="text" name="advertiser" data-preview="advertiser" maxlength="${AD_ADVERTISER_MAX_CHARS}" value="${ad?.advertiser ?? "Taxila Business School"}" required>
        <label>Headline <span class="hint">at most ${AD_HEADLINE_MAX_WORDS} words</span></label>
        <input type="text" name="headline" data-preview="headline" value="${value(ad?.headline)}" required>
        <label>Line of text <span class="hint">optional, at most ${AD_BODY_MAX_WORDS} words</span></label>
        <textarea name="body" data-preview="body" rows="2">${value(ad?.body)}</textarea>
        <label>Button label <span class="hint">e.g. Apply now</span></label>
        <input type="text" name="ctaLabel" data-preview="ctaLabel" maxlength="${AD_CTA_MAX_CHARS}" value="${ad?.ctaLabel ?? "Apply now"}" required>
        <label>Button link <span class="hint">https://…</span></label>
        <input type="url" name="ctaUrl" value="${value(ad?.ctaUrl)}" required>
        <label>Phone <span class="hint">optional; adds a Call button</span></label>
        <input type="tel" name="phone" data-preview="phone" value="${value(ad?.phone)}">
        <label>Show from / until <span class="hint">India time; empty = no limit</span></label>
        <input type="datetime-local" name="startsAt" value="${toLocalInput(ad?.startsAt ?? null)}">
        <input type="datetime-local" name="endsAt" value="${toLocalInput(ad?.endsAt ?? null)}">
        <label>Weight <span class="hint">1–10; with several ads, a weight-2 ad shows twice as often</span></label>
        <input type="number" name="weight" min="1" max="10" value="${String(ad?.weight ?? 1)}">
        <label><input type="checkbox" name="active" ${ad?.active ? "checked" : ""}> Active</label>
        <p><button>${ad ? "Save" : "Create ad"}</button></p>
      </form>
      <div class="phone">
        <div class="ad-card">
          <img id="pv-image" alt="" ${ad?.imageUrl ? html`src="${ad.imageUrl}"` : ""}>
          <div class="ad-body">
            <div class="ad-kicker">Sponsored · <span id="pv-advertiser"></span></div>
            <div class="ad-headline" id="pv-headline"></div>
            <p class="ad-text" id="pv-body"></p>
            <div class="ad-actions"><span class="ad-cta" id="pv-ctaLabel"></span><span class="ad-call" id="pv-phone">Call</span></div>
          </div>
        </div>
      </div>
    </div>
    <script>
      (function () {
        var form = document.getElementById("ad-form");
        function sync() {
          form.querySelectorAll("[data-preview]").forEach(function (field) {
            var key = field.getAttribute("data-preview");
            var target = document.getElementById("pv-" + key);
            if (key === "phone") { target.style.display = field.value.trim() ? "" : "none"; return; }
            target.textContent = field.value;
            if (key === "body") target.style.display = field.value.trim() ? "" : "none";
          });
        }
        form.addEventListener("input", sync);
        sync();
        document.getElementById("image-file").addEventListener("change", function (event) {
          var file = event.target.files[0];
          if (!file) return;
          if (file.size > ${String(AD_IMAGE_MAX_BYTES)}) { alert("That image is over the size limit."); event.target.value = ""; return; }
          var reader = new FileReader();
          reader.onload = function () {
            document.getElementById("pv-image").src = reader.result;
            document.getElementById("image-data").value = String(reader.result).split(",")[1] || "";
          };
          reader.readAsDataURL(file);
        });
      })();
    </script>`;
}

// The house-ad pages: list with counts, create and edit with a live preview of the card, and on/off.
export async function adRoutes(app: FastifyInstance, { db, storage }: Pick<AdminDeps, "db"> & { storage: R2Put | null }) {
  async function upload(id: string, base64: string) {
    const bytes = Buffer.from(base64, "base64");
    if (bytes.length > AD_IMAGE_MAX_BYTES) return { error: "image is too large" } as const;
    const info = imageInfo(bytes);
    if (!info) return { error: "the image must be a JPEG, PNG or WebP" } as const;
    if (!storage) return { error: "R2 is not configured, so the image cannot be stored" } as const;
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
    const url = await storage(`ads/${id}/${hash}.${info.type === "jpeg" ? "jpg" : info.type}`, bytes, info.contentType, AD_IMAGE_CACHE_SECONDS);
    return { imageUrl: url, imageWidth: info.width, imageHeight: info.height } as const;
  }

  app.get("/ads", async (request, reply) => {
    const { msg } = msgQuery.parse(request.query);
    const rows = await adsWithStats(db, AD_STATS_DAYS);
    const body = html`
      <p>${adsEnabled() ? "Ads are on (ADS_ENABLED=true)." : html`<strong>Ads are off</strong>: set ADS_ENABLED=true in .env and restart the API to show them.`}
        <a href="/admin/ads/new">New ad</a></p>
      <table>
        <tr><th></th><th>Ad</th><th>Active</th><th>Shown</th>
          ${AD_STATS_DAYS.map((d) => html`<th>Views / taps / rate, ${d} d</th>`)}<th></th></tr>
        ${rows.map(
          ({ ad, totals }) => html`<tr>
            <td>${ad.imageUrl ? html`<img src="${ad.imageUrl}" alt="" width="64">` : html`<span class="muted">no image</span>`}</td>
            <td><a href="/admin/ads/${ad.id}">${ad.headline}</a><br><span class="muted">${ad.advertiser} · weight ${ad.weight}</span></td>
            <td>${ad.active ? "yes" : "no"}</td>
            <td>${windowLabel(ad)}</td>
            ${totals.map((t) => html`<td>${t.views} / ${t.taps} / ${rate(t)}</td>`)}
            <td>${button(`/admin/ads/${ad.id}/toggle`, ad.active ? "Pause" : "Activate")}</td>
          </tr>`,
        )}
      </table>`;
    return send(reply, layout("Ads", body, msg));
  });

  app.get("/ads/new", async (request, reply) => {
    const { msg } = msgQuery.parse(request.query);
    return send(reply, layout("New ad", adFormPage(null, storage !== null), msg));
  });

  app.get("/ads/:id", async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { msg } = msgQuery.parse(request.query);
    const [ad] = await db.select().from(ads).where(eq(ads.id, id));
    if (!ad) return reply.code(404).send("not found");
    return send(reply, layout(ad.headline, adFormPage(ad, storage !== null), msg));
  });

  // The form carries the image as base64, so these posts get a larger body limit than the default 1 MB.
  const bodyLimit = MAX_BASE64 + 64_000;

  app.post("/ads", { bodyLimit }, async (request, reply) => {
    const parsed = adForm.safeParse(request.body);
    if (!parsed.success) return back(reply, "/admin/ads/new", parsed.error.issues.map((i) => i.message).join("; "));
    const { imageBase64, ...fields } = parsed.data;
    if (!imageBase64) return back(reply, "/admin/ads/new", "Choose an image for the ad.");
    const id = crypto.randomUUID();
    const image = await upload(id, imageBase64);
    if ("error" in image) return back(reply, "/admin/ads/new", `Not saved: ${image.error}.`);
    await db.transaction(async (tx) => {
      await tx.insert(ads).values({ id, ...fields, ...image });
      await tx.insert(adminActions).values({ action: "ad_create", targetId: id, note: fields.headline });
    });
    return back(reply, `/admin/ads/${id}`, fields.active ? "Created and active." : "Created (not active yet).");
  });

  app.post("/ads/:id", { bodyLimit }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const [existing] = await db.select({ id: ads.id }).from(ads).where(eq(ads.id, id));
    if (!existing) return reply.code(404).send("not found");
    const parsed = adForm.safeParse(request.body);
    if (!parsed.success) return back(reply, `/admin/ads/${id}`, parsed.error.issues.map((i) => i.message).join("; "));
    const { imageBase64, ...fields } = parsed.data;
    const image = imageBase64 ? await upload(id, imageBase64) : {};
    if ("error" in image) return back(reply, `/admin/ads/${id}`, `Not saved: ${image.error}.`);
    await db.transaction(async (tx) => {
      await tx.update(ads).set({ ...fields, ...image, updatedAt: sql`now()` }).where(eq(ads.id, id));
      await tx.insert(adminActions).values({ action: "ad_update", targetId: id, note: fields.headline });
    });
    return back(reply, `/admin/ads/${id}`, "Saved.");
  });

  app.post("/ads/:id/toggle", async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const row = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(ads)
        .set({ active: sql`not ${ads.active}`, updatedAt: sql`now()` })
        .where(eq(ads.id, id))
        .returning({ active: ads.active });
      if (updated) await tx.insert(adminActions).values({ action: "ad_toggle", targetId: id, note: updated.active ? "active" : "paused" });
      return updated;
    });
    if (!row) return reply.code(404).send("not found");
    return back(reply, "/admin/ads", row.active ? "Activated." : "Paused.");
  });
}
