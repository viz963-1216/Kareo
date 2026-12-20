import type { AssessmentForm } from '../pages/AssessmentPage';
import type { CareNeed } from '../types/api';
import {
  careNeedLabels,
  FORMAL_ASSESSMENT_REMINDER,
  type CaseManagerSummaryModel,
} from './caseManagerSummary.ts';

import { buildPlans, planLines, type Choices, type Visit } from './carePlan.ts';
const unknown = '待確認';
const labels: Record<string, string> = {
  UNDER_50: '未滿 50 歲',
  '50_64': '50–64 歲',
  '65_74': '65–74 歲',
  '75_84': '75–84 歲',
  '85_PLUS': '85 歲以上',
  ALONE: '獨居',
  WITH_FAMILY: '與家人同住',
  WITH_CAREGIVER: '與照顧者同住',
  INSTITUTION: '機構居住',
  OTHER: '其他',
  NO_CAREGIVER: '目前無照顧者',
  FAMILY_AVAILABLE: '家人可協助',
  FAMILY_LIMITED: '家人協助有限',
  PAID_CAREGIVER: '有付費照顧者',
  INDEPENDENT: '可自行完成',
  NEEDS_ASSISTANCE: '需要協助',
  WHEELCHAIR: '使用輪椅',
  BEDRIDDEN: '長時間臥床',
  PARTIAL_ASSISTANCE: '部分需要協助',
  HIGH_ASSISTANCE: '大部分需要協助',
  FULL_ASSISTANCE: '完全需要協助',
  YES: '需要',
  NO: '目前不需要',
  UNKNOWN: unknown,
};
export type Base = Pick<
  AssessmentForm,
  | 'ageRange'
  | 'livingSituation'
  | 'caregiverSituation'
  | 'mobilityLevel'
  | 'dailyLivingLevel'
  | 'homeCare'
  | 'medicalNursing'
  | 'assistiveDevice'
  | 'transportation'
>;
const services = {
  HOME_CARE: 'homeCare',
  HOME_MEDICAL_NURSING: 'medicalNursing',
  ASSISTIVE_DEVICE: 'assistiveDevice',
  TRANSPORTATION: 'transportation',
} as const;
export type Answers = Record<string, string[]>;
type Question = { key: string; label: string; options: string[]; multi: boolean };
const q = (key: string, label: string, values: string, multi = false): Question => ({
  key,
  label,
  options: values.split('｜'),
  multi,
});

