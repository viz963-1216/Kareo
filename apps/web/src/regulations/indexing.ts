export interface Entry {
  id:string; kind:string; title:string; no:string; group:string; date:string; url:string;
  chapter?:string; notice?:string; direct?:string; topic?:string; locator?:string; document?:string;
}
export const types = ["全部","條文","碼別","函釋與附件","附表","地方規定與服務","已發布資訊"];
const synonyms = [
  ["輔具","輔助器具"],["長照法","長期照顧服務法"],["洗腎","透析","血液透析"],["外看","外籍看護","外籍家庭看護","家庭看護工作","家庭看護"],
  ["洗澡","沐浴"],["備餐","餐食照顧"],["喘息","替手"],["陪診","陪同就醫"],
  ["陪同外出","外出陪同"],["長照車","交通接送","接送服務","接送","透析接送"],["輪椅","輪椅車"],
  ["身障","身心障礙"],["居服","居家照顧"],["自付","部分負擔"],["長照","長期照顧"],
];
export const normalize = (v:string) => v.normalize("NFKC").toUpperCase().replace(/台/g,"臺").replace(/\s/g,"");
export function indexEntries(entries:Entry[],texts:Record<string,string>, topics:Record<string,string>={}) {
  return entries.map((row,ordinal)=>{
    const heading = [row.no,row.title,row.group,row.chapter || "",row.topic || ""].map(normalize).join(" ");
    const body = texts[row.id] || "";
    return { row, ordinal, heading, body, text: heading + " " + (topics[row.id]||"").toUpperCase() + " " + normalize(body) };
  });
}
export function lookup(index:ReturnType<typeof indexEntries>, q:string, kind="全部", group="", fullOnly=false) {
  const terms = q.normalize("NFKC").trim().replace(/第\s*([零一二三四五六七八九十百\d-]+)\s*條(?:之(\d+))?/g,(_,n:string,sub:string)=>{
    const digits="零一二三四五六七八九";
    let v=0,d=0;
    for(const c of n) {
      if(c==="十"||c==="百"){v+=(d||1)*(c==="十"?10:100);d=0;}
      else d=digits.indexOf(c);
    }
    return " 第"+(/^[\d-]+$/.test(n) ? n : v+d)+(sub?"-"+sub:"")+"條 ";
  }).trim()
    .split(/[\s,，、+；;]+/).filter(Boolean).slice(0,12).map(normalize);
  const keys=terms.map(t=>{
    const variants = synonyms.find(group=>group.includes(t)) ?? [t];
    const code = /^[A-Z]{2}\d+[A-Z]?\d*$/.test(t);
    const number = /^\d{8,12}[A-Z]?$/.test(t);
    return {t,variants,pattern:code||number ? new RegExp("(^|[^A-Z0-9])"+t+"(?![A-Z0-9])") : null};
  });
  const hits=[];
  for(const item of index) {
    const {row,heading,text,body}=item;
    if (kind !== "全部" && row.kind !== kind || group && row.group !== group || fullOnly && !body) continue;
    let score=0, matched=0;
    for (const {t,variants,pattern} of keys) {
      const exact=normalize(row.no)===t;
      const found=pattern ? pattern.test(text) : variants.some(w=>text.includes(w));
      if(exact || found) {
        matched++;
        score+=exact ? 100 : heading.includes(t) ? 10 : variants.some(w=>heading.includes(w)) ? 8 : text.includes(t) ? 4 : 1;
      }
    }
    if(keys.length && !matched) continue;
    hits.push({...item,matched,total:keys.length,score});
  }
  return hits.sort((a,b)=>b.matched-a.matched || b.score-a.score || a.ordinal-b.ordinal);
}

type Reference = {id:string;no:string;direct:string;topic:string};
export function addLetters(rows:Entry[], letters:{extra:Entry[];refs:Reference[];locations?:{id:string;no:string;title:string;url:string;keyword:string;hint:string;document:string}[]}):Entry[] {
  const locations=new Map(letters.locations?.map(x=>[x.id,x]));
  const refs=new Map(letters.refs.map(ref=>[ref.id,ref]));
  return [...letters.extra,...rows.map(row=>{
    const ref=refs.get(row.id);
    const loc=locations.get(row.id);
    if(!row.direct && !ref && row.kind==="函釋與附件" && loc && loc.no===row.no && loc.title===row.title){
      const fragment=encodeURIComponent(loc.keyword).replace(/-/g,"%2D");
      return {...row,url:loc.url+"#:~:text="+fragment,locator:loc.hint,document:loc.document};
    }
    return ref && row.kind==="函釋與附件" && ref.no===row.no
      ? {...row, direct:ref.direct,topic:ref.topic} : row;
  })];
}
