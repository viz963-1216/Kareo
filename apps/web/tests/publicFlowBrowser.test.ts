import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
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
        check(requests===0,"unexpected transmission");
        parent.document.body.dataset.outcome="KAREO_SMOKE_PASS";
      }
      run().catch(error=>parent.document.body.dataset.outcome="KAREO_ERROR "+error.message);
    `,loader:"tsx",resolveDir:fileURLToPath(new URL("..",import.meta.url))},
      jsx:"automatic",bundle:true,platform:"browser",outfile:join(dir,"app.js"),
      define:{"import.meta.env":JSON.stringify({DEV:false,VITE_KAREO_API_MODE:"real",VITE_KAREO_DEPLOY_CONTEXT:"production",VITE_KAREO_PUBLIC_ANALYSIS:"true",VITE_KAREO_REQUIRE_SESSION_TOKEN:"true"}),__KAREO_CONSENT_DOCUMENTS__:JSON.stringify({schemaVersion:1,archives:[]}),"process.env.NODE_ENV":'"production"'}});
    const page=join(dir,"index.html");
    // Chrome enforces a minimum outer window width. The frame supplies the actual CSS viewport.
    await writeFile(page, `<!doctype html><meta charset="utf-8"><iframe width="${width}" height="844" srcdoc='<link rel="stylesheet" href="app.css"><div id="app"></div><script src="app.js"></script>'></iframe>`);
    const html=execFileSync("google-chrome",["--headless","--no-first-run","--disable-background-networking",
      "--user-data-dir="+join(dir,"profile"),"--window-size=1440,1000","--virtual-time-budget=5000","--dump-dom",pathToFileURL(page).href],
      {encoding:"utf8",timeout:25000,maxBuffer:2000000});
    assert.ok(html.includes("KAREO_SMOKE_PASS"),html.slice(0,500));
  } finally {await rm(dir,{recursive:true,force:true,maxRetries:3});}
});