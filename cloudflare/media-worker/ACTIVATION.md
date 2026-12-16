# SocialHub original video storage

Prepared only. R2 billing is not enabled and this Worker has not been deployed.
Activate only after the owner's explicit authorization for R2 usage billing.

1. Enable R2 Standard on the existing Cloudflare account. Create the dedicated private bucket `socialhub-original-videos`; keep managed public `r2.dev` access disabled.
2. Apply `cors.template.json` through the bucket CORS API. The exact SocialHub origin is the only allowed browser origin. No new domain or paid Workers plan is required for the prepared implementation.
3. Create object read/write credentials restricted to this bucket. Store them only as Supabase backend secrets: `SOCIALHUB_R2_ACCESS_KEY_ID` and `SOCIALHUB_R2_SECRET_ACCESS_KEY`. Never use VITE variables for credentials.
4. Deploy `worker.mjs` as `socialhub-media` using `deployment.template.json`, with the MEDIA R2 binding. Enable its workers.dev route and record its exact HTTPS origin. The Worker is GET/HEAD-only and has no secrets. Keep logs/traces sampling and fixed error logs; no media URLs or credentials are logged by the handler.
5. Set backend `SOCIALHUB_R2_ACCOUNT_ID`, `SOCIALHUB_R2_BUCKET` and `SOCIALHUB_MEDIA_ORIGIN`. Keep `SOCIALHUB_STORAGE_PROVIDER` unset until credentials, CORS, read-only Worker and service-only reservation RPC are verified.
6. Deploy the prepared `media-upload`, `social-health`, `meta-publish`, `youtube-publish`, `publish-scheduled-post` and `process-scheduled-posts` bundles. Authentication is verified by `_shared/security.ts`; preserve owner restrictions and publication allowlist.
7. Set `SOCIALHUB_STORAGE_PROVIDER=r2` and deploy the prepared frontend to the existing Pages project. Validate an actual size-bound PUT and public HEAD/Range before presenting the larger limit as available. File bytes must remain unchanged. A real publication needs a user-selected video; do not publish synthetic test content.

The app permits 200 MiB per video and reserves at most 9,000,000,000 bytes for the configured personal owner. Thirty 150 MiB videos reserve 4,718,592,000 bytes. The budget includes incomplete reservations, and only service-role operations may change them. No automatic deletion of published sources is implemented. Verified administrative cleanup is required to reclaim failed reservations or deliberately removed originals.

The 9 GB guard is an application storage ceiling, not a provider billing cap. R2 operations and usage beyond its account-wide free allowances may be billed. Existing Supabase media remains supported and is not migrated or deleted automatically.

Local checks cover authentication, exact ownership/URLs, byte-count binding in short-lived S3 signatures, HTTP Range, reuse after a lost completion response, 150 MiB streaming with matching SHA-256, and database reservations with rollback. Actual R2 PUT/CORS and social ingestion remain pending until R2 is enabled.
