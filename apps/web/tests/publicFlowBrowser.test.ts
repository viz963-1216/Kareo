import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFile, execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { build } from "esbuild";

// Use a private temporary profile and synthetic data. No external pages are opened.
for (const width of [390,1366]) test("public assessment Chrome "+width, {skip:process.env.GITHUB_ACTIONS !== "true" || process.platform!=="linux"}, async()=>{
  const dir=await mkdtemp(join(tmpdir(),"public-smoke-"));
  try {
    await build({stdin:{contents:`
      import {createRoot} from "react-dom/client";
      import {flushSync} from "react-dom";
      import {MemoryRouter} from "react-router-dom";
      import App, {AppRoutes} from "./src/App";
      import "./src/styles.css";
      const select=s=>document.querySelector(s);
      const check=(v,msg)=>{if(!v) throw Error(msg)};
      function checkReminderAtBottom(){
        const main=select("main#main-content");
        const footer=select("#app > footer");
        const reminder=footer?.lastElementChild;
        check(reminder?.matches(".footer-reminder") && reminder.querySelector('a[href="tel:1966"]'),"end of page has formal reminder");
        check(!main?.querySelector('.footer-reminder:not(dialog .footer-reminder)'),"no reminder repeated in page content");
        check(!!(main.compareDocumentPosition(footer)&Node.DOCUMENT_POSITION_FOLLOWING),"reminder follows page controls");
      }
      // Resolve the painted background, including transparent ancestors.
      function checkContrast(selector){
        const nodes=[...document.querySelectorAll(selector)];
        check(nodes.length>0,"missing contrast target "+selector);
        const luminance=rgb=>rgb.match(/[0-9.]+/g).slice(0,3).map(v=>Number(v)/255)
          .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4)
          .reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
        for(const node of nodes){
          let parent=node;
          while(parent && getComputedStyle(parent).backgroundColor==="rgba(0, 0, 0, 0)")parent=parent.parentElement;
          check(parent,"no background for "+selector);
          const fg=luminance(getComputedStyle(node).color);
          const bg=luminance(getComputedStyle(parent).backgroundColor);
          const ratio=(Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05);
          check(ratio>=4.5,selector+" low contrast "+ratio);
        }
      }
      const click=(s,t="")=>flushSync(()=>{
        const node=[...document.querySelectorAll(s)].find(x=>x.textContent.includes(t));
        check(node,"missing "+s+t); node.click();
      });
      async function waitFor(s){
        for(let i=0;i<80;i++){
          if(select(s))return;
          await new Promise(resolve=>setTimeout(resolve,30));
        }
        throw Error("missing "+s+" "+document.body.innerText.slice(0,250));
      }
      async function run(){
        let requests=0;
        window.fetch=async()=>{requests++;throw Error("unexpected network");};
        const root=createRoot(select("#app"));
        if(location.pathname==="/keyboard"){
          history.replaceState(null,"","/consent");
          window.unexpectedRequests=0;
          window.fetch=async()=>{window.unexpectedRequests++;throw Error("unexpected network")};
          flushSync(()=>root.render(<App/>));
          return;
        }
        flushSync(()=>root.render(<MemoryRouter initialEntries={["/consent"]}><AppRoutes/></MemoryRouter>));
        const button=select(".start-bar button");
        checkReminderAtBottom();
        check(matchMedia("(prefers-color-scheme: dark)").matches===${width===390},"wrong theme");
        checkContrast(".start-care .checkbox span");
        const box=select(".start-care .checkbox input");
        check(!box.checked && button.getBoundingClientRect().bottom<=innerHeight+1,"first screen");
        click(".start-bar button");
        check(document.activeElement===box && !box.checked,"reading required");
        click(".more-help summary");
        click(".ft-entry button");
        check(select(".care-drawer[open] .footer-reminder:last-child"),"toolbox reminder follows its controls");
        click(".jr-pills button","爸爸需要洗澡");
        click(".jr-card .primary");
        click(".care-drawer[open] .care-head button");
        click(".start-care .checkbox input");
        checkContrast(".start-care .checkbox span");
        click(".start-bar button");
        await waitFor(".assessment-form");
        checkReminderAtBottom();
        click(".type-toggle","大字模式");
        let warnings=0;
        window.confirm=()=>{warnings++;return false;};
        click(".site-header .brand");
        check(warnings===1 && select(".assessment-form"),"cancel exit keeps answers");
        check(select("#guide-title").innerText.includes("哪些事"),"guided entry");
        check(select(".assessment-form").innerText.includes("已帶入 協助沐浴"),"carry");
        click(".care-controls button","資料使用說明");
        click("dialog[open] .public-policy summary","查資料時");
        check(select("dialog[open]").innerText.includes("Cloudflare"),"privacy");
        checkContrast("dialog[open] .public-policy summary");
        click("dialog[open] button","返回評估");
        check(select(".assessment-form").innerText.includes("已帶入 協助沐浴"),"return step");
        checkContrast("#guide-title");
        checkContrast(".guide-choices label");
        click(".guide-choices label","補助");
        click(".assessment-actions .primary");
        checkContrast(".answer-list button");
        click(".answer-list button","75–84");
        click(".guide-progress button","上一題");
        check(select('[data-answer="75_84"]').getAttribute("aria-pressed")==="true","answer preserved");
        click(".guide-progress button","上一題");
        check(select(".guide-choices label:last-child input").checked,"preserve goal");
        click(".assessment-actions .primary");
        click(".answer-list button","75–84");
        for(let i=3;i<=6;i++)click(".answer-list button","不確定");
        check(select(".guide-extra").open,"benefit questions");
        const locationSelects = document.querySelectorAll("#location select");
        function selectLocation(index, value) {
          const input = locationSelects[index];
          input.value = value;
          flushSync(()=>input.dispatchEvent(new Event("change",{bubbles:true})));
        }
        selectLocation(0,"臺北市");
        selectLocation(1,"松山區");
        document.documentElement.style.fontSize="200%";
        click(".assessment-actions .primary");
        await waitFor("#summary-heading");
        checkReminderAtBottom();
        checkContrast(".plain-plan h2");
        checkContrast(".call-care p");
        check(document.querySelectorAll('.plain-services li').length===new Set([...document.querySelectorAll('.plain-services strong')].map(x=>x.textContent)).size,"unique services");
        check(!select(".assessment-overview")&&!select("#priority-heading"),"no duplicate overview");
        click("button","整理電話重點");
        check(select("#case-manager-summary-heading") && !select(".handoff"),"summary without interview");
        const capture=(key)=>{
          const printable=select(".case-manager-summary");
          check(printable && !printable.textContent.includes("爸爸需要洗澡"),"search excluded");
          parent.document.body.dataset[key]=encodeURIComponent(printable.outerHTML);
        };
        capture("quick");
        let copied="";
        Object.defineProperty(navigator,"clipboard",{value:{writeText:async v=>{copied=v;}}});
        click(".summary-actions button","複製文字");
        check(copied.includes("1966")&&!copied.includes("爸爸需要洗澡"),"copy quick");
        click("button","準備個管師報告");
        for(let i=0;i<6;i++)click(".handoff .primary");
        check(select(".handoff-document").innerText.includes("家庭自述"),"optional interview");
        click(".handoff-preview button","返回修改");
        for(let i=0;i<6;i++)click(".handoff .primary");
        click(".handoff-preview button","複製完整報告");
        check(copied.includes("家庭自述")&&copied.includes("不會自動送件"),"copy handoff");
        capture("full");
        click('.plain-services a[href*="recommendations/HOME_CARE"]');
        await waitFor(".provider-grid .provider-card");
        checkReminderAtBottom();
        check(warnings===1 && select(".result-guide").hidden,"recommendation opens without confirming exit");
        check(!select("#provider-TP-HC-151")&&!select(".rank-badge"),"restricted institutions and ranking labels omitted");
        check(document.querySelectorAll("#main-content").length===1,"unique main content");
        click(".recommendation-page a","返回初步結果");
        check(!select(".result-guide").hidden && select(".handoff-document"),"return preserves the report");
        click("button","重新開始");
        check(warnings===2 && select(".handoff-document"),"cancel restart");
        check(requests===0,"unexpected transmission");
        parent.document.body.dataset.outcome="KAREO_SMOKE_PASS";
      }
      run().catch(error=>parent.document.body.dataset.outcome="KAREO_ERROR "+error.message);
    `,loader:"tsx",resolveDir:fileURLToPath(new URL("..",import.meta.url))},
      jsx:"automatic",bundle:true,platform:"browser",outfile:join(dir,"app.js"),
      define:{"import.meta.env":JSON.stringify({DEV:false,VITE_KAREO_API_MODE:"real",VITE_KAREO_DEPLOY_CONTEXT:"production",VITE_KAREO_PUBLIC_ANALYSIS:"true",VITE_KAREO_REQUIRE_SESSION_TOKEN:"true"}),__KAREO_CONSENT_DOCUMENTS__:JSON.stringify({schemaVersion:1,archives:[]}),"process.env.NODE_ENV":'"production"'}});
    const page=join(dir,"index.html");
    // Chrome enforces a minimum outer window width. The frame supplies the actual CSS viewport.
    // A real document gives relative navigation links the same origin as the frame.
    // about:srcdoc has an opaque location even when its links resolve against file:.
    await writeFile(join(dir,"flow.html"), '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="app.css"><div id="app"></div><script src="app.js"></script>');
    await writeFile(page, `<!doctype html><meta charset="utf-8"><iframe width="${width}" height="844" src="flow.html"></iframe>`);
    const assets=new Map([
      ["/",["text/html",await readFile(page)] as const],
      ["/flow.html",["text/html",await readFile(join(dir,"flow.html"))] as const],
      ["/app.js",["application/javascript",await readFile(join(dir,"app.js"))] as const],
      ["/app.css",["text/css",await readFile(join(dir,"app.css"))] as const],
    ]);
    assets.set("/keyboard",assets.get("/flow.html")!);
    const server=createServer((request,response)=>{
      const asset=assets.get(request.url ?? "");
      if(!asset){ response.writeHead(404).end(); return; }
      response.writeHead(200,{"Content-Type":asset[0]+"; charset=utf-8"}).end(asset[1]);
    });
    let html="";
    try {
      await new Promise<void>((resolve,reject)=>server.once("error",reject).listen(0,"127.0.0.1",resolve));
      const address=server.address();
      assert.ok(address && typeof address!=="string");
      if(width===1366) await keyboardFlow("http://127.0.0.1:"+address.port+"/");
      ({stdout:html}=await promisify(execFile)("google-chrome",["--headless","--no-first-run","--disable-background-networking",...(width===390?["--force-dark-mode"]:[]),
        "--user-data-dir="+join(dir,"profile"),"--window-size=1440,1000","--virtual-time-budget=5000","--dump-dom","http://127.0.0.1:"+address.port+"/"],
        {encoding:"utf8",timeout:25000,maxBuffer:2000000}));
    } finally { server.close(); }
    assert.ok(html.includes("KAREO_SMOKE_PASS"),html.slice(0,500));
    // Print the actual synthetic report DOM at default print scale. Flank it with
    // oversized siblings so a visibility-only rule produces extra sheets.
    for (const kind of ["quick","full"]) {
      const snapshot=html.match(new RegExp('data-'+kind+'="([^"]+)"'))?.[1];
      assert.ok(snapshot,kind);
      const report=decodeURIComponent(snapshot);
      assert.ok(!report.includes("<script"));
      const printPage=join(dir,kind+".html");
      const pdf=join(dir,kind+".pdf");
      const guard='<aside style="height:1600px"><a href="https://example.invalid/excluded">excluded</a></aside>';
      const marker=(id:string)=>'<a href="https://example.invalid/'+id+'">'+id+'</a>';
      const marked=report.replace(/^(<section[^>]*>)/,"$1"+marker("begin")).replace(/<\/section>$/,marker("finish")+"</section>");
      await writeFile(printPage,'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="app.css"><div id="root">'+guard+'<main class="content">'+guard+marked+guard+'</main>'+guard+'</div>');
      execFileSync("google-chrome",["--headless","--no-first-run","--disable-background-networking",
        "--user-data-dir="+join(dir,"print-profile"),"--no-pdf-header-footer","--print-to-pdf="+pdf,
        pathToFileURL(printPage).href],{timeout:25000,stdio:"pipe"});
      const bytes=(await readFile(pdf)).toString("latin1");
      const pages=bytes.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
      assert.ok(pages>0 && pages<=4,kind+" unexpected pages "+pages);
      for(const key of ["begin","finish"])assert.ok(bytes.includes("example.invalid/"+key),kind+" missing "+key);
      assert.ok(!bytes.includes("example.invalid/excluded"),kind+" contains unrelated content");
      console.log("Print check",width,kind,pages,"pages");
    }
  } finally {await rm(dir,{recursive:true,force:true,maxRetries:3});}
});
// WebDriver's native Tab/Enter actions exercise the browser's real focus order.
// Chrome stores zoom logarithmically. Verify the effective scale, not just the preference.
async function keyboardFlow(url:string) {
  const driver=spawn("chromedriver",["--port=0"],{stdio:["ignore","pipe","pipe"]});
  let endpoint="";
  try {
    const port=await new Promise<string>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("ChromeDriver startup timeout")),10000);
      driver.once("error",reject);
      driver.stdout.on("data",chunk=>{
        const match=String(chunk).match(/started successfully on port (\d+)/);
        if(match){clearTimeout(timer);resolve(match[1]);}
      });
    });
    const base="http://127.0.0.1:"+port+"/session";
    async function request(path:string,body:object) {
      const response=await fetch(base+endpoint+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
      const {value}=await response.json();
      if(!response.ok)throw Error(path+" "+value.message);
      return value;
    }
    const session=await request("",{capabilities:{alwaysMatch:{browserName:"chrome",
      "goog:chromeOptions":{args:["--headless","--disable-background-networking","--window-size=1366,1000"],
        prefs:{"partition.default_zoom_level.x":Math.log(2)/Math.log(1.2)}}}}});
    endpoint="/"+session.sessionId;
    const read=(expression:string)=>request("/execute/sync",{script:"return "+expression,args:[]});
    const key=(value:string)=>request("/actions",{actions:[{type:"key",id:"keyboard",actions:[{type:"keyDown",value},{type:"keyUp",value}]}]});
    async function until(expression:string) {
      for(let i=0;i<60;i++){
        if(await read(expression))return;
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      throw Error(expression+" "+await read("document.body.innerText.slice(0,180)"));
    }
    async function activate(selector:string,label="",value="\uE007") {
      const match="document.activeElement.matches("+JSON.stringify(selector)+") && document.activeElement.textContent.includes("+JSON.stringify(label)+")";
      for(let i=0;i<100;i++){
        if(await read(match)){await key(value);return;}
        await key("\uE004");
      }
      throw Error("Tab did not reach "+selector+" "+label);
    }
    await request("/url",{url:url+"keyboard"});
    await until('document.querySelector(".start-bar") !== null');
    console.log("Keyboard viewport",await read("[innerWidth,innerHeight,devicePixelRatio]"));
    assert.ok(await read("Math.abs(devicePixelRatio-2)<0.01 && innerWidth<=684"));
    const dirty='!window.dispatchEvent(new Event("beforeunload",{cancelable:true}))';
    assert.equal(await read(dirty),false);
    await activate(".type-toggle","大字模式");
    await until('document.documentElement.classList.contains("care-large")');
    await activate(".start-care .checkbox input","","\uE00D");
    assert.equal(await read(dirty),true);
    await activate(".start-bar button");
    await until('document.querySelector("progress")?.value===1');
    for(let i=1;i<=7;i++){
      await until('document.querySelector("progress")?.value==='+i);
      if(i===1||i===7)await activate(".assessment-actions .primary");
      else await activate(".answer-list button","不確定");
    }
    await until('!!document.querySelector("#summary-heading")');
    await activate("button","整理電話重點");
    await until('!!document.querySelector("#case-manager-summary-heading")');
    await activate("button","準備個管師報告");
    for(let i=0;i<6;i++)await activate(".handoff .primary");
    await until('!!document.querySelector(".handoff-document")');
    assert.equal(await read("window.unexpectedRequests"),0);
    assert.equal(await read(dirty),true);
    console.log("Chrome keyboard 200% passed including six optional steps");
    await fetch(base+endpoint,{method:"DELETE",signal:AbortSignal.timeout(5000)});
  } finally {driver.kill();}
}
