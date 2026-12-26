# Database Design

> **Implementation status (2026-12-26):** Not implemented. The only stored data is a browser `localStorage` session (settings and return position). See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [QUEST_ENGINE.md](QUEST_ENGINE.md) · [API_DESIGN.md](API_DESIGN.md) · [TECH_STACK.md](TECH_STACK.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)

## 1. Data Principles

- **PostgreSQL is the system of record** for identity, profiles, consents, worlds registry, sessions/tickets metadata, quests, evidence, progression, entitlements, conversation metadata, voice metadata, moderation, and audit records.
- **Redis is never the sole durable record** for anything a player earned, purchased, or needs restored. Redis holds seats, presence, rate limits, idempotency caches, ticket nonces, room registry entries, and leaderboards. Redis loss resets caches and leaderboards; it must not lose quest completion, XP, entitlements, or moderation records.
- **Colyseus zone rooms hold no durable player state.** Positions, in-flight turns, and simulation state are ephemeral. Completed quests, XP, badges, and purchases are committed in PostgreSQL before the player is told they succeeded.
- **Browser client holds no secrets.** Provider keys (Sarvam, LiveKit API secret, TTS/STT keys), signing keys, and database credentials never leave server-side secret storage. The client holds only short-lived access tokens, scoped conversation/voice tokens, and opaque room tickets.
- **Minimize transcripts and audio.** Raw microphone audio is not stored by BhashaVerse by default. Only final transcripts and sanitized NPC replies may be retained for short configurable windows under policy; partial transcripts and raw audio are not persisted by default.
- **Relational columns for invariants, JSONB for flexible payloads.** Query-critical IDs, statuses, timestamps, and foreign keys are typed columns, never JSONB-only.
- **Every module owns its schema and tables.** Modules expose service functions; no module queries another module's tables directly. Cross-module foreign keys are retained where both tables ship in the monolith for integrity, with service boundaries documented for later extraction.
- **Forward-only, tested migrations** with expand → migrate → contract for destructive changes.
- **PII is minimal and tagged.** No payment card data is stored. No plaintext provider secrets, refresh tokens, or room tickets are stored. Conversation tokens and voice tokens are represented only by hashes or `jti` references.

### 1.1 Data classification and retention summary

