import { useContext, useLayoutEffect, useRef, useState } from "react";
import { ToolNotes } from "../family/FamilyFlow";
import type { CareNeed } from "../types/api";
import type { CaseManagerSummaryModel } from "./caseManagerSummary";
import { handoffText, interview, toggleChoice, type Answers, type Base } from "./handoff";

export function Handoff({base,needs,summary,close}:{
  base:Base; needs:CareNeed[]; summary:CaseManagerSummaryModel; close:()=>void;
}) {
  const notes = useContext(ToolNotes);
  const [approvedNotes,approve] = useState("");
  const include = !!notes && approvedNotes===notes;
  const [answers,setAnswers] = useState<Answers>({});
  const [step,setStep] = useState(0);
  const [status,setStatus] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const groups = interview(base,needs,answers);
  const group = groups[step];
  useLayoutEffect(()=>{
    heading.current?.focus();
    heading.current?.scrollIntoView({block:"start"});
    setStatus("");
  },[step]);
  function update(key:string,choices:string[]) {
    const next = {...answers,[key]:choices};
    const visible = new Set(interview(base,needs,next).flatMap(g=>g.fields.map(f=>f.key)));
    setAnswers(Object.fromEntries(Object.entries(next).filter(([k])=>visible.has(k))));
  }
  if (!group) {
    const text = handoffText(base,needs,answers,summary,include?notes:"");
    async function copy() {
      try { await navigator.clipboard.writeText(text); setStatus("已複製本次報告。"); }
      catch { setStatus("無法自動複製，請選取報告文字手動複製。"); }
    }
    return <section className="panel case-manager-summary handoff-preview">
      <h2 className="summary-actions" ref={heading} tabIndex={-1}>核對報告後再交給個管師</h2>
      <div className="button-row summary-actions">
        <button type="button" className="button secondary" onClick={()=>setStep(0)}>返回修改</button>
        <button type="button" className="button primary" onClick={()=>window.print()}>列印／另存 PDF</button>
      </div>
      <div className="handoff-document">{text.split("\n").map((line,i)=>
        /^(Kareo｜|[一二三四五六]、|附錄｜|家庭工具箱紀錄|建議個管師訪談時核對)/.test(line)
          ? <h3 key={i}>{line}</h3> : line && <p key={i}>{line}</p>)}</div>
      <div className="button-row summary-actions">
        <button type="button" className="button primary" onClick={()=>window.print()}>列印／另存 PDF</button>
        <button type="button" className="button secondary" onClick={copy}>複製完整報告</button>
        <button type="button" className="button secondary" onClick={()=>setStep(0)}>修改補充回答</button>
        <button type="button" className="button secondary" onClick={close}>清除補充回答並關閉</button>
      </div>
      <p role="status">{status}</p>
    </section>;
  }
  const last = step===groups.length-1;
  return <section className="panel handoff" aria-labelledby="handoff-title">
    <p className="eyebrow">個管師訪談準備 · {step+1} / {groups.length}</p>
    <h2 id="handoff-title" tabIndex={-1} ref={heading}>{group.title}</h2>
    <progress max={groups.length} value={step+1} aria-label="訪談補充進度"/>
    <p>已帶入初評選項。以下皆可略過，留白會標為待確認。只在本頁整理，離開結果頁後清除，不會自動寄送。</p>
    {group.fields.map(f=><fieldset key={f.key}>
      <legend>{f.label}{f.multi?"（可複選）":""}</legend>
      <div className="handoff-options">{[...f.options,...(f.multi?[]:["待確認"])].map(v=>
        <label key={v}><input type={f.multi?"checkbox":"radio"} name={"report-"+f.key}
          checked={v==="待確認" ? answers[f.key]?.length===0 : answers[f.key]?.includes(v)??false}
          onChange={()=>update(f.key,f.multi?toggleChoice(answers[f.key]??[],v):v==="待確認"?[]:[v])}/>{v}</label>
      )}</div>
    </fieldset>)}
    {last && notes && <fieldset><legend>工具箱資料</legend>
      <p style={{whiteSpace:"pre-line"}}>{notes}</p>
      <label><input type="checkbox" checked={include} onChange={e=>approve(e.target.checked ? notes : "")}/>將以上規劃一併放入報告</label>
    </fieldset>}
    <div className="button-row">
      {step>0 && <button type="button" className="button secondary" onClick={()=>setStep(step-1)}>上一段</button>}
      <button type="button" className="button primary" onClick={()=>setStep(step+1)}>{last?"產生並預覽報告":"下一段"}</button>
      <button type="button" className="button secondary" onClick={close}>清除補充回答並關閉</button>
    </div>
  </section>;
}
