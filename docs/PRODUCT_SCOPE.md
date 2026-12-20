# InstaWrapp — Product Scope (Phase 0)

> Status: Draft for approval (Phase 0 audit)
> Scope: **Backend only**. No frontend, UI, animations, Story Player, demo screens, or marketing pages are in scope until backend phases are complete and explicitly approved.

## 1. Product Purpose

InstaWrapp is a backend system that generates a **Wrapped** analytics payload for an Instagram user over a selected time window (default: calendar year or trailing 12 months).

It supports **exactly two data ingestion sources**, normalized into **one common internal data model**:

1. **Instagram ZIP Export** — user-uploaded JSON archive generated from Meta Accounts Center (*Export/Download Your Information* in JSON format).
2. **Official Instagram OAuth / API Connection** — authorized read-only connection using Meta's official Instagram Platform APIs.

## 2. Core Pipeline

```text
Source 1: Instagram ZIP Export ──┐
                                 ├──► Ingestion & Normalization ──► Common Data Model ──► Analytics Engine ──► Wrapped Payload (JSON)
Source 2: Instagram OAuth/API ───┘         (PostgreSQL / Neon)        (source-tagged)        (pure, tested)       (versioned schema)
```

Each normalized record retains source provenance (`source: "zip" | "api"`) and confidence/completeness metadata so the analytics engine never confuses missing data with zero values.

## 3. In-Scope Capabilities (Backend)

- **Repository & Runtime Foundation**: TypeScript strict mode, Node.js runtime, Zod validation, structured error format, automated unit/integration tests.
- **ZIP Ingestion Pipeline**:
  - Upload handling with strict size, entry-count, uncompressed-size (ZIP-bomb), and path-traversal guards.
  - Streaming ZIP extraction (never buffering an entire multi-GB archive in memory).
  - Allowlisted JSON file parsing only (ignoring binary media blobs by default to keep ingestion fast, cheap, and privacy-minimal).
  - Meta UTF-8-as-Latin-1 mojibake decoding where applicable.
  - Validation via Zod schemas tolerant of optional/missing Meta fields and chunked files (`followers_1.json`, `message_1.json`, etc.).
- **Official Instagram API Ingestion Pipeline**:
  - OAuth 2.0 flow with CSRF `state` verification and secure encrypted token storage.
  - Short-lived → long-lived token exchange and refresh scheduling (for Instagram Login flow) or System User token lifecycle (if Unified Login is approved).
  - Read-only syncing of profile, published media, and supported insights metrics.
  - Explicit handling of API limitations (professional accounts only, 100-follower threshold, 24-hour Story expiry, 2-year insights window, empty dataset vs. `0`).
- **Common Data Model**:
  - Canonical representation of accounts, ingestion runs, social connections, published media, media insights snapshots, consumed/interacted items, DM thread/message metadata, and computed Wrapped snapshots.
  - Safe reconciliation when a user connects *both* sources (provenance-preserving, non-destructive merge rules — exact precedence policy requires approval).
- **Analytics & Wrapped Payload API**:
  - Deterministic, pure analytics calculators returning typed, Zod-validated Wrapped JSON payloads.
  - Explicit `coverage` / `unavailable_metrics` metadata in every Wrapped response so future UI clients know which cards have data and why others are absent.
- **Security, Privacy & Lifecycle**:
  - Encryption at rest for OAuth tokens.
  - No permanent storage of raw uploaded ZIP archives after ingestion completes.
  - Clear user data deletion endpoint (and Meta Data Deletion Callback endpoint required for App Review / Live Mode).

## 4. Explicitly Out of Scope

### Strict Phase 0 / Rebuild Exclusions
- Frontend pages, layouts, CSS, themes, animations, Story Player, demo/mock screens, marketing pages.
- Unrequested social/growth features (posting, scheduling, DM automation, comment replies, AI captions, billing, multi-team workspaces).
- Scraping, private/unofficial Instagram APIs, browser automation against Instagram, or session-cookie ingestion.

### Data We Will Never Promise
Because neither Meta's official API nor standard JSON exports reliably provide them, InstaWrapp explicitly **will not** promise:
- Exact total Instagram **screen time** or daily app-usage minutes.
- Complete **Reel / video watch duration** across everything a user watched (only *average* watch time on a creator's *own* published Reels exists via API insights).
- Exact "who viewed my profile" or "who saved my posts."
- Personal account data via the official API (Instagram Basic Display API was retired December 4, 2024).

## 5. Success Criteria for Backend Rebuild

1. An integration test can ingest a synthetic fixture ZIP export (including chunked JSON, missing optional files, and mojibake strings) and produce a deterministic Wrapped payload.
2. An integration test (with mocked Meta Graph API responses) can complete OAuth token handling, sync professional account media + insights, handle empty/thresholded metrics, and produce a deterministic Wrapped payload.
3. Both sources write into the same normalized schema and run through the same analytics engine with explicit `data_availability` flags.
4. No silent fabrication of unavailable metrics (missing = `null` + reason code, never `0`).