Proposed defaults, subject to legal review (including India's DPDP Act and vendor DPAs).

| Class | Examples | Store | Default retention |
|---|---|---|---|
| Public content | Quest/card metadata, localized strings, world catalog, manifests | Git source; registry snapshots in `content`; CDN assets | Versioned; retired versions retained for audit |
| Account PII | Display name, locale, timezone, email hash, identity subject | Postgres `identity`, `players` | Life of account + short deletion grace |
| Auth secrets | Refresh tokens, ticket nonces, idempotency responses | Hash in Postgres; nonce/response in Redis | Access token 10–15 min; refresh rotation; nonce TTL = ticket lifetime + skew |
| Gameplay truth | Sessions, quest instances, evidence, progression ledger, badges, streaks | Postgres | Life of account; rejected evidence shorter (30–90 days proposed) |
| Conversation content | Final transcripts, NPC reply text, summaries | Postgres `conversations` | 30–90 days configurable; account deletion cascades unless legal hold |
| Conversation metadata | Conversation/turn status, latency, provider/model, usage | Postgres | 180 days–1 year; aggregates longer |
| Human voice metadata | Participation, room/channel, token issue metadata, moderation events | Postgres `voice` | 180 days–1 year; no audio stored by default |
| Moderation records | Reports, evidence references, actions, audit log | Postgres; optional short-lived object evidence | 1–3 years or per policy; evidence objects 7–30 days |
| Telemetry | Metrics, traces, client perf events | OTel backend; aggregates in `analytics` | Per observability policy; no tokens/transcripts/audio |
| Exports | Player data exports | Private object storage | Short expiry (for example 7 days), audit-logged |

## 2. Module and Schema Layout

At pilot, use one PostgreSQL database with one schema per module. If the managed deployment makes many schemas awkward, table prefixes in a shared schema are acceptable; logical ownership is mandatory either way.

| Schema | Owner module | Tables |
|---|---|---|
| `identity` | `identity` | `accounts`, `identities`, `refresh_tokens`, `consents`, `account_deletions`, `export_requests` |
| `players` | `players` | `player_profiles`, `player_languages`, `player_settings`, `player_blocks`, `friendships` |
| `social` | `players` (social) | `parties`, `party_members`, `party_invites`, `private_rooms`, `private_room_members` |
| `worlds` | `worlds` | `worlds`, `zones`, `shards`, `zone_instances`, `instance_events` |
| `sessions` | `sessions` | `player_sessions`, `zone_sessions`, `zone_tickets`, `travel_requests` |
| `quests` | `quests` | `quest_definitions`, `quest_instances`, `objective_instances`, `quest_evidence`, `reward_events` |
| `progression` | `progression` | `progression_ledger`, `player_progress`, `badge_awards`, `streak_days`, `daily_challenges` |
| `economy` | `economy` (reserved) | `wallets`, `wallet_ledger`, `entitlements` |
| `conversations` | `conversations` | `conversations`, `conversation_turns`, `conversation_summaries`, `provider_usage` |
| `voice` | `voice` | `voice_participations`, `voice_moderation_events` |
| `moderation` | `moderation` | `moderation_reports`, `moderation_evidence`, `moderation_actions`, `audit_log` |
| `content` | `content` | `content_versions`, `content_activations` |
| `events` | platform | `outbox_events` |
| `analytics` | analytics workers | `daily_active_rollups`, `quest_funnel_daily`, `ai_cost_daily` |
| `ops` | workers | `job_runs` |

Authored definitions (NPCs, quests, worlds, localizations) remain files in Git under `content/` and are the source of truth. Postgres stores activated version snapshots and runtime registry metadata needed for fast lookup and audit, not the only copy of authored content.

### 2.1 Entity relationship overview

```mermaid
erDiagram
    ACCOUNTS ||--|| PLAYER_PROFILES : has
    ACCOUNTS ||--o{ IDENTITIES : links
    ACCOUNTS ||--o{ REFRESH_TOKENS : owns
    ACCOUNTS ||--o{ CONSENTS : records
    ACCOUNTS ||--o{ ACCOUNT_DELETIONS : requests
    ACCOUNTS ||--o{ EXPORT_REQUESTS : requests
    PLAYER_PROFILES ||--o{ PLAYER_LANGUAGES : selects
    PLAYER_PROFILES ||--o{ PLAYER_BLOCKS : blocks
    PLAYER_PROFILES ||--o{ FRIENDSHIPS : social
    ACCOUNTS ||--o{ PARTY_MEMBERS : joins
    PARTIES ||--o{ PARTY_MEMBERS : contains
    PRIVATE_ROOMS ||--o{ PRIVATE_ROOM_MEMBERS : contains

    WORLDS ||--o{ ZONES : has
    WORLDS ||--o{ SHARDS : has
    SHARDS ||--o{ ZONE_INSTANCES : runs
    ZONES ||--o{ ZONE_INSTANCES : defines
    ZONE_INSTANCES ||--o{ ZONE_SESSIONS : hosts
    ZONE_INSTANCES ||--o{ ZONE_TICKETS : admits
    ACCOUNTS ||--o{ PLAYER_SESSIONS : starts
    PLAYER_SESSIONS ||--o{ ZONE_SESSIONS : visits
    PLAYER_SESSIONS ||--o{ TRAVEL_REQUESTS : requests
    PLAYER_SESSIONS ||--o{ CONVERSATIONS : opens
    ACCOUNTS ||--o{ VOICE_PARTICIPATIONS : joins

    QUEST_DEFINITIONS ||--o{ QUEST_INSTANCES : instantiates
    ACCOUNTS ||--o{ QUEST_INSTANCES : runs
    QUEST_INSTANCES ||--o{ OBJECTIVE_INSTANCES : contains
    QUEST_INSTANCES ||--o{ QUEST_EVIDENCE : receives
    QUEST_INSTANCES ||--o{ REWARD_EVENTS : emits
    ACCOUNTS ||--o{ PROGRESSION_LEDGER : earns
    ACCOUNTS ||--o{ BADGE_AWARDS : earns
    ACCOUNTS ||--o{ STREAK_DAYS : keeps
    ACCOUNTS ||--o{ DAILY_CHALLENGES : receives

    CONVERSATIONS ||--o{ CONVERSATION_TURNS : contains
    CONVERSATIONS ||--o{ CONVERSATION_SUMMARIES : summarizes
    ACCOUNTS ||--o{ PROVIDER_USAGE : consumes

    ACCOUNTS ||--o{ MODERATION_REPORTS : files
    MODERATION_REPORTS ||--o{ MODERATION_EVIDENCE : links
    ACCOUNTS ||--o{ MODERATION_ACTIONS : subject
    CONTENT_VERSIONS ||--o{ CONTENT_ACTIVATIONS : activates
```

String IDs in diagrams (`world_id`, `shard_id`) are illustrative; most runtime tables use UUID primary keys except stable content keys such as `quest_definition_id`, `zone_key`, `language_code`, and `badge_id`.

## 3. Detailed Tables

Notation: `PK` primary key, `FK` foreign key, `UQ` unique, `IDX` index. Types are PostgreSQL types. All timestamps are `timestamptz` in UTC. IDs shown as `uuid` are generated UUIDv7/ULID-style sortable UUIDs where the library supports it; public-facing strings are opaque.

### 3.1 Identity and accounts (`identity`)

#### `identity.accounts`

| Column | Type | Constraints / notes |
|---|---|---|
| `id` | `uuid` | PK; opaque account ID used as `account_id` in APIs and tokens |
| `status` | `text` | `guest`, `active`, `suspended`, `deletion_pending`, `deleted`; check constraint |
| `role` | `text` | `player`, `support`, `moderator`, `admin`; default `player`; enforced server-side as well |
| `is_guest` | `boolean` | True until an identity is linked and status becomes `active` |
| `age_gate_status` | `text` | `not_declared`, `adult`, `minor_allowed`, `minor_restricted`; policy TBD |
| `country_region` | `text NULL` | Coarse policy/latency (for example `IN`); not continuous location |
| `created_at`, `updated_at` | `timestamptz` | Not null |
| `deleted_at` | `timestamptz NULL` | Set on anonymization/deletion |
| `flags` | `jsonb` | Feature/experiment flags; no secrets |

Indexes: `IDX (status)` for cleanup jobs; `IDX (is_guest, created_at)` for guest-abuse review.

#### `identity.identities`

| Column | Type | Constraints / notes |
|---|---|---|
| `id` | `uuid` | PK |
| `account_id` | `uuid` | FK → accounts; `IDX` |
| `provider` | `text` | `guest_device`, `email_otp`, `oidc:google`, etc.; final providers TBD |
| `provider_subject` | `text` | Provider subject; unique per provider |
| `email_hash` | `text NULL` | Hash for matching if email is used; plaintext email only if legally required and documented |
| `verified_at` | `timestamptz NULL` | |
| `created_at`, `last_used_at` | `timestamptz` | |

`UQ (provider, provider_subject)`. Guest accounts have one `guest_device` identity; upgrading links a permanent identity to the same `account_id`, preserving all progress and history.

#### `identity.refresh_tokens`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; token-family/session ID |
| `account_id` | `uuid` | FK → accounts |
| `token_hash` | `bytea` | SHA-256 of refresh token; never plaintext |
| `family_id` | `uuid` | Rotation family for reuse detection |
| `issued_at`, `expires_at` | `timestamptz` | Short/rotating |
| `revoked_at` | `timestamptz NULL` | |
| `replaced_by` | `uuid NULL` | Rotation chain |
| `user_agent_hash`, `ip_hash` | `text NULL` | Optional risk signals; hashed and short-retained |

Indexes: `IDX (account_id, revoked_at)`, `IDX (family_id)`, `IDX (expires_at)` for cleanup. Reuse of a rotated token revokes the family and requires re-authentication. Access tokens are short-lived JWTs and are not stored in Postgres; `jti` revocation, if added, uses Redis + a revocation list with TTL matching token lifetime.

#### `identity.consents`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `account_id` | `uuid` | FK → accounts |
| `consent_type` | `text` | `ai_voice_processing`, `human_voice`, `recording_evidence`, `analytics_optional`, `marketing` |
| `policy_version` | `text` | Version of consent text shown |
| `granted` | `boolean` | |
| `granted_at`, `revoked_at` | `timestamptz` | `revoked_at` null while in effect |
| `source` | `text` | `onboarding`, `settings`, `report_flow` |
| `metadata` | `jsonb` | Locale, UI version; no sensitive free text |

Append-only history: each change inserts a row; current state is the latest row per `(account_id, consent_type)`. `IDX (account_id, consent_type, granted_at DESC)`. Some features require an active consent (`ai_voice_processing` for NPC voice, `human_voice` for LiveKit token) and must fail closed if consent is missing.

#### `identity.account_deletions` and `identity.export_requests`

`account_deletions`: `id uuid PK`, `account_id uuid FK`, `status` (`requested`, `grace`, `processing`, `completed`, `cancelled`), `requested_at`, `grace_until`, `completed_at NULL`, `reason_code NULL`, `requested_by` (`player`, `support`), `legal_hold boolean default false`, `metadata jsonb`. Unique partial `(account_id)` where `status IN ('requested','grace','processing')`.

`export_requests`: `id uuid PK`, `account_id uuid FK`, `status` (`requested`, `building`, `ready`, `expired`, `failed`), `requested_at`, `ready_at NULL`, `expires_at NULL`, `object_key NULL`, `size_bytes NULL`, `error_code NULL`, `requested_by`. Export artifacts live in private object storage with short expiry and signed URLs.

### 3.2 Players and social (`players`, `social`)

#### `players.player_profiles`

| Column | Type | Notes |
|---|---|---|
| `account_id` | `uuid` | PK, FK → accounts |
| `display_name` | `text` | Validated; reserved names prevented; maximum length enforced |
| `avatar_key` | `text` | Cosmetic avatar asset ID |
| `locale` | `text` | UI locale (`en-IN`, etc.) |
| `timezone` | `text` | IANA timezone for streaks/daily reset |
| `public_badges_opt_in` | `boolean` | Default false |
| `leaderboard_opt_in` | `boolean` | Default false |
| `created_at`, `updated_at` | `timestamptz` | |

#### `players.player_languages`

| Column | Type | Notes |
|---|---|---|
| `account_id` | `uuid` | FK; PK part |
| `language_code` | `text` | `en-IN`, `hi-IN`, `kn-IN`, `mr-IN`; PK part |
| `learning_band` | `text` | `L0`–`L4`; check constraint |
| `is_active` | `boolean` | Current selection |
| `source` | `text` | `self_selected`, `suggested`, `placement_optional` |
| `updated_at` | `timestamptz` | |

PK `(account_id, language_code)`. Band changes are player-controlled or explicitly suggested with consent; never silently lowered. History of band changes is logged via audit/events, not exposed publicly.

#### `players.player_settings`

`account_id uuid PK/FK`, `settings jsonb` validated against a schema: captions on, gloss policy, push-to-talk mode (`hold`/`toggle`), human voice opt-in, telemetry opt-in, sensitivity/accessibility preferences. `updated_at`. Only non-secret UI/gameplay preferences; consents and security controls remain in their own tables.

#### `players.player_blocks` and `players.friendships`

- `player_blocks(blocker_id uuid, blocked_id uuid, created_at, reason_code NULL)`, PK `(blocker_id, blocked_id)`, `IDX (blocked_id)`, check `blocker_id <> blocked_id`. Directional; matchmaking, voice visibility, and invitations treat it as a hard constraint where privacy requires.
- `friendships(requester_id uuid, addressee_id uuid, status text, created_at, accepted_at NULL, updated_at)`. Canonical pair stored as `(account_lo, account_hi)` plus `requester_id` to prevent duplicate opposite requests; `status` in `pending`, `accepted`, `declined`, `removed`. `UQ (account_lo, account_hi)` and `IDX (addressee_id, status)`.

#### Social tables (`social`)

| Table | Columns (key) | Constraints / notes |
|---|---|---|
| `parties` | `id uuid PK`, `leader_account_id uuid`, `world_id text`, `max_size smallint`, `status` (`open`, `closed`, `disbanded`), `created_at`, `disbanded_at NULL` | Leader must be a member; max size bounded (for example 8). |
| `party_members` | `party_id uuid`, `account_id uuid`, `role` (`leader`, `member`), `joined_at` | PK `(party_id, account_id)`; partial unique `(account_id)` where party is open is enforced via service/constraint to keep one active party per account. |
| `party_invites` | `id uuid PK`, `party_id`, `invited_account_id`, `invited_by`, `status` (`pending`, `accepted`, `declined`, `expired`, `revoked`), `created_at`, `expires_at` | `IDX (invited_account_id, status)`. |
| `private_rooms` | `id uuid PK`, `host_account_id uuid`, `world_id text`, `zone_key text`, `shard_id uuid NULL`, `join_code_hash text`, `max_size smallint`, `status` (`open`, `locked`, `closed`), `created_at`, `expires_at NULL`, `closed_at NULL`, `settings jsonb` | `UQ (join_code_hash)`; join code is stored hashed; host controls mute/kick/lock. |
| `private_room_members` | `room_id uuid`, `account_id uuid`, `role` (`host`, `moderator`, `member`), `joined_at`, `kicked_at NULL` | PK `(room_id, account_id)`; `IDX (account_id)`. |

### 3.3 Worlds, zones, shards, instances (`worlds`)

#### `worlds.worlds` and `worlds.zones`

`worlds`: `id text PK` (for example `bengaluru-kn`), `city text`, `language_code text`, `display_name_key text`, `status` (`planned`, `open`, `maintenance`, `closed`), `active_content_version text`, `created_at`, `updated_at`.

`zones`: PK `(world_id, zone_key)` (zone keys are world-scoped, for example `bengaluru.station`), `display_name_key text`, `visual_manifest_key text`, `server_manifest_key text`, `capacity_soft integer`, `capacity_hard integer`, `status` (`disabled`, `enabled`, `maintenance`), `updated_at`. Capacity used by admission comes from the live instance/registry, not only authored definitions.

#### `worlds.shards`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `world_id` | `text` | FK → worlds |
| `label` | `text` | Human-readable label, e.g. `Bengaluru Kannada 01` |
| `region` | `text` | For example `in-south-1` |
| `status` | `text` | `provisioning`, `open`, `draining`, `closed`, `failed` |
| `created_at`, `opened_at`, `closed_at` | `timestamptz` | |
| `metadata` | `jsonb` | Capacity overrides, experiment flags |

`IDX (world_id, status, region)`.

#### `worlds.zone_instances`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; used as `zone_instance_id` in tickets/events/evidence |
| `shard_id` | `uuid` | FK → shards |
| `zone_key` | `text` | Zone in the world |
| `room_id` | `text` | Colyseus room ID assigned by the realtime service; unique while active |
| `node_id` | `text` | Realtime process/pod identity for operations |
| `endpoint` | `text` | WSS base URL (not secret) returned to clients in session responses |
| `protocol_version` | `integer` | Room protocol version |
| `content_version` | `text` | Content manifest version loaded by the room |
| `capacity_soft`, `capacity_hard` | `integer` | Snapshot used at allocation |
| `status` | `text` | `allocating`, `starting`, `ready`, `in_service`, `draining`, `stopping`, `stopped`, `failed` |
| `allocated_at`, `ready_at`, `draining_at`, `stopped_at` | `timestamptz` | |
| `last_heartbeat_at` | `timestamptz` | Stale heartbeat marks unhealthy |
| `player_count` | `integer` | Last reported snapshot; Redis presence is fresher |
| `metadata` | `jsonb` | Tick p95, build, drain reason, node region |

Indexes: `UQ (room_id)` partial where active? Simpler `IDX (room_id)`, `IDX (shard_id, zone_key, status)`, `IDX (status, last_heartbeat_at)`. Live seat counts and presence are Redis-authoritative; PostgreSQL stores instance lifecycle and audit. If Redis is lost, capacity is rebuilt conservatively from active sessions + heartbeats or admissions fail closed until reconciled.

#### `worlds.instance_events`

Append-only lifecycle/metric audit: `id bigserial PK`, `zone_instance_id uuid`, `event_type` (`allocated`, `registered`, `heartbeat`, `drain_started`, `drained`, `failed`, `stopped`), `occurred_at`, `actor` (`orchestrator`, `realtime`, `ops`), `payload jsonb` (bounded, no secrets). Heartbeat rows are sampled/rolled up; do not write one per second per instance forever. `IDX (zone_instance_id, occurred_at)` and retention/rollup policy.

### 3.4 Sessions, tickets, travel (`sessions`)

#### `sessions.player_sessions`

One row per player world session, from entering a world to leaving/expiry. A player may have one active world session at a time; enforce with partial unique index `(account_id)` where `status IN ('creating','active','traveling','reconnecting')`.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; `session_id` in APIs and tickets |
| `account_id` | `uuid` | FK → accounts |
| `world_id` | `text` | World selected |
| `language_code` | `text` | Snapshot of world language |
| `learning_band` | `text` | Band at session start/update |
| `region` | `text` | Selected/assigned region |
| `status` | `text` | `creating`, `active`, `traveling`, `reconnecting`, `ended`, `expired` |
| `current_zone_instance_id` | `uuid NULL` | Active destination room instance |
| `current_zone_key` | `text NULL` | |
| `current_room_id` | `text NULL` | Current Colyseus room |
| `reconnect_token_hash` | `bytea NULL` | Hash of opaque reconnect token; rotated on use |
| `reconnect_until` | `timestamptz NULL` | Grace deadline mirrored from room/server policy |
| `client_build`, `client_protocol` | `text`/`integer` | Client compatibility record |
| `started_at`, `ended_at` | `timestamptz` | |
| `end_reason` | `text NULL` | `left`, `disconnected_timeout`, `kicked`, `drained`, `travel_failed`, `account_deleted` |
| `metadata` | `jsonb` | Non-sensitive diagnostics |

Indexes: `IDX (account_id, status)`, `IDX (status, updated_at)`, `IDX (current_zone_instance_id)`.

#### `sessions.zone_sessions`

Membership of a player session in one zone instance, covering reservation, admission, reconnect grace, travel handoff, and release.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `player_session_id` | `uuid` | FK → player_sessions |
| `account_id` | `uuid` | FK → accounts (denormalized for lookups) |
| `zone_instance_id` | `uuid` | FK → zone_instances |
| `room_id` | `text` | Colyseus room ID |
| `seat_id` | `text` | Opaque seat/reservation identifier; not a bearer token |
| `status` | `text` | `reserved`, `connecting`, `admitted`, `disconnected_grace`, `released`, `kicked`, `migrated` |
| `reserved_at`, `admitted_at` | `timestamptz` | |
| `disconnected_at`, `grace_until` | `timestamptz NULL` | |
| `released_at` | `timestamptz NULL` | |
| `release_reason` | `text NULL` | `left`, `travel`, `grace_expired`, `kicked`, `drain`, `room_closed` |
| `last_ticket_jti_hash` | `text NULL` | Reference to latest ticket, not token |
| `metadata` | `jsonb` | Spawn point/area, reconnect attempt count |

Indexes: `IDX (zone_instance_id, status)`, `IDX (player_session_id, status)`, partial unique `(player_session_id)` where `status IN ('reserved','connecting','admitted','disconnected_grace')` to prevent duplicate live memberships. One reservation per `(zone_instance_id, seat_id)` while active is enforced in Redis and by ticket issuance logic.

#### `sessions.zone_tickets`

Browser-specific short-lived room ticket metadata. The signed ticket itself is **never stored**; only a hash of `jti` and claims metadata are stored for audit, idempotency, and revocation.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `jti_hash` | `bytea` | SHA-256 of ticket `jti`; `UQ` |
| `account_id` | `uuid` | FK → accounts |
| `player_session_id` | `uuid` | FK → player_sessions |
| `zone_session_id` | `uuid` | FK → zone_sessions |
| `zone_instance_id` | `uuid` | Target room instance (audience) |
| `room_id` | `text` | Target Colyseus room |
| `purpose` | `text` | `enter`, `reconnect`, `travel` |
| `status` | `text` | `issued`, `consumed`, `expired`, `revoked` |
| `issued_at`, `expires_at` | `timestamptz` | Short TTL (60–120 s proposed) |
| `consumed_at` | `timestamptz NULL` | Set when room admission is confirmed |
| `revoked_at` | `timestamptz NULL` | Set on leave/reconnect rotation/travel abort/moderation |
| `idempotency_key` | `text NULL` | Client `Idempotency-Key` for the request that issued it |
| `metadata` | `jsonb` | Build/protocol, issue path; no token |

Indexes: `UQ (jti_hash)`, `IDX (account_id, issued_at)`, `IDX (status, expires_at)` for cleanup, `IDX (zone_instance_id, status)`. Re-signing for an idempotent retry reuses the same DB row/`jti` and claims while the ticket is still valid and unconsumed. Admission consumes `jti` atomically in Redis (`SET ticket:nonce:{jti} 1 NX EX ttl`); the room then reports `player.joined`, and the platform marks `consumed` and `zone_sessions.admitted`.

#### `sessions.travel_requests`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; `travel_id` |
| `player_session_id` | `uuid` | FK |
| `account_id` | `uuid` | FK |
| `from_zone_instance_id` | `uuid` | Source room |
| `from_zone_session_id` | `uuid` | Source membership |
| `to_zone_key` | `text` | Destination zone |
| `portal_id` | `text` | Portal used in source zone |
| `to_zone_instance_id` | `uuid NULL` | Resolved destination instance |
| `to_zone_session_id` | `uuid NULL` | Reserved destination membership |
| `ticket_id` | `uuid NULL` | FK → zone_tickets (destination) |
| `status` | `text` | `requested`, `reserved`, `client_loading`, `joined`, `failed`, `cancelled`, `returned` |
| `error_code` | `text NULL` | For example `DESTINATION_FULL` |
| `idempotency_key` | `text` | Unique per account |
| `created_at`, `updated_at`, `completed_at` | `timestamptz` | |

`UQ (account_id, idempotency_key)`, `IDX (player_session_id, status)`, `IDX (status, updated_at)` for reconciliation. A retry returns the existing travel row and, while valid, a re-signed ticket for the same destination reservation. If the client crashes mid-load, the platform resolves the latest confirmed state (destination if admission confirmed, otherwise source hold/destination release) via the travel state machine.

### 3.5 Quests and evidence (`quests`)

#### `quests.quest_definitions`

| Column | Type | Notes |
|---|---|---|
| `id` | `text` | Quest template ID (`station.find_your_platform`) |
| `version` | `text` | Semantic version |
| `status` | `text` | `draft`, `review`, `live`, `retired` |
| `world_id`, `zone_key` | `text` | Bindings |
| `definition` | `jsonb` | Validated definition snapshot for this version |
| `content_hash` | `text` | Hash of canonical definition + referenced localizations |
| `activated_at`, `retired_at` | `timestamptz NULL` | |
| `created_at`, `updated_at` | `timestamptz` | |

PK `(id, version)`; `IDX (status)`, `IDX (world_id, zone_key, status)`. Live versions are immutable in normal operation.

#### `quests.quest_instances`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; `instance_id` in APIs |
| `account_id` | `uuid` | FK → accounts |
| `world_id` | `text` | |
| `language_code` | `text` | |
| `zone_key` | `text` | |
| `quest_definition_id` | `text` | |
| `quest_version` | `text` | Pinned version |
| `variant` | `text NULL` | Variant ID if used |
| `learning_band` | `text` | Band at start |
| `seed` | `text` (or `bigint`) | Deterministic seed string/number |
| `seed_version` | `text` | PRNG derivation version |
| `parameters` | `jsonb` | Chosen safe parameter values |
| `status` | `text` | `accepted`, `active`, `completed`, `abandoned`, `failed`, `expired` |
| `current_objective_id` | `text NULL` | UI/order hint only |
| `state_version` | `integer` | Monotonic per instance; used by clients to reconcile out-of-order pushes |
| `version_lock` | `integer` | Optimistic lock incremented each transition |
| `started_at`, `activated_at`, `completed_at`, `abandoned_at`, `expired_at` | `timestamptz NULL` | |
| `completion_reason` | `text NULL` | Rule/evidence summary code, no hidden rubric text |
| `created_at`, `updated_at` | `timestamptz` | |

Constraints: FK `(quest_definition_id, quest_version)` → quest_definitions. Partial unique `(account_id, quest_definition_id)` where `status IN ('accepted','active')` (one live run per template). `IDX (account_id, status, updated_at DESC)`, `IDX (status, activated_at)` for activation/expiry workers, `IDX (language_code, zone_key, status)` for analytics.

#### `quests.objective_instances`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `quest_instance_id` | `uuid` | FK → quest_instances ON DELETE CASCADE |
| `objective_key` | `text` | ID from definition |
| `status` | `text` | `locked`, `active`, `completed`, `skipped`, `abandoned` |
| `required` | `boolean` | Copied from definition version |
| `type` | `text` | Copied from definition version |
| `progress` | `jsonb` | Satisfied fact IDs, accepted derived facts, counters, state metadata |
| `hint_level` | `integer` | Default 0; bounded by definition `max_level` |
| `hint_last_at` | `timestamptz NULL` | Cooldown |
| `started_at`, `completed_at`, `updated_at` | `timestamptz` | |
| `version` | `integer` | Optimistic lock |

`UQ (quest_instance_id, objective_key)`, `IDX (quest_instance_id, status)`.

#### `quests.quest_evidence`

Append-only evidence rows; both accepted and rejected submissions are stored for audit and evaluator quality.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `quest_instance_id` | `uuid` | FK; `IDX` |
| `objective_instance_id` | `uuid NULL` | FK; null for quest-level/system evidence |
| `fact_id` | `text` | Closed fact ID |
| `submitted_value` | `jsonb` | Typed candidate value or event pattern |
| `normalized_value` | `jsonb NULL` | Value after domain/parameter normalization |
| `accepted` | `boolean` | |
| `rejection_reason` | `text NULL` | `unknown_fact`, `wrong_role`, `below_threshold`, `source_not_allowed`, `parameter_mismatch`, `binding_mismatch`, `not_active`, `duplicate`, `stale_event`, `requires_facts_missing`, `type_mismatch` |
| `confidence` | `numeric(4,3) NULL` | Evaluator confidence for speech facts |
| `source` | `text` | `asr_turn`, `zone_event`, `dialogue_action`, `platform_event` |
| `source_ref` | `text` | `turn_id`, `event_id`, etc. |
| `conversation_id`, `turn_id` | `uuid NULL` | Speech context |
| `zone_instance_id` | `uuid NULL` | World context |
| `npc_definition_id`, `npc_role`, `npc_actor_id` | `text NULL` | World/NPC context |
| `evaluator_prompt_version`, `evaluator_model`, `evaluator_provider` | `text NULL` | Reproducibility |
| `idempotency_key` | `text` | `evidence:{turn_id}` or `world:{event_id}` |
| `occurred_at`, `recorded_at` | `timestamptz` | Source time and server receipt |
| `metadata` | `jsonb` | Bounded rationale/debug; no full transcript copy by default |

`UQ (idempotency_key, fact_id)`; `IDX (quest_instance_id, recorded_at)`, `IDX (turn_id)`, `IDX (source, source_ref)`, `IDX (objective_instance_id, accepted)`, `IDX (recorded_at)` for retention. Partition by month only when volume exceeds a few million rows (see §8).

#### `quests.reward_events`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `quest_instance_id` | `uuid` | FK |
| `account_id` | `uuid` | FK |
| `language_code` | `text` | Track |
| `reward_type` | `text` | `xp`, `badge`, `streak_credit`, `unlock` |
| `reward_key` | `text` | Badge/unlock ID or empty for XP |
| `amount` | `integer NULL` | XP amount |
| `rule_version` | `text` | For example `xp_rules.v1` |
| `idempotency_key` | `text` | `UQ`; e.g. `qi:{instance_id}:xp:{rule_version}` |
| `status` | `text` | `pending`, `applied`, `rejected` |
| `created_at`, `applied_at` | `timestamptz NULL` | |
| `metadata` | `jsonb` | Formula breakdown, cap adjustment |

`UQ (idempotency_key)`, `IDX (account_id, created_at)`, `IDX (status, created_at)`.

### 3.6 Progression (`progression`)

#### `progression.progression_ledger`

Append-only XP ledger; source of truth for balances.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `account_id` | `uuid` | FK |
| `language_code` | `text` | Per-language track |
| `entry_type` | `text` | `award`, `adjustment`, `expiry`, `reversal` |
| `amount` | `integer` | Signed; awards positive |
| `source_type` | `text` | `quest`, `badge`, `streak`, `community`, `admin`, `practice` |
| `source_id` | `text` | Quest instance/reward event ID |
| `rule_version` | `text` | |
| `idempotency_key` | `text` | `UQ` |
| `reason` | `text NULL` | Required for adjustments/reversals |
| `actor_account_id` | `uuid NULL` | For admin adjustments |
| `created_at` | `timestamptz` | |

`UQ (idempotency_key)`, `IDX (account_id, language_code, created_at DESC)`, `IDX (source_type, source_id)`.

#### `progression.player_progress`

Cached/materialized summary: `account_id uuid`, `language_code text`, `total_xp integer`, `level integer`, `level_curve_version text`, `updated_at`, `last_ledger_id uuid`. PK `(account_id, language_code)`. Rebuildable from the ledger; updates occur in the same transaction as ledger inserts with row lock. Never manually edit totals without a ledger adjustment.

#### `progression.badge_awards`

`account_id uuid`, `badge_id text`, `source_key text`, `awarded_at`, `metadata jsonb`. `UQ (account_id, badge_id, source_key)`; for permanent-once badges also enforce service-level uniqueness per `(account_id, badge_id)` where the badge definition is once-only. `IDX (account_id, awarded_at)`.

#### `progression.streak_days`

`account_id uuid`, `language_code text`, `local_date date`, `credited_at`, `source_type text`, `source_id text`, `freeze_used boolean default false`, `metadata jsonb`. `UQ (account_id, language_code, local_date)`, `IDX (account_id, language_code, local_date DESC)`. Local date derives from profile timezone. A worker computes current/best streak from rows or a summary table; no separate mutable "streak count" is authoritative.

#### `progression.daily_challenges`

`id uuid PK`, `account_id uuid`, `language_code text`, `local_date date`, `template_id text`, `quest_definition_id text NULL`, `status` (`assigned`, `completed`, `expired`), `assigned_at`, `completed_at NULL`, `completion_source_type`, `completion_source_id`, `metadata jsonb`. `UQ (account_id, language_code, local_date)`. Assignments are deterministic from template + account + date and do not grant XP twice.

### 3.7 Economy (`economy`, reserved for later)

At pilot, progression is cosmetic/status and no purchases are required. Reserve minimal, auditable tables so future entitlements never hack profile fields:

- `economy.wallets(account_id uuid PK, currency text, balance integer, updated_at)`: only soft currency if introduced; no card data.
- `economy.wallet_ledger(id uuid PK, account_id uuid, currency text, entry_type, amount integer, source_type, source_id, idempotency_key text UQ, created_at)`: append-only source of truth.
- `economy.entitlements(id uuid PK, account_id uuid, entitlement_key text, source_type text, source_id text, granted_at, revoked_at NULL, idempotency_key text UQ)`: cosmetic unlocks or access grants; never raw client-reported purchases. Payment provider webhooks would write here idempotently if payments are added.

### 3.8 Conversations (`conversations`)

#### `conversations.conversations`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; `conversation_id` in WS protocol |
| `account_id` | `uuid` | FK |
| `player_session_id` | `uuid NULL` | FK |
| `zone_instance_id` | `uuid NULL` | FK |
| `npc_definition_id` | `text` | Stable content ID |
| `npc_actor_id` | `text` | Runtime actor in room |
| `npc_role` | `text` | For evidence role checks |
| `language_code` | `text` | |
| `learning_band` | `text` | Snapshot; prompt adapts to current band if changed |
| `status` | `text` | `opening`, `open`, `closed`, `failed`, `moderated` |
| `close_reason` | `text NULL` | `player_left`, `idle_timeout`, `max_turns`, `zone_ended`, `disconnect`, `moderation`, `error` |
| `started_at`, `ended_at` | `timestamptz` | |
| `provider_route` | `jsonb` | Providers/models/prompt versions used |
| `usage_summary` | `jsonb` | Aggregated tokens, audio seconds, estimated cost |
| `metadata` | `jsonb` | Diagnostic IDs, client build/protocol; no raw audio |

Indexes: `IDX (account_id, started_at DESC)`, `IDX (zone_instance_id, started_at)`, `IDX (npc_definition_id, started_at)`, partial `IDX (status)` where `status IN ('opening','open')` for cleanup. Partial unique `(account_id)` where `status IN ('opening','open')` if one active conversation per player is enforced in DB (also enforced in gateway).

#### `conversations.conversation_turns`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; `turn_id` |
| `conversation_id` | `uuid` | FK; `IDX` |
| `turn_index` | `integer` | Monotonic per conversation |
| `status` | `text` | `listening`, `finalized`, `thinking`, `speaking`, `completed`, `cancelled`, `error`, `interrupted` |
| `player_transcript` | `text NULL` | Final STT text only; policy-limited retention |
| `npc_reply_text` | `text NULL` | Sanitized spoken reply |
| `transcript_language` | `text NULL` | Detected language metadata |
| `stt_provider`, `stt_model`, `dialogue_provider`, `dialogue_model`, `tts_provider`, `tts_model`, `tts_voice` | `text NULL` | |
| `dialogue_prompt_version`, `evaluator_prompt_version` | `text NULL` | |
| `context_hash` | `text NULL` | Hash of context components for reproduction |
| `stt_latency_ms`, `llm_ttft_ms`, `tts_ttfb_ms`, `first_audio_ms`, `total_ms` | `integer NULL` | Server-measured |
| `usage` | `jsonb` | Tokens, audio seconds/chars, cost breakdown |
| `error_code` | `text NULL` | |
| `evaluation_status` | `text` | `not_run`, `queued`, `submitted`, `accepted`, `rejected`, `error` |
| `started_at`, `completed_at` | `timestamptz` | |

`UQ (conversation_id, turn_index)`, `IDX (conversation_id, started_at)`. Only final transcripts are persisted; partial transcript frames are transient.

#### `conversations.conversation_summaries`

`id uuid PK`, `conversation_id uuid FK`, `summary_text text`, `covers_turn_start integer`, `covers_turn_end integer`, `created_at`. Short retention; scoped to conversation; deleted/expired with transcript retention. Used for long-conversation context replacement only.

#### `conversations.provider_usage`

Append-only per-call usage: `id uuid PK`, `account_id uuid NULL`, `conversation_id uuid NULL`, `turn_id uuid NULL`, `feature` (`stt`, `dialogue`, `tts`, `evaluator`, `moderation`, `voice_metadata`), `provider`, `model`, `request_id`, `input_units`, `output_units`, `unit_type`, `latency_ms`, `status`, `error_code NULL`, `rate_card_version`, `estimated_cost_micros bigint`, `created_at`, `metadata jsonb`. `IDX (feature, provider, created_at)`, `IDX (account_id, created_at)`. Monthly partitioning candidate; may be shipped to warehouse when volume grows. Never blocks a player turn from returning audio, but billing-critical rows are durable before usage is dropped from queues.

### 3.9 Voice (`voice`)

#### `voice.voice_participations`

Metadata for human voice sessions (LiveKit WebRTC); no audio.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK |
| `account_id` | `uuid` | FK |
| `player_session_id` | `uuid` | FK |
| `zone_instance_id` | `uuid NULL` | Null for party/private outside a zone |
| `mode` | `text` | `proximity`, `party`, `private`, `private_room` |
| `channel_id` | `text` | Resolved channel selector (zone instance, party, private request, private room) |
| `livekit_room_name` | `text` | Deterministic: `zi:{zone_instance_id}:proximity`, `party:{party_id}`, `private:{request_id}`, `room:{private_room_id}` |
| `participant_identity` | `text` | Deterministic pseudonymous identity, e.g. `acct:{account_id}`; never email/name |
| `participant_sid` | `text NULL` | LiveKit participant SID once joined |
| `token_jti_hash` | `bytea` | Hash of issued token `jti`; never token |
| `token_issued_at`, `token_expires_at` | `timestamptz` | Short TTL, renewable |
| `joined_at`, `left_at` | `timestamptz NULL` | |
| `leave_reason` | `text NULL` | `left`, `zone_exit`, `token_expired`, `kicked`, `blocked`, `moderation` |
| `metadata` | `jsonb` | LiveKit region, SDK build, device class (no PII) |

Indexes: `IDX (zone_instance_id, joined_at)`, `IDX (account_id, joined_at DESC)`, `IDX (livekit_room_name, left_at)`, `IDX (participant_identity)`. Token renewal updates expiry and inserts an audit event; old token `jti` is recorded for revocation tracking if LiveKit requires it.

#### `voice.voice_moderation_events`

Append-only: `id uuid PK`, `moderation_action_id uuid NULL FK`, `actor_account_id uuid NULL` (player/host/moderator), `target_account_id uuid NULL`, `channel_id text`, `livekit_room_name text`, `action` (`mute`, `unmute`, `remove_participant`, `revoke_token`, `block_voice`, `report_linked`), `reason_code`, `vendor_request_ref NULL`, `created_at`, `metadata jsonb` (bounded).

### 3.10 Moderation and audit (`moderation`)

#### `moderation.moderation_reports`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; `report_id` |
| `reporter_account_id` | `uuid` | FK |
| `reported_account_id` | `uuid NULL` | Null for NPC/content reports |
| `category` | `text` | Validated enum: harassment, hate, sexual_content, impersonation, cheating, voice_abuse, other |
| `context_type` | `text` | `human_voice`, `npc_dialogue`, `text`, `gameplay`, `profile` |
| `description` | `text NULL` | Length-limited, sanitized on render; stored with DB encryption at rest |
| `zone_instance_id`, `session_id`, `conversation_id`, `turn_id`, `channel_id`, `livekit_room_name` | typed/NULL | Minimal context resolved from reporter's history |
| `status` | `text` | `open`, `triaged`, `actioned`, `dismissed`, `duplicate` |
| `priority` | `text` | Derived server-side from category/severity |
| `assigned_to` | `uuid NULL` | Operator account |
| `resolution_code` | `text NULL` | |
| `created_at`, `updated_at`, `resolved_at` | `timestamptz` | |
| `dedupe_key` | `text NULL` | Hash of reporter/target/context/window for duplicate suppression |

`IDX (status, priority, created_at)`, `IDX (reporter_account_id, created_at DESC)`, `IDX (reported_account_id, created_at DESC)`, partial unique `(dedupe_key)` within a time window enforced in service/Redis. Reporter-supplied context IDs are validated against the reporter's own session/conversation history.

#### `moderation.moderation_evidence`

Immutable evidence references: `id uuid PK`, `report_id uuid FK`, `evidence_type` (`turn_snapshot`, `conversation_metadata`, `voice_event`, `audio_clip`, `session_summary`), `storage_uri text NULL` (private bucket, never CDN), `content_hash text NULL`, `captured_at`, `retention_until`, `access_level` (`moderators`, `senior_moderators`), `created_at`, `created_by` (`system`, `moderator`). Audio clips exist only when consent/policy permits and are short-retained with access audit.

#### `moderation.moderation_actions`

`id uuid PK`, `report_id uuid NULL FK`, `target_account_id uuid`, `actor_account_id uuid`, `action` (`warning`, `mute_voice`, `suspend`, `ban`, `content_remove`, `kick`, `no_action`, `voice_suspension`), `scope` (`global`, `world`, `zone`, `voice`), `reason_code`, `notes text NULL`, `starts_at`, `ends_at NULL`, `created_at`, `revoked_at NULL`, `revoked_by NULL`, `metadata jsonb`. `IDX (target_account_id, created_at DESC)`, `IDX (target_account_id, action, ends_at)` for active sanction lookups (cached in Redis with short TTL; DB authoritative).

#### `moderation.audit_log`

Generic append-only audit: `id uuid PK`, `actor_account_id uuid NULL`, `actor_role text`, `action text`, `target_type text`, `target_id text`, `reason text NULL`, `request_id text`, `ip_hash text NULL`, `created_at`, `metadata jsonb` (redacted). `IDX (target_type, target_id, created_at DESC)`, `IDX (actor_account_id, created_at DESC)`. Service-role write-only for application users; high-compliance copies may be mirrored to immutable object storage later.

### 3.11 Content registry (`content`)

- `content.content_versions(version text PK, content_hash text, manifest jsonb, status text, created_at, notes text)`: activated content manifests (quests, NPC cards, localizations, zone links), not the authored source.
- `content.content_activations(id uuid PK, content_version text FK, activated_by text, activated_at, deactivated_at NULL, reason text, metadata jsonb)`: append-only activation history; at most one active row (`partial unique` on `(deactivated_at IS NULL)` filtered to active). New quest instances and new room allocations resolve the active version; existing instances/rooms keep their pinned version.

### 3.12 Outbox, analytics, ops

#### `events.outbox_events`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; also `event_id` for consumers |
| `event_type` | `text` | `quest.progress`, `quest.completed`, `progression.level_up`, `sanction.applied`, etc. |
| `aggregate_type`, `aggregate_id` | `text` | For example `quest_instance`, `account` |
| `payload` | `jsonb` | Minimal; no transcripts/audio/secrets |
| `schema_version` | `text` | |
| `correlation_id`, `causation_id` | `text NULL` | |
| `occurred_at` | `timestamptz` | |
| `available_at` | `timestamptz` | Default `occurred_at`; backoff |
| `processed_at` | `timestamptz NULL` | |
| `attempts` | `integer` | Default 0 |
| `last_error` | `text NULL` | Redacted |
| `idempotency_key` | `text NULL` | |

Written in the same transaction as the state change. Partial index `IDX (available_at) WHERE processed_at IS NULL`; `IDX (aggregate_type, aggregate_id)`; retention/archival job after processed. Consumers are idempotent by event ID.

#### `analytics` rollups (derived, rebuildable)

- `analytics.daily_active_rollups(date, language_code, region, active_accounts, sessions, quest_started, quest_completed, spoken_turns, voice_minutes, updated_at)` with PK `(date, language_code, region)`.
- `analytics.quest_funnel_daily(date, quest_id, quest_version, language_code, band, started, first_objective_completed, completed, abandoned, retried, updated_at)` with PK `(date, quest_id, quest_version, language_code, band)`.
- `analytics.ai_cost_daily(date, feature, provider, model, language_code, units, estimated_cost_micros, updated_at)` with PK `(date, feature, provider, model, language_code)`.

All are built from ledger/events/usage by workers; never used as authoritative player state. No raw transcripts or PII in analytics.

#### `ops.job_runs`

`id uuid PK`, `job_name text`, `run_key text` (e.g. date/hour), `status` (`running`, `succeeded`, `failed`), `started_at`, `finished_at NULL`, `processed_rows integer`, `error text NULL`, `metadata jsonb`. `UQ (job_name, run_key)` for idempotent scheduled jobs. `UQ (job_name, run_key)` also acts as a coarse job lock; finer locking uses Redis `SET NX` tokens.

## 4. Browser-Specific Data Matters

### 4.1 Short-lived room tickets

- Enter/travel/reconnect responses return `connection.ticket` (signed JWT/JWS) with claims: `iss`, `aud` = `zone-instance:{zone_instance_id}`, `sub` = account ID, `sid` = player session ID, `jti`, `rid` (room ID), `zone`, `shard`, `seat_id`, `purpose`, `build`, `iat`, `exp`. TTL 60–120 s proposed.
- PostgreSQL stores only `jti_hash` and metadata in `sessions.zone_tickets`. Redis stores `ticket:nonce:{jti}` consumed with `SET NX EX` at admission. If Redis is unavailable, new admissions fail closed; the room does not accept a ticket it cannot deduplicate.
- Colyseus `onAuth` validates signature/key ID, audience, room binding, expiry with skew allowance, protocol/build compatibility, sanction cache, capacity, and nonce. Admission is reported to the platform, which updates ticket/zone-session status.
- Tickets are single-use, single-room, single-purpose. A reconnect issues a new ticket bound to the same player session. Travel issues a destination ticket only after destination reservation succeeds.

### 4.2 Guest accounts and upgrades

- A browser guest is a full `accounts` row (`is_guest = true`) linked to a `guest_device` identity and refresh-token family. Guest progress is real progress in quests/progression; it is not a separate shadow schema.
- Upgrading (email OTP/OIDC) inserts a new `identities` row referencing the same `account_id`, updates `status`/`is_guest`, revokes/rotates guest refresh tokens as needed, and keeps all sessions, quests, evidence, ledger, blocks, and moderation history. No data copy is required.
- Guest creation is rate-limited by IP/device signals; abandoned guests are cleaned by a retention job (proposed 90–180 days inactive with no purchases/entitlements; policy TBD). Deletion of a guest follows the same anonymization workflow.

### 4.3 Sessions and reconnect

- `player_sessions.reconnect_token_hash` stores only a hash of the opaque reconnect token returned on enter. The room/server keeps the seat for a grace window (60–120 s proposed). Reconnect requests rotate the token and issue a new room ticket; the old token hash is replaced atomically.
- If the room/seat is gone, reconnect returns an option to enter a replacement shard/zone while retaining all quest/progression state. Session state is not required for quest truth; quest rows reference `account_id` and optionally session/zone context.

### 4.4 Provider secrets and scoped tokens

- The DB stores no Sarvam, LiveKit, or signing secrets. Provider credentials live in the deployment secret manager and are injected into FastAPI/realtime processes.
- Conversation WebSocket tokens are short-lived, scoped to `(conversation_id, account_id, zone_instance_id, npc_actor_id)` and recorded by hash/`jti` in conversation metadata or audit; the gateway validates against its issued record. Voice tokens are LiveKit JWTs scoped to room/identity/grants; `voice_participations.token_jti_hash` records the `jti` for revocation/traceability.
- API access tokens are never logged or persisted. Refresh tokens are HttpOnly Secure cookies in the browser and hashed in `identity.refresh_tokens`.

### 4.5 LiveKit identity linking

- LiveKit `participant_identity` is deterministic and pseudonymous: `acct:{account_id}` for player voice. It carries no display name/email; nameplates and badges come from room/game state or LiveKit metadata set server-side at token issuance.
- `voice.voice_participations` maps account, player session, zone instance/party/private room, LiveKit room name, participant identity and SID. Blocking and moderation resolve target accounts server-side before calling LiveKit admin APIs; client never supplies a raw LiveKit identity for moderation.
- Voice room names are deterministic per channel: `zi:{zone_instance_id}:proximity`, `party:{party_id}`, `private:{conversation_request_id}`, `room:{private_room_id}`. Private 1:1 rooms require an accepted request record before token issue.

### 4.6 Consent records

Required active rows in `identity.consents` gate AI voice (`ai_voice_processing`), human voice (`human_voice`), optional recording/evidence (`recording_evidence`), and optional analytics (`analytics_optional`). Consent revocation takes effect on the next token issuance and cancels future audio processing; an in-flight conversation is closed. Voice/transcript retention jobs honor revocations and deletion state.

### 4.7 Storage and directory namespaces

| Namespace | Location | Contents | Access |
|---|---|---|---|
| `s3://bv-media-public/` | CDN origin, public | App bundles (hashed), GLB/KTX2/audio chunks, fonts, localization JSON | Public read via CDN; immutable hashed paths |
| `s3://bv-user-exports/{account_id}/{export_id}` | Private object storage | Data export archives | Short-lived signed URLs; expires ≤ 7 days |
| `s3://bv-moderation-evidence/{report_id}/{evidence_id}` | Private object storage | Optional short-retained audio clips or transcript snapshots for reports | Signed URLs for moderators; access audited; retention tags |
| `s3://bv-content-manifests/{version}` | CDN origin | Zone/content manifests referenced by clients | Public read |
| `livekit` room namespace | LiveKit | Voice channels only | Ephemeral; no recording by default |

Never place user exports, moderation evidence, or raw audio in the public/CDN bucket. Object keys use opaque IDs, not emails or display names.

## 5. Redis Key Model

Redis is partitioned logically by key prefix. Use separate logical databases/clusters where eviction policy matters: ticket nonce and idempotency keys must not be evicted unpredictably; use `noeviction`/dedicated instance or a managed tier sized for them, and alert on evictions.

| Key | Type | TTL | Owner | Purpose / pattern |
|---|---|---|---|---|
| `ticket:nonce:{jti}` | string `"1"` | ticket TTL + skew (e.g. 180 s) | realtime room / sessions | Single-use admission. `SET key 1 NX EX ttl`. Missing/failed set means already consumed or store unavailable → reject admission (fail closed). |
| `zi:{zi}:reserved` | ZSET `account_id` → `expires_at_ms` | key TTL refreshed ≥ max reservation | sessions/worlds | Seat reservations. Lua: `ZREMRANGEBYSCORE key -inf now`, check `ZCARD + HLEN(presence) < capacity_hard`, then `ZADD`. |
| `presence:{zi}` | hash `account_id` → JSON `{sessionId, connId, status, joinedAt}` | refreshed by room heartbeat/lease (e.g. 60–120 s) | realtime room | Admitted players and speaking/muted flags. Room refreshes; platform heartbeat checks. |
| `presence:session:{session_id}` | string `zi` | session TTL | realtime/sessions | Fast mapping session → live instance. |
| `presence:account:{account_id}` | string `{zi}:{session_id}` | short TTL | sessions | Active session lookup for reconnect/anti-duplicate. |
| `room:registry:{room_id}` | hash `{zone_instance_id, shard_id, zone_key, endpoint, node_id, status, capacity_soft, capacity_hard, protocol_version, content_version, heartbeat_at}` | heartbeat TTL (e.g. 30–60 s) | realtime service | Live room directory for admission and `GET /worlds/{id}/shards` population. |
| `room:active:{zone_instance_id}:{shard_id}` | string `room_id` | TTL refreshed | realtime/orchestrator | Maps a zone in a shard to its active room; absence triggers ensure/allocate. |
| `idem:{scope}:{subject}:{key}` | string JSON result or `"in_progress"` | 24 h (route-configurable) | platform API | Stored response replay for `Idempotency-Key`, e.g. `idem:enter:acc_123:<key>`. `SET NX` reserves; on conflict wait/return in-flight 409 or result. |
| `rl:{route}:{subject}` | string counter or ZSET sliding window | route window | gateway/API | Rate limits by account, IP hash, or route. `INCR` + `EXPIRE` or Lua sliding window. |
| `rl:ai:{account_id}:{window}` | string counter | 1 min / day | AI gateway | AI turns/minutes quotas; soft budget state. |
| `auth:refresh:reuse:{family_id}` | string | family TTL | identity | Optional fast reuse detection; DB remains authoritative. |
| `sanction:{account_id}` | string JSON active scopes/expiry | 60–300 s | moderation/sessions/voice | Cache of active sanctions from `moderation_actions`; DB authoritative on miss/expiry. |
| `lb:{language}:{period}:{board_version}` | ZSET `account_id` → score | period + grace | progression worker | Opt-in leaderboards rebuilt from ledger/aggregates. Loss is safe. |
| `daily:{account_id}:{language}:{date}:xp` | string counter | 24–48 h | progression | Fast daily-cap guard; ledger recomputes authoritative cap if key lost. |
| `conv:state:{conversation_id}` | hash | conversation idle TTL + grace | AI gateway | Ephemeral turn state/connection ownership; not quest truth. |
| `circuit:{provider}:{feature}` | string/hash | short rolling window | AI gateway | Circuit breaker state; loss only resets breaker. |
| `content:active` | string version | long TTL with invalidation | content | Active content manifest pointer cache; DB authoritative. |
| `queue:zone:{zone_key}` | list/stream | bounded | orchestrator | Optional admission/queue for events; not needed at alpha if busy responses are used. |

**Atomic patterns**

- **Reserve a seat (Lua):** prune expired reservations; read admitted count from `HLEN presence:{zi}`; compare `reserved + admitted` against hard capacity; verify the player has no existing reservation; `ZADD reserved now+ttl account_id`; return `{ok, seat_id/reservation}`. Also enforce party reservations as a single script/tx so a party is never partially placed.
- **Admit (Lua):** consume `ticket:nonce:{jti}` with `SET NX`; ensure `presence:account:{account_id}` absent or matches; move reservation to `presence:{zi}` hash and set session/account presence keys; return admitted. Any failure leaves reservation intact until TTL for retry or explicit release.
- **Release seat:** remove from `reserved`/`presence` and presence indexes only if the caller matches the current `session_id`/`conn_id`, preventing a stale disconnect from evicting a reconnected player.
- **WATCH fallback:** multi-key invariants that span more than one hash use `WATCH`/`MULTI`/`EXEC` with bounded retries (for example, updating both `presence:{zi}` and `presence:account:{account_id}`), or a single Lua script to keep atomicity.
- **Time source:** scripts use Redis server time (`TIME`) for expiry comparisons to avoid client clock skew. Grace windows and expiries are stored in milliseconds.
- **Loss behavior:** on Redis loss, sessions/admission fail closed for new seats/tickets until reconciled from active sessions + room heartbeats (`presence` rebuilt from room membership reports). Existing quest evidence and progression continue in Postgres. Daily caps and leaderboards rebuild from ledger.

## 6. Consistency and Transaction Boundaries

### 6.1 Quest completion + XP + outbox

Single PostgreSQL transaction when an evidence batch or world event arrives:

1. `SELECT ... FOR UPDATE` the `quest_instances` row (or optimistic `version_lock` check) and lock affected `objective_instances`.
2. Re-validate instance status, binding, allow-lists, thresholds, parameters, idempotency (`UQ (idempotency_key, fact_id)`), and duplicate handling.
3. Insert evidence rows (accepted and rejected).
4. Update objective progress, derived facts, and hint/activation timestamps.
5. If completion rule is satisfied, set `quest_instances.status = 'completed'`, `completed_at`, increment `state_version`.
6. Insert `quests.reward_events`, apply progression: insert `progression.progression_ledger` rows (unique keys), upsert `player_progress` (row lock), insert `badge_awards`/`streak_days`/`daily_challenges` updates.
7. Insert `events.outbox_events` (`quest.progress`, `quest.completed`, progression events) in the same transaction.
8. Commit. Only after commit does the dispatcher push `quest.progress` to the room/conversation WS.

A duplicate evidence submission returns the stored prior outcome. A reward insert conflict is treated as already applied and the transaction returns the existing result. If any step fails, nothing is visible; no partial XP/completion.

### 6.2 Ticket issuance and admission

- **Reserve + issue:** Redis reserve seat (Lua) → inside a Postgres transaction insert/update `zone_sessions` reserved, insert `zone_tickets` issued, insert audit/outbox if needed → sign ticket. If the DB transaction fails, release the Redis reservation best-effort (TTL bounds leakage). The response and ticket are returned only after both succeed.
- **Idempotent retry:** `Idempotency-Key` maps to the same Redis/DB reservation. A retry before ticket expiry re-signs the same ticket `jti`/claims; after consumption/expiry, the request returns the current session state or a retryable error rather than issuing a second admission.
- **Admission:** Colyseus `onAuth` consumes `ticket:nonce:{jti}` with `SET NX` before admitting; the room reports `player.joined` with ticket reference. Platform then marks ticket `consumed`, zone session `admitted`, player session `active`/current room. The platform's DB update is asynchronous relative to the WebSocket join; reconcile gaps from `zone-events`. If a room accepts a connection but crashes before reporting, the ticket is already consumed (no replay) and reconnect issues a new ticket.
- **Revocation:** leave/travel/moderation revokes issued-unconsumed tickets in DB and increments/records a revocation marker; the room checks the DB/Redis nonce only at admission, so revocation of already-consumed tickets is handled by room kick/disconnect commands.

### 6.3 Travel and reconnect

- Travel request with `Idempotency-Key`: check source session/portal → reserve destination seat (Redis) → create `travel_requests` row (`reserved`) + destination `zone_sessions` (`reserved`) + ticket row in one Postgres transaction. On destination unavailable, no source state changes.
- Client leaves source room (`session.leave` with travel reason / WS close); source room releases source membership and emits event; player session status `traveling`; destination ticket admits; destination emits `player.joined`; travel becomes `joined`, player session back to `active`.
- If the client crashes during loading, the last confirmed transition decides: admitted in destination → complete travel; not admitted before ticket expiry → release destination reservation and return player to source if its hold still valid, otherwise offer reconnect/enter. A reconciliation worker expires stale `client_loading` travel rows.
- Reconnect: verify account ownership + reconnect token hash + grace window → reserve/verify same room seat if available, issue new ticket, rotate token. If unavailable, cancel the reconnect ticket and return an option to enter another shard while preserving progress.

### 6.4 Other transactional invariants

- **Guest upgrade:** one transaction links identity, flips account state, and invalidates guest-only credentials; progress tables are untouched.
- **Consent change:** insert consent row and audit event in one transaction; token issuance checks the latest committed row.
- **Moderation action:** insert `moderation_actions` + audit + outbox in one transaction; cache invalidation/room kick occurs after commit and retries idempotently.
- **Content activation:** update `content_activations` and cache pointer in one transaction; zones rooms pick up new version on next allocation.

### 6.5 Locking and race conditions

| Race | Mitigation |
|---|---|
| Two concurrent evidence batches for the same quest instance | Row lock on quest instance; second waits, sees updated progress; unique evidence keys make repeats safe. |
| Parallel accept for the same quest template | Partial unique `(account_id, quest_definition_id)` for live statuses; second gets `409 QUEST_ALREADY_ACTIVE`. |
| Two players reserve the last seat | Single Lua script over capacity + reservations/presence; room also enforces in-memory capacity; overbooking fails closed. |
| Travel retry double-reserves destination | Travel `Idempotency-Key` unique per account/request; reservation tied to travel row; re-sign reuses reservation. |
| Reconnect and stale disconnect overlap | Presence updates check `session_id`/`conn_id`; stale release is ignored. Reconnect rotates token and uses new ticket. |
| Reward double-apply | Unique reward/ledger idempotency keys; duplicate insert returns existing row. |
| Leaderboard/rollup race | Derived; rebuildable; workers use job locks and upserts by natural key. |
| Quest expires while evidence arrives | Both lock instance row; status check in transaction decides; if expiry wins, evidence stored rejected `not_active` per policy. |

## 7. Retention, Deletion, and Export

### 7.1 Account deletion workflow

1. `POST /v1/account/delete` creates `account_deletions` (`requested`/`grace`), sets account `deletion_pending`, revokes refresh tokens and active sessions/tickets/voice tokens after the grace policy takes effect, and cancels active conversations. A short grace window (for example 7–14 days, policy TBD) allows cancellation.
2. After grace, a worker anonymizes/deletes PII: `identities` identifiers/hashes, profile display name (replace with a non-identifying tombstone if referential integrity requires it), player settings, social graph, transcripts, conversation summaries, voice participation metadata not required for safety/accounting. Object storage exports/evidence are deleted or scheduled by lifecycle rules.
3. Progression ledger, quest completion history, and moderation actions may be retained in pseudonymized form tied to an internal tombstone ID where needed for audit, anti-abuse, or legal/accounting reasons; the account row becomes `deleted` with PII removed. No public profile remains.
4. Legal holds (`account_deletions.legal_hold = true`) pause deletion of specific records for active moderation/fraud investigations; holds and evidence access are audited. Holds expire with case closure.
5. Backups age out on backup retention; deletion propagation to backups is bounded by the backup lifecycle and documented in the privacy notice. Purges of derived analytics happen on their normal rollup schedule, not per-user immediate.

### 7.2 Export

`POST /v1/account/export` creates `export_requests`; a worker builds a private archive containing account/profile, selected settings, language tracks/band, progression summary and ledger, quest history, accepted evidence metadata, and conversation/transcript content within policy. It excludes other players' data, moderation notes, hidden evaluator prompts/rubrics, and internal safety records. A signed short-lived download URL is returned when ready; archive deleted at `expires_at`.

### 7.3 Retention jobs

Scheduled workers (tracked in `ops.job_runs`) delete: expired tickets/idempotency metadata, expired account exports, ended guest accounts per policy, transcripts past configured retention (unless under moderation hold), rejected evidence past its shorter retention (proposed 30–90 days), unconsumed/expired tickets, idle abandoned `accepted` instances, and processed outbox rows after archival. Accepted evidence needed for quest history is retained while the account exists; account deletion removes/anonymizes it per §7.1.

### 7.4 Backup retention

Managed PostgreSQL with point-in-time recovery; proposed PITR window 7–14 days and daily snapshots 30 days (confirm with provider/cost). Object storage uses versioning/lifecycle for evidence and exports; public CDN assets are immutable and versioned. Restore drills are performed quarterly or before major releases.

## 8. Migrations, Versioning, Indexing, and Scale

### 8.1 Migrations and versioning

- Alembic migrations in `services/platform/alembic`; every migration reviewed, tested forward on a production-like snapshot, and paired with a rollback/forward-fix plan.
- Destructive changes follow expand → migrate → contract with at least one release gap: add nullable/new columns, dual-write/backfill in batched jobs, switch reads, then drop/rename.
- Schema/table ownership is documented in code-owners/module README; cross-module reads go through service interfaces. Database views for reporting may exist in `analytics` and are read-only.
- Content versioning: quest instances pin `(quest_definition_id, quest_version)`; content versions are recorded in `content_activations`; client builds pin manifest versions. Schema and event `schema_version` fields allow additive evolution of JSON payloads.
- Seed scripts for local development create a test world/zone, sample quest/NPC definitions, and test accounts; no production copies in development.

### 8.2 Indexing and partitioning

- Start with the B-tree indexes listed per table. Use `EXPLAIN (ANALYZE, BUFFERS)` on real query shapes (quest view, support lookup, leaderboard rebuild, usage aggregation, moderation queue) before adding speculative indexes.
- Use GIN indexes only for JSONB access patterns actually queried (for example support/admin filters), never on every JSONB column.
- High-volume append tables: `conversation_turns`, `provider_usage`, `quest_evidence`, `moderation.audit_log`, `events.outbox_events`, `worlds.instance_events`. Partition by month (declarative range partitioning) when any exceeds a few million rows or retention deletes become expensive. Partition key is the timestamp; unique constraints include the partition key where required (for example `UQ (idempotency_key, fact_id, recorded_at)` if `quest_evidence` is partitioned, with a companion dedupe check in Redis or a small unpartitioned dedupe table if exact global uniqueness is needed).
- Outbox: partial index on unprocessed rows; archive/delete processed rows after a retention window.

### 8.3 Read replicas, caching, and analytics

- At pilot, a single HA primary is sufficient; use read replicas for analytics/rollup queries and support read-only dashboards once lag-tolerant reads are available. Do not send auth/quest writes to replicas.
- Cache active content manifests (`content:active`) and sanction lookups (`sanction:{account_id}`) in Redis; never cache durable quest progress as the only copy. Profile/world catalogs may be cached with ETags at the API layer.
- Analytics pipeline: change-data/outbox or periodic workers produce `analytics.*` rollups; raw events to a warehouse later if needed. PII separation: analytics rows use account IDs only where necessary for distinct counts; rollups store aggregates; transcripts/audio never enter analytics. Support/BI access to pseudonymized data is role-gated and audited.
- Money, if added: store integers in minor units with currency; never floats. AI estimated cost uses integer micros and `rate_card_version`, labeled estimated.

## 9. Capacity, Operations, and Open Questions

### 9.1 Capacity hypotheses (to validate)

- One zone room: 24–40 concurrent players with NPCs and opted-in voice (hypothesis). One active room per enabled zone per shard at pilot.
- Closed alpha: 100–300 registered users, 20–50 peak concurrent players, single region (India), 1–2 zones. Public v1: low thousands concurrent, scaled by shards and room processes.
- Table growth at alpha is small for quests/sessions/voice; `conversation_turns`, `provider_usage`, `audit_log`, and OTel telemetry dominate. Estimate turns per active user per day after playtests to size partition start.
- Redis holds roughly `reservations + presence + rate-limit + idempotency` keys for active players plus short TTLs; size with 3–5× headroom. Room registry keys are tiny.

### 9.2 Operational requirements

- PostgreSQL managed HA with automated backups and PITR; test restore before alpha and quarterly thereafter; monitor connections, locks/deadlocks, slow queries, replication lag, disk, backup success, migration status, outbox lag, retention job failures.
- Redis managed HA with persistence as supported; monitor memory, evictions, latency, failed Lua calls. Critical nonce/idempotency keys should not share an evicting instance with cache-like keys.
- Least-privilege DB roles per module/service where practical; no direct human writes to production except audited break-glass. Application metrics emit DB pool saturation and transaction retry rates.
- Reconcile jobs: expire stale reservations/tickets/travel rows; verify `zone_instances` heartbeats against Redis registry; rebuild `player_progress` from ledger periodically and alert on mismatch; rebuild leaderboards.

### 9.3 Open questions

1. **Identity providers:** guest-first + email OTP vs OIDC; affects `identities` details and token/cookie flow. Decide in Phase 1.
2. **Transcript retention window** and player-visible history/delete controls: privacy/legal review before alpha.
3. **Whether `conversation_turns` stores full final transcripts for all conversations** or only sampled/short-retained turns; balance support/quality versus privacy/cost.
4. **Rejected evidence retention** duration (likely shorter than accepted) and whether audit needs raw evaluator rationale beyond bounded metadata.
5. **Exact Redis topology** (single managed HA vs separate logical DBs/clusters for nonce/idempotency vs cache) and fail-closed behavior during failover.
6. **One schema per module vs prefixed tables** in the managed Postgres; logical ownership is required either way.
7. **Partition thresholds and warehouse timing** for `provider_usage`, `conversation_turns`, and analytics; depends on alpha volume measurements.
8. **Private room persistence:** whether private rooms are ephemeral session constructs (only metadata in `social.private_rooms`) or warrant reserved shards; pilot assumes host-owned ephemeral room with metadata rows only.
9. **Legal review** of DPDP Act and child-safety obligations: retention values, guest cleanup window, deletion grace, export contents, and moderation evidence rules are proposals until reviewed.
10. **Backup retention and PITR window** per managed provider cost/risk tolerance.

## 10. Sources

- PostgreSQL documentation (constraints, JSONB, partitioning, indexes): https://www.postgresql.org/docs/
- Alembic documentation: https://alembic.sqlalchemy.org/
- LiveKit documentation (rooms, tokens, participants): https://docs.livekit.io/
- Internal architecture references: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md), [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md), [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md), [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)
- Full source register: [SOURCES.md](SOURCES.md)
