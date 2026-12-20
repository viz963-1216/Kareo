import { useEffect, useState, useRef, type FormEvent, type ReactNode } from 'react';
import type { AssessmentForm } from '../pages/AssessmentPage';
import { FamilySlot } from '../family/FamilyFlow';
import { Selections } from '../family/Selection';

const prompts = {
  ageRange: '需要照顧的人幾歲？',
  livingSituation: '平常跟誰住？',
  caregiverSituation: '平常誰能幫忙照顧？',
  mobilityLevel: '平常怎麼走動？',
  dailyLivingLevel: '吃飯、穿衣、洗澡，需要人幫忙嗎？',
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
    ['ALONE', '自己住'],
    ['WITH_FAMILY', '跟家人住'],
    ['WITH_CAREGIVER', '跟照顧自己的人住'],
    ['INSTITUTION', '住在安養院或照護機構'],
    ['OTHER', '其他'],
    ['UNKNOWN', '不確定'],
  ],
  caregiverSituation: [
    ['NO_CAREGIVER', '沒有人能幫忙'],
    ['FAMILY_AVAILABLE', '家人能幫忙'],
    ['FAMILY_LIMITED', '家人只能偶爾幫忙'],
    ['PAID_CAREGIVER', '有花錢請人照顧'],
    ['OTHER', '其他'],
    ['UNKNOWN', '不確定'],
  ],
  mobilityLevel: [
    ['INDEPENDENT', '可以自己走'],
    ['NEEDS_ASSISTANCE', '要人扶，或用拐杖、助行器'],
    ['WHEELCHAIR', '坐輪椅'],
    ['BEDRIDDEN', '大多躺在床上'],
    ['UNKNOWN', '不確定'],
  ],
  dailyLivingLevel: [
    ['INDEPENDENT', '都能自己做'],
    ['PARTIAL_ASSISTANCE', '有些事要人幫忙'],
    ['HIGH_ASSISTANCE', '大部分要人幫忙'],
    ['FULL_ASSISTANCE', '都要人幫忙'],
    ['UNKNOWN', '不確定'],
  ],
};
const services = [
  ['homeCare', '幫忙洗澡、穿衣或煮飯'],
  ['medicalNursing', '請醫師或護理師到家裡'],
  ['assistiveDevice', '找輪椅、助行器或扶手'],
  ['transportation', '接送去醫院或做復健'],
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
  const [support, askSupport] = useState(false);
  const [benefits, askBenefits] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const error = useRef<HTMLParagraphElement>(null);
  const fields: Field[] = support
    ? ['caregiverSituation', 'ageRange', 'livingSituation', 'mobilityLevel', 'dailyLivingLevel']
    : ['ageRange', 'livingSituation', 'caregiverSituation', 'mobilityLevel', 'dailyLivingLevel'];
  const last = fields.length + 1;
  const field = fields[index - 1] as Field | undefined;
  const title = index === 0 ? '哪些事需要幫忙？' : field ? prompts[field] : '想找哪裡的服務？';
  const hasGoal = services.some(([key]) => form[key] === 'YES') || support || benefits;
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [index]);
  useEffect(() => {
    if (failure) error.current?.focus();
  }, [failure]);
  function next(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (conflict) {
      move(0);
      return;
    }
    if (index === 0) move(1);
    else if (index === last) void submit(event);
  }
  return (
    <main id="main-content" className="content guide simple-guide">
      <form className="assessment-form" onSubmit={next} aria-busy={busy} noValidate>
        <div className="guide-progress">
          {index > 0 ? (
            <button type="button" disabled={busy} onClick={() => move(index - 1)}>
              ← 上一題
            </button>
          ) : (
            <span>長照評估</span>
          )}
          <ReadQuestion key={index} />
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
              <p>可以選好幾個。再點一次就能取消。</p>
              <div className="guide-choices multi">
                {services.map(([key, label], i) => (
                  <label key={key}>
                    <NeedIcon index={i} />
                    {label}
                    <input
                      type="checkbox"
                      checked={form[key] === 'YES'}
                      onChange={(e) => set(key, e.target.checked ? 'YES' : 'UNKNOWN')}
                    />
                  </label>
                ))}
                <label>
                  <NeedIcon index={4} />
                  照顧的人需要幫手
                  <input type="checkbox" checked={support} onChange={(e) => askSupport(e.target.checked)} />
                </label>
                <label>
                  <NeedIcon index={5} />
                  想知道能不能領補助
                  <input type="checkbox" checked={benefits} onChange={(e) => askBenefits(e.target.checked)} />
                </label>
              </div>
              {chosen.length > 0 && <p>已帶入 {chosen.join('、')}</p>}
            </>
          )}
          {field && (
            <div key={field}>
              <p>
                {field === 'mobilityLevel' && form.assistiveDevice === 'YES'
                  ? '照平常用拐杖、助行器或輪椅的情況選。'
                  : '選一個就會到下一題。'}
              </p>
              <div className="answer-list">
                {answerOptions[field].map(([value, label]) => {
                  const selected = form[field] === value && value !== 'UNKNOWN';
                  return (
                    <button
                      key={value}
                      type="button"
                      data-answer={value}
                      aria-pressed={selected}
                      onClick={(event) => {
                        if (event.detail > 1) return;
                        set(field, value);
                        move(index + 1);
                      }}
                    >
                      {label}
                      <span aria-hidden="true">{selected ? '✓' : '›'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {index === last && (
            <>
              {locationFields}
              <details
                className="guide-extra"
                open={benefits}
                onToggle={(e) => askBenefits(e.currentTarget.open)}
              >
                <summary>想查補助？可以多填兩題</summary>
                {benefitFields}
              </details>
              {failure && (
                <p ref={error} role="alert" className="error" tabIndex={-1}>
                  {failure}
                </p>
              )}
            </>
          )}
          {conflict && <p role="alert">你選的服務和工具箱不同，請在下方修改。</p>}
          {!field && (
            <div className="button-row assessment-actions">
              <button type="submit" className="button primary" disabled={busy}>
                {busy
                  ? '整理中…'
                  : index === last
                    ? form.city
                      ? '看我的建議'
                      : '不填地區，直接看建議'
                    : hasGoal
                      ? '下一題 →'
                      : '還不確定，先跳過 →'}
              </button>
            </div>
          )}
        </section>
        <button className="guide-switch" type="button" disabled={busy} onClick={completeForm}>
          改用完整表單
        </button>
      </form>
      {chosen.length > 0 && <Selections />}
      <details className="more-help">
        <summary>需要試算費用或安排照顧時間？</summary>
        <FamilySlot />
      </details>
    </main>
  );
}

const icons = [
  'M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z M5 12V6a3 3 0 0 1 6 0 M9 7h4 M7 19l-1 2 M17 19l1 2',
  'M3 10l9-7 9 7 M5 9v12h14V9 M12 11v6 M9 14h6',
  'M11 3a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 1 1 3.2 0 M10 7l1 7h6l2 5 2-1 M11 10h5 M7 10a6 6 0 1 0 8 7',
  'M3 16V8a2 2 0 0 1 2-2h10l5 6v4h-2 M3 16h2 M9 16h5 M13 6v6h7 M9 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  'M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5z',
  'M3 7v12h18V7z M3 7l14-4v4 M21 11h-6v4h6',
];
function NeedIcon({ index }: { index: number }) {
  return (
    <svg
      width="26"
      height="26"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[index]} />
    </svg>
  );
}

// Only read fixed prompts and option labels, never a selected address or a free-text answer.
function ReadQuestion() {
  const [voice, setVoice] = useState<SpeechSynthesisVoice>();
  const [reading, setReading] = useState(false);
  const own = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) return;
    const load = () => {
      const local = synth.getVoices().filter((v) => v.localService);
      setVoice(
        local.find((v) => /^zh[-_]TW/i.test(v.lang)) ?? local.find((v) => /^zh[-_]Hant/i.test(v.lang)),
      );
    };
    load();
    synth.addEventListener('voiceschanged', load);
    return () => {
      synth.removeEventListener('voiceschanged', load);
      if (own.current) {
        own.current = null;
        synth.cancel();
      }
    };
  }, []);
  if (!voice) return null;
  function read() {
    const synth = window.speechSynthesis;
    if (own.current) {
      own.current = null;
      synth.cancel();
      setReading(false);
      return;
    }
    const labels = document.querySelectorAll(
      '.simple-guide #guide-title, .guide-choices label, .answer-list button, .simple-guide #location-hint, .simple-guide .assessment-actions .primary',
    );
    const text = Array.from(labels, (l) => l.textContent?.replace(/[›✓→]/g, '').trim()).join('。');
    const phrase = new SpeechSynthesisUtterance(text);
    phrase.voice = voice!;
    phrase.lang = voice!.lang;
    phrase.rate = 0.88;
    phrase.onend = phrase.onerror = () => {
      if (own.current === phrase) {
        own.current = null;
        setReading(false);
      }
    };
    own.current = phrase;
    setReading(true);
    synth.speak(phrase);
  }
  return (
    <button type="button" onClick={read} className="listen">
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        aria-hidden="true"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinejoin="round"
      >
        <path d="M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 4q8 8 0 16" />
      </svg>
      {reading ? '停止' : '聽題目'}
    </button>
  );
}
