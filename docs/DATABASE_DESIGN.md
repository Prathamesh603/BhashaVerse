# Database Design

> Status: Data architecture baseline · Research snapshot: 2026-12-25
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [QUEST_ENGINE.md](QUEST_ENGINE.md) · [API_DESIGN.md](API_DESIGN.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)

## 1. Data Principles

- **PostgreSQL is the system of record** for identity, profiles, consents, entitlements, quests, progression, conversation metadata, moderation, and audit records. **Redis is never the sole durable record** for anything a player has earned or purchased.
- **Zone servers hold no durable player state.** Positions, sessions, and in-flight conversations are ephemeral and reconstructible. Completed quests, XP, badges, inventory, and purchases are committed in Postgres before the player is told they succeeded.
- **Transcripts and raw audio are minimized and retention-limited.** Only metadata is required for gameplay; raw voice is not stored by default.
- **JSONB for flexible payloads, relational columns for invariant fields.** Do not put query-critical identifiers, statuses, timestamps, or foreign keys only inside JSONB.
- **Every module owns its schemas/tables.** Other modules use service interfaces, not cross-module ORM joins. Foreign keys across modules may be retained for integrity where both tables ship in the monolith; keep boundaries explicit for later extraction.
- **Migrations are forward-only and tested** against a production-like snapshot; destructive changes use expand/migrate/contract.
- **PII is minimal and tagged.** Do not store payment card data; use a payment provider token if payments are added. Do not store real names/emails in places that don't need them.

## 2. Entity Overview

```mermaid
erDiagram
    ACCOUNTS ||--|| PLAYER_PROFILES : has
    ACCOUNTS ||--o{ IDENTITIES : links
    ACCOUNTS ||--o{ CONSENTS : records
    ACCOUNTS ||--o{ USER_SANCTIONS : receives
    PLAYER_PROFILES ||--o{ PLAYER_LANGUAGES : selects
    PLAYER_LANGUAGES ||--o{ QUEST_INSTANCES : starts
    QUEST_INSTANCES ||--o{ OBJECTIVE_INSTANCES : contains
    QUEST_INSTANCES ||--o{ QUEST_EVIDENCE : receives
    OBJECTIVE_INSTANCES ||--o{ QUEST_EVIDENCE : evidenced_by
    QUEST_INSTANCES ||--o{ REWARD_EVENTS : emits
    ACCOUNTS ||--o{ PROGRESSION_LEDGER : earns
    ACCOUNTS ||--o{ CONVERSATIONS : participates
    CONVERSATIONS ||--o{ CONVERSATION_TURNS : contains
    ACCOUNTS ||--o{ SESSIONS_LOG : has
    ACCOUNTS ||--o{ MODERATION_REPORTS : files
    ACCOUNTS ||--o{ MODERATION_ACTIONS : subject_of
    ACCOUNTS ||--o{ VOICE_PARTICIPATIONS : joins
    ZONE_INSTANCES ||--o{ ZONE_SESSIONS : hosts
    ACCOUNTS ||--o{ ZONE_SESSIONS : has
    ZONE_SESSIONS ||--o{ CONVERSATIONS : opens
    ACCOUNTS ||--o{ PLAYER_BLOCKS : blocks
    ACCOUNTS ||--o{ FRIENDSHIPS : friends
```

## 3. Module and Schema Layout

