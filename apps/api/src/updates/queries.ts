import { appReleases, eq, type Db } from "@fr/db";
import type { AppReleases } from "@fr/shared";

// What /v1/config tells the app: the announced version for each store.
export async function activeReleases(db: Db): Promise<AppReleases> {
  const rows = await db.select().from(appReleases).where(eq(appReleases.active, true));
  return Object.fromEntries(
    rows.map((row) => [row.platform, { version: row.version, ...(row.minVersion ? { minVersion: row.minVersion } : {}), url: row.url, notes: row.notes }]),
  );
}
