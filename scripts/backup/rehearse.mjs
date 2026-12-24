import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

// Synthetic containers only. A temporary private identity is never uploaded.
export function rehearse(container) {
  const dir = mkdtempSync(join(tmpdir(), 'kareo-check-'));
  const run = (cmd, args, input, env = {}) => execFileSync(cmd, args, {
    input, env: { PATH: process.env.PATH, ...env }, timeout: 120000,
    maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
  });
  try {
    const identity = join(dir, 'identity');
    const wrong = join(dir, 'other');
    for (const path of [identity, wrong]) run('age-keygen', ['-o', path]);
    const recipient = run('age-keygen', ['-y', identity]).toString().trim();
    const result = run('bash', ['scripts/backup/encrypt.sh'], undefined, {
      KAREO_BACKUP_RECIPIENT: recipient, KAREO_BACKUP_DIR: dir,
      KAREO_BACKUP_MODE: 'synthetic', KAREO_TEST_CONTAINER: container,
      ...(process.env.DOCKER_HOST ? { DOCKER_HOST: process.env.DOCKER_HOST } : {}),
      HOME: process.env.HOME,
    }).toString().trim();
    const [digest, file] = result.split('  ');
    assert.match(file, /^kareo-[0-9TZ-]+[a-f0-9-]+\.dump\.age$/);
    const bytes = readFileSync(join(dir, file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
    const decrypt = (path, data) => run('age', ['-d', '-i', path], data);
    const dump = decrypt(identity, bytes);
    assert.equal(dump.subarray(0, 5).toString(), 'PGDMP');
    assert.throws(() => decrypt(wrong, bytes), e => e.status === 1);
    bytes[bytes.length - 1] ^= 1;
    assert.throws(() => decrypt(identity, bytes), e => e.status === 1);
    return dump;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
