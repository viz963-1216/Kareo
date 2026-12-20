import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

// Use a private temporary profile and synthetic data. No external pages are opened.
for (const width of [390,1366]) test("family tools Chrome smoke "+width, {skip:process.env.GITHUB_ACTIONS !== "true" || process.platform!=="linux"}, async()=>{
  const dir=await mkdtemp(join(tmpdir(),"family-smoke-"));
  try {
    await build({stdin:{contents:`
      import {createRoot} from "react-dom/client";
      import {flushSync} from "react-dom";
      import {MemoryRouter,Router} from "react-router-dom";
      import "./src/styles.css";
      import {FamilyTools} from "./src/family/FamilyTools";
      import {FamilyFlow,FamilySlot} from "./src/family/FamilyFlow";
      import {Handoff} from "./src/summary/HandoffReport";
      import {defaultAssessmentForm} from "./src/assessment/assessmentRequest";
      import {HomePage} from "./src/pages/HomePage";
      function check(ok,reason){if(!ok) throw new Error(reason);}
      const find=(selector,t)=>[...document.querySelectorAll(selector)].find(x=>x.textContent.includes(t));
      const click=(selector,t)=>flushSync(()=>find(selector,t).click());
      try {
        const root=createRoot(document.getElementById("app"));
        const flow=path=>flushSync(()=>root.render(
          <Router location={path} navigator={{createHref:()=>"/"}}>
            <FamilyFlow profile={{priority:["ASSISTIVE_DEVICE"],careNeeds:["TRANSPORTATION","ASSISTIVE_DEVICE"]}} located={false}>
              {path==="/" ? <HomePage/> : <main className="content">{path==="/result" && <Handoff base={{...defaultAssessmentForm,ageRange:"75_84",mobilityLevel:"WHEELCHAIR",residenceAddress:"SECRET",freeText:"SECRET"}} needs={[]}
              summary={{generatedDate:"2026",knowledgeVersion:"test",careNeeds:[],priority:[],summaryLines:["原始說明"]}} close={()=>{}}/>}
              <FamilySlot key={path} analysis={path==="/result"}/></main>}
            </FamilyFlow>
          </Router>));
        flow("/");
        check(find("a","開始免費長照評估")&&!document.querySelector(".family-tools,.ft-entry"),"clean home");
        flow("/consent");
        click("button","開啟工具箱");
        click("button","爸爸需要洗澡");
        check(find("h3","BA07")&&!find("button","移除協助沐浴"),"search without selection");
        click(".jr-card button","加入本次評估");
        check(find("button","移除協助沐浴"),"selected");
        click("button","移除協助沐浴");
        click("button","洗腎接送");
        click("button","安排交通接送");
        const saved=document.querySelector(".jr-week button");
        flushSync(()=>saved.click());
        flow("/assessment");
        check(!saved.getClientRects().length,"collapsed assessment");
        click("button","開啟工具箱");
        check(saved.getClientRects().length,"saved slot");
        flow("/result");
        check(document.querySelector(".ft-quick strong").textContent.includes("輔具"),"priority");
        check(find(".ft-quick span","交通接送"),"schedule summary");
        check(document.documentElement.scrollWidth<=innerWidth+1,"result overflow");
        click("label","就醫接送");
        click("button","下一段");
        click(".handoff label","需 2 人以上協助");
        click("label","洗腎");
        click("label","每週 3 次");
        click("button","下一段");
        click("label","平日上午");
        click("label","目前無人替班");
        click("button","下一段");
        click("label","必須走樓梯");
        click("label","3 層");
        click("button","下一段");
        click("label","安排下一次就醫");
        click("button","下一段");
        click(".handoff label","居家照顧");
        click(".handoff button","補充居家照顧");
        const choose=(name,value)=>{
          const el=find(".handoff .care-fields label",name).querySelector("select");
          el.value=value;
          flushSync(()=>el.dispatchEvent(new Event("change",{bubbles:true})));
        };
        choose("使用狀態","尚在等候");
        choose("落差原因","時段不合");
        click("label","將以上規劃");
        click("button","產生並預覽報告");
        const report=()=>document.querySelector(".handoff-document").innerText;
        for(const term of ["短期目標","中期目標","長期目標","對應服務","成效指標","樓層至車邊","75–84","需 2 人以上協助","洗腎","每週 3 次","目前無人替班","3 層","每週規劃","原始說明","待確認"]) check(report().includes(term),"report "+term);
        check(report().includes("居家照顧，尚在等候，時段不合"),"independent service detail");
        check(!report().includes("SECRET"),"privacy");
        check(document.documentElement.scrollWidth<=innerWidth+1,"report overflow");
        let copied="";
        Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{copied=text;}}});
        click("button","複製完整報告");
        check(copied.includes("每週 3 次")&&copied.includes("原始說明")&&!copied.includes("SECRET"),"copy report");
        delete navigator.clipboard;
        click("button","修改補充回答");
        click("label","就醫接送");
        click("button","下一段");
        check(!find(".handoff legend","外出目的"),"conditional questions");
        for(let i=0;i<4;i++) click("button","下一段");
        click(".handoff button","移除居家照顧明細");
        click("label","將以上規劃");
        click("button","產生並預覽報告");
        check(!report().includes("尚在等候")&&!report().includes("洗腎")&&!report().includes("每週規劃"),"exclude stale and opt-out");
        click(".ft-quick button","每月費用");
        check(find("legend","交通接送").getClientRects().length,"cost shortcut");
        flow("/");
        flow("/assessment");
        click("button","開啟工具箱");
        check(!document.querySelector('.jr-week button[aria-pressed="true"]'),"exit resets");
        flushSync(()=>root.render(<MemoryRouter><main className="content"><FamilyTools/></main></MemoryRouter>));
        click("button","洗腎接送");
        check(find("h3","DA01"),"search");
        click("button","安排交通接送");
        const slot=document.querySelector(".jr-week button");
        flushSync(()=>slot.click());
        check(slot.getAttribute("aria-pressed")==="true","week");
        click("button","填單價估月費");
        check(find("legend","交通接送"),"costs");
        click("summary","家人怎麼分工");
        click("summary","照顧者近況");
        click("label","工作和照顧");
        click("summary","每月服務回顧");
        click("label","需要增加服務");
        click("label","新增交通需求");
        check(find(".ft-note","家屬通話準備").textContent.includes("新增交通需求"),"phone outline");
        click("label","新增交通需求");
        check(!find(".ft-note","家屬通話準備").textContent.includes("新增交通需求"),"removed phone request");
        click("label","新增交通需求");
        click("label","把分工");
        click("summary","家庭照顧建議書");
        check(find(".ft-note","新增交通需求"),"opt-in");
        click("summary","家庭行事曆");
        click("button","加入行事曆");
        check(document.querySelectorAll(".ft-events li").length>=5,"calendar");
        check(document.documentElement.scrollWidth<=innerWidth+1,"overflow "+document.documentElement.scrollWidth+"/"+innerWidth);
        check(Math.abs(innerWidth-${width})<=2,"viewport "+innerWidth);
        window.confirm=()=>false;
        click("button","清空工具箱");
        check(document.querySelector(".ft-events li"),"cancel reset");
        window.confirm=()=>true;
        click("button","清空工具箱");
        check(!document.querySelector(".ft-events li")&&!find(".ft-note","新增交通需求"),"reset");
        click("summary","長照法規、服務碼別");
        const inspect=()=>{
          try {
            check(document.querySelector(".lr-item"),"legal index load");
            click(".lr-shortcuts button","給付辦法 第10條");
            check(find(".lr-item h3","長期照顧服務申請及給付辦法 第10條"),"article lookup");
            click(".lr-shortcuts button","BA13");
            check(find(".lr-item h3","BA13 · 陪同外出"),"code lookup");
            check(!find(".lr-item summary","查閱附表摘錄"),"draft text exposed");
            check(document.documentElement.scrollWidth<=innerWidth+1,"law overflow");
            click(".lr-shortcuts button","依縣市查地方規定與服務");
            check(document.querySelectorAll(".lr-fields select:last-of-type")[1].options.length===23,"county choices");
            check(document.documentElement.scrollWidth<=innerWidth+1,"county overflow");
            click(".lr-shortcuts button","依年度查函釋");
            check(document.querySelector('.lr-item a[href*="ltc.tainan.gov.tw/upload/"]'),"letter PDF");
            check(document.documentElement.scrollWidth<=innerWidth+1,"letter overflow");
            parent.document.body.dataset.outcome="KAREO_SMOKE_PASS";
          } catch(error) {parent.document.body.dataset.outcome="KAREO_ERROR "+error.message;}
        };
        const observer=new MutationObserver(()=>{
          if(document.querySelector(".lr-item")){observer.disconnect();inspect();}
        });
        observer.observe(document.getElementById("app"),{childList:true,subtree:true});
      } catch(error) {parent.document.body.dataset.outcome="KAREO_ERROR "+error.message;}
    `,loader:"tsx",resolveDir:fileURLToPath(new URL("..",import.meta.url))},
      jsx:"automatic",bundle:true,platform:"browser",outfile:join(dir,"app.js"),
      define:{"import.meta.env":"{}","process.env.NODE_ENV":'"production"'}});
    const page=join(dir,"index.html");
    // Chrome enforces a minimum outer window width. The frame supplies the actual CSS viewport.
    await writeFile(page, `<!doctype html><meta charset="utf-8"><iframe width="${width}" height="844" srcdoc='<link rel="stylesheet" href="app.css"><div id="app"></div><script src="app.js"></script>'></iframe>`);
    const html=execFileSync("google-chrome",["--headless","--no-first-run","--disable-background-networking",
      "--user-data-dir="+join(dir,"profile"),"--window-size=1440,1000","--virtual-time-budget=5000","--dump-dom",pathToFileURL(page).href],
      {encoding:"utf8",timeout:25000,maxBuffer:2000000});
    assert.ok(html.includes("KAREO_SMOKE_PASS"),html.slice(0,500));
  } finally {await rm(dir,{recursive:true,force:true,maxRetries:3});}
});
