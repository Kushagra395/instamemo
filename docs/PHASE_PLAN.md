# InstaWrapp — Backend Rebuild Phase Plan (Phase 0)

> Rule: Execute one phase at a time with explicit verification and sign-off before advancing. No frontend work is included in this backend plan.

---

## Phase 0 — Clean Backend Foundation Audit *(Current Phase — STOP Here)*
- Inspect empty repository, runtime versions, and git state.
- Research official Meta Instagram API feasibility and constraints.
- Document Instagram ZIP export files and three-way availability matrix.
- Produce planning docs under `docs/`:
  - `PRODUCT_SCOPE.md`
  - `BACKEND_ARCHITECTURE.md`
  - `INSTAGRAM_API_FEASIBILITY.md`
  - `ZIP_DATA_CAPABILITIES.md`
  - `PHASE_PLAN.md`
- **Exit gate**: User approves framework choice, privacy defaults, API onboarding path, and data-model boundaries.

---

## Phase 1 — Backend Project & Database Foundation
- Initialize Git (if not already initialized by user) and configure `.gitignore`, `.nvmrc`, `engines`.
- Scaffold TypeScript + Node.js backend with approved framework (recommended: Fastify).
- Configure strict `tsconfig.json`, linting/formatting, Zod env validation (`src/config/env.ts`), structured logger, and typed error handling.
- Set up Prisma ORM pointed at Neon PostgreSQL (with pooled + direct URLs).
- Design and review `prisma/schema.prisma` for the unified normalized model (users, OAuth connections, ingestion runs, social connections, published media, insights snapshots, activity events, Wrapped snapshots).
- Create initial migration (only after explicit approval) and add `/health` endpoint (including DB connectivity check).
- Set up Vitest test harness (unit + DB integration test setup).
- **Exit gate**: Typecheck, lint, test suite, and health endpoint pass; migration verified cleanly.

---

## Phase 2 — Streaming ZIP Ingestion & Normalization Engine
- Implement streaming ZIP extraction with ZIP-bomb guards (max file size, max entries, max uncompressed JSON bytes, path-traversal/symlink/encryption rejection).
- Implement allowlisted file matcher (supporting variable root directory prefix and chunked `*_1.json`, `*_2.json` files) and skip binary media blobs.
- Implement Meta UTF-8-as-Latin-1 mojibake decoder.
- Build Zod-validated parsers for approved ZIP categories (identity, social graph, DM metadata, engagement given, published media, optional logged activity).
- Build normalization mappers writing into the common PostgreSQL data model with provenance tracking and idempotent re-ingestion.
- Expose upload/ingestion endpoints (`POST /v1/ingest/zip`, `GET /v1/ingest/runs/:id`) and delete raw temp data immediately after ingestion.
- Create realistic **synthetic** test fixtures (including chunked files, missing optional files, malformed JSON, mojibake emojis, ZIP-bomb edge case) and write unit + integration tests.
- **Exit gate**: All synthetic ZIP ingestion tests pass with deterministic DB state and zero leftover temp files.

---

## Phase 3 — Official Instagram OAuth & API Sync Engine
- Verify live Meta App Dashboard configuration (Instagram Login vs. Unified Login, Business Portfolio, Graph API version, test Creator/Business account).
- Implement OAuth endpoints: start authorization (CSRF `state`), callback handler, short-lived → long-lived token exchange (or Unified Login token flow), AES-256-GCM encrypted token storage, refresh scheduler/helper, disconnect/revoke endpoint.
- Implement typed Meta Graph API client (`src/modules/ingestion-api/client.ts`) with version pinning, pagination, rate-limit/backoff handling, and partial-failure tolerance.
- Implement sync service for profile, published media, account insights, and media insights (using `views` and current non-deprecated metrics; gracefully marking `<100 followers`, empty datasets, and expired Stories as unavailable).
- Add Meta **Deauthorize Callback** and **Data Deletion Callback** endpoints required for Live Mode / App Review.
- Expose endpoints (`POST /v1/connections/instagram/sync`, `GET /v1/connections/instagram/status`, `DELETE /v1/connections/instagram`).
- Write unit + mocked integration tests covering token lifecycle, pagination, rate limits, deprecated/empty metric handling, and personal-account/threshold errors.
- **Exit gate**: Mocked suite passes; live test succeeds against a designated Instagram Tester Creator/Business account (if configured).

---

## Phase 4 — Unified Analytics Engine & Wrapped Payload API
- Implement pure, deterministic analytics modules consuming only the normalized common data model (source-agnostic except for provenance/coverage metadata).
- Implement reconciliation rules when both ZIP and API data exist for the same account/time window.
- Define versioned Zod schema for the final Wrapped JSON payload, including per-section `coverage` (`available | partial | unavailable`) and explicit reason codes.
- Persist and retrieve computed Wrapped snapshots (`POST /v1/wrapped/generate`, `GET /v1/wrapped/:id`, `GET /v1/wrapped/latest`).
- Write golden/snapshot unit tests for ZIP-only, API-only, and combined (ZIP + API) accounts, plus edge cases (empty year, `<100` followers, missing ZIP sections).
- **Exit gate**: Deterministic Wrapped payload verified across all three source combinations with documented OpenAPI/JSON schema contract.

---

## Phase 5 — Hardening, Security & Deployment Readiness
- Security audit: upload limits, encryption key rotation strategy, CSRF/CORS, rate limiting, PII scrubbing in logs, full user data export/deletion verification (`DELETE /v1/account/data`).
- Performance test with large synthetic ZIP archives (verify bounded RAM usage and acceptable ingestion latency).
- Prepare deployment config (Docker / Neon migration workflow / env checklist) and Meta App Review submission checklist (if launching public OAuth).
- Document API contract cleanly for whichever frontend consumes it next.
- **Exit gate**: Production-ready backend ready for frontend integration phase.