export function interview(base: Base, needs: readonly CareNeed[], a: Answers) {
  const has = (key: string, v: string) => a[key]?.includes(v);
  const trip = has('topics', '就醫接送') || needs.includes('TRANSPORTATION') || base.transportation === 'YES';
  const nursing =
    has('tasks', '用藥提醒') ||
    has('change', '剛出院或準備出院') ||
    has('topics', '到宅醫護') ||
    needs.includes('HOME_MEDICAL_NURSING') ||
    base.medicalNursing === 'YES';
  const support =
    has('topics', '喘息替手') || ['FAMILY_LIMITED', 'NO_CAREGIVER'].includes(base.caregiverSituation);
  const transfer =
    has('tasks', '走動') ||
    has('tasks', '床椅移位') ||
    ['WHEELCHAIR', 'BEDRIDDEN', 'NEEDS_ASSISTANCE'].includes(base.mobilityLevel);
  const daily =
    a.tasks?.length ||
    needs.includes('HOME_CARE') ||
    base.homeCare === 'YES' ||
    ['PARTIAL_ASSISTANCE', 'HIGH_ASSISTANCE', 'FULL_ASSISTANCE'].includes(base.dailyLivingLevel);
  const access = has('barrier', '必須走樓梯') || has('barrier', '電梯無法進輪椅');
  return [
    {
      title: '一、基本資料與訪談目的',
      fields: [
        q('source', '填寫者', '本人｜主要照顧者｜其他家人｜協助填寫者'),
        q('method', '資料取得方式', '本人填寫｜家屬代填｜電話訪談｜到宅訪視｜出院前討論'),
        q('participants', '共同討論者', '本人｜配偶｜子女｜親友｜照顧者｜個管師｜照管專員｜醫護人員', true),
        q('stage', '目前進度', '初次諮詢｜已申請待評估｜已評估待安排｜服務使用中｜希望重新評估'),
        q(
          'topics',
          '想優先討論的事',
          '生活照顧｜到宅醫護｜就醫接送｜輔具與居家改善｜喘息替手｜費用與申請',
          true,
        ),
      ],
    },
    {
      title: '二、日常功能與照護需求',
      fields: [
        q(
          'tasks',
          '需要他人協助的活動',
          '進食｜洗澡｜穿衣｜如廁｜床椅移位｜走動｜備餐｜用藥提醒｜外出',
          true,
        ),
        ...(daily
          ? [
              q(
                'help',
                '日常協助頻率',
                '每週幾次｜每日 1 次｜每日 2–3 次｜每日 4 次以上｜需持續有人在旁｜不固定',
              ),
            ]
          : []),
        ...(transfer
          ? [
              q(
                'transfer',
                '目前床椅移位方式',
                '自行移位｜需要旁人看顧｜需 1 人協助｜需 2 人以上協助｜使用移位設備｜目前未離床',
              ),
            ]
          : []),
        q('communication', '理解與表達', '可自行表達｜需放慢說明｜需要家人協助表達｜較難表達意願'),
        q(
          'attention',
          '還要留意的事',
          '近期跌倒｜記憶或情緒變化｜進食吞嚥困難｜皮膚照護｜夜間照顧｜近期曾住院',
          true,
        ),
        q('change', '近期變化', '大致穩定｜需要更多協助｜剛出院或準備出院｜所需協助減少'),
        ...(nursing
          ? [q('clinical', '希望向醫護人員諮詢', '到宅看診｜護理需求｜出院後銜接｜用藥整理', true)]
          : []),
        ...(trip
          ? [
              q('purpose', '外出目的', '回診｜洗腎｜復健｜其他外出', true),
              q(
                'frequency',
                '預計外出頻率',
                '每月不到 1 次｜每月 1–3 次｜每週 1 次｜每週 2 次｜每週 3 次｜每週 4 次以上｜不固定',
              ),
              q('escort', '接送協助', '需輪椅車位｜需陪同者｜需回程安排｜需上下樓協助', true),
            ]
          : []),
      ],
    },
    {
      title: '三、家庭支持與人力缺口',
      fields: [
        q('carer', '主要照顧人力', '配偶｜子女｜其他親友｜受聘照顧者｜無固定人力', true),
        q(
          'burden',
          '照顧者最困難的事',
          '睡眠不足｜工作與照顧衝突｜體力吃不消｜不熟悉照顧技巧｜照顧支出｜沒有替手',
          true,
        ),
        q('gap', '照顧空檔', '平日上午｜平日下午｜傍晚｜夜間｜週末｜暫無空檔', true),
        ...(a.gap?.some((v) => v !== '暫無空檔')
          ? [q('days', '每週約有幾天缺人', '1 天｜2 天｜3 天｜4 天｜5 天｜6 天｜每天｜不固定')]
          : []),
        ...(support || a.gap?.some((v) => v !== '暫無空檔')
          ? [q('backup', '臨時替手', '有人可替班｜僅偶爾可替班｜目前無人替班｜希望討論喘息安排')]
          : []),
      ],
    },
    {
      title: '四、居家環境與現有輔具',
      fields: [
        q(
          'barrier',
          '通行障礙',
          '必須走樓梯｜電梯無法進輪椅｜門檻高差｜浴廁缺扶手｜走道狹窄｜暫無障礙',
          true,
        ),
        ...(access ? [q('floor', '需跨越的樓層', '不足 1 層｜1 層｜2 層｜3 層｜4 層以上')] : []),
        q('aids', '目前使用的輔具', '手杖｜助行器｜輪椅｜沐浴椅｜便盆椅｜移位設備｜照顧床｜目前未使用', true),
      ],
    },
    {
      title: '五、家庭希望達成的目標',
      fields: [
        q('cycle', '希望多久回顧短、中、長期目標？', '1 個月、3 個月、6 個月｜兩週、1 個月、3 個月'),
        q('short', '短期優先事項', '補足照顧空檔｜安排下一次就醫｜改善沐浴安全｜銜接出院照護｜釐清申請流程'),
        q('mid', '中期目標', '建立固定服務時段｜完成輔具試用｜改善居家動線｜建立替班安排'),
        q('long', '長期方向', '維持在家生活｜保留日常自主性｜維持照顧者休息時間｜再討論照顧場所'),
      ],
    },
    {
      title: '六、已用服務與待協調事項',
      fields: [
        q(
          'current',
          '正在使用的服務',
          '居家照顧｜日間照顧｜居家醫護｜交通接送｜喘息服務｜輔具租借｜尚未使用',
          true,
        ),
        q(
          'difference',
          '安排和實際使用的落差',
          '尚在等候｜次數不足｜時段不合｜費用負擔｜找不到服務單位｜目前符合需要',
          true,
        ),
        q(
          'agreement',
          '本人與家屬對計畫的意見',
          '方向一致，細節待議｜有不同意見｜尚未和本人討論｜希望先試用再決定',
        ),
        q(
          'next',
          '希望個管師協助',
          '確認可用服務與額度｜媒合單位｜調整時段或頻率｜安排環境評估｜轉介照顧者支持｜說明其他資源',
          true,
        ),
      ],
    },
  ];
}

