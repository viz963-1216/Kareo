export type Row=Record<string,string>;
export type Rows=Record<string,Row>;
export function serviceLine(name:string,r:Row){
  const parts=[name,r.status||"狀態待確認"];
  const counted=!name.includes("輔具");
  if(counted){
    if(r.want) parts.push("期望"+(r.unit||"期間待確認")+r.want+"次");
    if(r.status==="使用中" && r.actual) {
      parts.push("實際"+(r.period||"期間待確認")+r.actual+"次");
      if(r.want && r.unit===r.period && ["每週","每月"].includes(r.unit) && Number(r.want)>Number(r.actual))
        parts.push(r.unit+"差 "+(Number(r.want)-Number(r.actual))+" 次");
    }
  }
  return [...parts,r.reason,r.request].filter(Boolean).join("，");
}
export function coverage(r:Row){
  const same=r.main && r.main===r.backup;
  if(same) return "待確認（主要協助者與替手相同）";
  if((r.main && r.first==="確認到場") || (r.backup && r.second==="確認到場")) return "已確認有人";
  if(r.first==="無法到場" && r.second==="無法到場") return "確定缺人";
  return "待確認";
}
export function callText(items:string[],r:Row){
  if(!items.length && !Object.values(r).some(Boolean)) return "";
  const prompts:Record<string,string>={
    "新增交通需求":"新增交通需求，能否確認往返接送、輪椅空間和陪同安排？",
    "需要增加服務":"需要增加服務，哪些時段有人力，最快何時能增加次數？",
  };
  const requests=[...new Set([...items,r.adjust].filter(Boolean))];
  return ["家屬通話準備，尚未聯繫",r.change && "近期改變："+r.change,r.service && "受影響服務："+r.service,
    ...requests.map(x=>"想請個管師協助："+(prompts[x]||x)),
    "後續要向哪位服務窗口確認？",r.date?"可以在 "+r.date+" 前回覆嗎？":"請問何時方便回覆？"].filter(Boolean).join("\n");
}
