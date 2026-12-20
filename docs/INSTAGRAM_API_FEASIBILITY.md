# InstaWrapp — Official Instagram API Feasibility Research (Phase 0)

> Research date: 2026-12-20
> Sources: Official Meta for Developers documentation (`developers.facebook.com`) and verified platform changelogs.
> Status: Research only. No OAuth or Meta SDK code has been implemented.

---

## 1. Executive Summary

- **Personal Instagram accounts cannot use any official Instagram API.** The Instagram Basic Display API was permanently deprecated and retired on **December 4, 2024**, with no consumer-account replacement.
- **Every current official Instagram API requires an Instagram Professional account (Creator or Business).**
- **A Facebook Page is NOT required** when using **Instagram API with Instagram Login** or **Instagram API with Unified Login**. A Facebook Page *is* required only for the legacy **Instagram API with Facebook Login**.
- **A Meta Business Portfolio IS required** in the Meta App Dashboard for configuring modern Instagram API login setups (and mandatory for Unified Login, Business Verification, and Advanced Access / Live Mode).
- **The official API is creator/analytics-centric, not consumer-history-centric.** It exposes published content performance (`views`, `reach`, `saved`, `shares`, `likes`, `comments`, demographics, etc.) for *your own* account — **not** your personal likes given, saved posts list, watch history, or screen time.

---

## 2. Comparison of Official Meta Integration Options