const exclusive = new Set(['暫無空檔', '暫無障礙', '目前未使用', '尚未使用', '目前符合需要', '無固定人力']);
export function toggleChoice(selected: string[], value: string) {
  if (selected.includes(value)) return selected.filter((v) => v !== value);
  return exclusive.has(value) ? [value] : [...selected.filter((v) => !exclusive.has(v)), value];
}

export function handoffText(
  base: Base,
  needs: readonly CareNeed[],
  answers: Answers,
  summary: CaseManagerSummaryModel,
  tools: string,
  detail = '',
  visit: Visit = {},
  choices: Choices = {},
) {
  // Only visible, predefined choices can enter the document. Do not spread a form into the report.
  const a: Answers = {};
  for (const group of interview(base, needs, answers))
    for (const f of group.fields) {
      const selected = (answers[f.key] || []).filter((v) => f.options.includes(v));
      if (selected.length) a[f.key] = selected;
    }
  const get = (k: string) => a[k]?.join('、') || unknown;
  const clauses = (pairs: [string, string][]) =>
    pairs
      .filter(([k]) => a[k])
      .map(([k, label]) => label + '：' + get(k))
      .join('；');
  const plans = buildPlans(base, needs, a);
  const missing = interview(base, needs, a)
    .flatMap((g) => g.fields)
    .filter(
      (f) =>
        !a[f.key] &&
        [
          'source',
          'stage',
          'tasks',
          'help',
          'transfer',
          'carer',
          'gap',
          'backup',
          'barrier',
          'aids',
          'current',
          'difference',
          'agreement',
          'purpose',
          'frequency',
          'escort',
          'communication',
          'clinical',
        ].includes(f.key),
    )
    .map((f) => f.label);
  const flags = [
    a.attention?.length &&
      '補問' + get('attention') + '的具體情況與既有處理，必要時轉請醫護或相關專業人員評估。',
    a.transfer?.includes('需 2 人以上協助') &&
      '移位需至少兩人，請核實各時段第二位人力和替代方式，不能直接視為一人可完成。',
    a.difference?.includes('時段不合') && '比對現行班表與案家可配合的替代時段，確認調整前由誰支援。',
    a.gap?.includes('暫無空檔') &&
      a.short?.includes('補足照顧空檔') &&
      '自述暫無空檔，但目標為補足空檔，請確認是現況或預防性需求。',
    a.current?.includes('尚未使用') &&
      detail.includes('使用中') &&
      '服務使用狀態有落差，請比對明細與實際起始日。',
    a.agreement?.includes('有不同意見') && '請分別確認本人與家屬期待，記錄仍未取得共識的項目。',
  ].filter(Boolean);
  return [
    'Kareo｜個案照顧計畫草案（個管師與照專討論用）',
    '產生日期：' + summary.generatedDate + '　家庭自述及填寫者紀錄，未經專業核實。本報告不會自動送件。',
    '一、個案背景與訪談紀錄',
    '填寫者：' + get('source') + '；方式：' + get('method') + '；共同討論：' + get('participants') + '。',
    '訪談時間：' +
      (visit.date ? visit.date + (visit.time ? ' ' + visit.time : '') : unknown) +
      '；進度：' +
      get('stage') +
      '。',
    '年齡區間：' +
      labels[base.ageRange] +
      '，居住情況：' +
      labels[base.livingSituation] +
      '。優先討論：' +
      get('topics') +
      '。',
    '二、身體功能與生活情形',
    '行動：' +
      labels[base.mobilityLevel] +
      '；日常自理：' +
      labels[base.dailyLivingLevel] +
      '。需協助活動：' +
      get('tasks') +
      '。',
    clauses([
      ['help', '協助頻率'],
      ['transfer', '床椅移位'],
      ['change', '近期變化'],
      ['communication', '理解與表達'],
    ]),
    clauses([
      ['attention', '需留意'],
      ['clinical', '醫護諮詢'],
      ['purpose', '外出目的'],
      ['frequency', '外出頻率'],
      ['escort', '接送條件'],
    ]),
    '三、家庭支持與照顧負荷',
    '主要照顧人力：' +
      get('carer') +
      '；初評回覆：' +
      labels[base.caregiverSituation] +
      '；照顧空檔：' +
      get('gap') +
      '。',
    clauses([
      ['days', '每週缺人天數'],
      ['backup', '臨時替手'],
      ['burden', '照顧者困難'],
    ]),
    '四、居住環境與輔具',
    '通行障礙：' +
      get('barrier') +
      (a.floor ? '；須跨越：' + get('floor') : '') +
      '。目前使用：' +
      get('aids') +
      '。',
    '五、案家期待與分期照顧計畫',
    clauses([
      ['short', '短期期待'],
      ['mid', '中期期待'],
      ['long', '長期期待'],
    ]) || '本人及家屬的目標尚待共同確認。',
    '討論情形：' + get('agreement') + '。以下為建議，未核定或派案。期限自雙方確認計畫起算，可依個案調整。',
    ...planLines(plans, a, choices),
    '六、服務使用、差距與資源協調',
    '初評意願：' +
      (Object.keys(services) as CareNeed[])
        .map((k) => careNeedLabels[k] + '（' + labels[base[services[k]]] + '）')
        .join('、'),
    '現有服務：' + get('current') + '；使用落差：' + get('difference') + '。希望協助：' + get('next') + '。',
    detail && '逐項使用情形（家庭自述，期望次數不代表核定量）',
    detail,
    tools && '家庭工具箱紀錄（自行規劃，非核定服務）',
    tools,
    '七、請照專與個管師核對',
    ...flags.map((t) => '• ' + t),
    missing.length ? '待補訪談：' + missing.join('、') : '分項訪談已有填答，仍需與本人核實。',
    '正式資料待核：長照需要等級、核定項目與額度、部分負擔、服務單位及實際起始日。',
    '下次追蹤：' +
      (visit.review || unknown) +
      '。逐項記錄達成、部分達成或未達成，說明原因與續用、調整或結束的決定。',
    '附錄｜初評依據與制度說明',
    '知識版本：' + summary.knowledgeVersion,
    ...summary.summaryLines,
    ...FORMAL_ASSESSMENT_REMINDER,
  ]
    .filter(Boolean)
    .join('\n');
}
