import { useEffect, useState, useRef, type FormEvent, type ReactNode } from 'react';
import type { AssessmentForm } from '../pages/AssessmentPage';
import { FamilySlot } from '../family/FamilyFlow';
import { Selections } from '../family/Selection';

const prompts = {
  ageRange: '的年齡範圍是？',
  livingSituation: '平常和誰住？',
  caregiverSituation: '平常有誰能幫忙照顧？',
  mobilityLevel: '現在走動方便嗎？',
  dailyLivingLevel: '吃飯、穿衣或洗澡時，需要多少幫忙？',
};
type Field = keyof typeof prompts;
export const answerOptions: Record<Field, [string, string][]> = {
  ageRange: [
    ['UNDER_50', '未滿 50 歲'],
    ['50_64', '50–64 歲'],
    ['65_74', '65–74 歲'],
    ['75_84', '75–84 歲'],
    ['85_PLUS', '85 歲以上'],
    ['UNKNOWN', '不確定'],
  ],
  livingSituation: [
    ['ALONE', '獨居'],
    ['WITH_FAMILY', '與家人同住'],
    ['WITH_CAREGIVER', '與照顧者同住'],
    ['INSTITUTION', '機構居住'],
    ['OTHER', '其他'],
    ['UNKNOWN', '不確定'],
  ],
  caregiverSituation: [
    ['NO_CAREGIVER', '目前沒有照顧者'],
    ['FAMILY_AVAILABLE', '家人可協助'],
    ['FAMILY_LIMITED', '家人協助有限'],
    ['PAID_CAREGIVER', '有付費照顧者'],
    ['OTHER', '其他'],
    ['UNKNOWN', '不確定'],
  ],
  mobilityLevel: [
    ['INDEPENDENT', '可自行行動'],
    ['NEEDS_ASSISTANCE', '需要協助'],
    ['WHEELCHAIR', '使用輪椅'],
    ['BEDRIDDEN', '長時間臥床'],
    ['UNKNOWN', '不確定'],
  ],
  dailyLivingLevel: [
    ['INDEPENDENT', '可自行完成'],
    ['PARTIAL_ASSISTANCE', '部分需要協助'],
    ['HIGH_ASSISTANCE', '大部分需要協助'],
    ['FULL_ASSISTANCE', '完全需要協助'],
    ['UNKNOWN', '不確定'],
  ],
};
const services = [
  ['homeCare', '洗澡、穿衣或準備餐點需要幫忙'],
  ['medicalNursing', '希望醫師或護理師到家裡照護'],
  ['assistiveDevice', '需要助行器、輪椅或浴室扶手'],
  ['transportation', '就醫或復健需要接送'],
] as const;
type Props = {
  form: AssessmentForm;
  set: (key: Field | (typeof services)[number][0], value: string) => void;
  chosen: string[];
  completeForm: () => void;
  locationFields: ReactNode;
  benefitFields: ReactNode;
  conflict: boolean;
  busy: boolean;
  failure: string | null;
  submit: (event: FormEvent) => Promise<void>;
};

