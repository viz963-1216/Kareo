import {createContext,useContext,useState} from "react";
import type {ReactNode} from "react";

type Picks = Record<string,Record<string,string>>;
const Selection = createContext({picks:{} as Picks, edit:(_name:string,_values?:Record<string,string>)=>{}});
export const useSelection=()=>useContext(Selection);
export function SelectionProvider({children}:{children:ReactNode}) {
  const [picks,set]=useState<Picks>({});
  function edit(name:string,values?:Record<string,string>) {
    set(prev=>{
      const next={...prev};
      if(values) next[name]=values;
      else delete next[name];
      return next;
    });
  }
  return <Selection.Provider value={{picks,edit}}>{children}</Selection.Provider>;
}

export function pickedLines(picks:Picks) {
  return Object.entries(picks).map(([name,row])=>name+" "+Object.entries(row).filter(([,v])=>v).map(([k,v])=>k+" "+v).join("、")).join("\n");
}
const bath=[
  ["站立","可自己站立","需協助","無法站立"],
  ["移位","自行移位","需協助","需設備"],
  ["進出浴室","可自行進出","需陪同","目前無法進入"],
  ["扶手或洗澡椅","有扶手","有洗澡椅","兩者都有","都沒有"],
];
export function Selections({week}:{week?:string[][]}) {
  const {picks,edit}=useSelection();
  if(!Object.keys(picks).length) return null;
  return <section className="panel"><h3>已加入本次評估</h3>
    <p>可選填或移除。週表與需求分開保留，送出前請核對服務類別。</p>
    {Object.entries(picks).map(([name,row])=>{
      const count=week?.filter(items=>items.includes(name)).length;
      const diff=count!==undefined && !!week?.length && row["每週次數"] && /^\d+$/.test(row["每週次數"]) && count!==Number(row["每週次數"]);
      return <fieldset key={name}><legend>{name}</legend>
        <div className="care-fields">{[["每週次數",..."1234567","不固定"],...(name==="協助沐浴"?bath:[])].map(([key,...options])=>
          <label key={key}>{key}<select value={row[key]||""} onChange={e=>edit(name,{...row,[key]:e.target.value})}>
            <option value="">尚未填寫</option>{[...options,"不確定"].map(v=><option key={v}>{v}</option>)}
          </select></label>)}</div>
        {diff && <p role="alert">週表安排 {count} 次，需求為 {row["每週次數"]} 次。可保留差異，或回週表調整。
          {!!count && count<=7 && <button type="button" onClick={()=>edit(name,{...row,"每週次數":String(count)})}>採用週表次數</button>}</p>}
        <button type="button" className="button secondary" onClick={()=>edit(name)}>移除{name}</button>
      </fieldset>;
    })}
  </section>;
}
