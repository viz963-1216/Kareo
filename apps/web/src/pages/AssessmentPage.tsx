import { GuidedAssessment, answerOptions } from "../assessment/GuidedAssessment";
import { Selections,useSelection } from "../family/Selection";
import { FamilySlot } from "../family/FamilyFlow";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { isSessionProblem, preciseLocationEnabled } from "../api";
import { localAnalysisMode } from "../demo";
import type { MockState } from "../api/mockScenarios";
import { buildAssessmentRequest } from "../assessment/assessmentRequest";
import { DraftBadge } from "../components/DraftBadge";
import { FormalAssessmentReminder } from "../components/FormalAssessmentReminder";
import { SessionProblem } from "../components/SessionProblem";
import { buildLocation, DISTRICTS, isServiceCity, SERVICE_CITIES, type Coordinates } from "../location/location";
import { useGeolocation } from "../location/useGeolocation";
import { useMockState } from "../session/useMockState";
import type { AssessmentRequest, DisabilityCertificate, IncomeCategory, YesNoUnknown } from "../types/api";

export interface AssessmentForm {
  ageRange: AssessmentRequest["ageRange"];
  /** "" = 其他縣市／不提供位置 */
  city: string;
  /** "" = 只提供縣市 */
  district: string;
  coords: Coordinates | null;
  /** Browser-only analysis; kept in this tab, never an API payload field. */
  residenceAddress?: string;
  livingSituation: AssessmentRequest["livingSituation"];
  caregiverSituation: AssessmentRequest["caregiverSituation"];
  mobilityLevel: AssessmentRequest["mobilityLevel"];
  dailyLivingLevel: AssessmentRequest["dailyLivingLevel"];
  homeCare: YesNoUnknown;
  medicalNursing: YesNoUnknown;
  assistiveDevice: YesNoUnknown;
  transportation: YesNoUnknown;
  disabilityCertificate: DisabilityCertificate;
  incomeCategory: IncomeCategory;
  freeText: string;
}

export interface AssessmentSubmission {
  request: AssessmentRequest;
  form: AssessmentForm;
  mockState?: MockState;
}

interface Props {
  sessionId: string;
  initialForm: AssessmentForm;
  onSubmit: (submission: AssessmentSubmission) => Promise<void>;
}

type FormKey = Exclude<keyof AssessmentForm, "coords">;
type LocationErrors = Partial<Record<"city" | "district", string>>;

const option = (value: string, label: string) => <option key={value} value={value}>{label}</option>;
const FREE_TEXT_MAX = 500;

