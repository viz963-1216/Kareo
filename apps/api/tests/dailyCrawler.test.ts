import { describe, expect, it, vi } from "vitest";
import { pendingCrawlerSources } from "../src/services/dailyCrawler.js";
import { crawlAllActiveSources } from "../src/services/crawlerService.js";
import { InMemoryKnowledgeRepository } from "../src/repositories/inMemoryKnowledgeRepository.js";
import { SupabaseKnowledgeRepository } from "../src/repositories/supabaseKnowledgeRepository.js";
import { getSupabaseClient } from "../src/repositories/supabaseClient.js";

vi.mock("../src/repositories/supabaseClient.js", () => ({ getSupabaseClient: vi.fn() }));
const source = { active: true, authority: "MOHW", jurisdiction: "TAIWAN", url: "https://www.mohw.gov.tw/" };
const registry = new Map([
  ["SRC-1", source], ["SRC-2", source],
  ["SRC-3", { ...source, active: false }], ["SRC-4", { ...source, authority: "KAREO_DRIVE" }],
]);

describe("Daily crawler on serialized triggers", () => {
  it("uses Taipei midnight, filters successes and keeps failed or missing sources eligible", async () => {
    const history = { successfulCrawlerSources: vi.fn(async () => new Set(["SRC-1"])) };
    const pending = await pendingCrawlerSources(history, registry, new Date("2026-12-31T16:00:00Z"));
    expect([...pending.keys()]).toEqual(["SRC-2"]);
    expect(history.successfulCrawlerSources).toHaveBeenCalledWith("2026-12-31T16:00:00.000Z", "2027-01-01T16:00:00.000Z");
    history.successfulCrawlerSources.mockResolvedValueOnce(new Set());
    expect([...(await pendingCrawlerSources(history, registry, new Date("2026-12-31T15:59:59Z"))).keys()]).toEqual(["SRC-1", "SRC-2"]);
    expect(history.successfulCrawlerSources).toHaveBeenLastCalledWith("2026-12-30T16:00:00.000Z", "2026-12-31T16:00:00.000Z");
  });

  it("does not treat an empty official registry as a successful duplicate", async () => {
    const history = { successfulCrawlerSources: vi.fn() };
    await expect(pendingCrawlerSources(history, new Map())).rejects.toThrow(/no active official/);
    expect(history.successfulCrawlerSources).not.toHaveBeenCalled();
  });

  it("a duplicate successful trigger performs no fetch and creates no runs", async () => {
    const pending = await pendingCrawlerSources({ successfulCrawlerSources: async () => new Set(["SRC-1", "SRC-2"]) }, registry);
    const fetcher = vi.fn();
    const result = await crawlAllActiveSources(new InMemoryKnowledgeRepository(), pending, fetcher);
    expect(result).toEqual({ runs: [], overallStatus: "SUCCESS" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("requires complete successful-run history and fails closed on errors or truncation", async () => {
    const query = { from: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      gte: vi.fn().mockReturnThis(), lt: vi.fn() };
    vi.mocked(getSupabaseClient).mockReturnValue(query as unknown as ReturnType<typeof getSupabaseClient>);
    const repo = new SupabaseKnowledgeRepository();
    query.lt.mockResolvedValueOnce({ data: [{ source_id: "SRC-1" }], count: 1 });
    expect([...(await pendingCrawlerSources(repo, registry)).keys()]).toEqual(["SRC-2"]);
    expect(query.from).toHaveBeenCalledWith("crawler_runs");
    expect(query.eq).toHaveBeenCalledWith("status", "SUCCESS");
    expect(query.gte).toHaveBeenCalledWith("started_at", expect.any(String));
    expect(query.lt).toHaveBeenCalledWith("started_at", expect.any(String));
    for (const reply of [{ data: [], count: 1 }, { data: null, error: {} }, { data: [], count: null }]) {
      query.lt.mockResolvedValueOnce(reply);
      await expect(pendingCrawlerSources(repo, registry)).rejects.toThrow(/來源紀錄/);
    }
  });
});
