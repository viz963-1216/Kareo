import type { AssessmentForm } from "../pages/AssessmentPage";
import type { CareNeed } from "../types/api";
import { careNeedLabels, caseManagerSummaryText, FORMAL_ASSESSMENT_REMINDER, type CaseManagerSummaryModel } from "./caseManagerSummary";

const unknown = "待確認";
const labels: Record<string,string> = {
  UNDER_50:"未滿 50 歲", "50_64":"50–64 歲", "65_74":"65–74 歲", "75_84":"75–84 歲", "85_PLUS":"85 歲以上",
  ALONE:"獨居", WITH_FAMILY:"與家人同住", WITH_CAREGIVER:"與照顧者同住", INSTITUTION:"機構居住", OTHER:"其他",
  NO_CAREGIVER:"目前無照顧者", FAMILY_AVAILABLE:"家人可協助", FAMILY_LIMITED:"家人協助有限", PAID_CAREGIVER:"有付費照顧者",
  INDEPENDENT:"可自行完成", NEEDS_ASSISTANCE:"需要協助", WHEELCHAIR:"使用輪椅", BEDRIDDEN:"長時間臥床",
  PARTIAL_ASSISTANCE:"部分需要協助", HIGH_ASSISTANCE:"大部分需要協助", FULL_ASSISTANCE:"完全需要協助",
  YES:"需要", NO:"目前不需要", UNKNOWN:unknown,
};
export type Base = Pick<AssessmentForm, "ageRange"|"livingSituation"|"caregiverSituation"|"mobilityLevel"|"dailyLivingLevel"|"homeCare"|"medicalNursing"|"assistiveDevice"|"transportation">;
const services = { HOME_CARE:"homeCare", HOME_MEDICAL_NURSING:"medicalNursing", ASSISTIVE_DEVICE:"assistiveDevice", TRANSPORTATION:"transportation" } as const;
export type Answers = Record<string,string[]>;
type Question = { key:string; label:string; options:string[]; multi:boolean };
const q = (key:string,label:string,values:string,multi=false):Question => ({key,label,options:values.split("｜"),multi});

export function interview(base:Base, needs:readonly CareNeed[], a:Answers) {
  const has = (key:string,v:string) => a[key]?.includes(v);
  const trip = has("topics","就醫接送") || needs.includes("TRANSPORTATION") || base.transportation==="YES";
  const nursing = has("topics","到宅醫護") || needs.includes("HOME_MEDICAL_NURSING") || base.medicalNursing==="YES";
  const support = has("topics","喘息替手") || ["FAMILY_LIMITED","NO_CAREGIVER"].includes(base.caregiverSituation);
  const transfer = has("tasks","床椅移位") || ["WHEELCHAIR","BEDRIDDEN","NEEDS_ASSISTANCE"].includes(base.mobilityLevel);
  const daily = a.tasks?.length || needs.includes("HOME_CARE") || base.homeCare==="YES" || ["PARTIAL_ASSISTANCE","HIGH_ASSISTANCE","FULL_ASSISTANCE"].includes(base.dailyLivingLevel);
  const access = has("barrier","必須走樓梯") || has("barrier","電梯無法進輪椅");
  return [
    {title:"一、基本資料與訪談目的",fields:[
      q("source","填寫者","本人｜主要照顧者｜其他家人｜協助填寫者"),
      q("stage","目前進度","初次諮詢｜已申請待評估｜已評估待安排｜服務使用中｜希望重新評估"),
      q("topics","想優先討論的事","生活照顧｜到宅醫護｜就醫接送｜輔具與居家改善｜喘息替手｜費用與申請",true),
    ]},
    {title:"二、日常功能與照護需求",fields:[
      q("tasks","需要他人協助的活動","進食｜洗澡｜穿衣｜如廁｜床椅移位｜走動｜備餐｜用藥提醒｜外出",true),
      ...(daily?[q("help","日常協助頻率","每週幾次｜每日 1 次｜每日 2–3 次｜每日 4 次以上｜需持續有人在旁｜不固定")]:[]),
      ...(transfer?[q("transfer","目前床椅移位方式","自行移位｜需要旁人看顧｜需 1 人協助｜需 2 人以上協助｜使用移位設備｜目前未離床")]:[]),
      q("change","近期變化","大致穩定｜需要更多協助｜剛出院或準備出院｜所需協助減少"),
      ...(nursing?[q("clinical","希望向醫護人員諮詢","到宅看診｜護理需求｜出院後銜接｜用藥整理",true)]:[]),
      ...(trip?[q("purpose","外出目的","回診｜洗腎｜復健｜其他外出",true),
        q("frequency","預計外出頻率","每月不到 1 次｜每月 1–3 次｜每週 1 次｜每週 2 次｜每週 3 次｜每週 4 次以上｜不固定"),
        q("escort","接送協助","需輪椅車位｜需陪同者｜需回程安排｜需上下樓協助",true)]:[]),
    ]},
    {title:"三、家庭支持與人力缺口",fields:[
      q("carer","主要照顧人力","配偶｜子女｜其他親友｜受聘照顧者｜無固定人力",true),
      q("gap","照顧空檔","平日上午｜平日下午｜傍晚｜夜間｜週末｜暫無空檔",true),
      ...(a.gap?.some(v=>v!=="暫無空檔")?[q("days","每週約有幾天缺人","1 天｜2 天｜3 天｜4 天｜5 天｜6 天｜每天｜不固定")]:[]),
      ...(support || a.gap?.some(v=>v!=="暫無空檔")?[q("backup","臨時替手","有人可替班｜僅偶爾可替班｜目前無人替班｜希望討論喘息安排")]:[]),
    ]},
    {title:"四、居家環境與現有輔具",fields:[
      q("barrier","通行障礙","必須走樓梯｜電梯無法進輪椅｜門檻高差｜浴廁缺扶手｜走道狹窄｜暫無障礙",true),
      ...(access?[q("floor","需跨越的樓層","不足 1 層｜1 層｜2 層｜3 層｜4 層以上")]:[]),
      q("aids","目前使用的輔具","手杖｜助行器｜輪椅｜沐浴椅｜便盆椅｜移位設備｜照顧床｜目前未使用",true),
    ]},
    {title:"五、家庭希望達成的目標",fields:[
      q("short","短期優先事項","補足照顧空檔｜安排下一次就醫｜改善沐浴安全｜銜接出院照護｜釐清申請流程"),
      q("mid","中期目標","建立固定服務時段｜完成輔具試用｜改善居家動線｜建立替班安排"),
      q("long","長期方向","維持在家生活｜保留日常自主性｜維持照顧者休息時間｜再討論照顧場所"),
    ]},
    {title:"六、已用服務與待協調事項",fields:[
      q("current","正在使用的服務","居家照顧｜日間照顧｜居家醫護｜交通接送｜喘息服務｜輔具租借｜尚未使用",true),
      q("difference","安排和實際使用的落差","尚在等候｜次數不足｜時段不合｜費用負擔｜找不到服務單位｜目前符合需要",true),
      q("next","希望個管師協助","確認可用服務與額度｜媒合單位｜調整時段或頻率｜安排環境評估｜轉介照顧者支持｜說明其他資源",true),
    ]},
  ];
}

