import type { RegistrySource } from "./knowledgeImportService.js";

interface DailyHistory {
  successfulCrawlerSources(start: string, end: string): Promise<Set<string>>;
}

// One Asia/Taipei calendar day, using the same UTC+8 convention as nowTaipeiISOString.
export async function pendingCrawlerSources(
  history: DailyHistory,
  registry: Map<string, RegistrySource>,
  now: Date = new Date()
): Promise<Map<string, RegistrySource>> {
  const eligible = [...registry].filter(([, entry]) => entry.active && entry.authority !== "KAREO_DRIVE");
  if (!eligible.length) throw new Error("Official crawler registry contains no active official sources");
  const offset = 8 * 3600_000;
  const day = 24 * 3600_000;
  const start = Math.floor((now.getTime() + offset) / day) * day - offset;
  const done = await history.successfulCrawlerSources(
    new Date(start).toISOString(), new Date(start + day).toISOString()
  );
  return new Map(eligible.filter(([id]) => !done.has(id)));
}
