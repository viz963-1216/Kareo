import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';

// Publish these files only on the one public Netlify release site.
export async function copyNetlifySearchFiles(output, env) {
  if (env.NETLIFY !== 'true' || env.CONTEXT !== 'production' ||
      env.BRANCH !== 'release' || env.SITE_NAME !== 'kareo-tw') {
    return;
  }

  await Promise.all(['robots.txt', 'sitemap.xml'].map((file) =>
    copyFile(new URL(`../../deploy/netlify/search/${file}`, import.meta.url), join(output, file))
  ));
}
