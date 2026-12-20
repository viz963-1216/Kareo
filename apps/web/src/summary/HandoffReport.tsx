import { buildPlans, horizons, periods, type Visit, type Choices, type PlanChoice } from './carePlan';
import { ServiceDetails } from '../family/ReviewFields';
import { serviceLine, type Rows } from '../family/review.ts';
import { useSelection } from '../family/Selection';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { ToolNotes } from '../family/FamilyFlow';
import type { CareNeed } from '../types/api';
import type { CaseManagerSummaryModel } from './caseManagerSummary';
import { handoffText, interview, toggleChoice, type Answers, type Base } from './handoff';

const serviceNames: Record<string, string> = {
  daily: '居家照顧',
  trip: '交通接送',
  clinical: '居家醫護',
  relief: '喘息服務',
  equipment: '輔具租借',
};

export function Handoff({
  base,
  needs,
  summary,
  close,
}: {
  base: Base;
  needs: CareNeed[];
  summary: CaseManagerSummaryModel;
  close: () => void;
}) {
  const notes = useContext(ToolNotes);
  const { picks } = useSelection();
  const [rows, setRows] = useState<Rows>({});
  const [resolved, resolve] = useState('');
  const [approvedNotes, approve] = useState('');
  useLayoutEffect(() => {
    approve('');
    resolve('');
  }, [notes]);
  const include = !!notes && approvedNotes === notes;
  const [answers, setAnswers] = useState<Answers>({});
  const [visit, setVisit] = useState<Visit>({});
  const [planChoices, setPlanChoices] = useState<Choices>({});
  const plans = buildPlans(base, needs, answers);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const groups = interview(base, needs, answers);
  const group = groups[step];
  const names = [
    ...new Set([
      ...Object.keys(picks),
      ...(answers.current || []).filter((x) => x !== '尚未使用'),
      ...plans.map((p) => serviceNames[p.id]).filter(Boolean),
      ...(answers.tasks?.includes('洗澡') ? ['協助沐浴'] : []),
      ...(base.homeCare === 'YES' || needs.includes('HOME_CARE') ? ['居家照顧'] : []),
      ...(base.transportation === 'YES' || needs.includes('TRANSPORTATION') ? ['交通接送'] : []),
      ...(base.assistiveDevice === 'YES' || needs.includes('ASSISTIVE_DEVICE') ? ['輔具租借'] : []),
    ]),
  ];
  const conflict = notes.split('\n').some((line) => {
    const match = /^週([一二三四五六日])(上午|中午|下午|晚間|夜間) 替班：(已確認有人|確定缺人)/.exec(line);
    if (!match) return false;
    const period = '六日'.includes(match[1])
      ? '週末'
      : match[2] === '夜間'
        ? '夜間'
        : match[2] === '晚間'
          ? '傍晚'
          : match[2] === '上午'
            ? '平日上午'
            : '平日下午';
    return match[3] === '確定缺人' ? answers.gap?.includes('暫無空檔') : answers.gap?.includes(period);
  });
  const detail = names
    .filter((n) => rows[n])
    .map((n) => serviceLine(n, rows[n]))
    .join('\n');
  useLayoutEffect(() => {
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: 'start' });
    setStatus('');
  }, [step]);
  function update(key: string, choices: string[]) {
    if (key === 'gap') {
      resolve('');
      approve('');
    }
    if (key === 'current' || key === 'tasks') {
      const removed = (answers[key] || []).filter((v) => !choices.includes(v));
      setRows((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(
            ([n]) => !removed.includes(n) && !(n === '協助沐浴' && removed.includes('洗澡')),
          ),
        ),
      );
    }
    const next = { ...answers, [key]: choices };
    const visible = new Set(interview(base, needs, next).flatMap((g) => g.fields.map((f) => f.key)));
    const clean = Object.fromEntries(Object.entries(next).filter(([k]) => visible.has(k)));
    const updated = buildPlans(base, needs, clean);
    const ids = new Set(updated.map((p) => p.id));
    const stale = plans.filter((p) => !ids.has(p.id)).map((p) => serviceNames[p.id]);
    if (stale.length)
      setRows((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(
            ([n]) => !stale.includes(n) || clean.current?.includes(n) || n in picks,
          ),
        ),
      );
    setPlanChoices((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => ids.has(id))));
    setAnswers(clean);
  }
  function discard() {
    if (
      (Object.values(visit).some(Boolean) ||
        Object.keys(planChoices).length ||
        Object.keys(rows).length ||
        Object.keys(answers).length ||
        include) &&
      !window.confirm('清除補充回答？按取消可先預覽及複製報告。')
    )
      return;
    close();
  }
  if (!group) {
    const text = handoffText(base, needs, answers, summary, include ? notes : '', detail, visit, planChoices);
    async function copy() {
      try {
        await navigator.clipboard.writeText(text);
        setStatus('已複製本次報告。');
      } catch {
        setStatus('無法自動複製，請選取報告文字手動複製。');
      }
    }
    return (
      <section className="panel case-manager-summary handoff-preview">
        <h2 className="summary-actions" ref={heading} tabIndex={-1}>
          交給照專前，請核對以下內容
        </h2>
        <div className="button-row summary-actions">
          <button type="button" className="button secondary" onClick={() => setStep(0)}>
            返回修改
          </button>
          <button type="button" className="button primary" onClick={() => window.print()}>
            列印／另存 PDF
          </button>
        </div>
        <div className="handoff-document">
          {text.split('\n').map((line, i) =>
            /^(Kareo｜|[一二三四五六七]、|附錄｜|家庭工具箱紀錄|建議個管師訪談時核對)/.test(line) ? (
              <h3 key={i}>{line}</h3>
            ) : line.startsWith('【') ? (
              <h4 key={i}>{line}</h4>
            ) : (
              line && (
                <p
                  className={
                    /^[短中長]期目標/.test(line)
                      ? 'plan-goal'
                      : /^(對應服務|暫緩，)/.test(line)
                        ? 'plan-service'
                        : ''
                  }
                  key={i}
                >
                  {line}
                </p>
              )
            ),
          )}
        </div>
        <div className="button-row summary-actions">
          <button type="button" className="button primary" onClick={() => window.print()}>
            列印／另存 PDF
          </button>
          <button type="button" className="button secondary" onClick={copy}>
            複製完整報告
          </button>
          <button type="button" className="button secondary" onClick={() => setStep(0)}>
            修改補充回答
          </button>
          <button type="button" className="button secondary" onClick={discard}>
            清除補充回答並關閉
          </button>
        </div>
        <p role="status">{status}</p>
      </section>
    );
  }
  const last = step === groups.length - 1;
  return (
    <section className="panel handoff" aria-labelledby="handoff-title">
      <p className="eyebrow">
        個管師訪談準備 · {step + 1} / {groups.length}
      </p>
      <h2 id="handoff-title" tabIndex={-1} ref={heading}>
        {group.title}
      </h2>
      <progress max={groups.length} value={step + 1} aria-label="訪談補充進度" />
      <p>已帶入初評選項。以下皆可略過，留白會標為待確認。只在本頁整理，離開結果頁後清除，不會自動寄送。</p>
      {step === 0 && (
        <div className="visit-fields">
          <label>
            訪談日期
            <input
              type="date"
              value={visit.date || ''}
              onChange={(e) => {
                const date = e.target.value;
                setVisit({
                  ...visit,
                  date,
                  time: date ? visit.time : '',
                  review: visit.review && visit.review < date ? '' : visit.review,
                });
              }}
            />
          </label>
          {visit.date && (
            <label>
              訪談時間
              <input
                type="time"
                value={visit.time || ''}
                onChange={(e) => setVisit({ ...visit, time: e.target.value })}
              />
            </label>
          )}
        </div>
      )}
      {group.fields.map((f) => (
        <fieldset key={f.key}>
          <legend>
            {f.label}
            {f.multi ? '（可複選）' : ''}
          </legend>
          <div className="handoff-options">
            {[...f.options, ...(f.multi ? [] : ['待確認'])].map((v) => (
              <label key={v}>
                <input
                  type={f.multi ? 'checkbox' : 'radio'}
                  name={'report-' + f.key}
                  checked={
                    v === '待確認' ? answers[f.key]?.length === 0 : (answers[f.key]?.includes(v) ?? false)
                  }
                  onChange={() =>
                    update(f.key, f.multi ? toggleChoice(answers[f.key] ?? [], v) : v === '待確認' ? [] : [v])
                  }
                />
                {v}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {step === 2 && notes.includes('替班：') && (
        <p style={{ whiteSpace: 'pre-line' }}>
          請核對週表與訪談空檔，原回答會保留到您修改。{'\n'}
          {notes
            .split('\n')
            .filter((line) => line.includes('替班：'))
            .join('\n')}
        </p>
      )}
      {last && (
        <>
          <div className="visit-fields">
            <label>
              下次追蹤日期
              <input
                type="date"
                min={visit.date}
                value={visit.review || ''}
                onChange={(e) => setVisit({ ...visit, review: e.target.value })}
              />
            </label>
          </div>
          {visit.review && visit.date && visit.review < visit.date && (
            <p role="alert">追蹤日期不可早於訪談日期，請修改或清空。</p>
          )}
          {plans.length > 0 && <h3>點開各項目，核對目標與服務</h3>}
          {plans.map((p) => {
            const choice = planChoices[p.id] || {};
            function select(key: keyof PlanChoice, label: string, options: string[]) {
              return (
                <label>
                  {label}
                  <select
                    value={choice[key] || ''}
                    onChange={(e) =>
                      setPlanChoices({ ...planChoices, [p.id]: { ...choice, [key]: e.target.value } })
                    }
                  >
                    <option value="">待確認</option>
                    {options.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              );
            }
            return (
              <details key={p.id} className="plan-review">
                <summary>
                  {p.title} · {choice.status || (p.checkOnly ? '先核對意願' : '建議討論')}
                </summary>
                <p>{p.basis}</p>
                {p.checkOnly && <p>初評選擇目前不需要，以下僅供討論，暫緩安排。</p>}
                {periods.map((label, i) => (
                  <p key={label}>
                    <strong>
                      {label}（{horizons(answers)[i]}內）
                    </strong>
                    {p.goals[i]}
                    <br />
                    建議服務｜{p.services[i]}
                  </p>
                ))}
                <p>觀察項目｜{p.indicator}</p>
                <div className="visit-fields">
                  {select('status', '目前意願', ['建議討論', '暫緩安排', '本人暫不接受'])}
                  {select('lead', '預計由誰追蹤', ['個管師', '照管專員', '家屬聯絡人', '服務單位'])}
                  {select('start', '如何追蹤', [
                    '每週電話確認',
                    '每兩週電話確認',
                    '每月訪視',
                    '每月核對服務紀錄',
                  ])}
                </div>
              </details>
            );
          })}
        </>
      )}
      {last && <ServiceDetails names={names} rows={rows} set={setRows} />}
      {last && notes && (
        <fieldset>
          <legend>工具箱資料</legend>
          <p style={{ whiteSpace: 'pre-line' }}>{notes}</p>
          {conflict && (
            <label>
              <input
                type="checkbox"
                checked={resolved === notes}
                onChange={(e) => {
                  resolve(e.target.checked ? notes : '');
                  approve('');
                }}
              />
              已核對照顧空檔，保留訪談與週表兩份陳述供討論。若只採訪談，請略過工具箱。
            </label>
          )}
          <label>
            <input
              type="checkbox"
              disabled={conflict && resolved !== notes}
              checked={include}
              onChange={(e) => approve(e.target.checked ? notes : '')}
            />
            將以上規劃一併放入報告
          </label>
        </fieldset>
      )}
      <div className="button-row">
        {step > 0 && (
          <button type="button" className="button secondary" onClick={() => setStep(step - 1)}>
            上一段
          </button>
        )}
        <button
          type="button"
          className="button primary"
          disabled={!!(last && visit.review && visit.date && visit.review < visit.date)}
          onClick={() => setStep(step + 1)}
        >
          {last ? '產生並預覽報告' : '下一段'}
        </button>
        <button type="button" className="button secondary" onClick={discard}>
          清除補充回答並關閉
        </button>
      </div>
    </section>
  );
}
