import published from "../../../../data/public-preview/published-knowledge.json" with { type: "json" };

export const services = ["協助沐浴", "備餐", "家務協助", "陪同就醫", "交通接送", "喘息照顧", "基本身體清潔", "日常照顧", "協助進食", "陪同外出", "代購代領"];
// The last field is a planning label, not a government billing unit.
export const glossary = [
  ["BA01", "基本身體清潔", "擦澡 床上洗頭 身體清潔 清潔身體", "在床邊協助擦洗、梳洗或更衣。請先說明能否進浴室。", 6],
  ["BA02", "基本日常照顧", "日常照顧 翻身 移位 上下床 換尿布 如廁", "協助上下床、盥洗或如廁。請說明每天需要協助的時段。", 7],
  ["BA04", "協助進食或管灌餵食", "餵食 餵飯 吃飯 進食 管灌", "協助用餐，與到家裡準備餐食分開詢問。", 8],
  ["BA05", "餐食照顧", "備餐 煮飯 做飯 準備餐食", "到家裡準備餐食並收拾餐具。若只需代買餐點，另查 BA16。", 1],
  ["BA07", "協助沐浴及洗頭", "洗澡 洗頭 沐浴 淋浴 盥洗", "協助進浴間、更衣、洗澡及整理浴間。若需床上擦澡，可查 BA01。", 0],
  ["BA13", "陪同外出", "陪同外出 陪出門 外出陪同 散步 洗腎 透析 復健", "陪同出門並留意安全，車資另計。定期治療需要陪同時，請先確認適用組合。", 9],
  ["BA14", "陪同就醫", "陪診 陪病 回診 看醫生 陪同就醫 陪看病 掛號", "陪同掛號、看診及轉達醫囑，不含交通費。定期式復健或透析治療不適用此項。", 3],
  ["BA15", "家務協助", "打掃 洗衣 家務 清掃 拖地", "協助生活空間清理或洗衣，每半小時計一單位。非全屋大掃除，同住者請確認服務範圍。", 2],
  ["BA16", "代購或代領或代送", "代購 代買 買菜 代領 領藥 買飯 代送", "協助代買餐點、用品或領取物品。請先確認距離與代墊費用。", 10],
  ["DA01", "交通接送", "交通 接送 車子 載去醫院 送醫院 叫車 長照車 洗腎 透析 復健 送去醫院 送她去醫院", "往返住家與醫療院所的交通需求。先問去回程如何計價、是否能載輪椅及陪同者。", 4],
  ["GA09", "居家喘息服務", "喘息 替手 休息 看護請假 照顧壓力 無人照顧 沒有人照顧 沒人照顧 沒人顧", "照顧者需要休息時，可洽詢到宅替手。每兩小時計一單位，請確認可安排時段。", 5],
] as const;
export const source = "https://gazette.nat.gov.tw/EG_FileManager/eguploadpub/eg031113/ch08/type1/gov70/num29/images/Eg01.pdf";
const concepts = [
  ["洗腎","透析","血液透析"], ["交通","長照車","接送","叫車"], ["喘息","替手","休息","看護請假"],
  ["輔具","輪椅","助行器","沐浴椅","移位機"], ["無障礙","扶手","斜坡板","樓梯"],
  ["申請","辦理","怎麼辦","1966"], ["給付","補助","額度","自付","費用","多少錢","部分負擔"],
  ["長照需要等級","失能等級","CMS"], ["居家照顧","居服","居家服務"],
];
const clean = (s: string) => s.normalize("NFKC").toUpperCase().replace(/台/g,"臺").trim();
export function search(input: string, day: string) {
  const q = clean(input);
  const codes: string[] = q.match(/[A-Z]{2}\d+[A-Z]?/g) ?? [];
  const matches = glossary.map(entry => {
    const [code,title,words] = entry;
    const hits = words.split(" ").filter(w => q.includes(w));
    const score = codes.some(c => c === code) ? 100 : q.includes(title) ? 50 : hits.length;
    return {entry, score, hits};
  }).filter(r => r.score).sort((a,b) => b.score - a.score);
  const groups = concepts.filter(group => group.some(w => q.includes(w)));
  const terms = q.split(/[\s，,。+、？?]+/).filter(w => w.length >= 2);
  const taipei = q.includes("臺北");
  const newTaipei = q.includes("新北");
  const records = published.records.filter(r => taipei === newTaipei || r.jurisdiction === "TAIWAN" ||
    r.jurisdiction === (taipei ? "TAIPEI" : "NEW_TAIPEI")).filter(r => r.effectiveFrom <= day && (!r.effectiveTo || String(r.effectiveTo) >= day))
    .map(record => {
      const doc = clean(record.title + " " + record.summary);
      const termHits = terms.filter(w => doc.includes(w) && !/^(臺北|新北)市?$/.test(w)).length;
      const conceptHits = groups.filter(group => group.some(w => doc.includes(w))).length;
      const cityOnly = /^(臺北|新北)市?$/.test(q);
      const localMatch = taipei !== newTaipei && record.jurisdiction !== "TAIWAN" && termHits + conceptHits > 0;
      const score = termHits + conceptHits + (localMatch ? 1 : 0) + (cityOnly && doc.includes(q) ? 1 : 0);
      return { record, score };
    }).filter(r => r.score > 0).sort((a,b) => b.score-a.score);
  return {matches, records};
}

