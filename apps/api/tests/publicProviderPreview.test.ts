import providerRows from '../../../data/providers/staging/providers.json';
import coordinates from '../../../data/residence/provider-coordinates.json';
import ntpcManifest from '../../../data/providers/qa/ntpc-home-care-manifest.json';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { publicProviderApi as api, previewRotationHash } from '../../web/src/publicData/providerPreview';
import { stableRotationHash } from '../src/services/recommendationService';
import type { AssessmentRequest } from '../../web/src/types/api';

async function assess(overrides: Partial<AssessmentRequest> = {}) {
  const session = await api.createSession();
  const request: AssessmentRequest = { sessionId: session.sessionId, ageRange: '75_84',
    location: { precision:'DISTRICT',city:'新北市',district:'三重區',lat:null,lng:null },
    livingSituation:'WITH_FAMILY',caregiverSituation:'FAMILY_LIMITED',mobilityLevel:'NEEDS_ASSISTANCE',dailyLivingLevel:'PARTIAL_ASSISTANCE',
    needs:{homeCare:'YES',medicalNursing:'NO',assistiveDevice:'YES',transportation:'NO'}, freeText:'',...overrides };
  return api.submitAssessment(request);
}
beforeEach(() => { api.reset(); vi.setSystemTime(new Date('2026-10-08T02:00:00Z')); });
describe('public real records and actual rule engine; no contract mock fixtures', () => {
  it.each([
    ['CAT-HC-NTPC-1A4C3759499A', '暫停派案至改善為止'],
    ['CAT-HC-NTPC-51C4F7180A5E', '自民國 116 年 1 月 1 日起暫停派案'],
    ['CAT-HC-NTPC-A79AED6D446B', '自民國 116 年 1 月 1 日起暫停派案'],
    ['CAT-HC-NTPC-6DF3F4044008', '自民國 116 年 1 月 1 日起暫停派案'],
    ['CAT-HC-NTPC-F1959FEE81C6', '暫停派案至改善為止'],
    ['TP-HC-152', '解除狀態待主管機關確認'],
  ] as const)('keeps %s visible in the directory and out of nearest recommendations', async (id, notice) => {
    const provider = await api.getProvider(id);
    expect(provider?.publicInfo).toMatchObject({ checkedAt: '2027-01-01' });
    expect(provider?.publicInfo?.notice).toContain(notice);
    const { lat, lng } = coordinates[id];
    const assessment = await assess({
      location: { precision: 'EXACT', city: provider!.city, district: provider!.district, lat, lng },
    });
    const result = await api.getRecommendation({ assessmentId: assessment.assessmentId, serviceType: 'HOME_CARE' });
    expect(result.rankingType).toBe('DISTANCE');
    expect(result.providers.length).toBeGreaterThan(0);
    expect(result.providers.map(p => p.id)).not.toContain(id);
  });

  it('keeps the unresolved Sanmu entry inactive and shows verified corrections for other entries', async () => {
    expect(await api.getProvider('CAT-HC-NTPC-78959D434442')).toBeNull();
    expect((await api.getProvider('CAT-HC-NTPC-69AB4F2ACEC0'))?.publicInfo?.notice).toContain('119 年 12 月 31 日');
    expect((await api.getProvider('TP-HC-024'))?.publicInfo?.notice).toContain('續評正式結果待確認');
    expect((await api.getProvider('TP-HC-146'))?.phone).toBe('02-7752-2272#260');
  });

  it('explicit NO wins over functional impairment and changes the result', async () => {
    const yes = await assess();
    expect(yes.careNeedProfile.careNeeds).toEqual(['HOME_CARE','ASSISTIVE_DEVICE']);
    expect(yes.knowledgeVersion).toBe('KB-2026-12-22-001');
    const no = await assess({mobilityLevel:'BEDRIDDEN',needs:{homeCare:'NO',medicalNursing:'NO',assistiveDevice:'NO',transportation:'NO'}});
    expect(no.careNeedProfile.careNeeds).toEqual([]);
    expect(no.careNeedProfile.summary).not.toBe(yes.careNeedProfile.summary);
    await expect(api.getRecommendation({assessmentId:no.assessmentId,serviceType:'HOME_CARE'})).rejects.toThrow('未包含');
  });
  it('district changes select same-district institutions with actual service coverage', async () => {
    let a = await assess();
    let r = await api.getRecommendation({assessmentId:a.assessmentId,serviceType:'HOME_CARE'});
    const sourceCandidates = (district: string) => new Set(ntpcManifest.rows.filter(x=>!x.suspended && x.districts.includes(district) && providerRows.some(p=>p.id===x.providerId && p.city==='新北市' && p.district===district)).map(x=>x.providerId));
    const sanchong = sourceCandidates('三重區');
    expect(r.providers).toHaveLength(3);
    expect(new Set(r.providers.map(p=>p.id)).size).toBe(3);
    expect(r.providers.every(p=>sanchong.has(p.id))).toBe(true);
    expect(r.rankingType).toBe('DISTRICT_ROTATION');
    expect(r.providers.every(p=>p.distanceKm===null)).toBe(true);
    const again = await api.getRecommendation({assessmentId:a.assessmentId,serviceType:'HOME_CARE'});
    expect(again.providers).toEqual(r.providers);
    a = await assess({location:{precision:'DISTRICT',city:'新北市',district:'土城區',lat:null,lng:null}});
    r = await api.getRecommendation({assessmentId:a.assessmentId,serviceType:'HOME_CARE'});
    expect(r.providers).toHaveLength(3);
    expect(r.providers.every(p=>sourceCandidates('土城區').has(p.id))).toBe(true);
    a = await assess({location:{precision:'DISTRICT',city:'新北市',district:'坪林區',lat:null,lng:null}});
    r = await api.getRecommendation({assessmentId:a.assessmentId,serviceType:'HOME_CARE'});
    // Only two officially eligible institutions are physically in 坪林.
    // Other districts serving 坪林 must not fill the third card.
    expect(r.providers).toHaveLength(2);
    expect(r.providers.every(p=>sourceCandidates('坪林區').has(p.id))).toBe(true);
  });
  it('device recommendations select same-district store locations without claiming delivery coverage', async () => {
    for (const district of ['松山區','大安區']) {
      const a = await assess({location:{precision:'DISTRICT',city:'臺北市',district,lat:null,lng:null}});
      const r = await api.getRecommendation({assessmentId:a.assessmentId,serviceType:'ASSISTIVE_DEVICE'});
      expect(r.providers).toHaveLength(3);
      expect(r.providers.every(p=>providerRows.some(source=>source.id===p.id && source.city==='臺北市' && source.district===district && source.type==='ASSISTIVE_DEVICE' && source.status==='ACTIVE'))).toBe(true);
      expect(r.providers.every(p=>p.distanceKm===null)).toBe(true);
      expect(r.notice).toMatch(/到府服務.*另洽商家/);
      expect(r.providers.every(p=>!p.reasons.some(reason=>reason.startsWith('服務範圍包含')))).toBe(true);
      expect(await api.getRecommendation({assessmentId:a.assessmentId,serviceType:'ASSISTIVE_DEVICE'})).toEqual(r);
      for(const p of r.providers) {
        const detail=await api.getProvider(p.id);
        expect(detail?.address).toBe(p.address);
        expect(detail?.googleMapsUrl).toBe(p.googleMapsUrl);
        expect(detail?.serviceAreaStatus).toBe('UNCONFIRMED');
        expect(new URL(p.googleMapsUrl).searchParams.get('query')).toBe(p.address);
      }
    }
    const shops = await api.getProviders({serviceType:'ASSISTIVE_DEVICE',page:1,pageSize:20});
    expect(shops.totalCount).toBe(providerRows.filter(p=>p.type==='ASSISTIVE_DEVICE').length);
    expect(shops.items.filter(p=>p.id!=='NTPC-AD-010').every(p=>p.serviceAreaStatus==='UNCONFIRMED')).toBe(true);
    expect((await api.getProvider('NTPC-AD-010'))?.contractRegions).toEqual([]);
  });
  it('all real resources are listed and centres never enter recommendation', async () => {
    const resources = await api.getProviders({page:1,pageSize:50});
    expect(resources.totalCount).toBe(providerRows.filter(p=>p.status==='ACTIVE').length);
    expect(resources.items.some(p=>/MOCK|示範機構|測試單位/.test(p.id+' '+p.name))).toBe(false);
    const centers = await api.getProviders({resourceCategory:'ASSISTIVE_DEVICE_CENTER',page:1,pageSize:20});
    expect(centers.totalCount).toBe(providerRows.filter(p=>p.resourceCategory==='ASSISTIVE_DEVICE_CENTER').length);
    expect(centers.items.every(p=>p.services.length===0)).toBe(true);
    const detail = await api.getProvider('NTPC-HC-003');
    expect(detail?.name).toContain('長照');
    expect(detail?.googleMapsUrl).toMatch(/^https:\/\/www.google.com\/maps\//);
    expect(await api.getProvider('PROV-MOCK-001')).toBeNull();
  });
  it('official New Taipei cross-city institutions remain readable and a suspended institution is unavailable', async () => {
    const rows=await api.getProviders({serviceType:'HOME_CARE',city:'新北市',areaFilter:'SERVICE_AREA',pageSize:50});
    expect(rows.totalCount).toBe(365);
    for(const row of ntpcManifest.rows.filter(x=>x.outsideLocatedCity)) {
      const p=await api.getProvider(row.providerId);
      expect(p).not.toBeNull();expect(['桃園市','基隆市']).toContain(p?.city);
      expect(p?.serviceAreas.every(a=>a.city==='新北市')).toBe(true);
    }
    for(const row of ntpcManifest.rows.filter(x=>x.suspended))expect(await api.getProvider(row.providerId)).toBeNull();
  });
  it('published knowledge filters do not leak another jurisdiction', async () => {
    const records = await api.getKnowledgeRecords({jurisdiction:'NEW_TAIPEI',page:1,pageSize:20});
    expect(records.totalCount).toBeGreaterThan(0);
    expect(records.items.every(r=>r.jurisdiction==='NEW_TAIPEI')).toBe(true);
    expect(records.items.every(r=>r.source.url?.startsWith('https://'))).toBe(true);
    expect(records.items.some(r=>r.summary.includes('22710'))).toBe(false);
    expect(records.knowledgeVersion).toBe('KB-2026-12-22-001');
  });
  it('shows the reviewed NTPC contacts once effective in Taipei', async () => {
    vi.setSystemTime(new Date('2026-12-22T02:00:00Z'));
    const records = await api.getKnowledgeRecords({jurisdiction:'NEW_TAIPEI',category:'APPLICATION',page:1,pageSize:20});
    expect(records.totalCount).toBe(2);
    const summary = records.items.map(r => r.summary).join(' ').replace(/\s/g, '');
    expect(summary).toContain('02-2995-5000分機22710');
    expect(summary).toContain('板樹分站位於新北市板橋區中正路10號5樓');
    expect(summary).not.toMatch(/02-2257-7155|英士路192號5樓/);
    expect(records.knowledgeVersion).toBe('KB-2026-12-22-001');
  });
  it('rejects out of scope locations, stale analyses and precise GPS', async () => {
    await expect(assess({location:{precision:'DISTRICT',city:'桃園市',district:'桃園區',lat:null,lng:null}})).rejects.toThrow('僅支援');
    await expect(assess({location:{precision:'DISTRICT',city:'臺北市',district:'三重區',lat:null,lng:null}})).rejects.toThrow('不屬於');
    await expect(assess({location:{precision:'GPS',city:'臺北市',district:'大安區',lat:25,lng:121}})).rejects.toThrow('精確定位');
    const a=await assess(); api.reset();
    await expect(api.getRecommendation({assessmentId:a.assessmentId,serviceType:'HOME_CARE'})).rejects.toThrow('先完成');
  });
  it('browser hashing agrees with the actual backend rotation seed', async () => {
    const seed=['session','新北市','三重區','2026-10-08','NTPC-HC-003'];
    expect(await previewRotationHash(seed)).toBe(stableRotationHash(seed));
    expect(await previewRotationHash(['session','臺北市',null,'2026-10-08','TP-HC-001'])).toBe(stableRotationHash(['session','臺北市',null,'2026-10-08','TP-HC-001']));
  });
});

describe('official catalogue filters and center services', () => {
  it('SMART_TECH is the four current official stores, with current official addresses', async () => {
    const r = await api.getProviders({assistiveProgram:'SMART_TECH',pageSize:50});
    expect(r.totalCount).toBe(4);
    expect(r.items.map(p=>p.name).sort()).toEqual(['維思感創股份有限公司','益康儀器有限公司','康澄國際股份有限公司','點通科技股份有限公司'].sort());
    const yikang = r.items.find(p=>p.name==='益康儀器有限公司');
    expect(yikang?.address).toBe('臺北市中正區開封街1段60號');
    expect(yikang?.publicInfo?.assistivePrograms).toEqual(['PURCHASE','SMART_TECH']);
    const purchase = await api.getProviders({assistiveProgram:'PURCHASE',q:'益康',pageSize:50});
    expect(purchase.items.some(p=>p.id===yikang?.id)).toBe(true);
    expect(r.appliedFilters.assistiveProgram).toBe('SMART_TECH');
    expect(r.items.every(p=>p.publicInfo?.assistivePrograms.includes('SMART_TECH'))).toBe(true);
  });
  it('classification never creates delivery coverage and invalid combinations fail', async () => {
    await expect(api.getProviders({assistiveProgram:'SMART_TECH',serviceType:'HOME_CARE'})).rejects.toThrow();
    await expect(api.getProviders({assistiveProgram:'PURCHASE',resourceCategory:'ASSISTIVE_DEVICE_CENTER'})).rejects.toThrow();
    const r = await api.getProviders({assistiveProgram:'PURCHASE',city:'臺北市',district:'中正區',areaFilter:'SERVICE_AREA',pageSize:50});
    expect(r.items).toEqual([]);
  });
  it('branches show sourced public services while remaining outside recommendation', async () => {
    const p = await api.getProvider('NTPC-ARC-B10');
    expect(p?.city).toBe('臺北市');expect(p?.district).toBe('南港區');
    expect(p?.services).toEqual([]);expect(p?.publicInfo?.publicServices).toContain('部分時段輔具評估（需預約）');
    expect(p?.publicInfo?.notice).toContain('不辦理補助核定');
  });
  it('new Taipei districts actually enter lookup and recommendation, blank/uncontracted entries do not', async () => {
    const r = await api.getProviders({serviceType:'HOME_CARE',city:'臺北市',district:'北投區',areaFilter:'SERVICE_AREA',pageSize:50});
    expect(r.totalCount).toBeGreaterThan(10);
    expect(r.items.some(p=>p.id==='TP-HC-198')).toBe(false);
    const a = await assess({location:{precision:'DISTRICT',city:'臺北市',district:'北投區',lat:null,lng:null}});
    const top = await api.getRecommendation({assessmentId:a.assessmentId,serviceType:'HOME_CARE'});
    expect(top.providers).toHaveLength(3);
    const details = await Promise.all(top.providers.map(p=>api.getProvider(p.id)));
    expect(details.every(p=>p?.city==='臺北市' && p.district==='北投區' && p.serviceAreas.some(a=>a.city==='臺北市' && a.district==='北投區'))).toBe(true);
  });
});
