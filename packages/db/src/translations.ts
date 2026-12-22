import { sql } from "drizzle-orm";
import type { Lang } from "@fr/shared";

// Identifies the English text a translation was made from. Always computed in Postgres, so the worker that writes
// it and the API that compares it can never disagree. alias is the events table's name in the query (never user input).
export const cardTextHashOf = (alias: string) =>
  sql<string>`md5(coalesce(${sql.raw(alias)}.headline, '') || chr(10) || coalesce(${sql.raw(alias)}.neutral, ''))`;
export const cardTextHash = cardTextHashOf("events");

// " and ..." conditions for joining the translation a reader may see: checked, and made from the card's current text.
// English has no rows, so lang "en" joins nothing.
export const translationOf = (alias: string, lang: Lang) =>
  sql`t.event_id = ${sql.raw(alias)}.id and t.lang = ${lang} and t.status = 'ok' and t.source_hash = ${cardTextHashOf(alias)}`;
