import {readFileSync,writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

export function registry(){
  const read=name=>JSON.parse(readFileSync(new URL("../../apps/web/src/regulations/"+name+".json",import.meta.url),"utf8"));
  const {refs,extra,locations}=read("letters");
  const sources=new Map();
  function add(raw,row,law){
    const url=new URL(raw);
    url.hash="";
    if(url.protocol!=="https:"||!url.hostname.match(/\.gov\.(tw|taipei)$/)||url.username||url.password||url.port) throw Error("Untrusted official source");
    const key=url.href;
    const source=sources.get(key)??{url:key,ids:[],numbers:[],law};
    source.ids.push(row.id);
    if(row.no && !source.numbers.includes(row.no)) source.numbers.push(row.no);
    sources.set(key,source);
  }
  for(const r of [...read("catalog"),...extra,...read("local")]){
    if(r.kind==="條文"){
      const code=new URL(r.url).searchParams.get("pcode");
      if(!code || !/^[A-Z]\d{7}$/.test(code)) throw Error("Invalid PCode");
      add("https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode="+code,r,{code,title:r.title,date:r.date,notice:r.notice});
    }else{
      const loc=locations.find(x=>x.id===r.id&&x.title===r.title&&x.no===r.no);
      add(r.url,r);
      if(loc && loc.url!==r.url) add(loc.url,r);
      if(loc?.document) add(loc.document,r);
      const direct=refs.find(x=>x.id===r.id&&x.no===r.no)?.direct??r.direct;
      if(direct) add(direct,r);
    }
  }
  for(const [id,slug] of [["BRANCH","care-branch"],["LTCTS","ltcts"]])
    add("https://www.careyou.ntpc.gov.tw/w/agecare/"+slug,{id:"SRC-NTPC-CAREYOU-"+id});
  const rows=[...sources.values()].sort((a,b)=>a.url<b.url?-1:1);
  if(rows.length>290 || rows.filter(r=>r.law).length<34) throw Error("Check daily schedule capacity");
  return rows;
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const rows=registry();
  writeFileSync(new URL("./watch-sources.json",import.meta.url),JSON.stringify(rows));
  console.log("Daily public source count",rows.length);
}
