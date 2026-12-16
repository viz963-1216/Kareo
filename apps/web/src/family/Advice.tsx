import { useState } from "react";
import { orderFromModel } from "./planning";
import type { CareNeed } from "../types/api";
import { FORMAL_ASSESSMENT_REMINDER } from "../components/FormalAssessmentReminder";

const tasks: Record<CareNeed, [string,string]> = {
  HOME_CARE: ["Home care scheduling", "列出每天需要協助的事情，詢問居服單位可排班時段和首次服務日期。"],
  HOME_MEDICAL_NURSING: ["Home nursing consultation", "向原照護團隊確認居家醫護的轉介窗口、訪視項目與應備文件。"],
  ASSISTIVE_DEVICE: ["Equipment assessment", "先記錄使用空間和移動困難，向輔具中心確認試用、評估與申請順序。"],
  TRANSPORTATION: ["Transport booking", "準備去回程日期、樓梯及輪椅需求，向接送單位確認可預訂時間。"],
};
type Session = { prompt: (s: string) => Promise<string>; destroy: () => void };
type LocalModel = { availability: () => Promise<string>; create: () => Promise<Session> };

export function Advice({ needs, gaps, note }: { needs: readonly CareNeed[]; gaps: boolean; note: string }) {
  const items = [...new Set(needs)].map(n => tasks[n]);
  if (gaps) items.unshift(["Backup care for uncovered hours", "請家人先分配無人照顧時段，列出替代人選，再詢問喘息服務。"]);
  items.push(["Budget and eligibility", "向 1966 核對適用項目，再向服務單位索取含額外費用的明細。"]);
  const [goal, setGoal] = useState("schedule");
  const [status, setStatus] = useState("");
  const [order, setOrder] = useState<number[] | null>(null);
  const busy = status === "整理中…";
  async function organize() {
    let session: Session | undefined;
    setStatus("整理中…");
    try {
      const model = (window as Window & { LanguageModel?: LocalModel }).LanguageModel;
      if (!model || await model.availability() !== "available") throw new Error();
      session = await model.create();
      const answer = await session.prompt("Order these family administrative tasks by relevance to " + goal +
        ". Do not give medical advice. Return only all zero-based IDs once, comma-separated. " +
        items.map(([label], i) => i + ": " + label).join("; "));
      const ids = orderFromModel(answer, items.length);
      if (!ids) throw new Error();
      setOrder(ids);
      setStatus("已由裝置端 AI 依討論目標排序。");
    } catch {
      setOrder(null);
      setStatus("本機 AI 未就緒或無法完成排序，保留規則版建議。");
    } finally { session?.destroy(); }
  }
  const plan = (order ?? items.map((_, i) => i)).map((id, i) => (i+1) + ". " + items[id][1]).join("\n");
  const report = ["Kareo 家庭照顧建議書", FORMAL_ASSESSMENT_REMINDER, note, "討論順序（非醫療優先級）", plan, FORMAL_ASSESSMENT_REMINDER].join("\n\n");
  return <div>
    <h3>家庭照顧建議書</h3>
    {items.length > 1 && <>
      <label>家庭討論目標<select disabled={busy} value={goal} onChange={e => { setGoal(e.target.value); setOrder(null); setStatus(""); }}>
        <option value="schedule">先解決照顧排班</option><option value="cost">先確認家庭支出</option>
        <option value="accessibility">先處理移動和環境</option>
      </select></label>
      <p>只用裝置上已可用的 AI 排列討論項目，不傳送原始回答、報價或姓名。建議內容由固定規則產生。</p>
      <button className="button secondary" type="button" disabled={busy} onClick={organize}>用本機 AI 整理順序</button>
      <p role="status">{status}</p>
    </>}
    <p className="ft-note">{plan}</p>
    <button type="button" className="button secondary" onClick={() => {
      const link = document.createElement("a");
      const url = URL.createObjectURL(new Blob(["\ufeff", report], { type: "text/plain;charset=utf-8" }));
      link.href = url; link.download = "Kareo-家庭照顧建議書.txt"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }}>下載建議書（含清單與報價，請妥善保管）</button>
  </div>;
}