const exclusive = new Set(["暫無空檔","暫無障礙","目前未使用","尚未使用","目前符合需要","無固定人力"]);
export function toggleChoice(selected:string[], value:string) {
  if (selected.includes(value)) return selected.filter(v=>v!==value);
  return exclusive.has(value) ? [value] : [...selected.filter(v=>!exclusive.has(v)),value];
}

export function handoffText(base:Base, needs:readonly CareNeed[], answers:Answers, summary:CaseManagerSummaryModel, tools:string, detail="") {
  const groups = interview(base,needs,answers);
  const extras = [
    ["年齡區間："+labels[base.ageRange], "居住情況："+labels[base.livingSituation]],
    ["行動："+labels[base.mobilityLevel]+"；日常生活："+labels[base.dailyLivingLevel]],
    ["初評照顧者情況："+labels[base.caregiverSituation]], [], [],
    ["初評自述："+(Object.keys(services) as CareNeed[]).map(k=>careNeedLabels[k]+"（"+labels[base[services[k]]]+"）").join("、")],
  ];
  const missing:string[] = [];
  const sections = groups.flatMap(({title,fields},i)=>["",title,...extras[i],...fields.map(f=>{
    if (!answers[f.key]?.length) missing.push(f.label);
    return f.label+"："+(answers[f.key]?.join("、") || unknown);
  })]);
  const follow = [
    answers.gap?.some(x=>x!=="暫無空檔") && "確認空檔由誰支援、每週次數及無人替班時的備案。",
    answers.frequency?.length && "核對下一次就醫日期、去回程、陪同人力和乘車方式。",
    answers.floor?.length && "現場確認樓梯動線及上下樓協助方式。",
    (answers.tasks?.includes("床椅移位") || answers.transfer?.length) && "確認移位時所需協助人數及現有設備。",
    answers.difference?.includes("時段不合") && "比對現行班表與家庭可配合的替代時段。",
    "與本人和家屬確認首要目標、負責人及下次追蹤日期。",
  ].filter(Boolean);
  return ["Kareo｜個管師訪談準備報告",summary.generatedDate+"　家庭自述，尚待訪談核實",
    ...FORMAL_ASSESSMENT_REMINDER,"本報告不會自動送件。本摘要為初步預估，不代表正式資格或補助核定。",
    "","訪談重點（填寫者自述）",
    "優先討論："+(answers.topics?.join("、") || unknown),
    "眼前目標："+(answers.short?.join("、") || unknown),
    "希望協助："+(answers.next?.join("、") || unknown),
    ...sections,...(detail?["逐項使用情形（家庭自述）",detail]:[]),...(tools?["","家庭工具箱紀錄（自行規劃，非核定服務）",tools]:[]),
    "","建議個管師訪談時核對",...follow.map(t=>"• "+t),
    ...(missing.length?["補充資料待確認："+missing.join("、")]:[]),
    "","附錄｜Kareo 初評建議與制度說明",caseManagerSummaryText(summary)].join("\n");
}
