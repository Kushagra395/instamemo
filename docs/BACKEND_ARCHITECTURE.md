# InstaWrapp — Backend Architecture (Phase 0 Proposal)

> Status: Proposal awaiting approval. Nothing has been installed, no database schema or migrations have been created.

## 1. Repository Audit Findings (Verified)

Inspected `/Users/kushagramalviya/project/instawrapp` on 2026-12-20:

- **Files and folders**: Empty directory (`total 0`, no files, no hidden files such as `.env.local`).
- **Git repository**: Not initialized (`git status` returned `fatal: not a git repository`). No branch or remote URL configured yet.
- **Installed toolchain**:
  - `node`: `v20.19.6`
  - `npm`: `10.8.2`
  - `git`: `2.52.0`
- **Existing dependencies**: None (`package.json` does not exist).
- **Next.js installed**: No.
- **Prisma installed**: No.
- **Legacy implementation**: None remains.

## 2. Preferred Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Language | TypeScript (`strict: true`) | End-to-end typed domain & API contracts |
| Runtime | Node.js `v20.19.6` (LTS) | Matches local environment; consider pinning via `.nvmrc` / `engines` |
| API Framework | **Decision needed** (see Section 3) | Next.js Route Handlers vs. Standalone Node.js API server |
| Database | PostgreSQL on Neon | Managed Postgres; pooled connection for app runtime, direct URL for migrations |
| ORM | Prisma ORM | Typed schema, migrations, predictable relation modeling |
| Validation | Zod | Validates env vars, HTTP inputs, ZIP JSON payloads, Meta API responses, and Wrapped output |
| ZIP Extraction | Streaming ZIP parser (`unzipper` or `yauzl` / `yauzl-promise`) | Entry-by-entry streaming without buffering full ZIP in RAM |
| Testing | Vitest (unit + integration) | Fast TS-native runner; add Supertest or direct handler invocation + test DB |

## 3. Framework Trade-Off: Next.js Route Handlers vs. Separate Node.js API Server

Because InstaWrapp has **streaming ZIP uploads** (which can be hundreds of MB to several GB when users include media) and **potentially long-running ingestion/API sync jobs**, this choice materially affects deployment limits and reliability.

### Option A — Next.js App Router Route Handlers
- **Pros**:
  - Single repo/deployment if a Next.js frontend is eventually built in the same repository.
  - Built-in Web `Request`/`Response` API, TypeScript support, easy route grouping under `src/app/api/**`.
  - Fast initial scaffolding with familiar tooling.
- **Cons**:
  - **Execution limits & serverless friction**: When deployed to typical serverless platforms, request body size caps (often ~4.5 MB on standard serverless functions), memory limits, and request timeouts break direct streaming ZIP uploads and full sync runs.
  - Requires pulling in React/Next.js framework weight even though Phase 0–N is strictly backend-only.
  - Harder to manage background jobs, long-lived streaming parsers, and raw multipart streams cleanly without offloading uploads to object storage + separate worker.

### Option B — Standalone Node.js API Server (Fastify or Express + TypeScript)
- **Pros**:
  - **Backend-only cleanliness**: Zero frontend/React bloat; matches strict scope.
  - **Native streaming & large uploads**: First-class Node.js streams, configurable body limits, timeouts, and backpressure for ZIP ingestion.
  - **Predictable runtime**: Easy to run long-running ingestion/sync jobs on a container host (Render/Fly/Railway/Docker) or split out a worker later with the same codebase.
  - **Framework-agnostic**: Any future frontend (Next.js, mobile app, web SPA) consumes the versioned REST JSON API cleanly.
  - **Clean testing**: Fast startup with `fastify.inject()` or Supertest and zero Next.js runtime mocking quirks.
- **Cons**:
  - Two deployments eventually (API + future frontend) and CORS/cookie configuration when a browser client connects.
  - Separate repo or monorepo setup needed later when frontend begins.

### Recommendation
**Option B (Standalone Node.js API server using Fastify + TypeScript)** is recommended for this clean backend rebuild because:
1. Current scope is strictly backend-only.
2. Streaming ZIP ingestion and background API syncing are core workloads where serverless request caps are a poor fit.
3. All domain logic (`ingestion/`, `normalization/`, `analytics/`) stays framework-agnostic inside `src/modules/` regardless, so moving or sharing contracts with a future frontend is trivial.

*(Awaiting your explicit decision before scaffolding any packages.)*

## 4. Proposed Modular Architecture

```text
src/
├── config/
│   └── env.ts                  # Zod-validated environment configuration
├── db/
│   └── client.ts               # Prisma client singleton
├── modules/
│   ├── auth/                   # Session / API key / user identity + Meta data deletion callback
│   ├── ingestion-zip/
│   │   ├── archive/            # Streaming ZIP reader, ZIP-bomb & path-traversal guards
│   │   ├── parsers/            # Allowlisted JSON parsers (activity, connections, messages, etc.)
│   │   ├── encoding.ts         # Meta UTF-8-as-Latin-1 mojibake fixer
│   │   └── service.ts          # Orchestrates stream → parse → normalize → persist
│   ├── ingestion-api/
│   │   ├── oauth.ts            # OAuth state, code exchange, token refresh, encryption
│   │   ├── client.ts           # Typed Meta Graph API HTTP client (rate limits, retries, versions)
│   │   ├── sync.ts             # Profile, media, insights sync orchestration
│   │   └── schemas.ts          # Zod schemas for Meta API payloads
│   ├── normalize/              # Canonical types & mappers for ZIP + API → common model
│   ├── analytics/              # Pure functions computing Wrapped metrics & coverage metadata
│   └── wrapped/                # Wrapped payload builder, versioning, persistence & retrieval
├── routes/                     # Thin HTTP handlers (Zod validation → module service → response)
├── jobs/                       # Async ingestion/sync job abstraction (in-process DB-backed initially)
├── lib/                        # Logger, crypto helpers, typed errors, time/date utilities
└── server.ts                   # App bootstrap & graceful shutdown
```

