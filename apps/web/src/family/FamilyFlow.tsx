import { SelectionProvider } from "./Selection";
import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import type { AssessmentResponse } from "../types/api";
import { FormalAssessmentReminder } from "../components/FormalAssessmentReminder";
import { FamilyTools } from "./FamilyTools";

export const ToolNotes = createContext("");
const Host = createContext<HTMLDivElement | null>(null);

// Move the same DOM host between steps so even unfinished tool inputs survive
// navigation. Unmount the portal when leaving the assessment. No storage or API.
export function FamilyFlow({ children, profile, located, keepAnalysis = false }: {
  children: ReactNode;
  profile?: AssessmentResponse["careNeedProfile"];
  located: boolean;
  keepAnalysis?: boolean;
}) {
  const { pathname } = useLocation();
  const route = pathname.replace(/\/+$/, "").toLowerCase();
  const analysis = (route === "/result" || keepAnalysis) && !!profile;
  const active = analysis || route === "/consent" || route === "/assessment";
  const [host] = useState(() => typeof document === "undefined" ? null : document.createElement("div"));
  const [notes,setNotes] = useState("");
  useLayoutEffect(()=>{ if (!analysis) setNotes(""); },[analysis]);
  const needs = analysis ? [...new Set([...profile.priority, ...profile.careNeeds])] : [];
  return <SelectionProvider key={active?"flow":"outside"}><Host.Provider value={host}>
    <ToolNotes.Provider value={analysis ? notes : ""}>{children}</ToolNotes.Provider>
    {active && host && createPortal(
      <FamilyTools onNotes={analysis ? setNotes : undefined} needs={needs} located={analysis && located} analysis={analysis} />, host
    )}
  </Host.Provider></SelectionProvider>;
}

export function FamilySlot({ analysis = false }: { analysis?: boolean }) {
  const host = useContext(Host);
  const mount = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const drawer = useRef<HTMLDialogElement>(null);
  const entry = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!host || !mount.current) return;
    mount.current.appendChild(host);
    return () => host.remove();
  }, [host]);
  if(analysis) return <div id={id} ref={mount}/>;
  return <>
    <div className="ft-entry">
      <button type="button" className="button secondary" aria-controls={id} aria-expanded={open}
        ref={entry} onClick={() => {drawer.current?.showModal();setOpen(true);}}>開啟工具箱</button>
      <span>可選用週排程、費用試算與法規查詢，略過也能完成評估。</span>
    </div>
    <dialog id={id} ref={drawer} className="care-drawer" aria-label="家庭照顧工具箱"
      onClose={()=>{setOpen(false);entry.current?.focus();}}>
      <div className="care-head"><button type="button" className="button secondary" onClick={()=>drawer.current?.close()}>關閉工具箱，返回評估</button></div>
      <div ref={mount}/>
      <FormalAssessmentReminder />
    </dialog>
  </>;
}
