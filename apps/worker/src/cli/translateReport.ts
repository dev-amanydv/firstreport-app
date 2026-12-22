import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, databaseUrl } from "@fr/db";
import { TRANSLATION_MAX_WORDS, TRANSLATION_MODEL, type TargetLang } from "@fr/shared";
import { geminiFromEnv } from "../gemini/client.js";
import { loadKnownNames, namesIn, translateText, type TranslationAttempt } from "../pipeline/translate.js";
import { TRANSLATE_PROMPT_VERSION } from "../prompts/translate.js";

// Translates recent cards into a side-by-side Markdown report for a native reader. Writes no translations to the
// database, and runs whether or not TRANSLATE_LANGUAGES is set.
function arg(name: string) {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : undefined;
}

const lang: TargetLang = "hi";
const total = Number(arg("--n") ?? 30);
// --from <report.md> re-runs the Events of an earlier report, so two prompt versions compare like for like.
const fromReport = arg("--from");
const date = new Date().toISOString().slice(0, 10);
const reportPath = fileURLToPath(new URL(`../../../../data/translate-${lang}-${date}-v${TRANSLATE_PROMPT_VERSION}.md`, import.meta.url));

const { db, client, close } = createDb(databaseUrl());
const fromEnv = geminiFromEnv(db);
if (!fromEnv) {
  console.error("GEMINI_API_KEY is not set");
  process.exit(1);
}
const gemini = fromEnv;

type Row = { id: string; headline: string; neutral: string; entities: string[]; label: string | null };
const ids = fromReport ? [...readFileSync(fromReport, "utf8").matchAll(/^Event: (\S+)$/gm)].map((match) => match[1]!) : null;
const picked = await client<Row[]>`
  select e.id, e.headline, e.neutral, e.entities, e.story_label as label from events e
  where e.status = 'published' and e.headline is not null and e.neutral is not null
    ${ids ? client`and e.id in ${client(ids)}` : client``}
  order by e.first_seen_at desc, e.id limit ${ids ? ids.length : total}
`;
const startedAt = new Date();

function section(index: number, row: Row, { translation, errors, retried, firstErrors }: TranslationAttempt) {
  return [
    `## ${index}. ${translation?.headline ?? "(no translation)"}`,
    "",
    translation?.text ?? "",
    "",
    `> **${row.headline}**`,
    `> ${row.neutral}`,
    "",
    `Event: ${row.id}`,
    "",
    `- **Story name:** ${translation?.storyLabel ?? "-"} (${row.label ?? "-"})`,
    `- **New names:** ${Object.entries(translation?.newNames ?? {}).map(([english, name]) => `${english} = ${name}`).join(", ") || "-"}`,
    `- **Checks:** ${errors.length ? `❌ ${errors.join("; ")}` : "✅ passed"}${retried ? ` (after retry; first: ${firstErrors.join("; ")})` : ""}`,
    "- **Publishable as is:** [ ] yes  [ ] no",
    "",
  ].join("\n");
}

const CONCURRENCY = 10;
const sections: string[] = [];
let done = 0;
let stopped = false;
let passed = 0;
let retries = 0;
// Names settled earlier in this run, as the names list would hold them.
const settled: Record<string, string> = {};

async function writeReport() {
  const [usage] = await client<{ calls: number; cost: string }[]>`
    select count(*)::int as calls, coalesce(sum(cost_usd), 0) as cost
    from llm_calls where created_at >= ${startedAt.toISOString()}::timestamptz and purpose in ('translate', 'translate_check')
  `;
  const header = `# Hindi translation report ${date}

Model \`${TRANSLATION_MODEL}\`, prompt v${TRANSLATE_PROMPT_VERSION}. ${done} cards, ${passed} passed the checks, ${retries} needed a retry.
${usage!.calls} Gemini calls, $${Number(usage!.cost).toFixed(4)} at paid prices.
Gate: publishable as is for at least 90% of cards (27 of 30). Readers would see the English card where the checks failed.
`;
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, [header, ...sections.filter(Boolean)].join("\n"));
}

async function reportCard(row: Row, index: number) {
  const names = namesIn(row.entities, `${row.headline}\n${row.neutral}`);
  const known = await loadKnownNames(db, lang, names);
  for (const name of names) if (!known[name] && settled[name.toLowerCase()]) known[name] = settled[name.toLowerCase()]!;
  try {
    const attempt = await translateText(gemini, lang, {
      headline: row.headline,
      text: row.neutral,
      storyLabel: row.label,
      names,
      knownNames: known,
      maxWords: TRANSLATION_MAX_WORDS,
    });
    if (attempt.retried) retries++;
    if (!attempt.errors.length) {
      passed++;
      for (const [english, name] of Object.entries(attempt.translation?.newNames ?? {})) settled[english.toLowerCase()] = name;
    }
    done++;
    sections[index] = section(index + 1, row, attempt);
    console.log(`${done}/${picked.length} ${attempt.errors.length ? "failed" : "ok"} ${attempt.translation?.headline ?? ""}`);
  } catch (error) {
    console.warn(`stopped after ${done} cards:`, error instanceof Error ? error.message.slice(0, 200) : error);
    stopped = true;
  }
}

// A few at a time. Cards in flight together cannot share a new name's spelling, as they would in the worker.
const queue = [...picked.entries()];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let next = queue.shift(); next && !stopped; next = queue.shift()) {
      await reportCard(next[1], next[0]);
      await writeReport();
    }
  }),
);

await writeReport();
await close();
console.log(`\nwrote ${reportPath}`);
