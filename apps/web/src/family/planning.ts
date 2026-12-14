import published from "../../../../data/public-preview/published-knowledge.json" with { type: "json" };
import { subtotal, type Quote } from "./budget.ts";

export const homeCap = published.records.find(r => r.ruleData?.type === "BENEFIT_AMOUNTS")?.ruleData?.assistiveDevice3Years?.GROUP_2.homeModificationCap;
export const version = published.version;
const rule = (type: string) => published.records.find(r => r.ruleData?.type === type);
const amounts = rule("BENEFIT_AMOUNTS");
const rates = rule("COPAY_RATES");
const zones = rule("TRANSPORT_ZONE");
export const references = [amounts, rates, zones];
export const remote = Object.keys(zones?.ruleData?.zones?.新北市?.overrides ?? {});
export const areas = ["臺北市", "新北市（下列六區以外）", ...remote.map(name => "新北市" + name)];
export const kinds = ["照顧及專業服務／月", "交通接送／月", "喘息服務／年", "輔具及居家無障礙第一組／三年", "輔具及居家無障礙第二組／三年"];
export type Settings = { level: string; category: string; area: string; worker: string };
export const blank: Settings = { level: "", category: "", area: "", worker: "" };

function lookup(table: unknown, key: string) {
  if (!table || typeof table !== "object") return undefined;
  return (table as Record<string, unknown>)[key];
}

export function limits(s: Settings, today: string, confirmed = "") {
  if (references.some(r => !r || r.effectiveFrom > today || (r.effectiveTo && String(r.effectiveTo) < today))) return [];
  const a = amounts?.ruleData;
  const b = rates?.ruleData?.rates;
  const z = zones?.ruleData?.zones;
  if (!a || !b || !z?.臺北市 || !z.新北市 || !/^[2-8]$/.test(s.level)) return [];
  const zone = [z.臺北市.default, z.新北市.default, ...Object.values(z.新北市.overrides)][Number(s.area)];
  const group = a.assistiveDevice3Years?.GROUP_2;
  const full = lookup(a.careAndProfessionalMonthly, s.level);
  const special = s.worker === "yes" && /^\d{1,7}$/.test(confirmed) && typeof full === "number" &&
    Number(confirmed) <= full ? Number(confirmed) : undefined;
  const caps = [
    s.worker === "none" ? full : special,
    s.area && zone ? lookup(a.transportationMonthlyByZone, String(zone)) : undefined,
    lookup(a.respiteYearly, s.level), a.assistiveDevice3Years?.GROUP_1,
    group && today >= group.effectiveFrom ? group.amount : undefined,
  ];
  const ratios = [b.CARE_AND_PROFESSIONAL, lookup(b.TRANSPORTATION, "ZONE_" + zone), b.RESPITE,
    b.ASSISTIVE_DEVICE_AND_HOME_MODIFICATION, b.ASSISTIVE_DEVICE_AND_HOME_MODIFICATION];
  return caps.map((cap, i) => {
    const rate = lookup(ratios[i], s.category);
    return { name: kinds[i], cap: typeof cap === "number" ? cap : null,
      rate: typeof rate === "number" && typeof cap === "number" ? rate : null };
  });
}

// One approved service unit repeated within the same benefit period.
// Calculate copay per unit, with at most one partially covered unit.
export function estimate(cap: number | null, rate: number | null, quote: Quote, used: string) {
  const gross = subtotal(quote);
  if (gross === null || cap === null || rate === null || !/^\d{1,7}$/.test(used) || Number(used) > cap) return null;
  const available = cap - Number(used);
  const covered = Math.min(gross, available);
  const unit = Number(quote.unit);
  const full = unit ? Math.floor(covered / unit) : 0;
  const copay = full * Math.floor(unit * rate / 100) + Math.floor((covered - full * unit) * rate / 100);
  const over = gross - covered;
  return { gross, copay, over, pay: copay + over, subsidy: covered - copay, remaining: available - covered };
}

export function monthly(values: string[]) {
  if (!values.length || values.some(v => !/^\d{1,7}$/.test(v))) return null;
  return values.reduce((sum, v) => sum + Number(v), 0);
}

export function orderFromModel(answer: string, size: number) {
  const ids = answer.trim().split(",").map(v => /^\d+$/.test(v.trim()) ? Number(v) : -1);
  return ids.length === size && new Set(ids).size === size && ids.every(n => n >= 0 && n < size) ? ids : null;
}

export function partnerUrl(raw: string | undefined) {
  if (!raw) return "";
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && ["lin.ee", "line.me"].includes(u.hostname) && !u.search && !u.hash &&
      !u.username && !u.password && !u.port && u.pathname !== "/" ? u.href : "";
  } catch { return ""; }
}