## 5. Data Model Direction (Conceptual Only — No Schema Yet)

No `prisma/schema.prisma` or migrations are created in Phase 0. At a conceptual level, the normalized model will cover:

- **Users & Accounts**: App user record, connected Instagram account identity (`ig_user_id` or normalized username), account type (`personal | creator | business | unknown`), provenance flags.
- **OAuth Connections**: Provider (`instagram_login | unified_login | facebook_login`), encrypted access token, token expiry, granted scopes, last refresh timestamp, sync status.
- **Ingestion Runs**: Tracks every ZIP upload or API sync (`source`, `status`, `started_at`, `finished_at`, `time_window`, `files_detected`, `warnings`, `error_summary`).
- **Social Graph Snapshots**: Normalized follower/following/close-friends/blocked records (primarily from ZIP; API provides aggregate counts + demographics where eligible).
- **Published Media**: Normalized posts, Reels, Stories, carousels (`external_id`, `media_type`, `published_at`, `caption_length`, `source`, `raw_metadata`).
- **Media & Account Insights Snapshots**: Time-stamped numeric metrics (API-sourced), storing `null` for unavailable metrics rather than `0`.
- **Activity Events**: Normalized user *activity* events from ZIP (likes given, saved items, comments made, video/post views logged by Meta, story interactions, searches, message metadata).
- **Wrapped Snapshots**: Persisted, versioned JSON Wrapped payloads tied to a user, time window, and source snapshot IDs, including `coverage` / `unavailable_metrics`.

## 6. Streaming ZIP Ingestion Safety & Performance Design

1. **Pre-parse safety limits** (configurable via env):
   - Max compressed upload size (e.g., 2 GB or direct-to-object-storage presigned upload if hosted on constrained ingress).
   - Max entry count (prevent zip-bomb via tiny-file flooding).
   - Max uncompressed bytes per JSON entry (e.g., 100 MB) and total JSON bytes parsed (e.g., 500 MB).
   - Reject entries with path traversal (`..`, absolute paths), symlinks, or encrypted entries.
2. **Allowlist-only extraction**:
   - Skip binary media files (`*.jpg`, `*.mp4`, `*.webp`, `*.opus`, etc.) completely during streaming — never write them to disk or RAM.
   - Parse only recognized allowlisted JSON paths (supporting root prefix folder like `instagram-user-YYYY-MM-DD-xxx/`).
   - Stream large JSON arrays (e.g., `liked_posts.json`, `videos_watched.json`, `message_1.json`) with a streaming JSON parser (such as `stream-json`) if an individual JSON entry exceeds a safe in-memory threshold.
3. **Ephemeral raw data**:
   - Do not persist raw ZIP files after ingestion finishes. Delete temporary upload files in a `finally` block (if disk-spooled for central-directory readers like `yauzl`).
   - *(Note: `yauzl` requires random access / temp file spooling for reliable ZIP central-directory reading; true single-pass HTTP stream readers like `unzipper` avoid disk spooling but have slightly stricter edge-case behavior on malformed archives. Trade-off to finalize in Phase 2.)*
4. **DM privacy minimization**:
   - Default to extracting **metadata & aggregate stats** (participant, timestamp, message count, reaction count, share/link count, hourly/daily distribution) rather than storing raw message bodies unless explicitly requested and approved.

## 7. Security & Operational Basics

- **Token encryption**: AES-256-GCM envelope encryption using a server-managed key (`TOKEN_ENCRYPTION_KEY`) for stored OAuth tokens. Never log tokens or full request URLs containing `access_token`.
- **OAuth hardening**: Cryptographic random `state` bound to user session, short TTL, strict redirect URI allowlist.
- **Database hygiene**: Parameterized Prisma queries only; Neon pooled connection for runtime and direct connection for migrations.
- **Observability**: Structured JSON logs (request ID, ingestion run ID, timings, file counts, Meta API rate-limit headers — never PII or message content).
- **Meta compliance**: Plan for **Data Deletion Callback URL** and **Deauthorize Callback URL** endpoints before App Review / Live Mode.
- **Idempotency**: Re-ingesting the same ZIP or re-syncing the same API window should deduplicate cleanly using deterministic natural keys or replace scoped snapshot rows inside a transaction.

## 8. Key Risks & Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Large ZIP uploads hitting HTTP/memory limits | OOM or timeout | Stream/spool safely, skip media binaries, use async job status polling |
| Meta changes JSON folder/file names silently | Partial/empty ZIP parse | Flexible path matching + file inventory report in ingestion warnings |
| Personal account tries official API OAuth | Auth failure / zero data | Detect/communicate clearly up front; direct personal accounts to ZIP export |
| Meta deprecates insights metrics across API versions | Runtime `#100` errors | Pin API version in config, isolate metric lists in one adapter, tolerate partial failures |
| App Review / Business Verification delays | Blocks public OAuth launch | Build API adapter against mocked fixtures + test accounts first; keep ZIP path fully independent |
| Storing sensitive DM bodies unnecessarily | Privacy/security liability | Aggregate-only DM ingestion by default |