export function GuidedAssessment({
  form,
  set,
  chosen,
  completeForm,
  locationFields,
  benefitFields,
  conflict,
  busy,
  failure,
  submit,
}: Props) {
  const [index, move] = useState(0);
  const [who, identify] = useState('');
  const [support, askSupport] = useState(false);
  const [benefits, askBenefits] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const error = useRef<HTMLParagraphElement>(null);
  const fields: Field[] = support
    ? ['caregiverSituation', 'ageRange', 'livingSituation', 'mobilityLevel', 'dailyLivingLevel']
    : ['ageRange', 'livingSituation', 'caregiverSituation', 'mobilityLevel', 'dailyLivingLevel'];
  const field = fields[index - 2] as Field | undefined;
  const last = fields.length + 2;
  const person = who === '我自己' ? '您' : who || '家人';
  const title =
    index === 0
      ? '今天想幫誰了解長照？'
      : index === 1
        ? '目前最想解決哪些困難？'
        : field
          ? (field === 'caregiverSituation' || field === 'dailyLivingLevel' ? '' : person) + prompts[field]
          : '想找哪個地區的服務？';
  useEffect(() => {
    heading.current?.focus();
    heading.current?.closest('form')?.scrollIntoView?.({ block: 'start' });
  }, [index]);
  useEffect(() => {
    if (failure) error.current?.focus();
  }, [failure]);
  const needs = services.filter(([key]) => form[key] === 'YES');
  const next = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (conflict) {
      move(1);
      return;
    }
    if (index < last) {
      move(index + 1);
      return;
    }
    void submit(event);
  };
  return (
    <main id="main-content" className="content guide">
      <form className="assessment-form" onSubmit={next} aria-busy={busy} noValidate>
        <div className="guide-progress">
          <span>免費長照初評</span>
          <span>
            第 {index + 1} 題，共 {last + 1} 題
          </span>
          <progress max={last + 1} value={index + 1} aria-label="評估進度" />
        </div>
        <section className="guide-card" aria-labelledby="guide-title">
          <h1 ref={heading} id="guide-title" tabIndex={-1}>
            {title}
          </h1>
          {index === 0 && (
            <>
              <p>稱呼只用來提問，不用填姓名。</p>
              <div className="guide-choices">
                {['我自己', '爸爸', '媽媽', '爺爺或奶奶', '其他親友'].map((label) => (
                  <label key={label}>
                    <input
                      name="person"
                      type="radio"
                      checked={who === label}
                      onChange={() => identify(label)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </>
          )}
          {index === 1 && (
            <>
              <p>可複選，沒選的需求會保留為「不確定」。</p>
              {chosen.length > 0 && <p className="guide-tip">已帶入 {chosen.join('、')}</p>}
              <div className="guide-choices multi">
                {services.map(([key, label]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={form[key] === 'YES'}
                      onChange={(e) => set(key, e.target.checked ? 'YES' : 'UNKNOWN')}
                    />
                    {label}
                  </label>
                ))}
                <label>
                  <input type="checkbox" checked={support} onChange={(e) => askSupport(e.target.checked)} />
                  家人照顧壓力大，想先談照顧人手
                </label>
                <label>
                  <input type="checkbox" checked={benefits} onChange={(e) => askBenefits(e.target.checked)} />
                  想了解補助與自付額
                </label>
              </div>
            </>
          )}
          {field && (
            <div key={field}>
              {field === 'caregiverSituation' && support && (
                <p className="guide-tip">如果只有部分時段有人幫忙，可選「家人協助有限」。</p>
              )}
              {field === 'mobilityLevel' && form.assistiveDevice === 'YES' && (
                <p className="guide-tip">請依平常使用輔具時的移動情況選擇。</p>
              )}
              {field === 'dailyLivingLevel' && form.homeCare === 'YES' && (
                <p className="guide-tip">每件事需要的協助不同時，請依多數日子的狀況回答。</p>
              )}
              <div className="guide-choices">
                {answerOptions[field].map(([value, label]) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name={field} value={value}
                      checked={form[field] === value}
                      onChange={() => set(field, value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          )}
          {index === last && (
            <>
              <p>位置選填。只想先看照顧建議，可以直接查看結果。</p>
              {locationFields}
              <details
                className="guide-extra"
                open={benefits}
                onToggle={(e) => askBenefits(e.currentTarget.open)}
              >
                <summary>補充資料，了解可能適用的補助（選填）</summary>
                {benefitFields}
              </details>
              <p className="field-hint">
                {needs.length
                  ? '已選需求：' + needs.map(([, label]) => label).join('、')
                  : '還不確定需要哪些服務？我們會依生活狀況整理初步建議。'}
              </p>
              {failure && (
                <p ref={error} role="alert" className="error" tabIndex={-1}>
                  {failure}
                </p>
              )}
            </>
          )}
          {conflict && <p role="alert">請在工具箱移除與回答不同的需求，或改用完整表單確認。</p>}
          <div className="button-row assessment-actions">
            {index > 0 && (
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => move(index - 1)}
              >
                上一題
              </button>
            )}
            <button type="submit" className="button primary" disabled={busy}>
              {busy
                ? '整理中…'
                : index === last
                  ? '查看初步結果'
                  : index === 1 && !needs.length && !benefits && !support
                    ? '還不確定，繼續'
                    : '下一題'}
            </button>
          </div>
        </section>
        <button className="guide-switch" type="button" disabled={busy} onClick={completeForm}>
          切換完整表單
        </button>
      </form>
      <p className="field-hint">初評僅供參考，資格與補助須由照管中心確認。重新整理會清除回答。</p>
      <FamilySlot />
      {chosen.length > 0 && <Selections />}
    </main>
  );
}
