import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import type { AssessmentResponse } from "../types/api";
import { FamilyTools } from "./FamilyTools";

export const ToolNotes = createContext("");
const Host = createContext<HTMLDivElement | null>(null);

// Move the same DOM host between steps so even unfinished tool inputs survive
// navigation. Unmount the portal when leaving the assessment. No storage or API.
export function FamilyFlow({ children, profile, located }: {
  children: ReactNode;
  profile?: AssessmentResponse["careNeedProfile"];
  located: boolean;
}) {
  const { pathname } = useLocation();
  const route = pathname.replace(/\/+$/, "").toLowerCase();
  const analysis = route === "/result" && !!profile;
  const active = analysis || route === "/consent" || route === "/assessment";
  const [host] = useState(() => typeof document === "undefined" ? null : document.createElement("div"));
  const [notes,setNotes] = useState("");
  useLayoutEffect(()=>{ if (!analysis) setNotes(""); },[analysis]);
  const needs = analysis ? [...new Set([...profile.priority, ...profile.careNeeds])] : [];
  return <Host.Provider value={host}>
    <ToolNotes.Provider value={analysis ? notes : ""}>{children}</ToolNotes.Provider>
    {active && host && createPortal(
      <FamilyTools onNotes={analysis ? setNotes : undefined} needs={needs} located={analysis && located} analysis={analysis} />, host
    )}
  </Host.Provider>;
}

export function FamilySlot({ analysis = false }: { analysis?: boolean }) {
  const host = useContext(Host);
  const mount = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  useLayoutEffect(() => {
    if (!host || !mount.current) return;
    mount.current.appendChild(host);
    return () => host.remove();
  }, [host]);
  return <>
    {!analysis && <div className="ft-entry">
      <button type="button" className="button secondary" aria-controls={id} aria-expanded={open}
        onClick={() => setOpen(!open)}>{open ? "收合工具箱" : "開啟工具箱"}</button>
      <span>可選用週排程、費用試算與法規查詢，略過也能完成評估。</span>
    </div>}
    <div id={id} ref={mount} hidden={!analysis && !open} />
  </>;
}
