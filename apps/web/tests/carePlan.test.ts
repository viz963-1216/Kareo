import test from 'node:test';
import assert from 'node:assert/strict';
import { handoffText, type Base } from '../src/summary/handoff.ts';
import { buildPlans, planLines } from '../src/summary/carePlan.ts';

const base: Base = {
  ageRange: '75_84',
  livingSituation: 'WITH_FAMILY',
  mobilityLevel: 'INDEPENDENT',
  caregiverSituation: 'FAMILY_AVAILABLE',
  dailyLivingLevel: 'INDEPENDENT',
  homeCare: 'UNKNOWN',
  medicalNursing: 'UNKNOWN',
  assistiveDevice: 'UNKNOWN',
  transportation: 'UNKNOWN',
};
const summary = {
  generatedDate: '2026-12-21',
  knowledgeVersion: 'sample',
  careNeeds: [],
  priority: [],
  summaryLines: ['初評'],
};

test('prioritizes the chosen trip and pairs each period with its own service', () => {
  const a = {
    topics: ['就醫接送'],
    short: ['安排下一次就醫'],
    tasks: ['洗澡'],
    purpose: ['回診'],
    escort: ['需輪椅車位'],
    frequency: ['每週 3 次'],
    barrier: ['必須走樓梯'],
    floor: ['3 層'],
    cycle: ['兩週、1 個月、3 個月'],
  };
  const report = handoffText(
    base,
    [],
    a,
    summary,
    '',
    '',
    { date: '2026-12-20', review: '2027-01-03' },
    { trip: { lead: '個管師', start: '每週電話確認' } },
  );
  const first = report.split('【1】')[1].split('【2】')[0];
  assert.match(
    first,
    /就醫與往返接送.*每週 3 次.*3 層.*短期目標（2 週內）.*樓層至車邊.*中期目標（1 個月內）.*輪椅車位.*長期目標（3 個月內）.*成效指標.*個管師，每週電話確認/s,
  );
  assert.equal(first.match(/對應服務/g)?.length, 3);
  assert.match(report, /下次追蹤：2027-01-03/);
  assert.match(report, /協調居家沐浴協助/);
});

test('does not import hidden questions, arbitrary values or fabricate a visit', () => {
  const report = handoffText(
    base,
    [],
    { purpose: ['洗腎'], tasks: ['SECRET'], floor: ['3 層'] },
    summary,
    '',
  );
  assert.doesNotMatch(report, /洗腎|SECRET|3 層|短期目標/);
  assert.match(report, /尚無足夠資料/);
  assert.match(report, /訪談時間：待確認/);
});

test('retains the refusal even when the need is discussed', () => {
  const a = { topics: ['就醫接送'] };
  const plans = buildPlans({ ...base, transportation: 'NO' }, [], a);
  const report = planLines(plans, a, { trip: { status: '本人暫不接受' } }).join('\n');
  assert.match(report, /核對意願.*本人暫不接受/);
  assert.doesNotMatch(report, /對應服務/);
  assert.equal(report.match(/暫緩，意願確認後再議/g)?.length, 3);
});

test('distinguishes regular support without a caregiver from caregiver respite', () => {
  const report = handoffText(
    { ...base, caregiverSituation: 'NO_CAREGIVER' },
    [],
    { gap: ['夜間'], days: ['3 天'] },
    summary,
    '',
  );
  assert.match(report, /固定照顧人力與備援.*夜間.*3 天.*必要照顧中斷次數/s);
  assert.doesNotMatch(report, /主要照顧者每週至少/);
});
