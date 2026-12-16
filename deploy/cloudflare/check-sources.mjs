// Independent availability audit. Does not read or modify Worker KV.
import {registry} from "./sources.mjs";
import {check} from "./watch.mjs";
const hosts=new Map();
for(const source of registry()){
  const hostname=new URL(source.url).hostname;
  if(!hosts.has(hostname)) hosts.set(hostname,[]);
  hosts.get(hostname).push(source);
}
const stats={checked:0,ok:0,failed:0,archive:0};
const queues=[...hosts.values()].sort((a,b)=>b.length-a.length);
async function run(){
  while(queues.length){
    for(const source of queues.shift()){
      let report;
      const memory={get:async()=>null,put:async(k,v)=>{if(k.startsWith("report/")) report=JSON.parse(v);}};
      const read=(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(12000)});
      await check(source,memory,Date.now(),read);
      stats.checked++;
      if(report.status==="FAILED"){
        stats.failed++;
        console.log("UNAVAILABLE",new URL(source.url).hostname,report.reason,source.ids[0]);
      }else{
        stats.ok++;
        if(source.url.endsWith(".zip")) stats.archive++;
      }
      await new Promise(r=>setTimeout(r,350));
    }
  }
}
await Promise.all(Array.from({length:6},run));
console.log("Source audit",JSON.stringify(stats));
if(stats.failed) console.log("::warning::Some official sources unavailable. See audit counts. Nothing was published.");
