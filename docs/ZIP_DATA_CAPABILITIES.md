# InstaWrapp — ZIP Data Capabilities & Source Matrix (Phase 0)

> Research date: 2026-12-20
> Note: Meta periodically changes folder names, JSON key names, and chunking (`_1.json`, `_2.json`) inside Accounts Center exports. Parsers **must** match defensively, treat every file as optional, and record missing/unrecognized files in ingestion metadata.

---

## 1. Supported Instagram JSON Export Files & Categories

All paths below are relative to the optional archive root folder (e.g., `instagram-<username>-YYYY-MM-DD-xxxxxx/`).

### Category A — Personal & Account Identity
| Export Path Pattern | Key Data Extracted | Notes / Caveats |
| --- | --- | --- |
| `personal_information/personal_information/account_information.json` | Username, account join date, profile basics | Path varies slightly across export versions; do not store email/phone/IP unless required |
| `personal_information/personal_information/personal_information.json` | Profile bio/name/website metadata | Skip sensitive PII fields (phone, DOB, email) during normalization |
| `personal_information/information_about_you/account_based_in.json` | Inferred primary region/country | Optional |

### Category B — Social Graph (`connections/`)
| Export Path Pattern | Key Data Extracted | Notes / Caveats |
| --- | --- | --- |
| `connections/followers_and_following/followers_*.json` | List of followers + follow timestamps | Chunked (`followers_1.json`, `followers_2.json`, ...); JSON root may be array directly |
| `connections/followers_and_following/following.json` | Accounts followed + timestamps | Wrapped object (`relationships_following`) in most exports |
| `connections/followers_and_following/close_friends.json` | Close friends list + timestamps | Optional |
| `connections/followers_and_following/pending_follow_requests.json` | Outgoing pending requests + timestamps | Optional |
| `connections/followers_and_following/recent_follow_requests.json` | Recent follow requests | Optional |
| `connections/followers_and_following/blocked_profiles.json` | Count / metadata (privacy-sensitive) | Optional; count only by default |
| `connections/followers_and_following/restricted_profiles.json` | Count / metadata | Optional; count only by default |

### Category C — Direct Messages (`your_instagram_activity/messages/`)
| Export Path Pattern | Key Data Extracted | Notes / Caveats |
| --- | --- | --- |
| `your_instagram_activity/messages/inbox/<thread>/message_*.json` | Participants, timestamps (`timestamp_ms`), sender, reactions, share links, call/media indicators, word/message counts | Chunked (`message_1.json`, `message_2.json`, ...); **extract metadata & aggregates by default — avoid storing raw message text** |
| `your_instagram_activity/messages/message_requests/<thread>/message_*.json` | Request thread counts/timestamps | Optional; separated from inbox |

### Category D — Engagement Given (`your_instagram_activity/`)
| Export Path Pattern | Key Data Extracted | Notes / Caveats |
| --- | --- | --- |
| `your_instagram_activity/likes/liked_posts.json` | Timestamp, creator username, media URL | Gives "top liked creators" & activity cadence |
| `your_instagram_activity/likes/liked_comments.json` | Timestamp, comment owner, URL | Optional |
| `your_instagram_activity/comments/post_comments_*.json` | Timestamp, target media owner, comment length/text metadata | Chunked |
| `your_instagram_activity/comments/reels_comments.json` | Timestamp, target reel owner, comment length/text metadata | Optional (filename may vary by export date) |
| `your_instagram_activity/saved/saved_posts.json` | Timestamp, creator username, URL | Gives saved counts & top saved creators |
| `your_instagram_activity/saved/saved_collections.json` | Collection names, timestamps, counts | Optional |
| `your_instagram_activity/story_interactions/story_likes.json` | Timestamp, creator username | Optional |
| `your_instagram_activity/story_interactions/polls.json` | Timestamp, creator username | Optional |
| `your_instagram_activity/story_interactions/quizzes.json` | Timestamp, creator username | Optional |
| `your_instagram_activity/story_interactions/emoji_sliders.json` | Timestamp, creator username | Optional |
| `your_instagram_activity/story_interactions/questions.json` | Timestamp, creator username | Optional |

### Category E — Content Published (`your_instagram_activity/media/`)
| Export Path Pattern | Key Data Extracted | Notes / Caveats |
| --- | --- | --- |
| `your_instagram_activity/media/posts_*.json` | Creation timestamp, caption length/hashtags, media count (carousel vs single) | Binary images/videos are skipped |
| `your_instagram_activity/media/reels.json` | Creation timestamp, caption length/hashtags | Binary videos are skipped |
| `your_instagram_activity/media/stories.json` | Creation timestamp, caption/metadata | Binary media skipped |
| `your_instagram_activity/media/archived_posts.json` | Creation timestamp, metadata | Optional |

### Category F — Logged Activity & Discovery (Best-Effort / Optional)
| Export Path Pattern | Key Data Extracted | Notes / Caveats |
| --- | --- | --- |
| `ads_information/ads_and_topics/videos_watched.json` | Timestamp, author/account handle | **Presence varies heavily by export version/region/date range**; counts *events logged*, NOT watch duration |
| `ads_information/ads_and_topics/posts_viewed.json` | Timestamp, author/account handle | Same caveats as `videos_watched.json`; NOT guaranteed in every ZIP |
| `ads_information/ads_and_topics/reels_watched.json` (if present) | Timestamp, author/account handle | Path varies or folded into `videos_watched.json` |
| `logged_information/recent_searches/profile_searches.json` | Timestamp, searched handle | Optional; privacy-sensitive |
| `logged_information/recent_searches/word_or_phrase_searches.json` | Timestamp, query metadata | Optional; privacy-sensitive |