export const days = Array.from("一二三四五六日", d => "週" + d);
export const periods = ["上午","中午","下午","晚間","夜間"];
export const choices = [...services, "家人照顧", "缺人照顧"];
export type Week = Record<number, string[]>;
export function toggleSlot(week: Week, slot: number, name: string): Week {
  const prev = week[slot] ?? [];
  const next = prev.includes(name) ? prev.filter(x => x !== name) :
    name === "缺人照顧" ? [name] : [...prev.filter(x => x !== "缺人照顧"), name];
  const result = {...week};
  if (next.length) result[slot] = next;
  else delete result[slot];
  return result;
}
export function schedule(week: Week, month: string) {
  if (!/^(19|20)\d\d-(0[1-9]|1[012])$/.test(month)) return null;
  const [year,m] = month.split("-").map(Number);
  const repeats = Array<number>(7).fill(0);
  for (let d = 1; d <= new Date(year,m,0).getDate(); d++) repeats[(new Date(year,m-1,d).getDay()+6)%7]++;
  const counts: Record<string,number> = {};
  const gaps: string[] = [];
  const lines: string[] = [];
  for (const [index,names] of Object.entries(week)) {
    const slot = Number(index);
    const label = days[slot%7] + periods[Math.floor(slot/7)];
    if (names.includes("缺人照顧")) gaps.push(label);
    lines.push(label + " " + names.join("、"));
    for (const name of names) if (services.includes(name)) counts[name] = (counts[name] ?? 0) + repeats[slot%7];
  }
  return { counts, gaps, lines };
}

export const steps = [
  ["整理需求", "列出最困難的日常活動、缺人時段與想問的服務。可先做 Kareo 初評。"],
  ["提出申請", "撥 1966、聯絡照管中心或使用地方申請管道。住院中也可詢問出院準備小組。"],
  ["確認聯繫與訪視時間", "確認聯絡窗口、地址和家人可配合的時段，詢問應備文件。"],
  ["完成需求評估", "說明平日與假日的實際困難，記下後續通知方式。"],
  ["討論照顧計畫", "核對核定結果、服務內容、頻率、自付費用及變更方式。"],
  ["聯繫服務單位", "詢問服務範圍、候補時間、首次到訪日期與取消辦法。"],
  ["確認服務開始", "和家人確認第一次服務是否符合需要，記下異動時要找的窗口。"],
];
export const progressCode = (done: boolean[]) => "K1-" + done.map(Number).join("");
export function restore(code: string) {
  const value = clean(code);
  return /^K1-[01]{7}$/.test(value) ? Array.from(value.slice(3), c => c === "1") : null;
}