export function AssessmentPage({ sessionId, initialForm, onSubmit }: Props) {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const mockState = useMockState();
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<unknown>(null);
  const [guided, setGuided] = useState(localAnalysisMode && !routerLocation.state?.focus && !routerLocation.state?.step);
  const [original, setForm] = useState<AssessmentForm>(initialForm);
  const {picks,edit}=useSelection();
  const chosen=localAnalysisMode ? Object.keys(picks) : [];
  const home=chosen.some(v=>v!=="交通接送");
  const trip=chosen.includes("交通接送");
  const form:AssessmentForm={...original,
    homeCare:home && original.homeCare==="UNKNOWN"?"YES":original.homeCare,
    transportation:trip && original.transportation==="UNKNOWN"?"YES":original.transportation};
  const conflict=(home && original.homeCare==="NO") || (trip && original.transportation==="NO");
  const [locationErrors, setLocationErrors] = useState<LocationErrors>({});
  const [showLocationNotice, setShowLocationNotice] = useState(false);
  const [step, setStep] = useState<1 | 2>((routerLocation.state as { step?: number } | null)?.step === 2 ? 2 : 1);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const previousStep = useRef(step);
  const geolocation = useGeolocation();
  const cityRef = useRef<HTMLSelectElement>(null);
  const districtRef = useRef<HTMLSelectElement>(null);
  const submitting = useRef(false);

  const set = (key: FormKey, value: string) => {
    if(value!=="YES" && ((key==="homeCare" && home) || (key==="transportation" && trip))){
      if(!confirm("服務選項與已加入的需求不同。要移除對應的工具箱需求並採用新回答嗎？")) return;
      for(const name of chosen) if((key==="transportation")===(name==="交通接送")) edit(name);
    }
    setForm(current=>({...current,[key]:value}));
  };

  // 「補充位置」 on the result/recommendation page returns here with the answers kept (D-13b).
  useEffect(() => {
    if ((routerLocation.state as { focus?: string } | null)?.focus === "location") cityRef.current?.focus();
  }, [routerLocation.state]);

  useEffect(() => {
    if (geolocation.state.status === "success") {
      const { coords } = geolocation.state;
      setForm((current) => ({ ...current, coords }));
    }
  }, [geolocation.state]);

  useEffect(() => {
    if (previousStep.current !== step) { headingRef.current?.focus(); previousStep.current = step; }
    if (step === 1 && locationErrors.city) cityRef.current?.focus();
    if (step === 1 && locationErrors.district) districtRef.current?.focus();
  }, [step, locationErrors]);
  useEffect(() => { if (status === "error") errorRef.current?.focus(); }, [status]);

  function changeCity(city: string) {
    setLocationErrors({});
    setForm((current) => ({
      ...current,
      city,
      district: isServiceCity(city) && DISTRICTS[city].includes(current.district) ? current.district : "",
    }));
  }

  function stopUsingCurrentLocation() {
    geolocation.clear();
    setShowLocationNotice(false);
    setLocationErrors({});
    setForm((current) => ({ ...current, coords: null }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    let built = buildLocation({ city: form.city, district: form.district, coords: form.coords });
    if (!built.ok) {
      setLocationErrors({ [built.field]: built.message });
      setStep(1);
      return;
    }
    if (localAnalysisMode && form.residenceAddress?.trim() && (!form.city || !form.district)) {
      setLocationErrors({ [!form.city ? "city" : "district"]: "填寫地址時，請先選擇縣市與行政區；也可清空地址，只用行政區推薦。" });
      setStep(1);
      return;
    }
    setLocationErrors({});
    if((guided || step===2) && conflict) { document.querySelector<HTMLElement>(".assessment-form")?.scrollIntoView(); return; }
    if (!guided && step === 1) { setError(null); setStatus("idle"); setStep(2); return; }
    submitting.current = true;
    setStatus("loading");
    setError(null);
    try {
      if (localAnalysisMode && form.residenceAddress?.trim()) {
        if (!form.city || !form.district) throw new Error("填寫居住地址時，請先選擇縣市與行政區；也可清空地址，只依行政區推薦。");
        const { resolveResidence } = await import("../location/residence");
        let coords: Coordinates | null;
        try { coords = await resolveResidence(form.city, form.district, form.residenceAddress); }
        catch { throw new Error("門牌資料暫時無法載入，請稍後重試，或清空地址改用行政區推薦。"); }
        if (!coords) throw new Error("查無可確認的門牌位置，請確認縣市、行政區及路名／門牌號碼；也可清空地址，改用行政區隨機推薦。");
        built = { ok: true, location: { precision: "EXACT", city: form.city as "臺北市" | "新北市", district: form.district, ...coords } };
      }
      await onSubmit({
        request: buildAssessmentRequest(sessionId, form, built.location),
        form,
        mockState,
      });
      navigate("/result");
    } catch (reason) {
      setStatus("error");
      setError(reason);
    } finally {
      submitting.current = false;
    }
  }

  const select = (label: string, key: FormKey, values: [string, string][], hint?: string) => (
    <label>
      {label}
      <select aria-describedby={hint ? key + "-hint" : undefined} value={form[key]} onChange={(event) => set(key, event.target.value)}>
        {values.map(([value, text]) => option(value, text))}
      </select>
      {hint && <span aria-hidden="true" className="field-hint" id={key + "-hint"}>{hint}</span>}
    </label>
  );
  const yesNo: [string, string][] = [["YES", "是"], ["NO", "否"], ["UNKNOWN", "不確定"]];
  const districts = isServiceCity(form.city) ? DISTRICTS[form.city] : [];
  const geo = geolocation.state;
  const errorMessage = error instanceof Error ? error.message : "評估暫時無法完成，請稍後再試或聯絡 1966。";

  const locationFields = (<fieldset className="location-fieldset" id="location">
          <legend className={guided?"visually-hidden":undefined}>居住地（選填）</legend>
          <p className="field-hint full-row" id="location-hint">
            {localAnalysisMode ? "只查台北市和新北市。住其他地方或不想填，也能看建議。" : "提供縣市與行政區，可取得服務範圍相符的推薦。不提供也能完成評估。其他縣市請選「其他縣市／不提供位置」。"}
          </p>
          <label>
            縣市
            <select
              ref={cityRef}
              value={form.city}
              onChange={(event) => changeCity(event.target.value)}
              aria-describedby={locationErrors.city ? "city-error location-hint" : "location-hint"}
              aria-invalid={Boolean(locationErrors.city)}
            >
              {option("", guided ? "先不填" : "其他縣市／不提供位置")}
              {SERVICE_CITIES.map((city) => option(city, city))}
            </select>
            {locationErrors.city && <span className="field-error" id="city-error">{locationErrors.city}</span>}
          </label>
          <label>
            行政區
            <select
              ref={districtRef}
              value={form.district}
              disabled={!districts.length}
              onChange={(event) => { setLocationErrors({}); set("district", event.target.value); }}
              aria-describedby={locationErrors.district ? "district-error" : undefined}
              aria-invalid={Boolean(locationErrors.district)}
            >
              {option("", districts.length ? "不選行政區（只提供縣市）" : "請先選擇縣市")}
              {districts.map((district) => option(district, district))}
            </select>
            {locationErrors.district && <span className="field-error" id="district-error">{locationErrors.district}</span>}
          </label>

          {localAnalysisMode && (!guided || !!form.district || !!form.residenceAddress) && <details className="full-row" open={!!initialForm.residenceAddress}>
            <summary>依住址距離排序（選填）</summary>
            <label>居住地址（選填，路名與門牌號碼）
            <input type="text" value={form.residenceAddress ?? ""} maxLength={150} autoComplete="off"
              onChange={event => set("residenceAddress", event.target.value)} aria-describedby="residence-hint" />
            <span className="field-hint" id="residence-hint">完整住址只在同縣市、同行政區的單位中依直線距離排序；只選行政區則隨機推薦同區輔具店面或服務範圍已確認的居家單位，同次評估不重抽。住址只留在本分頁，重新整理或重新開始即清除，不需填樓層或房號。</span>
            <span className="field-hint">門牌座標來源：臺北市政府民政局（2026-10-02）、新北市政府民政局（11509）；依政府資料開放授權條款利用。資料可能有誤差或缺漏。</span>
          </label></details>}

          {preciseLocationEnabled && (
            <div className="gps-box full-row">
              {form.coords ? (
                <>
                  <p role="status">已取得目前位置，只用來計算與服務單位的直線距離。仍請選擇縣市與行政區，用來比對服務範圍。</p>
                  <button type="button" className="button secondary" onClick={stopUsingCurrentLocation}>不使用目前位置</button>
                </>
              ) : geo.status === "requesting" ? (
                <p className="loading" role="status">正在向瀏覽器取得位置，請在瀏覽器提示中選擇是否允許。</p>
              ) : showLocationNotice ? (
                <section className="location-notice" aria-labelledby="location-notice-heading">
                  <h3 id="location-notice-heading">使用目前位置前請先確認 <DraftBadge /></h3>
                  <ul>
                    <li>提供目前位置是選填。我們只用它計算您與服務單位的直線距離，讓推薦依距離排序。</li>
                    <li>您也可以只選縣市與行政區，或完全不提供位置；仍然可以完成評估並看到服務建議。</li>
                    <li>位置會取約略值（約 100 公尺範圍）保存，與評估資料一起在最後使用後 90 天刪除，不會提供給服務單位或其他公司。</li>
                    <li>您可以隨時在瀏覽器設定中關閉定位權限。</li>
                  </ul>
                  <div className="button-row">
                    <button type="button" className="button primary" onClick={() => { setShowLocationNotice(false); geolocation.request(); }}>我了解，取得目前位置</button>
                    <button type="button" className="button secondary" onClick={() => setShowLocationNotice(false)}>先不要</button>
                  </div>
                </section>
              ) : (
                <>
                  {"message" in geo && <p className="error" role="alert">{geo.message}</p>}
                  <button type="button" className="button secondary" onClick={() => setShowLocationNotice(true)}>
                    {geo.status === "idle" ? "使用目前位置（選填）" : "再試一次使用目前位置"}
                  </button>
                </>
              )}
            </div>
          )}
        </fieldset>);
  const benefitFields = (<fieldset>
          <legend className={guided?"visually-hidden":undefined}>補助與自付估算資訊（選填）</legend>
          <label>
            有身心障礙證明嗎？
            <select
              value={form.disabilityCertificate}
              onChange={(event) => set("disabilityCertificate", event.target.value)}
              aria-describedby="disability-certificate-hint"
            >
              {option("YES", "是")}
              {option("NO", "否")}
              {option("UNKNOWN", "不確定")}
            </select>
            <span className="field-hint" id="disability-certificate-hint">只用來顯示您可能適用的補助</span>
          </label>
          <label>
            家裡有下列哪一種身分或補助？
            <select
              value={form.incomeCategory}
              onChange={(event) => set("incomeCategory", event.target.value)}
              aria-describedby="income-category-hint"
            >
              {option("LOW_INCOME", "低收入戶")}
              {option("MIDDLE_LOW_INCOME", "中低收入戶")}
              {option("ALLOWANCE", "領有中低收入老人生活津貼或身心障礙者生活補助")}
              {option("GENERAL", "以上皆非")}
              {option("UNKNOWN", "不確定")}
            </select>
            <span className="field-hint" id="income-category-hint">只用來估算您可能要自付的金額，不需要提供證明</span>
          </label>
        </fieldset>);
  if (guided) return <GuidedAssessment form={form} set={set} chosen={chosen}
    completeForm={()=>{setGuided(false);setStep(1);setError(null);setStatus("idle");}}
    locationFields={locationFields} benefitFields={benefitFields}
    conflict={conflict} submit={handleSubmit} busy={status==="loading"}
    failure={status==="error" ? errorMessage : null} />;

  return (
    <main id="main-content" className="content">
      <p className="eyebrow">免費初步評估</p>
      <h1 ref={headingRef} tabIndex={-1}>{step === 1 ? "告訴我們目前的照護情況" : "整理可能需要的服務"}</h1>
      <nav className="assessment-progress" aria-label="初步評估進度">
        <p>第 {step} 步，共 2 步</p>
        <progress value={step} max={2} aria-label="目前填答步驟" />
        <ol><li aria-current={step === 1 ? "step" : undefined}>1. 照護與居住狀況</li><li aria-current={step === 2 ? "step" : undefined}>2. 服務需求與補助背景</li></ol>
      </nav>
      <p>請依自己或家人的實際狀況填寫；初始選項為「不確定」。上一步、下一步會保留本次回答，重新整理則會清除。</p>
      <FormalAssessmentReminder />
      <FamilySlot />
      <Selections />
      {conflict && <p role="alert">選取的需求與第二步的「否」不同。請移除需求或修改服務選項，原回答已保留。</p>}
      <form className="assessment-form" onSubmit={handleSubmit} aria-busy={status === "loading"} noValidate>
        {step === 1 && <>
        <fieldset>
          <legend>基本狀況</legend>
          {select("年齡範圍", "ageRange", answerOptions.ageRange)}
          {select("居住情況", "livingSituation", answerOptions.livingSituation)}
          {select("照顧者情況", "caregiverSituation", answerOptions.caregiverSituation)}
        </fieldset>

        {locationFields}

        <fieldset>
          <legend>日常活動</legend>
          {select("行動狀況", "mobilityLevel", answerOptions.mobilityLevel)}
          {select("日常生活協助程度", "dailyLivingLevel", answerOptions.dailyLivingLevel)}
        </fieldset>
        </>}
        {step === 2 && <>
        {benefitFields}
        <fieldset>
          <legend>可能需要的服務</legend>
          {["NO_CAREGIVER","FAMILY_LIMITED"].includes(form.caregiverSituation) && <p className="field-hint">照顧人手有限，可先想想哪些時段缺人。看完初評後，可在個管師報告補充替班需求。</p>}
          {["WHEELCHAIR","NEEDS_ASSISTANCE","BEDRIDDEN"].includes(form.mobilityLevel) && <p className="field-hint">移動需要協助時，也可以考慮就醫接送與輔具。詳細出入動線可在初評後再填。</p>}
          {!!chosen.length && <p>已帶入 {chosen.join("、")}。若無此需求，請在上方移除。</p>}
          {select("居家照顧", "homeCare", yesNo, "例如洗澡、穿衣或準備餐點需要幫忙。")}
          {select("居家醫療／護理", "medicalNursing", yesNo, "例如希望醫師或護理師到家中提供照護。")}
          {select("輔具", "assistiveDevice", yesNo, "例如需要助行器、輪椅或浴室扶手。")}
          {select("長照交通", "transportation", yesNo, "例如就醫或復健時需要接送。")}
        </fieldset>
        {!localAnalysisMode && <label>
          其他想補充的情況（選填，最多 {FREE_TEXT_MAX} 字）
          <textarea value={form.freeText} readOnly={localAnalysisMode} maxLength={FREE_TEXT_MAX} onChange={(event) => set("freeText", event.target.value)} rows={4} aria-describedby="free-text-hint" />
          <span className="field-hint" id="free-text-hint">{localAnalysisMode ? "此版本只使用上方選項分析需求，不蒐集自由文字。" : "請勿填寫身分證字號、病歷或金融資料。"}</span>
        </label>}
        {localAnalysisMode && <p className="field-hint">只使用上方選項整理資訊，不蒐集自由文字、姓名或電話。</p>}
        </>}
        {status === "error" && (isSessionProblem(error)
          ? <SessionProblem message={errorMessage} />
          : <p ref={errorRef} tabIndex={-1} className="error" role="alert">{errorMessage} 您填寫的內容仍保留，可以直接再送出一次。</p>)}
        {status === "loading" && <p className="loading" role="status">正在依目前資料整理初步結果，請稍候。</p>}
        <div className="button-row assessment-actions">
          {step === 2 && <button className="button secondary" type="button" disabled={status === "loading"} onClick={() => { setError(null); setStatus("idle"); setStep(1); }}>上一步：修改照護狀況</button>}
          <button className="button primary" type="submit" disabled={status === "loading"}>{status === "loading" ? "正在整理初步結果…" : step === 1 ? "下一步：服務需求" : "查看初步結果"}</button>
        </div>
      </form>
    </main>
  );
}
