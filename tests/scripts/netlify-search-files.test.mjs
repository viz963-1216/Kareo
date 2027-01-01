import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { copyNetlifySearchFiles } from '../../scripts/lib/netlify-search-files.mjs';

const production = { NETLIFY: 'true', CONTEXT: 'production', BRANCH: 'release', SITE_NAME: 'kareo-tw' };

test('Netlify release copies robots.txt and a sitemap for the three approved public URLs', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'kareo-search-'));
  t.after(() => rm(output, { recursive: true, force: true }));

  await copyNetlifySearchFiles(output, production);
  assert.deepEqual((await readdir(output)).sort(), ['robots.txt', 'sitemap.xml']);

  const robots = await readFile(join(output, 'robots.txt'), 'utf8');
  assert.match(robots, /^User-agent: \*\s+Allow: \/\s+Sitemap: https:\/\/kareo-tw\.netlify\.app\/sitemap\.xml\s*$/);
  const sitemap = await readFile(join(output, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url), [
    'https://kareo-tw.netlify.app/',
    'https://kareo-tw.netlify.app/resources',
    'https://kareo-tw.netlify.app/info',
  ]);
});

test('previews, non-release branches, other Netlify sites and non-Netlify builds get no search files', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'kareo-search-'));
  t.after(() => rm(output, { recursive: true, force: true }));

  for (const env of [
    { ...production, CONTEXT: 'deploy-preview' },
    { ...production, CONTEXT: 'branch-deploy' },
    { ...production, BRANCH: 'staging' },
    { ...production, SITE_NAME: 'kareo-acceptance-tw' },
    { ...production, NETLIFY: undefined },
    {},
  ]) {
    await copyNetlifySearchFiles(output, env);
    assert.deepEqual(await readdir(output), []);
  }
});
