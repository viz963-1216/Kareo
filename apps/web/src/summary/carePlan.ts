import type { Answers, Base } from './handoff';
import type { CareNeed } from '../types/api';

export type Plan = {
  id: string;
  title: string;
  basis: string;
  goals: [string, string, string];
  services: [string, string, string];
  indicator: string;
  review: string;
  checkOnly?: boolean;
};
export type Visit = { date?: string; time?: string; review?: string };
export type PlanChoice = { lead?: string; start?: string; status?: string };
export type Choices = Record<string, PlanChoice>;

export const periods = ['短期', '中期', '長期'];
export function horizons(a: Answers) {
  return a.cycle?.[0] === '兩週、1 個月、3 個月'
    ? ['2 週', '1 個月', '3 個月']
    : ['1 個月', '3 個月', '6 個月'];
}

export function buildPlans(b: Base, needs: readonly CareNeed[], a: Answers): Plan[] {
  const plans: Plan[] = [];
  const has = (key: string, value: string) => a[key]?.includes(value) ?? false;
  const list = (key: string) => a[key]?.join('、') || '待確認';
  const gap = a.gap?.filter((x) => x !== '暫無空檔') ?? [];
  const barriers = a.barrier?.filter((x) => x !== '暫無障礙') ?? [];
  const transfer =
    has('tasks', '床椅移位') ||
    has('tasks', '走動') ||
    ['WHEELCHAIR', 'BEDRIDDEN', 'NEEDS_ASSISTANCE'].includes(b.mobilityLevel);
  const tasks = (a.tasks || []).filter((x) => !['床椅移位', '走動', '外出', '用藥提醒'].includes(x));
  const bath = tasks.includes('洗澡') || has('short', '改善沐浴安全');
  const activity = bath ? '沐浴' : tasks[0] || '日常自理';
  const priority: Record<string, string> = {
    補足照顧空檔: 'relief',
    安排下一次就醫: 'trip',
    改善沐浴安全: 'daily',
    銜接出院照護: 'clinical',
    釐清申請流程: 'access',
    建立固定服務時段: 'daily',
    完成輔具試用: 'equipment',
    改善居家動線: 'equipment',
    建立替班安排: 'relief',
    維持照顧者休息時間: 'relief',
    再討論照顧場所: 'access',
    生活照顧: 'daily',
    到宅醫護: 'clinical',
    就醫接送: 'trip',
    輔具與居家改善: 'equipment',
    喘息替手: 'relief',
    費用與申請: 'access',
  };
  const order = ['short', 'topics', 'mid', 'long'].flatMap((k) =>
    (a[k] || []).map((t) => priority[t]).filter(Boolean),
  );
  const requested = (id: string) => order.includes(id);
  if (
    has('long', '保留日常自主性') ||
    tasks.length ||
    requested('daily') ||
    b.homeCare === 'YES' ||
    (b.homeCare !== 'NO' &&
      (needs.includes('HOME_CARE') ||
        ['FULL_ASSISTANCE', 'HIGH_ASSISTANCE', 'PARTIAL_ASSISTANCE'].includes(b.dailyLivingLevel)))
  ) {
    plans.push({
      id: 'daily',
      title: bath ? '沐浴與日常自理' : activity + '與生活支持',
      basis: [
        tasks.length ? '需協助：' + tasks.join('、') : '優先活動：' + activity + '（細項待核）',
        a.help?.length && '協助頻率：' + list('help'),
        bath && barriers.includes('浴廁缺扶手') && '浴廁缺扶手',
      ]
        .filter(Boolean)
        .join('；'),
      goals: [
        `本人與照顧者能說明${activity}最困難的步驟，確認一種可接受的協助方式。`,
        `連續兩週依約完成${activity}，每次記下本人可參與的步驟及需要的協助。`,
        `最近四週維持雙方議定的${activity}安排，保留本人能做的部分，未完成時能取得替代協助。`,
      ],
      services: [
        bath
          ? '居家照顧單位訪視浴廁動線、進出及清潔需求，與本人確認可接受的沐浴方式。'
          : `由個管師和案家逐項確認${tasks.join('、') || activity}的分工與可配合時段。`,
        bath
          ? '協調居家沐浴協助；如需輔具或移位指導，另洽專業人員評估。'
          : `媒合居家照顧，按議定時段協助${tasks.join('、') || activity}。`,
        '由個管師對照服務紀錄與家屬回饋，調整時段、協助程度及臨時代班。',
      ],
      indicator: '每週預定／實際完成次數、未完成原因、本人參與步驟。',
      review: '若連續兩次未完成，釐清是人力、環境或身體狀況改變。',
      checkOnly: b.homeCare === 'NO',
    });
  }
  if (transfer) {
    plans.push({
      id: 'transfer',
      title: '床椅移位與移動',
      basis: '移位方式：' + list('transfer') + (barriers.length ? '；動線限制：' + barriers.join('、') : ''),
      goals: [
        '確認一套經專業評估可行的移位或床邊照顧方式，列明所需人力。',
        '照顧者能依專業人員確認的方式協助，連續兩週記錄困難或未能執行的情況。',
        '四週內所有已規劃的移動均有適合的協助；若能力改變，能啟動重評。',
      ],
      services: [
        '轉介專業人員到宅評估，確認移位能力、環境與照顧者負荷。',
        '依評估安排照顧技巧指導及必要設備試用，回看家屬實作。',
        '由個管師追蹤人力與設備適用性，必要時調整照顧計畫。',
      ],
      indicator: '實際協助人數、移動受阻或差點跌倒次數。',
      review: '如所需人數增加、出現跌倒或無法執行，提前重評。',
    });
  }
  if (
    requested('trip') ||
    b.transportation === 'YES' ||
    (needs.includes('TRANSPORTATION') && b.transportation !== 'NO')
  ) {
    const access = barriers.filter((v) => v.includes('樓梯') || v.includes('電梯'));
    const purpose = a.purpose?.length ? list('purpose') : '就醫或外出';
    plans.push({
      id: 'trip',
      title: '就醫與往返接送',
      basis: [
        purpose,
        list('frequency'),
        a.escort?.length && list('escort'),
        access.length && access.join('、'),
        access.length && a.floor?.length && '需跨越 ' + list('floor'),
      ]
        .filter(Boolean)
        .join('；'),
      goals: [
        `下次${purpose}前，確認去回程、上下車地點、陪同者及臨時取消的替代安排。`,
        `依${a.frequency?.length ? list('frequency') + '的外出需求' : '實際行程'}，連續兩次完成預定往返，不因接送銜接而中斷。`,
        '最近三個月沒有因交通安排而錯過預定行程，案家能說出備援窗口。',
      ],
      services: [
        access.length
          ? '請個管師先協調樓層至車邊的通行評估，另向車隊確認接送範圍。'
          : '由個管師核對行程與車隊可服務時段，先確認返程安排。',
        '協調交通接送' +
          (has('escort', '需輪椅車位') || b.mobilityLevel === 'WHEELCHAIR' ? '與輪椅車位' : '') +
          '，陪同與上下樓人力另行確認。',
        '按月比對預約、成行和取消紀錄，確認替代車隊或親友支援。',
      ],
      indicator: '預計／實際往返趟次、未成行原因及回程等候情形。',
      review: '若無法訂車或樓層動線未解決，在下次行程前重新協調。',
      checkOnly: b.transportation === 'NO',
    });
  }
  if (
    requested('equipment') ||
    b.assistiveDevice === 'YES' ||
    barriers.length ||
    (needs.includes('ASSISTIVE_DEVICE') && b.assistiveDevice !== 'NO')
  ) {
    const obstacle = barriers.join('、') || '希望改善的生活動線';
    plans.push({
      id: 'equipment',
      title: '輔具與居家環境',
      basis: obstacle + '；既有輔具：' + list('aids'),
      goals: [
        '由本人指出最困難的一段動線，完成一次現場需求確認。',
        '至少試用或比較一項改善方案，確認是否能在實際空間使用。',
        '選定方案使用四週後，受阻次數較改善前減少或維持可通行。',
      ],
      services: [
        `洽輔具中心或相關專業人員評估${obstacle}，記錄尺寸和使用限制。`,
        '協調試用、租借或無障礙改善評估，採購前核對申請順序及負擔。',
        '追蹤使用情形與維修窗口；若不合用，協調調整或重新評估。',
      ],
      indicator: '每週受阻次數、實際使用天數、需他人協助程度。',
      review: '設備未使用或環境仍不便時，先查原因再決定是否更換。',
      checkOnly: b.assistiveDevice === 'NO',
    });
  }

  if (
    has('burden', '沒有替手') ||
    has('backup', '希望討論喘息安排') ||
    requested('relief') ||
    gap.length ||
    has('backup', '目前無人替班') ||
    (['FAMILY_LIMITED', 'NO_CAREGIVER'].includes(b.caregiverSituation) && !has('gap', '暫無空檔'))
  ) {
    const when = gap.join('、') || '優先支援時段待確認';
    const alone = b.caregiverSituation === 'NO_CAREGIVER' || has('carer', '無固定人力');
    plans.push({
      id: 'relief',
      title: alone ? '固定照顧人力與備援' : '照顧空檔與喘息',
      basis: [
        when,
        gap.length && a.days?.length && '每週缺人：' + list('days'),
        a.backup?.length && list('backup'),
      ]
        .filter(Boolean)
        .join('；'),
      goals: [
        '完成一週照顧班表，確認至少一個可聯絡的替代支援窗口。',
        '連續兩週讓優先時段有明確分工，記錄仍無人支援的時數。',
        alone
          ? '連續四週維持約定的照顧支持，不因臨時缺人而中斷必要照顧。'
          : '連續四週讓主要照顧者每週至少有一次雙方約定的休息時段。',
      ],
      services: [
        `由個管師與案家確認${gap.length ? when : '空檔'}需要協助的事項及可接受的替班人員。`,
        alone
          ? '評估居家服務、日間照顧或社區支持，協調固定人力。'
          : '評估居家或機構喘息、日間照顧及家庭照顧者支持，核對資格與時段。',
        '每月回顧缺班及替班紀錄，必要時轉介支持資源或調整班表。',
      ],
      indicator: alone
        ? '每週無人支援時數及必要照顧中斷次數。'
        : '每週缺班時數、替班次數及照顧者實際休息時數。',
      review: '若無替手或人力突然中斷，提前聯繫個管師討論備案。',
    });
  }
  if (
    requested('clinical') ||
    b.medicalNursing === 'YES' ||
    (needs.includes('HOME_MEDICAL_NURSING') && b.medicalNursing !== 'NO') ||
    has('change', '剛出院或準備出院') ||
    has('tasks', '用藥提醒')
  ) {
    plans.push({
      id: 'clinical',
      title: '醫護諮詢與照護銜接',
      basis: [
        a.clinical?.length ? list('clinical') : '具體諮詢需求待確認',
        has('tasks', '用藥提醒') && '用藥提醒',
        a.change?.length && list('change'),
      ]
        .filter(Boolean)
        .join('；'),
      goals: [
        '確認照護疑問、聯絡窗口與下一次聯繫日期。',
        '完成一次與醫護團隊的討論，案家能說明後續安排及未解問題。',
        '最近三個月的約定追蹤均有紀錄；如曾中斷，已有補接安排。',
      ],
      services: [
        '由個管師協助整理' + (a.clinical?.length ? list('clinical') : '醫護需求') + '，轉請原醫療團隊評估。',
        '由醫護團隊判斷是否適合到宅服務或其他轉介，與照顧者核對分工。',
        '由個管師追蹤轉介回覆及服務中斷情形，不代替醫療判斷。',
      ],
      indicator: '轉介回覆日期、已完成／預定聯繫次數及未解事項。',
      review: '未獲回覆或照護條件改變時，重新聯繫原團隊。',
      checkOnly: b.medicalNursing === 'NO',
    });
  }
  if (has('long', '維持在家生活') && !plans.length) {
    plans.push({
      id: 'home',
      title: '維持在家生活',
      basis: '案家希望留在熟悉的環境',
      goals: [
        '列出一項影響在家生活的困難。',
        '試行一種雙方同意的支持方式兩週。',
        '最近四週能依本人意願維持居家生活，遇到困難有可求助的窗口。',
      ],
      services: [
        '個管師訪談本人與家屬，盤點生活作息與可用人力。',
        '依缺口討論社區據點、居家支持或親友分工。',
        '回顧支持成效與本人意願，調整居家安排。',
      ],
      indicator: '每週未獲協助的事件與本人意願。',
      review: '若居家安排難以持續，提前召開家庭討論。',
    });
  }
  if (requested('access') || has('difference', '費用負擔') || has('next', '確認可用服務與額度')) {
    const place = has('long', '再討論照顧場所');
    plans.push({
      id: 'access',
      title: place ? '照顧場所與費用選擇' : '申請與費用',
      basis: place ? '案家希望重新討論照顧場所' : '申請進度：' + list('stage'),
      goals: [
        '案家能說明下一步申請程序、所需文件及承辦窗口。',
        '共同完成一次可用資源、自付費用與可負擔範圍的核對。',
        place
          ? '本人與家屬完成一次照顧場所選擇討論，記錄偏好及替代方案。'
          : '連續兩次回顧服務帳單，釐清超出預算或未能使用的原因。',
      ],
      services: [
        '由個管師對照目前進度，協助聯繫照管中心。',
        '核對正式核定內容、單位報價、自費項目與其他可用資源。',
        place
          ? '安排家庭討論，必要時轉介社工比較居家、社區及住宿選項。'
          : '視費用落差轉介社會福利諮詢或調整服務組合。',
      ],
      indicator: '申請進度、未備文件、預估與實付差額。',
      review: '若費用導致停用，重新討論負擔與可替代方案。',
    });
  }
  const ranks = (p: Plan) => (order.includes(p.id) ? order.indexOf(p.id) : order.length);
  return plans.sort((x, y) => ranks(x) - ranks(y));
}

export function planLines(plans: Plan[], a: Answers, choices: Choices) {
  const windows = horizons(a);
  if (!plans.length)
    return ['尚無足夠資料擬定分期計畫。請先與本人確認最想改善的活動、目前協助程度及可配合人力。'];
  return plans.flatMap((p, i) => {
    const choice = choices[p.id] || {};
    const held = p.checkOnly || choice.status === '暫緩安排' || choice.status === '本人暫不接受';
    const status = p.checkOnly
      ? '初評選擇目前不需要，請先核對意願' + (choice.status ? '（' + choice.status + '）' : '')
      : choice.status || '建議討論';
    return [
      '【' + (i + 1) + '】' + p.title + '｜' + status,
      '現況依據：' + p.basis,
      ...periods.flatMap((label, n) => [
        label + '目標（' + windows[n] + '內）：' + p.goals[n],
        (held ? '暫緩，意願確認後再議' : '對應服務') + '：' + p.services[n],
      ]),
      '成效指標：' + p.indicator,
      '分工與追蹤：' +
        (choice.lead || '主責待確認') +
        '，' +
        (choice.start || '追蹤方式待議') +
        '。' +
        p.review,
    ];
  });
}