At pilot, use one Postgres database with schemas per module (or consistent table prefixes if the deployment's role/permission model makes schemas awkward). Recommended schemas:

| Schema | Module | Tables |
|---|---|---|
| `identity` | Accounts, identities, sessions, tokens, consents | `accounts`, `identities`, `refresh_tokens`, `consents`, `account_deletions` |
| `players` | Profiles, languages, preferences, social graph | `player_profiles`, `player_languages`, `player_blocks`, `friendships` |
| `worlds` | Zone definitions metadata, instance registry, shard directory | `worlds`, `zones`, `shards`, `zone_instances`, `instance_events` |
| `sessions` | Session and travel audit, tickets issued (metadata only) | `player_sessions`, `zone_sessions`, `travel_requests` |
| `quests` | Definition registry mirrored metadata, instances, objectives, evidence, rewards | `quest_definitions`, `quest_instances`, `objective_instances`, `quest_evidence`, `reward_events` |
| `progression` | Ledger, levels, badges, streaks | `progression_ledger`, `player_progress`, `badge_awards`, `streak_days` |
| `conversations` | Conversations, turns, summaries, provider usage | `conversations`, `conversation_turns`, `conversation_summaries`, `provider_usage` |
| `voice` | Voice participations, tokens metadata, voice moderation events | `voice_participations`, `voice_moderation_events` |
| `moderation` | Reports, evidence, actions, audit log | `moderation_reports`, `moderation_evidence`, `moderation_actions`, `audit_log` |
| `content` | Loaded content registry snapshots, changelog | `content_versions`, `content_activations` |
| `events` | Outbox for reliable domain events | `outbox_events` |
| `ops` | Background job locks, data retention runs (optional) | `job_runs` |

Content definitions (NPCs, quests, worlds, localizations) remain **files in Git** as source of truth. Postgres stores the activated version metadata and any runtime registry needed for fast lookup, not the only copy of authored content.

## 4. Identity, Profile, and Consent

### 4.1 `identity.accounts`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Internal account ID; not public-facing if avoidable |
| `status` | `text` | `guest`, `active`, `suspended`, `deletion_pending`, `deleted` |
| `role` | `text` | `player`, `support`, `moderator`, `admin`; role checks must also be enforced server-side |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |
| `deleted_at` | `timestamptz NULL` | Soft delete/anonymization marker |
| `age_gate_status` | `text` | `not_declared`, `adult`, `minor_allowed`, `minor_restricted` per policy; final values TBD |
| `country_region` | `text NULL` | Coarse (IN, etc.) for policy/latency; not continuous location |
| `flags` | `jsonb` | Feature/experiment flags; no secrets |

**Indexes:** unique index on nothing PII; index on `status` for cleanup jobs. Account IDs are UUIDv7/time-sortable or generated with a collision-safe method; do not expose sequential IDs that aid enumeration.

### 4.2 `identity.identities`

One row per login method linked to an account.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `account_id` | `uuid` FK → accounts | |
| `provider` | `text` | `guest_device`, `email_otp`, `oidc:google`, etc. Final providers TBD |
| `provider_subject` | `text` | Unique per provider; hash where possible for email |
| `email_hash` | `text NULL` | For matching/lookup if email used; do not store plaintext email unless necessary |
| `verified_at` | `timestamptz NULL` | |
| `created_at` | `timestamptz` | |
| `last_used_at` | `timestamptz` | |

Unique `(provider, provider_subject)`. Guest accounts start with a device-issued opaque account/refresh credential; upgrading links an identity to the same account rather than starting over. If email/phone is needed for login or receipts, store encrypted or hashed as appropriate and document retention.

### 4.3 `identity.refresh_tokens`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Token family/session ID |
| `account_id` | `uuid` FK | |
| `token_hash` | `bytea` | Never store plaintext refresh token |
| `family_id` | `uuid` | Rotation family for reuse detection |
| `issued_at`, `expires_at` | `timestamptz` | Short/rotating |
| `revoked_at` | `timestamptz NULL` | |
| `user_agent_hash`/`ip_hash` | `text NULL` | Optional risk signals, hashed, retention-limited |
| `replaced_by` | `uuid NULL` | Rotation chain |

Indexes on `account_id`, `family_id`, `expires_at` for cleanup. On refresh reuse, revoke the family and require login.

### 4.4 `identity.consents`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `account_id` | `uuid` FK | |
| `consent_type` | `text` | `ai_voice_processing`, `human_voice`, `recording_evidence`, `marketing`, `analytics_optional`, etc. |
| `policy_version` | `text` | Version of the consent text |
| `granted` | `boolean` | |
| `granted_at`, `revoked_at` | `timestamptz` | |
| `source` | `text` | `onboarding`, `settings`, `report_flow` |
| `metadata` | `jsonb` | Minimal context, locale, UI version; no sensitive free text |

Consent history is append-only (new row per change) or an audit table; current state can be queried by latest row per type. Do not rely on a single mutable boolean without history.

### 4.5 `players.player_profiles`

| Column | Type | Notes |
|---|---|---|
| `account_id` | `uuid` PK/FK | One profile per account |
| `display_name` | `text` | Validated, uniqueness policy TBD; reserved names prevented |
| `avatar_key` | `text` | Cosmetic avatar asset ID |
| `locale` | `text` | UI language, e.g. `en-IN` |
| `timezone` | `text` | IANA timezone for streaks/daily |
| `created_at`, `updated_at` | `timestamptz` | |
| `public_badges_opt_in` | `boolean` | Privacy control |
| `leaderboard_opt_in` | `boolean` | Default false |

### 4.6 `players.player_languages`

| Column | Type | Notes |
|---|---|---|
| `account_id` | `uuid` FK | |
| `language_code` | `text` | `en-IN`, `hi-IN`, `kn-IN`, `mr-IN`, etc. |
| `learning_band` | `text` | `L0`–`L4` |
| `is_active` | `boolean` | Current selection; history kept |
| `updated_at` | `timestamptz` | |
| `source` | `text` | `self_selected`, `suggested`, `placement_optional` |

PK `(account_id, language_code)`. Band changes are player-controlled; never silently lowered. Log changes for support, not public display.

### 4.7 `players.player_blocks` and `friendships`

- `player_blocks(blocker_id, blocked_id, created_at, reason_code NULL)`, PK `(blocker_id, blocked_id)`, index on `blocked_id`. Block is directional; moderation and matchmaking may treat it symmetrically where appropriate.
- `friendships(requester_id, addressee_id, status, created_at, accepted_at, updated_at)`, with a canonical pair/constraint to prevent duplicate opposite-direction requests. At pilot, a simple two-column request table works; the API decides friendship when accepted.

## 5. World, Zone, and Session Tables

### 5.1 `worlds.worlds`, `worlds.zones`

World/zone definitions are authored in Git (`content/worlds`) and loaded into the content registry. These tables store the active runtime registry (or can be views over content metadata) for joins/queries:

- `worlds(id, city, language_code, display_name_key, status, active_content_version, created_at)` — e.g., `bengaluru-kn`.
- `zones(id, world_id, zone_key, display_name_key, visual_map, server_map, capacity_hard, capacity_soft, status, updated_at)`.

The zone capacity used by allocation comes from server config/registry, not only the authored definition, so it can be tuned without a content release.

### 5.2 `worlds.shards`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | e.g., `bengaluru-kn-01` human label fields separate |
| `world_id` | `uuid` FK | |
| `label` | `text` | Human-readable shard label |
| `region` | `text` | e.g., `in-south-1` (provider mapping in config) |
| `status` | `text` | `provisioning`, `open`, `draining`, `closed`, `failed` |
| `created_at`, `opened_at`, `closed_at` | `timestamptz` | |
| `metadata` | `jsonb` | Experiment/flags, capacity overrides |

### 5.3 `worlds.zone_instances`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Instance ID used in tickets/audiences |
| `shard_id` | `uuid` FK | |
| `zone_id` | `uuid`/text FK | |
| `endpoint` | `text` | Host:port (not secret); region |
| `build_version` | `text` | Server image/build |
| `capacity_hard`, `capacity_soft` | `integer` | Snapshot at allocation |
| `status` | `text` | `allocating`, `starting`, `ready`, `in_service`, `draining`, `stopping`, `stopped`, `failed` |
| `allocated_at`, `ready_at`, `draining_at`, `stopped_at` | `timestamptz` | |
| `last_heartbeat_at` | `timestamptz` | From zone server; stale → unhealthy |
| `player_count` | `integer` | Last reported/observable; Redis is fresher for live count |
| `metadata` | `jsonb` | Tick metrics snapshot, host, version, drain reason |

Indexes on `(shard_id, zone_id, status)`, `(status, last_heartbeat_at)`.

**Redis is the source for live seat/capacity and presence** (short TTLs, refreshed by heartbeat/leases). Postgres stores the instance record for audit and orchestration. On Redis loss, capacity can be rebuilt from active sessions + conservative instance status; fail closed on new admissions until reconciled if counts are uncertain.

### 5.4 `sessions.player_sessions`

One row per player session (from entering a world to leaving/losing it). A player may have one active world session at a time.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Session ID; also used in tickets |
| `account_id` | `uuid` FK | |
| `world_id` | `text`/FK | |
| `language_code` | `text` | World language snapshot |
| `learning_band` | `text` | Current band at session start/updates |
| `region` | `text` | |
| `status` | `text` | `creating`, `active`, `traveling`, `reconnecting`, `ended`, `expired` |
| `current_zone_instance_id` | `uuid NULL` | |
| `current_zone_key` | `text NULL` | |
| `client_build` | `text` | |
| `reconnect_until` | `timestamptz NULL` | Grace deadline |
| `started_at`, `ended_at` | `timestamptz` | |
| `end_reason` | `text NULL` | `left`, `disconnected_timeout`, `kicked`, `drained`, `crash`, etc. |
| `metadata` | `jsonb` | Non-sensitive diagnostics/build/device class |

### 5.5 `sessions.zone_sessions`

Tracks a player's membership in a specific zone instance, including reconnect attempts and travel handoff.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `player_session_id` | `uuid` FK | |
| `account_id` | `uuid` FK | |
| `zone_instance_id` | `uuid` FK | |
| `seat_id` | `text` | Seat identifier/nonce reference; not a bearer token |
| `status` | `text` | `reserved`, `connecting`, `admitted`, `disconnected_grace`, `released`, `kicked`, `migrated` |
| `reserved_at`, `admitted_at`, `disconnected_at`, `released_at` | `timestamptz` | |
| `release_reason` | `text NULL` | |
| `ticket_jti_hash` | `text NULL` | Store hash of ticket ID, not the ticket |

Unique active/reserved membership constraint per `(player_session_id, status)` as appropriate; index `(zone_instance_id, status)`.

### 5.6 `sessions.travel_requests`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Idempotency/travel request ID |
| `player_session_id` | `uuid` FK | |
| `from_zone_instance_id`, `to_zone_instance_id` | `uuid`/NULL | Destination may be unresolved until reserved |
| `to_zone_key` | `text` | |
| `portal_id` | `text` | |
| `party_id` | `uuid NULL` | |
| `status` | `text` | `requested`, `reserved`, `client_loading`, `joined`, `failed`, `cancelled`, `returned` |
| `error_code` | `text NULL` | |
| `created_at`, `updated_at`, `completed_at` | `timestamptz` | |

Idempotency key unique per player/session/portal within a short window; a repeated request returns the same travel state.

## 6. Quest, Evidence, and Progression Tables

### 6.1 `quests.quest_definitions`

Authored definitions live in Git. This table (or registry snapshot) stores activated versions for query/audit:

| Column | Type | Notes |
|---|---|---|
| `id` | `text` | Quest template ID |
| `version` | `text` | Definition version |
| `status` | `text` | `draft`, `review`, `live`, `retired` |
| `city`, `zone` | `text` | |
| `definition` | `jsonb` | Validated definition snapshot for this version |
| `content_hash` | `text` | Hash of canonical definition + localizations for reproducibility |
| `activated_at`, `retired_at` | `timestamptz` | |
| `created_at`, `updated_at` | `timestamptz` | |

PK `(id, version)`. Live versions are immutable in normal operation; changes create a new row.

### 6.2 `quests.quest_instances`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Instance ID |
| `account_id` | `uuid` FK | |
| `world_id` | `text` | World/language at start |
| `language_code` | `text` | Target language |
| `zone_key` | `text` | |
| `quest_definition_id` | `text` | |
| `quest_version` | `text` | Version the instance started with |
| `learning_band` | `text` | Band at start (NPC/hint behavior can use current profile too) |
| `seed` | `bigint`/`text` | Deterministic seed for parameter selection |
| `parameters` | `jsonb` | Chosen safe parameters (e.g., destination, platform) |
| `status` | `text` | `active`, `completed`, `abandoned`, `failed`, `expired` |
| `current_objective_id` | `text NULL` | Optional ordering/UI hint; not the only source of progress |
| `started_at`, `completed_at`, `abandoned_at`, `updated_at` | `timestamptz` | |
| `completion_reason` | `text NULL` | Rule/evaluator summary |
| `version_lock` | `integer` | Optimistic concurrency version incremented each transition |

Indexes: partial unique `(account_id, quest_definition_id)` where `status = 'active'` if only one active run per template; `(account_id, status, updated_at)`; `(language_code, zone_key, status)` for analytics.

### 6.3 `quests.objective_instances`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `quest_instance_id` | `uuid` FK | |
| `objective_key` | `text` | ID from definition |
| `status` | `text` | `locked`, `active`, `completed`, `skipped`, `abandoned` |
| `required` | `boolean` | Copy from definition version |
| `type` | `text` | Copy from definition version |
| `progress` | `jsonb` | Counters, satisfied fact IDs, etc. |
| `hint_level` | `integer` | Current hint level (can also be derived) |
| `started_at`, `completed_at`, `updated_at` | `timestamptz` | |
| `version` | `integer` | Optimistic lock |

Unique `(quest_instance_id, objective_key)`.

### 6.4 `quests.quest_evidence`

Append-only evidence records. Both accepted and rejected submissions are kept for audit/support, with reasons.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `quest_instance_id` | `uuid` FK | |
| `objective_instance_id` | `uuid NULL` FK | Null for quest-level/system evidence |
| `fact_id` | `text` | |
| `submitted_value` | `jsonb` | typed value or candidate payload |
| `normalized_value` | `jsonb NULL` | accepted value after matching parameters/domain |
| `accepted` | `boolean` | |
| `rejection_reason` | `text NULL` | e.g., `unknown_fact`, `wrong_role`, `below_threshold`, `source_not_allowed`, `parameter_mismatch`, `duplicate` |
| `confidence` | `numeric(4,3) NULL` | For speech facts |
| `source` | `text` | `asr_turn`, `zone_event`, `dialogue_action`, `platform_event` |
| `source_ref` | `text` | `turn_id`, `event_id`, etc. |
| `conversation_id`, `turn_id` | `uuid NULL` | For speech evidence |
| `zone_instance_id`, `npc_definition_id` | `text NULL` | Context |
| `prompt_version`, `evaluator_model` | `text NULL` | For speech evidence reproduction |
| `idempotency_key` | `text` | Unique per submitted fact/event |
| `occurred_at` | `timestamptz` | Source event time |
| `recorded_at` | `timestamptz` | Server receipt time |
| `metadata` | `jsonb` | Optional rationale/debug, size-limited, no full transcript duplication by default |

Unique `(idempotency_key, fact_id)` (or equivalent) to make retries safe. Indexes: `(quest_instance_id, objective_instance_id)`, `(turn_id)`, `(source, source_ref)`, `(recorded_at)` for retention. Partition by month only if volume warrants it (see §10).

### 6.5 `quests.reward_events`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `quest_instance_id` | `uuid` FK | |
| `account_id` | `uuid` FK | |
| `reward_type` | `text` | `xp`, `badge`, `unlock`, `streak_credit` |
| `reward_key` | `text` | e.g., badge ID/unlock ID |
| `amount` | `numeric`/`integer NULL` | For XP |
| `rule_version` | `text` | |
| `idempotency_key` | `text` | Unique; e.g., `quest_instance_id:xp:rule_version` |
| `status` | `text` | `pending`, `applied`, `rejected` |
| `created_at`, `applied_at` | `timestamptz` | |
| `metadata` | `jsonb` | Breakdown/caps info |

Unique `(idempotency_key)`. Progression ledger consumes applied events idempotently.

### 6.6 `progression.progression_ledger`

Append-only XP ledger; source of truth for balances.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `account_id` | `uuid` FK | |
| `language_code` | `text` | XP is per language track (plus optional global aggregates) |
| `entry_type` | `text` | `award`, `adjustment`, `expiry`, `reversal` |
| `amount` | `integer` | Signed for adjustments; awards positive |
| `source_type` | `text` | `quest`, `badge`, `streak`, `community`, `admin` |
| `source_id` | `text` | e.g., quest_instance_id/reward_event_id |
| `rule_version` | `text` | |
| `idempotency_key` | `text` | Unique; prevents double awards |
| `reason` | `text NULL` | For adjustments |
| `created_at` | `timestamptz` | |

Indexes: `(account_id, language_code, created_at)`, unique `(idempotency_key)`. `player_progress` is a cached/materialized summary `(account_id, language_code, total_xp, level, updated_at)`, rebuildable from ledger. Do not manually edit totals without a ledger adjustment.

### 6.7 Badges, streaks, and leaderboards

- `progression.badge_awards(account_id, badge_id, source_id, awarded_at, metadata)`, unique `(account_id, badge_id, source_id)` as rule requires; badges can be permanent once earned.
- `progression.streak_days(account_id, language_code, local_date, credited_at, source_type, source_id, freeze_used, metadata)`, unique `(account_id, language_code, local_date)`. Timezone comes from profile; server computes local date.
- Leaderboards are Redis sorted sets derived from Postgres/ledger. A daily/weekly job rebuilds them; Redis loss is not data loss. Only opted-in players are included. Cache keys include language/period/leaderboard version.

## 7. Conversation and Voice Tables

### 7.1 `conversations.conversations`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Conversation ID |
| `account_id` | `uuid` FK | Owner/player |
| `player_session_id` | `uuid NULL` FK | |
| `zone_instance_id` | `uuid NULL` | |
| `npc_definition_id` | `text` | Stable content ID |
| `npc_actor_id` | `text` | Runtime actor identifier in zone instance |
| `language_code` | `text` | |
| `learning_band` | `text` | Snapshot; adapts per turn to current profile if changed |
| `status` | `text` | `open`, `closed`, `failed`, `moderated` |
| `started_at`, `ended_at` | `timestamptz` | |
| `close_reason` | `text NULL` | `player_left`, `idle_timeout`, `max_turns`, `zone_ended`, `disconnect`, `moderation`, `error` |
| `provider_route` | `jsonb` | Providers/models used, prompt/content versions |
| `usage_summary` | `jsonb` | Aggregated tokens/audio seconds/cost estimate for the conversation |
| `metadata` | `jsonb` | Optional diagnostic IDs, client version; no raw audio |

Indexes: `(account_id, started_at)`, `(zone_instance_id, started_at)`, `(npc_definition_id, started_at)` for analytics; `(status)` partial for cleanup.

### 7.2 `conversations.conversation_turns`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | Turn ID used in protocol/evidence |
| `conversation_id` | `uuid` FK | |
| `turn_index` | `integer` | Monotonic within conversation |
| `status` | `text` | `listening`, `finalized`, `thinking`, `speaking`, `completed`, `cancelled`, `error`, `interrupted` |
| `player_transcript` | `text NULL` | Final STT text; retained per policy |
| `npc_reply_text` | `text NULL` | Sanitized spoken reply; retained per policy |
| `transcript_language` | `text NULL` | Detected/declared language metadata if returned by provider |
| `stt_provider`, `stt_model` | `text NULL` | |
| `dialogue_provider`, `dialogue_model` | `text NULL` | |
| `tts_provider`, `tts_model`, `tts_voice` | `text NULL` | |
| `prompt_version`, `evaluator_prompt_version` | `text NULL` | |
| `context_hash` | `text NULL` | Hash/version of context components for reproduction |
| `stt_latency_ms`, `llm_ttft_ms`, `tts_ttfb_ms`, `first_audio_ms`, `total_ms` | `integer NULL` | Server-measured stages |
| `usage` | `jsonb` | Tokens, audio seconds/chars, estimated cost with rate-card version |
| `error_code` | `text NULL` | |
| `evaluation_status` | `text` | `not_run`, `queued`, `submitted`, `accepted`, `rejected`, `error` |
| `started_at`, `completed_at` | `timestamptz` | |

Unique `(conversation_id, turn_index)`. Index `(conversation_id, started_at)`. Only final transcripts are stored by default; partial transcripts are not persisted (they may exist in memory during the turn).

### 7.3 `conversations.provider_usage`

Append-only per-call usage for cost/ops, separated from content tables:

`id`, `account_id NULL`, `conversation_id NULL`, `turn_id NULL`, `feature` (`stt`, `dialogue`, `tts`, `evaluator`, `moderation`), `provider`, `model`, `request_id`, `input_units`, `output_units`, `unit_type`, `latency_ms`, `status`, `error_code NULL`, `rate_card_version`, `estimated_cost_micros` (integer micro-currency), `created_at`, `metadata jsonb`.

Index `(feature, provider, created_at)`, `(account_id, created_at)`. This table grows quickly; consider monthly partitioning or a separate analytics store when volume grows. Never block the player-facing turn on writing analytics if avoidable; use async/batch, but keep billing-critical usage durable.

### 7.4 `voice.voice_participations`

Metadata for human voice sessions (not audio):

`id`, `account_id`, `player_session_id`, `zone_instance_id`, `channel_id`, `mode` (`proximity`, `party`, `private`, `private_room`), `vendor`, `vendor_participant_ref_hash`, `joined_at`, `left_at`, `leave_reason`, `token_issued_at`, `metadata jsonb`.

Do not store raw access tokens after use; if vendor requires a token identifier for revocation, store hash/reference. Index `(zone_instance_id, joined_at)`, `(account_id, joined_at)`.

### 7.5 `voice.voice_moderation_events`

Mute/kick/block enforcement actions and voice reports linked to `moderation`. Append-only with actor ID, target ID, channel, action, reason, timestamp, vendor request reference. Raw voice evidence only if a future consent/legal policy allows it, stored in object storage with metadata row and short retention.

## 8. Moderation and Audit

### 8.1 `moderation.moderation_reports`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `reporter_account_id` | `uuid` FK | |
| `reported_account_id` | `uuid NULL` FK | Null for content reports (e.g., NPC response) with no player target |
| `category` | `text` | Harassment, hate, sexual content, impersonation, cheating, voice abuse, other; enum validated |
| `description` | `text NULL` | User text; encrypted at rest via DB/storage; length-limited, sanitized in UI |
| `context_type` | `text` | `human_voice`, `npc_dialogue`, `text`, `gameplay`, etc. |
| `zone_instance_id`, `session_id`, `conversation_id`, `turn_id`, `channel_id` | `text/uuid NULL` | Minimal context refs |
| `status` | `text` | `open`, `triaged`, `actioned`, `dismissed`, `duplicate` |
| `priority` | `text` | Derived from category/severity, not user-controlled |
| `created_at`, `updated_at`, `resolved_at` | `timestamptz` | |
| `assigned_to` | `uuid NULL` | Operator account |
| `resolution_code` | `text NULL` | |

Reports are append-only from the user's perspective; status/resolution changes are audited. Repeated spam reports are rate-limited and deduped.

### 8.2 `moderation.moderation_evidence`

Records links/pointers to evidence used for a report: turn IDs, sanitized transcript copy snapshot, optional short audio object storage reference, vendor event references, zone/session metadata. Each row has `evidence_type`, `storage_uri NULL`, `content_hash`, `captured_at`, `retention_until`, `access_level`, `created_at`. Evidence is immutable; deletions only by retention job with audit or legal hold handling.

### 8.3 `moderation.moderation_actions`

`id`, `report_id NULL`, `target_account_id`, `actor_account_id`, `action` (`warning`, `mute_voice`, `suspend`, `ban`, `content_remove`, `kick`, `no_action`), `scope` (`global`, `world`, `voice`, `zone`), `reason_code`, `notes`, `starts_at`, `ends_at NULL`, `created_at`, `revoked_at NULL`, `revoked_by NULL`, `metadata jsonb`.

Sanctions are queried by the session/voice services from a cache backed by DB. A ban must not rely only on a Redis key that can be evicted; DB is authoritative.

### 8.4 `moderation.audit_log`

Generic append-only audit for sensitive operator/admin/support actions and data access: `id`, `actor_account_id NULL`, `actor_role`, `action`, `target_type`, `target_id`, `reason`, `request_id`, `ip_hash NULL`, `created_at`, `metadata jsonb` (redacted). Restrict write access to the service role; no user-facing updates/deletes. For high-compliance needs, mirror to append-only object storage/WORM later.

## 9. Outbox and Domain Events

`events.outbox_events` supports reliable in-process events and future extraction:

`id uuid PK`, `event_type text`, `aggregate_type text`, `aggregate_id text`, `payload jsonb`, `schema_version text`, `correlation_id`, `causation_id`, `occurred_at timestamptz`, `available_at timestamptz`, `processed_at timestamptz NULL`, `attempts integer default 0`, `last_error text NULL`, `idempotency_key text NULL`.

Write the outbox row in the same transaction as the state change (quest completion, reward event, sanction). A dispatcher delivers to in-process handlers or a broker later, with at-least-once semantics and idempotent consumers. Index `(processed_at, available_at)` for polling, `(aggregate_type, aggregate_id)`.

## 10. Retention, Privacy, and Deletion

Retention values below are **proposed defaults**, subject to legal review (India DPDP Act and other applicable law) and vendor DPAs.

| Data | Default retention | Notes |
|---|---|---|
| Account/profile | Until deletion request + grace period, then deleted/anonymized | Soft delete for a short recovery window; legal holds excepted |
| Raw microphone audio | Not stored by BhashaVerse | Streamed to STT provider; vendor handling per DPA |
| Conversation final transcripts / NPC replies | 30–90 days, configurable | Needed for support/quality; account deletion clears or anonymizes |
| Conversation metadata/usage | 180 days–1 year (aggregates longer) | Cost/ops analytics; pseudonymized if longer |
| Quest evidence (accepted) | Life of account (needed for progress/audit) | Rejected evidence can be shorter (e.g., 30–90 days) |
| Quest instances/objectives | Life of account; abandoned/inactive cleanup after long idle | Completed history visible to player |
| Progression ledger/badge awards | Life of account / as required for financial/audit | Do not delete ledger rows without an audited adjustment/anonymization |
| Reports/moderation actions | 1–3 years or per legal policy | Evidence items short retention; metadata retained for safety history |
| Access/audit logs | 1 year+ (security policy) | Access-controlled; no raw tokens |
| Object storage audio evidence | Short (e.g., 7–30 days) unless legal hold | Encrypted, signed URLs, access-audited |
| Redis ephemeral keys | Seconds–minutes TTLs | Never sole source of durable data |
| Exports/deletion requests | Tracked; completed within legal deadlines | Platform tooling + manual verification for early stages |

### 10.1 Account deletion and export

- Deletion request creates a `account_deletions` record and revokes sessions/tokens. After a short grace window (to guard against accidental/malicious requests), a job anonymizes or deletes PII and content: identities, profile, transcripts, social graph, voice participation metadata where not needed for safety/legal, and content in object storage. Progression/transaction records may be retained in anonymized form if required for legal/accounting/safety reasons.
- Legal holds for active moderation/fraud investigations pause deletion of specific records; document the hold and limit access. Never silently retain data outside a defined hold.
- Export returns account/profile, selected progress, quest history, and transcript metadata/content within policy; no other players' data or internal safety notes.
- Backups age out per backup retention; deletion propagation to backups is documented (e.g., within backup lifecycle, not immediate).

## 11. Consistency and Transaction Boundaries

- **Quest accept/evidence/completion/reward events:** one Postgres transaction per evidence batch; idempotency unique constraints; optimistic version or row lock on the quest instance. Progression ledger may be applied in the same transaction for pilot or via outbox in a later split; in either case player-visible completion waits until reward state is durable or a retry-safe pending state is shown.
- **Progression XP:** ledger insert unique on idempotency key + summary update in one transaction. A duplicate insert is caught and treated as already applied.
- **Seat reservation:** Redis atomic operations (Lua or transactions) to check capacity and reserve, with DB audit row. A crash between DB and Redis is reconciled by TTLs and a periodic reconciler; overbooking is worse than a retryable "busy" response. Never grant a ticket if reserve did not succeed.
- **Ticket consumption:** Redis `SET NX` with TTL; if Redis is unavailable, new admissions fail closed (the zone server may validate signature/expiry but must not allow replayable admissions without a nonce check unless a local nonce cache is authoritative for that instance). Document the chosen fallback and test it.
- **Quiz/quest analytics:** read from tables/events, not from live game memory; can be eventual.
- **Redis loss:** rate limits, queues, and presence can reset; game server capacity should recover from active sessions/heartbeats or fail closed until reconciled. Leaderboards rebuild from Postgres. Never allow XP/quest completion to vanish with Redis.
- **Content activation:** content registry snapshot and version activation are committed before clients/zone servers are told to use them. Sessions keep their started version; new instances use the active version.

## 12. Indexing and Scale Notes

- Start with straightforward B-tree indexes listed above. Use `EXPLAIN ANALYZE` on real query shapes (quest view, support lookup, leaderboard rebuild, usage aggregation, moderation queue) before adding speculative indexes.
- High-volume append tables: `conversation_turns`, `provider_usage`, `quest_evidence`, `audit_log`, `outbox_events`. Partition by month (Postgres declarative partitioning) when any table exceeds a few million rows or retention deletes become expensive. Partitioning key is the timestamp; unique constraints include the partition key where required.
- Use `jsonb` GIN indexes only for specific access patterns actually used (e.g., metadata filters in support tools), not on every JSONB column.
- Analytics/reporting should use read replicas or an eventual warehouse, not heavy ad-hoc scans on the primary. At pilot, scheduled aggregates are fine.
- Store timestamps as `timestamptz` UTC; render in player locale/timezone at the edge/UI.
- Money (if added) stored as integer minor units with currency, never floats. AI estimated cost can be micros in a fixed currency, labeled estimated, with rate-card version.
- IDs: use UUIDs or ULID/UUIDv7 for externally referenceable IDs; avoid exposing sequential integers. `turn_id`, `event_id`, `idempotency_key` are unique and indexed.

## 13. Migrations and Operations

- Use Alembic migrations in `services/platform/alembic`. Every migration is reviewed, tested forward on a staging copy, and has a rollback/forward-fix plan. Destructive migrations (drop/rename/type changes) follow expand→migrate→contract with a release gap.
- Schema names/table ownership are documented; module code must not query another module's tables directly. Allowed cross-module access goes through service interfaces; database views/FKs are reviewed.
- Seed scripts for local dev create a test world/zone, a few NPC/quest definitions, and test accounts; no production data copies in dev.
- Backups: managed Postgres with point-in-time recovery; test restore quarterly (or per release). Object storage versioning/lifecycle rules for evidence and exports.
- Monitoring: connections, locks/deadlocks, slow queries, replication lag (if replicas), disk, backup success, migration status, outbox lag, retention job failures.
- Access: application roles per service/module where practical; no direct human production DB writes except break-glass, audited.

## 14. Open Decisions

1. Identity provider(s): guest-first + email OTP vs OIDC; affects `identities` schema details and auth flows. Decide in Phase 1.
2. Exact transcript retention window and player-visible history/delete controls: privacy review before alpha.
3. Whether `conversation_turns` stores full transcripts for all conversations or only sampled/short-retained turns; balance support/quality vs privacy/cost.
4. Ownership split for `provider_usage` analytics: keep in Postgres at pilot or ship to a warehouse earlier.
5. Evidence retention for rejected evidence; likely shorter than accepted.
6. Private-room capacity/billing data model; not needed until private rooms are scheduled.
7. Postgres provider/region and HA tier; affects operational choices, not logical schema.
8. Whether to use one schema per module or prefixes in one schema; choose based on ops practice. Logical table ownership is required either way.

## 15. Sources

- PostgreSQL documentation (JSONB, partitioning, constraints, indexes): https://www.postgresql.org/docs/
- Alembic documentation: https://alembic.sqlalchemy.org/
- Sarvam provider usage/limits references: see [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) and [SOURCES.md](SOURCES.md)