| Aspect | Instagram API with Instagram Login | Instagram API with Unified Login | Instagram API with Facebook Login |
| --- | --- | --- | --- |
| **Account type required** | Professional (**Creator or Business**) | Professional (**Creator or Business**) | Professional (**Creator or Business**) |
| **Facebook Page required?** | **No** | **No** | **Yes** (must be linked) |
| **Meta Business Portfolio required?** | **Yes** (app ownership in App Dashboard; Business Verification for Live/Advanced Access) | **Yes** (required for both app ownership and client asset selection) | **Yes** (for Business Login for Business / client asset management) |
| **API Host** | `graph.instagram.com` | Graph API via configured system user flow | `graph.facebook.com` |
| **Token type** | Instagram User Access Token (short-lived 1h → long-lived 60d, refreshable) | Business Integration System User Access Token | Facebook User / Page Access Token |
| **Read-only insights scopes** | `instagram_business_basic`, `instagram_business_manage_insights` | `instagram_basic` + insights/configured scopes via `config_id` | `instagram_basic`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement` |
| **Best fit for InstaWrapp** | **Primary candidate** — simplest UX (no Facebook Page, Instagram credentials directly) | Strong alternative if Meta deprecates/funnels standalone Instagram Login setups in App Dashboard | Fallback only if specific restricted metrics require it |

### Answers to Required Feasibility Questions

1. **Can the account use Instagram Login?**
   - **Confirmed (Yes, for Professional accounts only):** Meta supports **Instagram API with Instagram Login** (Business Login for Instagram) without requiring a Facebook Page.
   - **Important note (Needs Dashboard verification):** Meta also lists **Instagram API with Unified Login** as its recommended onboarding path for new apps. Before locking Phase 3 implementation, verify in the live Meta App Dashboard which setup tab is enabled for a newly created app.

2. **Must it be a Creator or Business account?**
   - **Confirmed: Yes.** Personal accounts are completely unsupported by all current official Instagram APIs after the December 4, 2024 retirement of the Instagram Basic Display API.

3. **Is a Facebook Page required?**
   - **Confirmed: No** for **Instagram Login** and **Unified Login**.
   - **Confirmed: Yes** for **Facebook Login** (legacy Graph API flow).

4. **Is a Business Portfolio required for the selected Meta setup?**
   - **Confirmed: Yes** at the developer/app level for modern Instagram API setups in the Meta App Dashboard (especially Unified Login, where the configuration tab does not appear without a Business Portfolio).
   - **Confirmed: Yes** for **Business Verification**, which Meta requires alongside App Review to obtain **Advanced Access** for external public users.
   - **Note on end-user UX:** With *Instagram Login*, the connecting user signs in directly with Instagram credentials (no Facebook Page). With *Unified Login*, the user may be prompted to select or connect a Business Portfolio during authorization. *(Exact end-user prompt flow for standalone Creator accounts under Unified Login should be validated during Meta App sandbox testing in Phase 3.)*

---

## 3. Read-Only Permissions Required for InstaWrapp

### For Instagram API with Instagram Login (`graph.instagram.com`)
| Permission (Scope) | Read-Only? | Purpose |
| --- | --- | --- |
| `instagram_business_basic` | Yes | Read profile metadata (`id`, `username`, `account_type`, `followers_count`, `follows_count`, `media_count`) and published media objects (posts, Reels, Stories, captions, timestamps, permalinks, like/comment counts). |
| `instagram_business_manage_insights` | Yes | Read account-level insights (`GET /{ig-user-id}/insights`) and media-level insights (`GET /{ig-media-id}/insights`). |

> **Deprecation note:** Legacy short scope names (`business_basic`, `business_manage_insights`, etc.) have been deprecated in favor of `instagram_business_*`.

### Optional (Only if explicitly approved later)
- `instagram_business_manage_messages` — required *only* if reading DM conversations via Messaging API (adds strict App Review + Business Verification burden; **not recommended for initial API MVP** because ZIP already provides richer DM history).
- `instagram_business_manage_comments` — only needed for reading comment threads/replies/mentions beyond aggregate `comments_count`.

### Access Tiers
- **Standard Access (Development Mode):** Works immediately without App Review for accounts owned by developers or added as **Instagram Testers** in the App Dashboard.
- **Advanced Access (Live Mode):** Required for arbitrary public users. Requires **Meta App Review** (screencast demo, testing instructions, privacy policy, data deletion callback) and **Business Verification** (legal business documents matching the Business Portfolio).

---

## 4. Available Metrics & Constraints (Official API)

### Account-Level Data & Insights
- Profile metadata: username, account type, media count, current followers count, current follows count (point-in-time snapshot; not historical series unless polled).
- Insights metrics (subject to API version and eligibility):
  - `views` (unified standard replacing deprecated `impressions` / `plays`)
  - `reach`
  - `follower_count` (requires **≥ 100 followers**)
  - `follows_and_unfollows` (requires **≥ 100 followers**)
  - `follower_demographics` (requires **≥ 100 followers**; top 45 segments per breakdown)
  - `engaged_audience_demographics` / `reached_audience_demographics` (requires **≥ 100 followers**)
  - `online_followers` (requires **≥ 100 followers**; rolling last **30 days**)
  - **Metric availability caveat:** Some newer/advanced metrics (e.g., `follower_demographics_percentage`, `active_follower_count`) are documented as unavailable under the lightweight Instagram Login flow and require Facebook Login.

### Media-Level Insights (Feed Posts, Carousels, Reels)
- `views` (total displays/views, including repeat views)
- `reach` (unique accounts)
- `likes`
- `comments`
- `shares`
- `saved` (aggregate count of saves *on your own media* — never who saved it)
- `total_interactions`
- **Reels-specific:** `ig_reels_avg_watch_time` (average watch time *by viewers of your published Reel* — **not** your own viewing habits).

### Story Insights
- `views`, `reach`, `replies`, `navigation` (`taps_forward`, `taps_back`, `exits`).
- **Critical constraint:** Stories insights are only available for **24 hours** after publishing (unless archived/saved to a Highlight), and return an error if engagement is below privacy threshold (typically fewer than 5 unique viewers). Historical Stories cannot be backfilled via API without prior `story_insights` webhook capture.
- Regional privacy caveat: `replies` may exclude/return `0` for users in certain regions (e.g., EU/Japan).

### Platform-Wide Operational Constraints
- **Recent metric deprecations (2025–2026):** Meta officially deprecated `impressions`, `plays`, `clips_replays_count`, and `ig_reels_aggregated_all_plays_count` on **April 21, 2025** (Graph API v22.0+) in favor of `views`. Apps must target current Graph API versions (`v22.0`–`v26.0+`) and never depend on deprecated fields.
- **Historical retention:** Account/media insights are retained by Meta for up to **2 years** (shorter for specific metrics like `online_followers` at 30 days and Stories at 24 hours).
- **Data latency:** Insights may lag by up to **48 hours**.
- **Empty dataset vs. zero:** Unsupported/ineligible metrics typically return an empty dataset rather than `0`.
- **Token lifecycle (Instagram Login):**
  - Short-lived token: **1 hour**.
  - Long-lived token: **60 days** via `GET https://graph.instagram.com/access_token?grant_type=ig_exchange_token`.
  - Refreshable via `GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token` once the token is **≥ 24 hours old** and **before** expiry.

