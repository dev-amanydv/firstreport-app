import { sql } from "drizzle-orm";
import { events } from "./schema.js";

// Identifies the English text a translation was made from. Always computed in Postgres, so the worker that writes
// it and the API that compares it can never disagree.
export const cardTextHash = sql<string>`md5(coalesce(${events.headline}, '') || chr(10) || coalesce(${events.neutral}, ''))`;
