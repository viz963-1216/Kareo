import test from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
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
      import {AppRoutes} from "./src/App";
      import "./src/styles.css";
      const select=s=>document.querySelector(s);
      const check=(v,msg)=>{if(!v) throw Error(msg)};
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
        flushSync(()=>root.render(<MemoryRouter initialEntries={["/consent"]}><AppRoutes/></MemoryRouter>));
        const button=select(".start-bar button");
        const box=select(".start-care .checkbox input");
        check(!box.checked && button.getBoundingClientRect().bottom<=innerHeight+1,"first screen");
        click(".start-bar button");
        check(document.activeElement===box && !box.checked,"reading required");
        click(".ft-entry button");
        click(".jr-pills button","爸爸需要洗澡");
        click(".jr-card .primary");
        click(".care-drawer[open] .care-head button");
        click(".start-care .checkbox input");
        click(".start-bar button");
        await waitFor(".assessment-form");
        click(".care-controls button","大字模式");
        let warnings=0;
        window.confirm=()=>{warnings++;return false;};
        click(".site-nav a","首頁");
        check(warnings===1 && select(".assessment-form"),"cancel exit keeps answers");
        click(".assessment-actions .primary");
        check(select(".assessment-form").innerText.includes("已帶入 協助沐浴"),"carry");
        click(".care-controls button","資料使用說明");
        check(select("dialog[open]").innerText.includes("Cloudflare"),"privacy");
        click("dialog[open] button","返回評估");
        check(select(".assessment-form").innerText.includes("已帶入 協助沐浴"),"return step");
        document.documentElement.style.fontSize="200%";
        click(".assessment-actions .primary");
        await waitFor("#summary-heading");
        click("button","產生給個管師");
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
      ({stdout:html}=await promisify(execFile)("google-chrome",["--headless","--no-first-run","--disable-background-networking",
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