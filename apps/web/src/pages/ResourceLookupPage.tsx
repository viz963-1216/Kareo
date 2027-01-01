import { assistiveProgramLabels, resourceServices } from "../resources/publicInfo";
import { localAnalysisMode } from "../demo";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { api, ApiError, apiMode } from "../api";
import { RESOURCE_LOOKUP_MOCK_SCENARIOS, type ResourceLookupMockScenario } from "../api/mockScenarios";
import { DISTRICTS, isServiceCity } from "../location/location";
import { OFFICIAL_CARE_MAP_URL } from "../externalServices";
import { ProviderPhone } from "../components/ProviderPhone";
import {
  buildResourceLookupRequest,
  changeAreaFilter,
  changeLookupCity,
  changeResourceCategory,
  lookupFormFromParams,
  lookupPageFromParams,
  lookupParams,
  initialLookupForm,
  previousLookupPage,
  withIncludeUnconfirmed,
  type LookupCity,
  type LookupForm,
} from "../resources/resourceLookup";
import type {
  RecommendationServiceType,
  ResourceCategory,
  ResourceLookupItem,
  ResourceLookupResponse,
} from "../types/api";

const serviceLabels: Record<RecommendationServiceType, string> = {
  HOME_CARE: "居家照顧",
  HOME_MEDICAL_NURSING: "居家醫療與護理",
  ASSISTIVE_DEVICE: "輔具",
};

const resourceLabels: Record<ResourceCategory, string> = {
  SERVICE_PROVIDER: "服務單位",
  ASSISTIVE_DEVICE_CENTER: "輔具資源中心",
};

function safeHttpUrl(value: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? value : undefined;
  } catch {
    return undefined;
  }
}

type LookupState =
  | { status: "idle" | "loading" }
  | { status: "success" | "empty"; response: ResourceLookupResponse }
  | { status: "unsupported-city" }
  | { status: "error"; message: string };

function readMockScenario(value: string | null): ResourceLookupMockScenario | undefined {
  return RESOURCE_LOOKUP_MOCK_SCENARIOS.find((scenario) => scenario === value) as ResourceLookupMockScenario | undefined;
}

function ResourceCard({ item, from }: { item: ResourceLookupItem; from: string }) {
  const websiteUrl = safeHttpUrl(item.website);
  const mapsUrl = safeHttpUrl(item.googleMapsUrl);

  return (
    <article className="resource-card" aria-labelledby={`resource-${item.id}`}>
      <p className="provider-type">{resourceLabels[item.resourceCategory]}</p>
      <h3 id={`resource-${item.id}`}>{item.name}</h3>
      <dl className="provider-details">
        <div><dt>服務</dt><dd>{resourceServices(item.resourceCategory, item.services.map(service => serviceLabels[service]), item.publicInfo)}</dd></div>
        <div><dt>所在地</dt><dd>{item.city} {item.district}</dd></div>
        <div><dt>地址</dt><dd>{item.address}</dd></div>
        <div><dt>電話</dt><dd><ProviderPhone phone={item.phone} /></dd></div>
      </dl>
      {item.publicInfo && <><p>{item.publicInfo.assistivePrograms.map(p => assistiveProgramLabels[p]).join("／")}</p>{item.publicInfo.notice && <p className="field-hint">{item.publicInfo.notice}</p>}<p className="field-hint">查核：{item.publicInfo.checkedAt} · <a href={safeHttpUrl(item.publicInfo.sourceUrl)} target="_blank" rel="noopener noreferrer">官方資料來源（開啟新分頁）</a></p></>}
      <p className="verification-note">{item.verified ? "平台已確認基本資料" : "基本資料尚未經平台確認"}；此標示不代表政府認證。</p>
      {item.serviceAreaStatus === "UNCONFIRMED" && item.resourceCategory !== "ASSISTIVE_DEVICE_CENTER" && <p className="area-status unconfirmed">服務範圍待確認，請洽機構</p>}
      {item.contractRegions.length > 0 && (
        <ul className="contract-region-list" aria-label="特約縣市">
          {item.contractRegions.map((region) => <li key={`${region.city}-${region.serviceType}`}>列於{region.city}輔具特約廠商名單</li>)}
        </ul>
      )}
      <div className="card-actions">
        <Link className="button primary" to={`/providers/${encodeURIComponent(item.id)}`} state={{ from, source: "resource-lookup" }}>查看詳細資料</Link>
        {websiteUrl && <a className="button secondary" href={websiteUrl} target="_blank" rel="noopener noreferrer">官方網站（開啟新分頁）</a>}
        {mapsUrl && <a className="button secondary" href={mapsUrl} target="_blank" rel="noopener noreferrer">Google Maps（開啟新分頁）</a>}
      </div>
      {!websiteUrl && <p className="field-hint">未提供可使用的官方網站連結。</p>}
      {!mapsUrl && <p className="field-hint">地圖連結暫時無法使用，請洽機構確認。</p>}
    </article>
  );
}

