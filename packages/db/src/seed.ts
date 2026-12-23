import { inArray, sql } from "drizzle-orm";
import { createDb } from "./client.js";
import { databaseUrl } from "./env.js";
import { sources } from "./schema.js";

type SeedSource = { name: string; domain: string; rssUrls: string[]; extraRssUrls?: string[]; localRssUrls?: string[]; active: boolean };

// localRssUrls: city and state feeds, for local news (checked 2026-12-23: each had stories from the past day). Hindustan
// Times and Indian Express carry every city in one feed; Times of India fills in states the others barely cover.
// Sport, film and education feeds (added 2026-12-23) fill the gaps readers follow most; the triage drops their gossip and chatter.
const activeSources: SeedSource[] = [
  {
    name: "Indian Express",
    domain: "indianexpress.com",
    rssUrls: ["https://indianexpress.com/section/india/feed/"],
    extraRssUrls: ["https://indianexpress.com/feed/"],
    localRssUrls: ["https://indianexpress.com/section/cities/feed/"],
  },
  {
    name: "The Hindu",
    domain: "thehindu.com",
    rssUrls: [
      "https://www.thehindu.com/sport/feeder/default.rss",
      "https://www.thehindu.com/entertainment/movies/feeder/default.rss",
    ],
    extraRssUrls: [
      "https://www.thehindu.com/news/national/feeder/default.rss",
      "https://www.thehindu.com/business/feeder/default.rss",
      "https://www.thehindu.com/news/international/feeder/default.rss",
      "https://www.thehindu.com/sci-tech/technology/feeder/default.rss",
      "https://www.thehindu.com/entertainment/feeder/default.rss",
    ],
    localRssUrls: [
      "https://www.thehindu.com/news/national/karnataka/feeder/default.rss",
      "https://www.thehindu.com/news/national/kerala/feeder/default.rss",
      "https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss",
      "https://www.thehindu.com/news/national/telangana/feeder/default.rss",
      "https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss",
    ],
  },
  {
    name: "NDTV",
    domain: "ndtv.com",
    rssUrls: ["https://feeds.feedburner.com/ndtvnews-top-stories", "https://feeds.feedburner.com/ndtvsports-latest"],
  },
  { name: "NDTV Profit", domain: "ndtvprofit.com", rssUrls: ["https://feeds.feedburner.com/ndtvprofit-latest"] },
  {
    name: "Hindustan Times",
    domain: "hindustantimes.com",
    rssUrls: [
      "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml",
      "https://www.hindustantimes.com/feeds/rss/business/rssfeed.xml",
      "https://www.hindustantimes.com/feeds/rss/cricket/rssfeed.xml",
      "https://www.hindustantimes.com/feeds/rss/entertainment/bollywood/rssfeed.xml",
      "https://www.hindustantimes.com/feeds/rss/education/rssfeed.xml",
    ],
    localRssUrls: ["https://www.hindustantimes.com/feeds/rss/cities/rssfeed.xml"],
  },
  {
    name: "Times of India",
    domain: "timesofindia.indiatimes.com",
    rssUrls: [
      "https://timesofindia.indiatimes.com/rssfeedstopstories.cms",
      "https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms",
    ],
    localRssUrls: [
      "https://timesofindia.indiatimes.com/rssfeeds/-2128817995.cms", // Patna
      "https://timesofindia.indiatimes.com/rssfeeds/3012544.cms", // Jaipur
      "https://timesofindia.indiatimes.com/rssfeeds/4118245.cms", // Ranchi
      "https://timesofindia.indiatimes.com/rssfeeds/4118235.cms", // Bhubaneswar
      "https://timesofindia.indiatimes.com/rssfeeds/4118215.cms", // Guwahati
      "https://timesofindia.indiatimes.com/rssfeeds/-2128830821.cms", // Kolkata
      "https://timesofindia.indiatimes.com/rssfeeds/-2128821153.cms", // Ahmedabad
      "https://timesofindia.indiatimes.com/rssfeeds/3012535.cms", // Goa
    ],
  },
  {
    name: "Mint",
    domain: "livemint.com",
    rssUrls: ["https://www.livemint.com/rss/news"],
  },
  {
    name: "Economic Times",
    domain: "economictimes.indiatimes.com",
    rssUrls: ["https://economictimes.indiatimes.com/rssfeedstopstories.cms"],
  },
  {
    name: "India Today",
    domain: "indiatoday.in",
    rssUrls: ["https://www.indiatoday.in/rss/1206578", "https://www.indiatoday.in/rss/1206514"],
  },
  {
    name: "Hindu BusinessLine",
    domain: "thehindubusinessline.com",
    rssUrls: [],
    extraRssUrls: ["https://www.thehindubusinessline.com/feeder/default.rss"],
  },
  { name: "The Quint", domain: "thequint.com", rssUrls: ["https://www.thequint.com/stories.rss"] },
].map((s) => ({ ...s, active: true }));

const todoSources: SeedSource[] = [
  { name: "Business Standard", domain: "business-standard.com" },
  { name: "News18", domain: "news18.com" },
  { name: "Firstpost", domain: "firstpost.com" },
  { name: "Moneycontrol", domain: "moneycontrol.com" },
  { name: "The Telegraph", domain: "telegraphindia.com" },
  { name: "The Tribune", domain: "tribuneindia.com" },
  { name: "ThePrint", domain: "theprint.in" },
  { name: "Scroll", domain: "scroll.in" },
  { name: "The Wire", domain: "thewire.in" },
  { name: "Deccan Herald", domain: "deccanherald.com" },
  { name: "New Indian Express", domain: "newindianexpress.com" },
  { name: "WION", domain: "wionews.com" },
  { name: "Financial Express", domain: "financialexpress.com" },
].map((s) => ({ ...s, rssUrls: ["TODO"], active: false }));

// Outlets dropped for being mostly soft news (gadget launches and reviews). The seed switches them off.
const retiredSources = ["Gadgets 360"];

const allFeeds = process.argv.includes("--all-feeds");
// Local feeds are read unless --no-local-feeds is given.
const localFeeds = !process.argv.includes("--no-local-feeds");
const { db, close } = createDb(databaseUrl());

for (const { extraRssUrls = [], localRssUrls = [], ...source } of [...activeSources, ...todoSources]) {
  const rssUrls = [...source.rssUrls, ...(allFeeds ? extraRssUrls : []), ...(localFeeds ? localRssUrls : [])];
  await db
    .insert(sources)
    .values({ ...source, rssUrls })
    .onConflictDoUpdate({
      target: sources.name,
      set: { domain: sql`excluded.domain`, rssUrls: sql`excluded.rss_urls` },
    });
}
await db.update(sources).set({ active: false }).where(inArray(sources.name, retiredSources));

await close();
console.log(`seeded ${activeSources.length} active and ${todoSources.length} todo sources${allFeeds ? " with all feeds" : ""}`);