---

## 5. Metrics Unavailable Through the Official API

| Metric / Data Category | Status | Reason |
| --- | --- | --- |
| Personal account profile, media, or insights | **Unavailable** | Basic Display API retired Dec 4, 2024; no consumer replacement |
| Screen time / daily app usage duration | **Unavailable** | Not exposed by any Instagram API |
| Personal watch history (Reels/videos *you* watched) | **Unavailable** | API only exposes aggregate metrics on *your published* media |
| Complete individual watch duration logs | **Unavailable** | Only aggregate `ig_reels_avg_watch_time` on own Reels exists |
| Posts/Reels *you* liked ("likes given" history) | **Unavailable** | No endpoint for a user's historical likes given |
| Posts/Reels *you* saved (bookmarked collection) | **Unavailable** | No endpoint for user's saved posts list; only aggregate `saved` count on own posts |
| Individual follower/following account lists | **Unavailable** | Only aggregate counts and demographic buckets (if ≥ 100 followers) |
| Who viewed your profile / who saved your post | **Unavailable** | Restricted by Meta privacy rules |
| Comments *you* wrote on other people's posts | **Unavailable** | API only surfaces comments on media owned by the authenticated account |
| Historical Stories older than 24h | **Unavailable** | API expires Story insights after 24h unless captured live via webhooks |
| Search history | **Unavailable** | Not exposed by any API |
| Historical DM archive for personal accounts (or inactive 30d message requests) | **Unavailable** | Messaging API is Professional-only with inbox/window limits |
| Ad interests / inferred topics | **Unavailable** | Not exposed by Instagram Platform APIs |

---

## 6. Confirmed Facts vs. Assumptions to Verify in App Dashboard

### Confirmed from Official Meta Documentation
- Basic Display API retired on December 4, 2024; no personal-account official API exists.
- Professional accounts (Creator or Business) are required for all Instagram Platform APIs.
- Facebook Page is **not** required for Instagram Login or Unified Login; it **is** required for Facebook Login.
- `instagram_business_basic` and `instagram_business_manage_insights` are the active Instagram Login scopes (`business_*` legacy names deprecated).
- `impressions`, `plays`, `clips_replays_count`, and `ig_reels_aggregated_all_plays_count` were deprecated on April 21, 2025 in favor of `views`.
- 100-follower minimum applies to demographics, `follower_count`, `follows_and_unfollows`, and `online_followers`.
- Insights retention is up to 2 years (`online_followers`: 30 days; Stories insights: 24 hours).
- Short-lived (1h) → long-lived (60d) refreshable tokens on Instagram Login.
- Meta Business Portfolio is required in App Dashboard for modern Instagram API setups; Business Verification + App Review are required for Advanced Access / Live Mode.

### Assumptions / Items Requiring Live Dashboard Validation (Phase 3 Blocker Check)
- Whether a **newly created Meta App** in late 2026 still exposes standalone **Instagram API with Instagram Login** or forces **Unified Login** (and the exact `config_id` / token exchange endpoints if forced to Unified Login).
- Exact current default **Graph API version** supported by your Meta App (e.g., `v24.0` / `v25.0` / `v26.0`) and exact availability of `ig_reels_avg_watch_time` under `graph.instagram.com` vs. `graph.facebook.com`.
- Whether **individual/solo developer accounts** can pass Meta **Business Verification** without a registered corporate entity (this is a common operational blocker for launching public OAuth apps).
- Exact `follower_demographics` / `views` breakdown combinations accepted without `#100` incompatible-metric errors on a real Creator test account.
