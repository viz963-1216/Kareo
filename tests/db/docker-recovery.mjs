// Isolated PostgreSQL recovery on a disposable Linux runner. No Supabase credentials.
import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import pg from 'pg';
import { rehearse } from '../../scripts/backup/rehearse.mjs';
import { seedSource, checkRestore, tableCounts, requestDeletion } from './recovery-fixture.mjs';

const docker = (args, input) =>
  execFileSync('docker', args, {
    input,
    timeout: 120000,
    maxBuffer: 64 * 1024 * 1024,
  });
const cmd = (...args) => docker(args).toString().trim();
const prefix = 'kareo-recovery-' + randomBytes(10).toString('hex');
const password = randomBytes(32).toString('hex');
const volume = prefix + '-backup';
const migrations = 'apps/api/supabase/migrations';
const files = readdirSync(migrations)
  .filter((f) => /^\d{4}_.+\.sql$/.test(f))
  .sort();
const roles =
  'create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;';
const image = 'postgres:17';
const report = {
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  releaseAcceptance: false,
  syntheticOnly: true,
  supabaseManagedRestore: false,
  startedAt: new Date().toISOString(),
  migrations: files.length,
};

async function cluster(kind, run) {
  const name = prefix + '-' + kind;
  const options = kind === 'logical' ? [] : ['--mount', 'type=volume,src=' + volume + ',dst=/recovery'];
  if (kind === 'physical') options.push('-e', 'PGDATA=/recovery/base');
  cmd(
    'create',
    '--name',
    name,
    '-p',
    '127.0.0.1::5432',
    '-e',
    'POSTGRES_PASSWORD=' + password,
    ...options,
    image,
  );
  const pgTool = (...args) => cmd('exec', '-u', 'postgres', name, ...args);
  let db;
  try {
    cmd('start', name);
    const address = cmd('port', name, '5432/tcp');
    assert.match(address, /^127\.0\.0\.1:\d+$/);
    // The temporary initdb server only listens on its Unix socket.
    for (let i = 0; ; i++) {
      try {
        pgTool('pg_isready', '-h', '127.0.0.1', '-U', 'postgres');
        break;
      } catch (e) {
        if (i >= 60) throw e;
        await delay(500);
      }
    }
    db = new pg.Client({
      user: 'postgres',
      password,
      database: 'postgres',
      ssl: false,
      host: '127.0.0.1',
      port: Number(address.split(':')[1]),
      connectionTimeoutMillis: 5000,
    });
    await db.connect();
    if (kind !== 'physical') await db.query(roles);
    await run(db, name, pgTool);
  } finally {
    try {
      await db?.end();
    } finally {
      cmd('rm', '-fv', name);
    }
  }
}

let counts, dump, receipt;
cmd('pull', image);
report.image = cmd('image', 'inspect', '--format', '{{index .RepoDigests 0}}', image);
cmd('volume', 'create', volume);
try {
  await cluster('source', async (db, name, pgTool) => {
    for (const file of files) await db.query(readFileSync(migrations + '/' + file, 'utf8'));
    await seedSource(db);
    counts = await tableCounts(db);
    assert.equal(counts.leads, 1);
    assert.equal(counts.assessments, 2);
    report.tables = Object.keys(counts).length;
    dump = rehearse(name);
    report.encryptedRoundTrip = { format: 'age', wrongKeyRejected: true, corruptionRejected: true };
    report.dumpSha256 = createHash('sha256').update(dump).digest('hex');
    cmd('exec', '-u', 'root', name, 'chown', 'postgres:postgres', '/recovery');
    pgTool(
      'pg_basebackup',
      '-D',
      '/recovery/base',
      '-X',
      'stream',
      '-c',
      'fast',
      '--manifest-checksums=SHA256',
    );
    pgTool('pg_verifybackup', '/recovery/base');
    report.manifestSha256 = pgTool('sha256sum', '/recovery/base/backup_manifest').split(' ')[0];
    // Retain only a synthetic receipt in the runner process, outside both backups.
    receipt = await requestDeletion(db);
  });
  for (const kind of ['logical', 'physical']) {
    const start = Date.now();
    await cluster(kind, async (db, name) => {
      if (kind === 'logical') {
        // pg_dump --schema=public includes CREATE SCHEMA. This target is a fresh disposable container.
        await db.query('DROP SCHEMA public RESTRICT');
        assert.equal(createHash('sha256').update(dump).digest('hex'), report.dumpSha256);
        docker(
          [
            'exec',
            '-i',
            '-u',
            'postgres',
            name,
            'pg_restore',
            '--exit-on-error',
            '--single-transaction',
            '-d',
            'postgres',
          ],
          dump,
        );
      }
      await checkRestore(db, counts, receipt);
    });
    report[kind] = { status: 'PASS', elapsedMs: Date.now() - start, retryDeleted: 0 };
    console.log(kind + ' restore, rejection, replay and retry passed');
  }
} finally {
  cmd('volume', 'rm', volume);
}
mkdirSync('local-evidence', { recursive: true });
writeFileSync('local-evidence/docker-recovery.json', JSON.stringify(report, null, 2) + '\n');
