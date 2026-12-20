import assert from 'node:assert/strict';

async function seedLead(observer) {
  const now = new Date().toISOString();
  // Supply synthetic values for required columns; real constraints and RPCs remain active.
  const rows = [
    [
      'sessions',
      {
        id: 'PG-CONTROL',
        status: 'ACTIVE',
        token_hash: 'control-hash',
        expires_at: new Date(Date.now() + 86400000).toISOString(),
      },
    ],
    ['consents', { id: 'PG-CC', session_id: 'PG-CONTROL', withdrawn_at: null }],
    ['assessments', { id: 'PG-CA', session_id: 'PG-CONTROL', status: 'COMPLETED' }],
    [
      'sessions',
      {
        id: 'PG-S',
        status: 'ACTIVE',
        token_hash: 'synthetic-hash',
        expires_at: new Date(Date.now() + 86400000).toISOString(),
      },
    ],
    ['consents', { id: 'PG-C', session_id: 'PG-S', withdrawn_at: null }],
    ['providers', { id: 'PG-P' }],
    ['providers', { id: 'PG-P2' }],
    ['assessments', { id: 'PG-A', session_id: 'PG-S', status: 'COMPLETED' }],
    ['recommendation_runs', { id: 'PG-R', assessment_id: 'PG-A', service_type: 'HOME_CARE' }],
    ['recommendation_items', { id: 'PG-I', recommendation_run_id: 'PG-R', provider_id: 'PG-P', rank: 1 }],
    ['recommendation_items', { id: 'PG-I2', recommendation_run_id: 'PG-R', provider_id: 'PG-P2', rank: 2 }],
  ];
  for (const [table, row] of rows) {
    assert.match(table, /^[a-z_]+$/);
    const cols = (
      await observer.query(
        "select column_name,data_type from information_schema.columns where table_schema='public' and table_name=$1 and is_nullable='NO' and column_default is null",
        [table],
      )
    ).rows;
    for (const { column_name: c, data_type: t } of cols)
      if (!(c in row))
        row[c] = /timestamp|date/.test(t)
          ? now
          : /int|numeric|double|real/.test(t)
            ? 0
            : t === 'boolean'
              ? false
              : ['json', 'jsonb', 'ARRAY'].includes(t)
                ? '{}'
                : 'SYNTHETIC';
    const keys = Object.keys(row);
    for (const k of keys) assert.match(k, /^[a-z_]+$/);
    await observer.query(
      `insert into ${table} (${keys.join(',')}) values (${keys.map((_, i) => '$' + (i + 1)).join(',')})`,
      keys.map((k) => row[k]),
    );
  }
}
const leadPayload = (id = 'PG-LEAD-1', key = '11111111-1111-1111-1111-111111111111', provider = 'PG-P') => ({
  id,
  sessionId: 'PG-S',
  assessmentId: 'PG-A',
  recommendationId: 'PG-R',
  providerId: provider,
  serviceType: 'HOME_CARE',
  contactName: 'Synthetic',
  contactPhone: '0900000000',
  contactConsentAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  idempotencyKey: key,
  requestFingerprint: 'synthetic-' + provider,
  consentId: 'PG-C',
  sessionTokenHash: 'synthetic-hash',
});

const operatorId = 'LOCAL-SYNTHETIC-OPERATOR';
const rpc = async (db, name, payload) =>
  (await db.query('select public.' + name + '($1::jsonb) as result', [JSON.stringify(payload)])).rows[0]
    .result;

export async function tableCounts(db) {
  const counts = {};
  const tables = await db.query(
    "select tablename from pg_tables where schemaname='public' order by tablename",
  );
  for (const { tablename } of tables.rows) {
    assert.match(tablename, /^[a-z][a-z0-9_]*$/);
    counts[tablename] = (await db.query('select count(*)::int n from public.' + tablename)).rows[0].n;
  }
  return counts;
}

export async function seedSource(db) {
  await seedLead(db);
  await rpc(db, 'create_lead_with_idempotency', leadPayload());
  await db.query(
    `insert into internal_operators(id,display_name,roles,key_hash,active,created_at)
    values ($1,'test',array['DATA_STEWARD'],repeat('a',64),true,now())`,
    [operatorId],
  );
}

export async function requestDeletion(db) {
  const receipt = {
    projectRef: 'LOCAL-SYNTHETIC',
    schemaVersion: 1,
    sessionId: 'PG-S',
    action: 'USER_DELETED',
    requestedAt: new Date().toISOString(),
  };
  await rpc(db, 'request_session_deletion', { sessionId: receipt.sessionId, now: receipt.requestedAt });
  assert.equal(
    (await db.query("select status from sessions where id='PG-S'")).rows[0].status,
    'DELETION_REQUESTED',
  );
  return receipt;
}

export async function checkRestore(db, counts, receipt) {
  const payload = {
    operatorId,
    operatorKeyHash: 'a'.repeat(64),
    projectRef: receipt.projectRef,
    receipts: [receipt],
  };
  const state = async () => {
    assert.deepEqual(await tableCounts(db), counts);
    assert.equal((await db.query("select status from sessions where id='PG-S'")).rows[0].status, 'ACTIVE');
    assert.equal(
      (
        await db.query(
          'select count(*) from leads where contact_name is not null and contact_phone is not null',
        )
      ).rows[0].count,
      '1',
    );
  };
  await state();
  await assert.rejects(
    rpc(db, 'replay_deletion_receipts', {
      ...payload,
      receipts: [receipt, { ...receipt, projectRef: 'foreign' }],
    }),
    /DELETION_REPLAY_INVALID/,
  );
  await state();
  for (let i = 0; i < 2; i++) {
    const replay = await rpc(db, 'replay_deletion_receipts', payload);
    assert.equal(replay.receiptsRead, 1);
    const result = await rpc(db, 'run_deletion_cleanup_recorded', {
      operatorId,
      runId: 'DRUN-LOCAL_RESTORE_TEST' + i,
      now: new Date().toISOString(),
      dryRun: false,
    });
    assert.equal(result.status, 'SUCCESS');
    assert.equal(result.sessionsDeleted, 1 - i);
    assert.equal((await db.query("select status from sessions where id='PG-S'")).rows[0].status, 'DELETED');
    assert.deepEqual((await db.query('select session_id from assessments')).rows, [
      { session_id: 'PG-CONTROL' },
    ]);
    assert.equal(
      (
        await db.query(
          "select count(*) from leads where contact_phone is null and contact_name is null and status='CANCELLED'",
        )
      ).rows[0].count,
      '1',
    );
  }
}