> **Encoding Quirk (Confirmed):** Meta JSON exports encode UTF-8 strings using escaped Latin-1 byte code points (e.g., emojis and non-ASCII names appear as mojibake like `\u00e2\u009d\u00a4`). The ZIP parser must run a reversible Latin-1→UTF-8 decoder on string fields before normalization/validation.

> **Ignore List (Skipped during streaming):**
> - Binary media (`*.jpg`, `*.jpeg`, `*.png`, `*.mp4`, `*.mov`, `*.webp`, `*.opus`, `*.mp3`, `*.wav`, `*.heic`)
> - Security/auth files (`login_activity.json`, `logout_activity.json`, `signup_details.json`, `device_information/`, `autofill_information/`, `synced_contacts.json`)
> - Raw advertising targeting/off-Meta tracking files unless explicitly added to scope later.

---

## 2. Three-Way Data Availability Matrix

Legend:
- **Yes** = Reliably available when account meets requirements / user requests full export.
- **Partial / Conditional** = Available only under specific conditions (e.g., creator account ≥ 100 followers, 24h window, export-dependent).
- **No** = Not available.

| Data / Metric | Instagram ZIP Export | Official Instagram API | Notes |
| --- | --- | --- | --- |
| **Works for Personal accounts** | **Yes** | **No** | Official API requires Creator or Business |
| **Account profile basics (username, bio, join date)** | **Yes** | **Yes** (no historical join date) | |
| **Historical follower list & follow timestamps** | **Yes** (`followers_*.json`) | **No** | API gives aggregate count only |
| **Historical following list & follow timestamps** | **Yes** (`following.json`) | **No** | API gives aggregate count only |
| **Mutuals / non-followers-back calculation** | **Yes** (derived from ZIP) | **No** | |
| **Close friends list** | **Yes** (if present) | **No** | |
| **DM volume, top chat partners, response/activity hours, reactions** | **Yes** (`message_*.json`) | **No / Very limited** (Professional-only, inbox limits, extra App Review) | ZIP is dramatically more complete |
| **Likes *given* history & top liked creators** | **Yes** (`liked_posts.json`) | **No** | |
| **Saved posts *by user* & top saved creators** | **Yes** (`saved_posts.json`) | **No** | |
| **Comments *written by user*** | **Yes** (`post_comments_*.json`) | **No** | |
| **Story interactions *given* (polls, likes, sliders, quizzes)** | **Yes** (`story_interactions/`) | **No** | |
| **Published posts/Reels/Stories count & posting cadence** | **Yes** (`media/*.json`) | **Yes** (posts/Reels; Stories only active 24h unless archived/synced live) | |
| **Published post/Reel `views`, `reach`, `likes`, `comments`, `shares`, `saved`** | **No** | **Yes** (up to 2 years retention; `views` replaces deprecated `impressions`/`plays`) | API-only strength |
| **Published Story insights (`views`, `reach`, `replies`, `navigation`)** | **No** | **Partial** (24h expiry; low-viewer threshold error; live webhook needed for history) | |
| **Audience demographics (age, gender, country, city)** | **No** | **Partial** (≥ 100 followers; top 45 segments; some `%` metrics restricted on Instagram Login) | |
| **Follower growth delta (`follower_count`, `follows_and_unfollows`)** | **Partial** (timestamps of *current* followers only — unfollows missing) | **Partial** (≥ 100 followers; max 2 years history) | |
| **Online followers by hour** | **No** | **Partial** (≥ 100 followers; rolling **30 days** only) | |
| **Avg watch time on *own published* Reels** | **No** | **Partial** (`ig_reels_avg_watch_time` on own Reels only) | Does NOT reflect what *the user* watched |
| **Logged video/post view events (*what user scrolled past*)** | **Partial / Unreliable** (`videos_watched.json`, `posts_viewed.json`) | **No** | Event presence varies by account/export; no duration |
| **Search history** | **Partial** (`recent_searches/`) | **No** | Privacy-sensitive; opt-in |
| **Total screen time / daily minutes in app** | **No** | **No** | Not exported in JSON; not in any API |
| **Complete Reel / video watch duration (consumption)** | **No** | **No** | Meta does not expose personal watch durations |
| **Who viewed your profile** | **No** | **No** | Not provided by Meta anywhere |
| **Who saved your posts** | **No** | **No** | Privacy-restricted aggregate count only |
| **Exact unfollow timestamps / who unfollowed you** | **No** | **No** | Can only be inferred by diffing two snapshots taken over time |

---

## 3. Implications for the Wrapped Payload

Every Wrapped payload produced by the backend must include a `coverage` object documenting:
- Which ingestion source(s) contributed (`"zip"`, `"api"`, or both).
- The exact time window covered.
- Per-section status: `"available" | "partial" | "unavailable"`.
- Reason codes for unavailable sections (e.g., `"PERSONAL_ACCOUNT_API_UNSUPPORTED"`, `"BELOW_100_FOLLOWERS"`, `"SOURCE_FILE_MISSING"`, `"NOT_PROVIDED_BY_META"`).

This guarantees honest, transparent analytics regardless of whether a user uploads a ZIP, connects the official API, or uses both.