export function ResourceLookupPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const [form, setForm] = useState<LookupForm>(() => lookupFormFromParams(searchParams));
  const submittedForm = useMemo(() => lookupFormFromParams(searchParams), [searchParams]);
  const page = lookupPageFromParams(searchParams);
  const [state, setState] = useState<LookupState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);
  const mockScenario = apiMode === "mock" ? readMockScenario(searchParams.get("lookupMock")) : undefined;
  const districts = useMemo(() => isServiceCity(form.city) ? DISTRICTS[form.city] : [], [form.city]);
  const returnParams = lookupParams(submittedForm, page);
  if (apiMode === "mock" && mockScenario) returnParams.set("lookupMock", mockScenario);
  const from = location.pathname + (returnParams.size ? `?${returnParams.toString()}` : "");

  useEffect(() => { setForm(submittedForm); }, [submittedForm]);

  function applyQuery(nextForm: LookupForm, nextPage = 1) {
    const params = lookupParams(nextForm, nextPage);
    if (apiMode === "mock" && mockScenario) params.set("lookupMock", mockScenario);
    if (params.toString() === searchParams.toString()) setAttempt(value => value + 1);
    else setSearchParams(params);
  }

  useEffect(() => {
    const request = buildResourceLookupRequest(submittedForm, page);
    if (!request) {
      setState({ status: "unsupported-city" });
      return;
    }
    let active = true;
    setState({ status: "loading" });
    const effectiveMockScenario = mockScenario === "service-area" && request.includeUnconfirmed
      ? "service-area-unconfirmed"
      : mockScenario === "service-area-unconfirmed" && !request.includeUnconfirmed
        ? "service-area"
        : mockScenario;
    api.getProviders(request, effectiveMockScenario).then((response) => {
      if (active) setState({ status: response.items.length ? "success" : "empty", response });
    }).catch((reason) => {
      if (!active) return;
      const message = reason instanceof ApiError || reason instanceof Error
        ? reason.message
        : "目前無法取得長照資源，請稍後再試或聯絡 1966。";
      setState({ status: "error", message });
    });
    return () => { active = false; };
  }, [submittedForm, page, mockScenario, attempt]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyQuery(form);
  }

  function setIncludeUnconfirmed(includeUnconfirmed: boolean) {
    const nextForm = withIncludeUnconfirmed(submittedForm, includeUnconfirmed);
    applyQuery(nextForm);
  }

  return (
    <main id="main-content" className="content resource-lookup-page" aria-busy={state.status === "loading"}>
      <p className="eyebrow">公開資訊查詢</p>
      <h1>查詢長照資源</h1>
      <p className="lead">不需先做評估，即可查詢 Kareo 收錄的雙北服務單位與公共資源。</p>
      <p className="field-hint">{localAnalysisMode ? "查詢結果僅供聯絡與資訊參考，不代表能到府服務。請直接洽詢單位或 1966 確認可提供的服務。" : "查詢結果僅供聯絡與資訊參考，不代表能到府服務。若要提出媒合需求，請先完成免費評估。"}</p>

      <form className="resource-filter-form" onSubmit={submit}>
        <fieldset>
          <legend>篩選條件</legend>
          <label>
            資源類別
            <select value={form.resourceCategory} onChange={(event) => {
              const resourceCategory = event.target.value as LookupForm["resourceCategory"];
              setForm((current) => changeResourceCategory(current, resourceCategory));
            }}>
              <option value="">全部資源</option>
              <option value="SERVICE_PROVIDER">服務單位</option>
              <option value="ASSISTIVE_DEVICE_CENTER">輔具資源中心</option>
            </select>
          </label>
          <label>
            服務類別
            <select
              value={form.serviceType}
              disabled={form.resourceCategory === "ASSISTIVE_DEVICE_CENTER"}
              aria-describedby={form.resourceCategory === "ASSISTIVE_DEVICE_CENTER" ? "center-service-hint" : undefined}
              onChange={(event) => setForm((current) => ({ ...current, serviceType: event.target.value as LookupForm["serviceType"], assistiveProgram: event.target.value === "ASSISTIVE_DEVICE" || event.target.value === "" ? current.assistiveProgram : "" }))}
            >
              <option value="">全部服務</option>
              {Object.entries(serviceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            {form.resourceCategory === "ASSISTIVE_DEVICE_CENTER" && <span id="center-service-hint" className="field-hint">輔具資源中心不適用服務類別篩選。</span>}
          </label>
          <label>
            輔具分類
            <select value={form.assistiveProgram} disabled={form.resourceCategory === "ASSISTIVE_DEVICE_CENTER" || !!form.serviceType && form.serviceType !== "ASSISTIVE_DEVICE"} onChange={event => setForm(current => ({ ...current, assistiveProgram: event.target.value as LookupForm["assistiveProgram"] }))}>
              <option value="">全部輔具分類</option>
              <option value="PURCHASE">輔具購置（長照／身障）</option>
              <option value="SMART_TECH">智慧科技輔具</option>
            </select>
            <span className="field-hint">依臺北市社會局官方名冊分類；特約與補助資格仍依核定規定。</span>
          </label>
          <label>
            縣市
            <select id="resource-city" value={form.city} onChange={(event) => {
              const city = event.target.value as LookupCity;
              setForm((current) => changeLookupCity(current, city));
            }}>
              <option value="">不限縣市</option>
              <option value="臺北市">臺北市</option>
              <option value="新北市">新北市</option>
              <option value="OTHER">其他縣市</option>
            </select>
          </label>
          <label>
            行政區
            <select value={form.district} disabled={!isServiceCity(form.city)} onChange={(event) => setForm((current) => ({ ...current, district: event.target.value }))}>
              <option value="">不限行政區</option>
              {districts.map((district) => <option key={district} value={district}>{district}</option>)}
            </select>
          </label>
          <label>
            地區篩選方式
            <select value={form.areaFilter || "LOCATED_IN"} disabled={!isServiceCity(form.city) || form.resourceCategory === "ASSISTIVE_DEVICE_CENTER"} aria-describedby="area-filter-hint" onChange={(event) => {
              const areaFilter = event.target.value as LookupForm["areaFilter"];
              setForm((current) => changeAreaFilter(current, areaFilter));
            }}>
              <option value="LOCATED_IN">依機構所在地</option>
              <option value="SERVICE_AREA">依已確認服務範圍</option>
            </select>
            <span id="area-filter-hint" className="field-hint">{form.resourceCategory === "ASSISTIVE_DEVICE_CENTER" ? "輔具資源中心依所在地查詢，不套用到府服務範圍。" : "所在地是機構地址；依服務範圍查詢時，機構可能位於其他行政區，待確認者預設不列入。"}</span>
          </label>
          <label className="full-row">
            名稱關鍵字
            <input type="search" maxLength={50} value={form.q} onChange={(event) => setForm((current) => ({ ...current, q: event.target.value }))} placeholder="輸入機構或資源名稱" />
          </label>
        </fieldset>
        <div className="button-row">
          <button className="button primary" type="submit" disabled={state.status === "loading"}>查詢</button>
          <button className="button secondary" type="button" onClick={() => { setForm(initialLookupForm); applyQuery(initialLookupForm); }}>清除條件</button>
        </div>
      </form>

      {state.status === "loading" && <section className="loading" role="status">正在查詢長照資源，請稍候。</section>}
      {state.status === "unsupported-city" && (
        <section className="panel empty-state" role="status">
          <h2>Kareo 提供臺北市、新北市的服務查詢</h2>
          <p>其他縣市可查詢<a href={OFFICIAL_CARE_MAP_URL} target="_blank" rel="noopener noreferrer">衛福部長照服務地圖（另開新分頁）</a>，或<a href="tel:1966">撥打長照專線 1966</a>。</p>
        </section>
      )}
      {state.status === "error" && (
        <section className="error" role="alert"><h2>暫時無法取得資料</h2><p>{state.message}</p><button className="button secondary" type="button" onClick={() => setAttempt((value) => value + 1)}>再試一次</button></section>
      )}
      {(state.status === "success" || state.status === "empty") && (
        <section className="resource-results" aria-live="polite">
          <h2>查詢結果</h2>
          <p className="result-count">目前收錄符合條件 {state.response.totalCount} 筆</p>
          <div className="resource-notice"><p>{state.response.notice}</p></div>
          {state.response.appliedFilters.areaFilter === "SERVICE_AREA"
            && typeof state.response.unconfirmedCount === "number"
            && state.response.unconfirmedCount > 0 && (
              <label className="checkbox unconfirmed-toggle">
                <input
                  type="checkbox"
                  checked={submittedForm.includeUnconfirmed}
                  onChange={(event) => setIncludeUnconfirmed(event.target.checked)}
                />
                一併顯示服務範圍待確認的 {state.response.unconfirmedCount} 家
              </label>
            )}
          {state.status === "success" && (
            (() => {
              const serviceAreaLookup = state.response.appliedFilters.areaFilter === "SERVICE_AREA";
              const verifiedItems = state.response.items.filter(item => !serviceAreaLookup || item.serviceAreaStatus !== "UNCONFIRMED");
              const unconfirmedItems = serviceAreaLookup ? state.response.items.filter(item => item.serviceAreaStatus === "UNCONFIRMED") : [];
              return (
                <>
                  {verifiedItems.length > 0 && (
                    <section className="resource-group" aria-labelledby="verified-resource-heading">
                      <h3 id="verified-resource-heading">{serviceAreaLookup ? "已確認服務範圍" : "資源列表"}</h3>
                      <div className="resource-grid">
                        {verifiedItems.map((item) => <ResourceCard key={item.id} item={item} from={from} />)}
                      </div>
                    </section>
                  )}
                  {unconfirmedItems.length > 0 && (
                    <section className="resource-group unconfirmed-group" aria-labelledby="unconfirmed-resource-heading">
                      <h3 id="unconfirmed-resource-heading">服務範圍待確認</h3>
                      <p>以下機構的服務範圍尚待確認，請直接洽詢機構。</p>
                      <div className="resource-grid">
                        {unconfirmedItems.map((item) => <ResourceCard key={item.id} item={item} from={from} />)}
                      </div>
                    </section>
                  )}
                </>
              );
            })()
          )}
          {state.status === "empty" && <div className="panel empty-state" role="status"><p>目前沒有符合條件的資源，請調整篩選條件。</p></div>}
          <nav className="pagination" aria-label="查詢結果分頁">
            <button className="button secondary" type="button" disabled={state.response.page <= 1} onClick={() => applyQuery(submittedForm, previousLookupPage(page))}>上一頁</button>
            <span>
              第 {state.response.page} 頁
              {state.response.totalCount > 0 && `，共 ${Math.max(1, Math.ceil(state.response.totalCount / state.response.pageSize))} 頁`}
            </span>
            <button
              className="button secondary"
              type="button"
              disabled={state.response.page * state.response.pageSize >= state.response.totalCount}
              onClick={() => applyQuery(submittedForm, page + 1)}
            >下一頁</button>
          </nav>
        </section>
      )}
    </main>
  );
}
