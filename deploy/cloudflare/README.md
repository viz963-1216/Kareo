# Kareo Cloudflare public preview

Submission Version CF-001-r1

This parallel target uses the public-resources build and the five public GET handlers. The existing Netlify release, private session deletion journal, consent, leads, assessment writes and admin APIs remain separate. No R2 migration is needed for these public reads. Do not retire the Netlify deletion path or change DNS as part of this preview.

## Build and deploy

- Use a clean Git checkout, Linux, Node 22 and npm. From the repository root run `node --test deploy/cloudflare/router.test.mjs` and `npx wrangler@4 deploy --dry-run`. Wrangler runs the custom build in wrangler.jsonc. The build installs locked dependencies and reuses scripts/build-site.mjs, including the public address modules. Static uploads are restricted to dist.
- Cloudflare Workers Builds project kareo-preview, repo root, explicit reviewed branch, no extra build command, deploy command `npx wrangler@4 deploy`. Disable other branch builds. Keep production on release via Netlify. Never use a preview with privileged credentials for unreviewed branch builds.
- Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY only as encrypted runtime secrets for the approved Kareo environment, never as build variables. Database routes cannot function without these. Keep request logging disabled. Enable no additional domain or paid plan.
- Verify /, a direct reload of /info, /kareo-version.json commit and /kareo-public-version.json scope. Check provider list, detail, knowledge records/status and the external transportation link against the existing service. Verify no-store on API responses, JSON 404 on private routes and no personal submissions. Check CPU and error metrics under normal traffic before promotion.
- Rollback by disabling the preview worker or reverting to a verified deployment. Do not switch traffic without staging review and a tested release. Integrate the family tools PR through staging separately.
