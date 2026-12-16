# Kareo Cloudflare public preview

Submission Version CF-002-r14

This parallel target uses the public-resources build and the five public GET handlers. The existing Netlify release, private session deletion journal, consent, leads, assessment writes and admin APIs remain separate. No R2 migration is needed for these public reads. Do not retire the Netlify deletion path or change DNS as part of this preview.

## Build and deploy

- Use a clean Git checkout, Linux, Node 22 and npm. From the repository root run `node --test deploy/cloudflare/router.test.mjs` and `npx wrangler@4 deploy --dry-run`. Wrangler runs the custom build in wrangler.jsonc. The build installs locked dependencies and reuses scripts/build-site.mjs, including the public address modules. Static uploads are restricted to dist.
- Cloudflare Workers Builds project kareo, repo root, explicit reviewed branch, no extra build command, deploy command `npx wrangler@4 deploy`. Disable other branch builds. Keep production on release via Netlify. Never use a preview with privileged credentials for unreviewed branch builds.
- Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY only as encrypted runtime secrets for the approved Kareo environment, never as build variables. Database routes cannot function without these. Keep request logging disabled. Enable no additional domain or paid plan.
- Verify /, a direct reload of /info, /kareo-version.json commit and /kareo-public-version.json scope. Check provider list, detail, knowledge records/status and the external transportation link against the existing service. Verify no-store on API responses, JSON 404 on private routes and no personal submissions. Check CPU and error metrics under normal traffic before promotion.
- Rollback by disabling the preview worker or reverting to a verified deployment. Do not switch traffic without staging review and a tested release. Integrate the family tools PR through staging separately.

## Daily official-source watch (#147)

Wrangler builds a private registry from the catalog, annex URLs, letter references, municipal directory and two #88 diagnostic URLs. Cron * 16-20 * * * UTC assigns each unique URL one slot starting at midnight in Taipei. The source count is printed during build. The 04:55 Taipei slot writes summary/YYYY-MM-DD using report metadata for the current registry, with recovered, missing, failed and review counts. Empty slots do no I/O. The Worker never accepts URLs from clients. No personal information or API credentials are sent to the monitored sites.

In the Cloudflare dashboard open the LAW_WATCH KV binding. Filter report/YYYY-MM-DD/ for the Taipei date, check the number of distinct reports against the build count and investigate missing or FAILED entries (including timeouts, redirects and encoding issues). Reports expire after 30 days. latest/ stores the last valid baseline or change. version/ stores metadata and article text for parsed laws, with byte counts and hashes for documents. review/ contains NEEDS_REVIEW entries identified by source and transition, with article differences where available. Compare URLs, dates and attachments with the official text, then use the existing human review and publishing process. A KV entry never publishes a record or changes an eligibility estimate. The first successful check sets a baseline, without proving the completeness of the public snapshot. HTML changes may include page layout updates. This separate monitor does not replace the 18-source knowledge pipeline or its audit records.

To stop, remove only the watch cron from Wrangler and redeploy. Do not delete KV on rollback. Run node --test deploy/cloudflare/*.test.mjs from the repository root. Never include watch-sources.json in dist.

## Private acceptance only

The private test entry has no deployment route. It reuses the existing Netlify session and consent withdrawal handlers with the same project-scoped Netlify Blobs journal. Keep the Netlify functions and original receipts in place. No new bucket, transfer or Cloudflare credential is required. Never put Netlify tokens into the public Worker. The public site continues to use the existing five read endpoints, Supabase and LAW_WATCH.

Before enabling private traffic, verify isolated backup restoration, deletion replay, retirement of copies, active consent versions, D-05 and authenticated end-to-end acceptance. Existing provider quotas still apply. Do not activate paid features or upgrade plans automatically.

## CF-002-r8

Retry temporary transport and selected server errors once per slot. A retryReason in the report includes recovered failures. Do not retry permission errors. ZIP and 7z links are checked by signature, without extraction.
Private checks exercise the original handlers with synthetic PostgREST and Blobs stores. Failed journal writes must prevent deletion and withdrawal RPCs. Retrying must preserve the first accepted timestamp.

## CF-002-r11

The optional review-archives.py tool reads the eight New Taipei annual ZIP files from a local folder, matches by document number or attachment label and runs Poppler plus Tesseract (chi_tra and eng) locally. Use Python 3.10+ with the input folder and a new JSON path outside the checkout. Never upload drafts, personal details or raw attachments to GitHub. A unique filename match is not approval. Compare every page before use. Missing, ambiguous and unsupported items remain pending. Keep extracted text outside dist and the release data.
The source audit uses independent ephemeral checks. Cloudflare KV is authoritative for scheduled runs. The CI preview tests the original Netlify journal with synthetic data and compares the live public marker with the PR head. Passing it does not approve a production migration.
