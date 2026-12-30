import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'backup-guard-'));
  t.after(() => rmSync(root, {recursive:true,force:true}));
  const dir = join(root,'dest');
  mkdirSync(dir,{mode:0o700});
  const identity = join(root,'key');
  execFileSync('age-keygen',['-o',identity],{stdio:'ignore'});
  const env = {
    PATH: root+':'+process.env.PATH, KAREO_BACKUP_MODE:'live',
    KAREO_BACKUP_RECIPIENT:execFileSync('age-keygen',['-y',identity],{encoding:'utf8'}).trim(),
    KAREO_BACKUP_DIR:dir, KAREO_BACKUP_HOST:'aws-0-ap-northeast-1.pooler.supabase.com',
    KAREO_BACKUP_CA:join(root,'ca'), KAREO_BACKUP_DB_PASSWORD:'fake-test-password',
    KAREO_BACKUP_ROLE:'backup_reader', PGHOSTADDR:'192.0.2.10',
  };
  writeFileSync(env.KAREO_BACKUP_CA,'test-only');
  writeFileSync(join(root,'pg_dump'),`#!/bin/bash
set -eu
[[ -z \${PGHOSTADDR:-} && $PGSSLMODE == verify-full && $PGPASSWORD == fake-test-password ]] || exit 9
[[ "$*" == *--username=backup_reader.ojawadobnaxduxybqolk* && "$*" == *--schema=public* ]] || exit 9
echo "fake-test-password" >&2
if [[ -n \${TEST_EMPTY:-} ]]; then exit 0; fi
printf 'PGDMP-synthetic'
exit "\${TEST_EXIT:-0}"
`,{mode:0o700});
  function run(extra={}) {
    const r = spawnSync('bash',['scripts/backup/encrypt.sh'],{env:{...env,...extra}, encoding:'utf8'});
    assert.doesNotMatch(r.stderr+r.stdout,/fake-test-password|PGDMP-synthetic/);
    return r;
  }
  return {dir,identity,run};
}

test('refuse missing key, other projects, incorrect port, bad mode and non-private directories',t=>{
  const {dir,run}=fixture(t);
  const invalidRecipients = [
    'age1' + 'q'.repeat(58),
    'age1pq1' + 'q'.repeat(1952),
    'age1customplugin1' + 'q'.repeat(58),
  ];
  for (const recipient of invalidRecipients) {
    const result = run({ KAREO_BACKUP_RECIPIENT: recipient });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /failed: recipient/);
  }
  for(const bad of [{KAREO_BACKUP_RECIPIENT:''},{KAREO_BACKUP_HOST:'db.other.supabase.co'},
    {KAREO_BACKUP_HOST:'aws-0-ap-northeast-1.pooler.supabase.com:6543'},
    {KAREO_BACKUP_DB_PASSWORD:''},{KAREO_BACKUP_MODE:'synthetic'},{KAREO_BACKUP_MODE:''},
    {KAREO_BACKUP_CA:'/nonexistent-ca'},{KAREO_BACKUP_ROLE:'postgres.other'}]) {
    assert.notEqual(run(bad).status,0);
  }
  chmodSync(dir,0o755);
  assert.notEqual(run().status,0);
  assert.deepEqual(readdirSync(dir),[]);
});

test('partial output from failed pg_dump never becomes a backup',t=>{
  const {dir,run}=fixture(t);
  assert.notEqual(run({TEST_EXIT:'1'}).status,0);
  assert.notEqual(run({TEST_EMPTY:'1'}).status,0);
  assert.deepEqual(readdirSync(dir),[]);
});

test('completed exports are private, distinct, verifiable and recoverable',t=>{
  const {dir,identity,run}=fixture(t);
  for(let i=0;i<2;i++){
    const r=run(); assert.equal(r.status,0,r.stderr);
    const [sha,name]=r.stdout.trim().split('  ');
    const bytes=readFileSync(join(dir,name));
    assert.equal(statSync(join(dir,name)).mode & 0o777,0o600);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
    assert.equal(execFileSync('age',['-d','-i',identity],{input:bytes}).toString(),'PGDMP-synthetic');
  }
  assert.equal(readdirSync(dir).length,2);
});

test('systemd credential file works and conflicting password sources are rejected', t => {
  const {dir,run}=fixture(t);
  const credentials=join(dir,'credentials');
  mkdirSync(credentials,{mode:0o700});
  writeFileSync(join(credentials,'db-password'),'fake-test-password\n',{mode:0o600});
  assert.notEqual(run({CREDENTIALS_DIRECTORY:credentials}).status,0);
  const result=run({CREDENTIALS_DIRECTORY:credentials, KAREO_BACKUP_DB_PASSWORD:''});
  assert.equal(result.status,0,result.stderr);
});
