export type TriageItem = { title: string; url: string };

export const triageSchema = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: { i: { type: "integer" }, keep: { type: "boolean" }, film: { type: "boolean" } },
        required: ["i", "keep", "film"],
      },
    },
  },
  required: ["items"],
};

// The section a web address names ("/cities/pune/...") says a lot about what and where a story is.
export function urlPath(url: string) {
  try {
    return new URL(url).pathname.slice(0, 120);
  } catch {
    return "";
  }
}

export function triagePrompt(items: TriageItem[]) {
  const lines = items.map((item, i) => `${i}. ${item.title.replace(/\s+/g, " ").trim()} [${urlPath(item.url)}]`);
  return `You pick the headlines for an Indian hard-news app. For each numbered headline (its web address path is in brackets), answer "keep": true or false, and "film": true or false.

Keep news that matters to many people:
- politics, government, elections, policy, laws
- hard news from one city or state: local crime, accidents, courts, local government, civic works, transport disruption, water or power cuts
- crime, police, courts, verdicts
- accidents, disasters, outbreaks, weather and air-quality alerts
- the economy, jobs, interest rates, the main market indices, and big company news: major deals, large layoffs, fraud, insolvency, regulator action
- everyday money: the day's gold, silver, petrol, diesel and LPG prices in India ("Gold rates today" is news), and changes to UPI, tax, bank or pension rules
- exams and education that affect very many students: dates, results, cancellations and paper leaks of national entrance, UPSC, railway and board exams; school closures; education policy
- major world events and India's ties with other countries
- sport: results, finals, squads, injuries to key players, records and medals, for India's teams and players and for major tournaments and leagues
- deaths of well-known people
- technology only when it is hard news: outages, data breaches, hacks, bans, regulation, layoffs, major AI news
- entertainment only when it is hard news (deaths, arrests, court cases, bans) or major film news: a big film opening in cinemas, major awards, actual box-office earnings and records of a big film

Drop:
- one company's share price move, broker targets, stock tips, "stocks to watch", small IPOs and listings, routine quarterly results
- gold or fuel prices for one city or one jeweller only
- sport opinions and quotes, match previews, predicted line-ups, fantasy tips, players' private lives, foreign domestic leagues with no Indian interest
- politicians' routine remarks, praise or insults, with no decision or event behind them
- local news from other countries with no effect beyond that place
- product launches, reviews, specifications, prices of gadgets, leaks, deals, sales
- job vacancy and recruitment notices from one employer, admissions, courses and events of one college, profiles of a student or professor ("Meet ...")
- how-to guides, tips, explainers of old news, listicles, quizzes
- lifestyle, food, travel, fashion, health tips, human-interest feel-good stories
- celebrity gossip, remarks and feuds, outfits, film songs, first looks, posters, teasers, trailers, release-date announcements, casting, shooting stories, fan celebrations and special early shows, talent shows, box-office predictions, interviews, TV and reality shows
- opinion, columns, previews, "what to expect", horoscopes

"film" is true only for major film news: a big film opening, major awards, box-office earnings. It is false for everything else, including the death, arrest or court case of a film star.

When unsure, keep it. Answer every number.

${lines.join("\n")}`;
}

export type TriageVerdict = { keep: boolean; film: boolean };

// Missing or malformed entries count as "keep", so triage can only drop what it clearly marked.
export function parseTriage(value: unknown, count: number): TriageVerdict[] {
  const items = (value as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error(`triage returned ${JSON.stringify(value).slice(0, 200)}`);
  const verdicts: TriageVerdict[] = Array.from({ length: count }, () => ({ keep: true, film: false }));
  for (const item of items as { i?: unknown; keep?: unknown; film?: unknown }[]) {
    if (typeof item?.i === "number" && Number.isInteger(item.i) && item.i >= 0 && item.i < count) {
      verdicts[item.i] = { keep: item.keep !== false, film: item.film === true };
    }
  }
  return verdicts;
}
