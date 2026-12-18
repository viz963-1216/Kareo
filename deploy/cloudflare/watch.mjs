const utf8=new TextEncoder();
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",typeof value==="string"?utf8.encode(value):value)),b=>b.toString(16).padStart(2,"0")).join("");
export function slot(ms){
  const t=new Date(ms);
  return (t.getUTCHours()-16)*60+t.getUTCMinutes();
}
function textOf(html){
  return html.replace(/<!--[\s\S]*?-->/g," ").replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/td|\/a)\b[^>]*>/gi,"\n").replace(/<[^>]+>/g,"")
    .replace(/&nbsp;|&#160;|\u00a0/g," ").replace(/[ \t\r]+/g," ").replace(/ *\n(?: *\n)* */g,"\n").trim();
}
export function articleMap(text){
  const matches=[...text.matchAll(/(?:^|\n)第 *(\d+(?:-\d+)?) *條 *(?=\n|$)/g)];
  const articles={};
  for(const [i,m] of matches.entries()){
    if(Object.hasOwn(articles,m[1])) throw Error("AMBIGUOUS_ARTICLE");
    articles[m[1]]=text.slice(m.index+m[0].length,matches[i+1]?.index).trim();
  }
  if(!articles["1"] || Object.values(articles).some(v=>!v)) throw Error("INCOMPLETE_LAW");
  return articles;
}
export function changes(before,after){
  const a=before??{},b=after??{};
  return {added:Object.keys(b).filter(k=>!(k in a)),removed:Object.keys(a).filter(k=>!(k in b)),
    revised:Object.keys(b).filter(k=>k in a && a[k]!==b[k])};
}
const maxBytes=16*1024*1024;
async function download(source,get){
  const signal=AbortSignal.timeout(22000);
  let url=new URL(source.url),res;
  for(let hop=0;hop<=3;hop++){
    res=await get(url.href,{redirect:"manual",signal,headers:{Accept:"text/html, application/pdf, */*"}});
    if(![301,302,303,307,308].includes(res.status)) break;
    const location=res.headers.get("location");
    await res.body?.cancel();
    if(!location || hop===3) throw Error("REDIRECT_LIMIT");
    const next=new URL(location,url);
    if(next.protocol!=="https:" || next.origin!==url.origin || next.username || next.password)
      throw Error("REDIRECT_BLOCKED");
    url=next;
  }
  if(res.status!==200 || !res.body){
    await res.body?.cancel().catch(()=>{});
    throw Error("HTTP_"+res.status);
  }
  const limit=source.url.endsWith(".zip") ? 32*1024*1024 : maxBytes;
  if(Number(res.headers.get("content-length"))>limit) throw Error("SIZE_LIMIT");
  let length=0;
  const expected=Number(res.headers.get("content-length"));
  const buffer=Number.isSafeInteger(expected)&&expected>0&&!res.headers.has("content-encoding")?new Uint8Array(expected):null;
  const chunks=[];
  for await(const chunk of res.body){
    length+=chunk.length;
    if(length>limit) throw Error("SIZE_LIMIT");
    if(buffer){
      if(length>expected) throw Error("INVALID_LENGTH");
      buffer.set(chunk,length-chunk.length);
    }else chunks.push(chunk);
  }
  if(length<128) throw Error("SHORT_BODY");
  if(buffer&&length!==expected) throw Error("INVALID_LENGTH");
  const bytes=buffer??new Uint8Array(length);
  let offset=0;
  for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
  const ct=res.headers.get("content-type")||"";
  const pdf=new TextDecoder().decode(bytes.slice(0,5))==="%PDF-";
  if((/\.pdf(?:$|\?)/i.test(source.url)||ct.includes("application/pdf"))&&!pdf) throw Error("INVALID_PDF");
  const raw=await hash(bytes);
  const zip=bytes[0]===80 && bytes[1]===75 && bytes[2]===3 && bytes[3]===4;
  const seven=[55,122,188,175,39,28].every((b,i)=>bytes[i]===b);
  if((/\.zip$/i.test(source.url)&&!zip)||(/\.7z$/i.test(source.url)&&!seven)) throw Error("INVALID_ARCHIVE");
  if(seven || pdf || (bytes[0]===80 && bytes[1]===75) || (bytes[0]===208 && bytes[1]===207)){
    if(source.law) throw Error("INVALID_LAW");
    return {raw,digest:raw,length};
  }
  const html=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  const text=textOf(html);
  if(!/<(?:html|body)\b/i.test(html)||text.length<90||/access denied|just a moment|request rejected|驗證您是真人|查無此法規/i.test(text)) throw Error("INVALID_PAGE");
  const links=[...html.matchAll(/\bhref=["']([^"']+)["']/gi)].map(m=>m[1]).filter(x=>/download|upload|fileid|\.pdf/i.test(x)).sort();
  if(!source.law) return {raw,length,digest:await hash(text+"\n"+links.join("\n"))};
  if(!text.replace(/\s/g,"").includes(source.law.title.replace(/\s/g,""))) throw Error("LAW_MISMATCH");
  const articles=articleMap(text);
  const metadata=text.split(/\n第 *1 *條\s*\n/)[0].split("\n").filter(v=>/公布|修正|施行|生效|民國|發布|自.*年/.test(v)).join("\n").slice(-2400);
  const digest=await hash(JSON.stringify([metadata,articles,links]));
  return {raw,length,digest,articles,metadata};
}
export async function check(source,kv,ms,get=fetch){
  const id=await hash(source.url);
  const checkedAt=new Date(ms).toISOString();
  const day=new Date(ms+28800000).toISOString().slice(0,10);
  const report="report/"+day+"/"+id;
  const base={checkedAt,url:source.url,ids:source.ids,numbers:source.numbers,law:source.law};
  const save=(key,value,opts)=>kv.put(key,JSON.stringify(value),key===report?
    {...opts,metadata:{status:value.status,reason:value.reason??null,retried:!!base.retryReason}}:opts);
  const previous=await kv.get("latest/"+id,"json");
  if(previous && previous.checkedAt>checkedAt) return "STALE";
  // Preserve the first change in a Taipei day when the same version is checked again.
  const earlier=await kv.get(report,"json");
  if(earlier?.checkedAt>checkedAt) return "STALE";
  let current;
  const reasonOf=e=>e?.name==="TimeoutError"?"TIMEOUT":/^[A-Z_0-9]+$/.test(e?.message)?e.message:"FETCH_FAILED";
  try {
    try {current=await download(source,get);}
    catch(error){
      const reason=reasonOf(error);
      if(!/^(TIMEOUT|FETCH_FAILED|HTTP_(408|500|502|503|504|520|521|522|524))$/.test(reason)) throw error;
      base.retryReason=reason;
      if(get===fetch) await new Promise(resolve=>setTimeout(resolve,1500));
      current=await download(source,get);
    }
  }
  catch(error){
    const reason=reasonOf(error);
    await save(report,{...base,status:"FAILED",reason,previous:previous?.digest},{expirationTtl:2592000});
    return "FAILED";
  }
  const {articles,...summary}=current;
  const status=!previous?"BASELINE":previous.digest===current.digest?"UNCHANGED":"NEEDS_REVIEW";
  if(status!=="UNCHANGED"){
    const snapshot={...base,...current};
    const version=await hash([id,previous?.version??"initial",current.digest].join(":"));
    if(previous){
      const diff=changes(previous.articles,articles);
      await save("review/"+id+"/"+version,{...base,...summary,status,version,previous:previous.version,diff,
        metadataChanged:previous.metadata!==current.metadata,
        ...(source.law && previous.metadata!==current.metadata ? {previousMetadata:previous.metadata??null} : {})});
    }
    await save("version/"+id+"/"+version,{...snapshot,version});
    await save("latest/"+id,{...snapshot,version});
  }
  const repeated=status==="UNCHANGED" && earlier?.status==="NEEDS_REVIEW" &&
    earlier.digest===current.digest;
  await save(report,{...base,...summary,status:repeated?"NEEDS_REVIEW":status,
    ...(repeated?{firstDetectedAt:earlier.firstDetectedAt??earlier.checkedAt}:{})},
    {expirationTtl:2592000});
  return status;
}

// A missing report, a failed download and material waiting for review are separate outcomes.
// Read only compact metadata. Never publish diffs or journal records.
export async function summarize(sources,kv,ms){
  const day=new Date(ms+28800000).toISOString().slice(0,10);
  const prefix="report/"+day+"/";
  const list=await kv.list({prefix,limit:1000});
  if(!list.list_complete) throw Error("REPORT_LIST_TRUNCATED");
  const entries=new Map(list.keys.map(k=>[k.name,k.metadata]));
  const counts={BASELINE:0,UNCHANGED:0,NEEDS_REVIEW:0,FAILED:0,MISSING:0};
  const problems=[];
  let recovered=0;
  for(const source of sources){
    const record=entries.get(prefix+await hash(source.url));
    const state=record&&Object.hasOwn(counts,record.status)?record.status:"MISSING";
    counts[state]++;
    if(state==="FAILED" || state==="MISSING"){
      problems.push({id:source.ids[0],host:new URL(source.url).hostname,reason:record?.reason??state});
    }else if(record.retried) recovered++;
  }
  const result={day,total:sources.length,counts,recovered,problems};
  await kv.put("summary/"+day,JSON.stringify(result),{expirationTtl:2592000});
  return result;
}
