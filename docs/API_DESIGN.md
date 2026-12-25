# API Design

> Status: Interface baseline · Research snapshot: 2026-12-25
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md) · [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) · [DATABASE_DESIGN.md](DATABASE_DESIGN.md)

## 1. API Conventions

- **Base URL:** `https://api.<environment>.bhashaverse.example` (final domain TBD).
- **Versioning:** path major version, e.g. `/v1`. Breaking changes require a new major version and a dual-support window. Additive fields are non-breaking. WebSocket protocol carries `protocolVersion` separately.
- **Format:** JSON (`application/json`; `application/problem+json` for errors), UTF-8. Times are ISO 8601 UTC with `Z`. IDs are opaque strings.
- **Auth:** `Authorization: Bearer <access_token>` for player APIs. Access tokens are short-lived JWTs signed by the platform; scoped, single-purpose tokens are used for conversation WebSockets and voice. Internal service endpoints require mTLS or a service token plus network allow-list; they are on an internal listener/route group, not exposed to clients.
- **Idempotency:** `Idempotency-Key` header required on create/state-changing requests that can be retried (enter, travel, accept quest, report submission, voice token optional). Server stores key + result for a bounded window and returns the same result for repeats.
- **Correlation:** `X-Request-Id` accepted/generated; returned in response and logs. Clients generate UUIDs. `traceparent` propagated via OpenTelemetry.
- **Content language:** `Accept-Language` sets error/human-readable message locale where localized; content data (quest titles, hints) is returned per the world/quest language and also includes both a `*_key` and resolved text? See below. Player-facing content should be returned localized with an `Accept-Language` or `language` parameter; keys are for client-side fallback.
- **Pagination:** cursor-based `?limit=&cursor=` with `{items, next_cursor}`. Offsets avoided for large lists. Limits bounded (e.g., 1–100).
- **ETags/conditions:** use `If-None-Match` for large static catalogs where cheap; optional at pilot.
- **Rate limits:** per user/IP/route and per AI minute budget. Return `429` with `Retry-After` and machine-readable `code`. Never expose whether a specific other user exists beyond normal behavior.
- **OpenAPI:** source document in `contracts/openapi`; generated examples checked in CI. The route handlers stay thin; Pydantic schemas are generated from/validated against the contract.

### 1.1 Error model (RFC 9457 style)

```json
{
  "type": "https://api.bhashaverse.example/problems/quest-already-active",
  "title": "Quest already active",
  "status": 409,
  "code": "QUEST_ALREADY_ACTIVE",
  "detail": "You already have an active run of this quest.",
  "instance": "/v1/quests/station.find_your_platform/instances",
  "request_id": "req_01J...",
  "errors": [
    { "field": "quest_id", "code": "conflict", "message": "Active instance qst_..." }
  ]
}
```

- `detail` is developer/debug-oriented and localized only where appropriate; the client maps stable `code` to localized user text. Never show raw provider/DB errors to players.
- Common codes: `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `WORLD_FULL`, `DESTINATION_FULL`, `VERSION_UNSUPPORTED`, `MAINTENANCE`, `DEPENDENCY_UNAVAILABLE`, `INTERNAL_ERROR`.
- Do not reveal internal stack traces, SQL, provider messages, or whether a forbidden resource exists (use 404 where appropriate).

## 2. API Surface Overview

```mermaid
flowchart LR
    Client["UE5 client"] --> Auth["Auth & account"]
    Client --> Worlds["Worlds & shards"]
    Client --> Sessions["Sessions & travel"]
    Client --> Quests["Quests"]
    Client --> Prog["Progression & social"]
    Client --> Conv["Conversation token + WS"]
    Client --> Voice["Voice token + reports"]
    Client --> Content["Content/localization"]
    Zone["Zone servers"] --> Internal["Internal events & instance APIs"]
    AI["AI gateway"] --> Internal
```

| Group | Prefix | Auth | Notes |
|---|---|---|---|
| Health/meta | `/v1/health`, `/v1/meta` | None/public (limited) | Build versions, maintenance, minimum client |
| Auth/account | `/v1/auth/*`, `/v1/account/*` | Public token endpoints; bearer for account | Guest, login, refresh, logout, delete/export, consent |
| Player profile | `/v1/me`, `/v1/me/*` | Player | Profile, languages/bands, settings, blocks, friends |
| Worlds/shards | `/v1/worlds`, `/v1/worlds/{world_id}/shards` | Player (catalog can allow guest) | Live population/latency from registry/Redis |
| Sessions | `/v1/sessions/*` | Player | Enter, travel, reconnect, leave, current state |
| Quests | `/v1/quests/*`, `/v1/me/quests/*` | Player | Catalog, accept, view, hint, abandon, history |
| Progression | `/v1/me/progression`, `/v1/leaderboards` | Player | Summary, badges, opt-in leaderboards |
| Reports | `/v1/reports`, `/v1/me/blocks` | Player | Player-voice/AI/content/gameplay reports |
| Conversation | `/v1/conversations/*` and WSS `/v1/ws/conversation` | Scoped conversation token | Open via BeginInteraction result, not direct public REST create |
| Voice | `/v1/voice/token`, `/v1/voice/leave` | Player | Human voice only; tokens scoped |
| Content | `/v1/content/manifest`, `/v1/content/localizations/{locale}` | Player/public | Versioned content manifest and strings |
| Internal | `/internal/v1/*` | Service identity + network allow-list | Zone events, instance registration, AI evidence; never public |

## 3. Auth and Account Endpoints

### 3.1 Guest and login

| Method | Path | Purpose | Request | Response |
|---|---|---|---|---|
| POST | `/v1/auth/guest` | Create/recover a guest account using a device credential | `{device_id?}` (opaque, client-generated or server flow per final design) | `{account_id, display_name, access_token, expires_in, refresh_token, token_type, is_guest}` |
| POST | `/v1/auth/email/otp/request` | Request email one-time code (final provider TBD) | `{email}` | `202` `{request_id, expires_in}`; no account enumeration |
| POST | `/v1/auth/email/otp/verify` | Verify code, create or link account | `{email, code, request_id}` | token pair + account summary |
| POST | `/v1/auth/link` | Link an identity to the current guest/account | `{provider, proof}` | account summary; guest progress preserved |
| POST | `/v1/auth/refresh` | Rotate refresh token | `{refresh_token}` or HttpOnly cookie | new token pair; reuse triggers family revocation |
| POST | `/v1/auth/logout` | Revoke current session/family | `{}` | `204` |
| GET | `/v1/me` | Current account/profile summary | — | `{account_id, display_name, locale, timezone, is_guest, roles[], flags, profile...}` |

**Token delivery:** For a desktop UE client, refresh token storage should use OS credential storage/secure storage; do not store tokens in plaintext logs or config. An alternative is an HttpOnly secure cookie flow for any web account portal; the game client uses a token/refresh flow designed for public clients with PKCE if OIDC is used. Final auth provider and token design are a Phase 1 decision; the API contract keeps `access_token`/`refresh_token` opaque.

**Guest security:** guest tokens are real accounts with quota limits; do not expose provider/AI services to arbitrary unauthenticated devices beyond a small trial allowance. Rate-limit guest creation and upgrade paths.

### 3.2 Account lifecycle

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/v1/account/consents` | List current consent states + policy versions | Includes `ai_voice_processing`, `human_voice`, etc. |
| PUT | `/v1/account/consents/{consent_type}` | Grant/revoke a consent | `{granted, policy_version, source}`; history recorded; some consents required to use AI voice/voice chat |
| POST | `/v1/account/export` | Request data export | `202` `{request_id, status}`; delivered via signed URL/email/link per policy |
| GET | `/v1/account/export/{request_id}` | Check export request | Status, expiry, signed download URL when ready |
| POST | `/v1/account/delete` | Request account deletion | `{reason?}`; sets pending status, revokes sessions after grace; idempotent |
| GET | `/v1/account/deletion` | Check deletion state/cancel within grace | Per policy |
| DELETE | `/v1/account/deletion` | Cancel pending deletion within grace | Only if no legal hold/policy prevents |

## 4. Player Profile, Languages, and Social

| Method | Path | Purpose | Notes |
|---|---|---|---|
| PATCH | `/v1/me` | Update display name, locale, timezone, settings | Validate display name, reserved names, length; return updated profile |
| GET | `/v1/me/languages` | List language tracks | Includes band, XP summary, active flag |
| PUT | `/v1/me/languages/{language_code}` | Set/update band for a language | `{learning_band: "L1"}`; never auto-lowers without explicit player action; world language must be supported |
| GET | `/v1/me/settings` | Get client/gameplay/privacy settings | Captions, gloss, voice opt-in, push-to-talk mode, telemetry opt-in |
| PATCH | `/v1/me/settings` | Update settings | Validation; some settings require consent rows |
| GET | `/v1/me/blocks` | List blocked accounts | Cursor paginated |
| POST | `/v1/me/blocks` | Block an account | `{account_id, reason_code?}`; idempotent; affects matchmaking/voice visibility |
| DELETE | `/v1/me/blocks/{account_id}` | Unblock | Idempotent |
| GET | `/v1/me/friends` | List friends/requests | Include presence summary if allowed |
| POST | `/v1/me/friends/requests` | Send friend request | `{to_account_id}`; consent/block checks; rate-limited |
| POST | `/v1/me/friends/requests/{request_id}/accept` | Accept | Creates friendship, notifies |
| DELETE | `/v1/me/friends/{account_id}` | Remove friend/decline | Idempotent |
| POST | `/v1/parties` | Create party | `{world_id, max_size?}`; leader automatically member |
| POST | `/v1/parties/{party_id}/invites` | Invite player | `{account_id}` or invite code; permission checks |
| POST | `/v1/parties/{party_id}/join` | Join by invite/code | Capacity/block checks |
| DELETE | `/v1/parties/{party_id}/members/{account_id}` | Remove member/leave/kick | Leader controls kick; player can leave |
| DELETE | `/v1/parties/{party_id}` | Disband party | Leader only |

Friend/party/private-room APIs are **should/alpha-later** depending on roadmap scope. The schema reserves them now; don't block first playable on social features.

## 5. World, Shard, and Content Catalog

| Method | Path | Purpose | Response highlights |
|---|---|---|---|
| GET | `/v1/meta` | Client bootstrap/meta | `{api_version, min_client_build, content_manifest_version, maintenance, feature_flags}` |
| GET | `/v1/worlds` | List available worlds (city × language) | `{worlds: [{id, city, language_code, display_name, display_name_key, status, zones[], regions[]}]}` |
| GET | `/v1/worlds/{world_id}` | World detail | Zones, launch languages? (world has one language), status, capacity hints |
| GET | `/v1/worlds/{world_id}/shards` | Live shard browser | Query `region`, `zone`, `limit`; response `{shards: [{id, label, region, status, zones: [{zone_key, players, capacity_soft, capacity_hard, available_seats, health}], friends_present?}]}` |
| GET | `/v1/worlds/{world_id}/zones` | Zones in world | Zone display names/keys, enabled status, portals, recommended quests |
| GET | `/v1/me/quests/available` | Available quests for player/world/language | Query `world_id`, `zone`, `language`; filtered by prerequisites; includes cards |
| GET | `/v1/content/manifest` | Content version manifest | Current content version, zone/quest/NPC revisions, asset bundle hashes (for cache invalidation), required locale packs |
| GET | `/v1/content/localizations/{locale}` | Localized strings for a locale/version | Versioned, cacheable; ETag; includes fallback metadata |

**Population privacy:** show aggregate counts, not identities, unless a friend/party relationship permits presence. Estimated latency is a client measurement hint, not a guarantee.

## 6. Session Endpoints

### 6.1 Enter

`POST /v1/sessions/enter`

```json
{
  "world_id": "bengaluru-kn",
  "zone_key": "bengaluru.station",
  "mode": "quick_play",
  "preferred_shard_id": null,
  "region": "in-south-1",
  "party_id": null,
  "client_build": "0.1.42",
  "client_protocol": 1
}
```

`mode` ∈ `quick_play`, `shard`, `private_room`, `reconnect_guard` (no; reconnect separate). `preferred_shard_id` used when the client picked a shard. `Idempotency-Key` required.

**Response `201` (or `200` if idempotent replay):**

```json
{
  "session": {
    "id": "ses_...",
    "status": "active",
    "world_id": "bengaluru-kn",
    "language_code": "kn-IN",
    "zone_key": "bengaluru.station",
    "shard_id": "shd_...",
    "zone_instance_id": "inst_...",
    "learning_band": "L1"
  },
  "connection": {
    "protocol": "unreal_udp",
    "host": "zone-123.example.internal",
    "port": 7777,
    "ticket": "<opaque signed ticket>",
    "expires_at": "2026-12-25T10:02:00Z"
  },
  "voice": {
    "eligible": true,
    "token_endpoint": "/v1/voice/token"
  }
}
```

Connect endpoint details are returned only after auth. The client must connect before ticket `expires_at`; if expired, it calls enter again with a new idempotency key. On full/queue, return `409`/`202` semantics documented below.

**Errors:**

- `409 WORLD_FULL` (no shard/zone capacity) with `alternatives: [{world_id, shard_id?, zone_key?}]` or `retry_after_seconds`.
- `409 PARTY_PLACEMENT_FAILED` with capacity info; do not partially place players silently.
- `426 VERSION_UNSUPPORTED` with `min_client_build`/`required_content_version`.
- `403 VOICE_NOT_ALLOWED` never blocks enter; voice eligibility is a separate field.
- `409 ACCOUNT_SANCTIONED` with generic scope/expiry; client shows appropriate message.

**Queue behavior (optional):** if an instance is starting or all shards are full and queueing is enabled for events, return `202 Accepted` with `{queue_id, position_estimate?, poll_after_ms}`; client polls `GET /v1/sessions/queue/{queue_id}`. At alpha, a simple retryable "world busy, choose another" is acceptable. Do not hold HTTP requests open indefinitely.

### 6.2 Travel, reconnect, leave, state

| Method | Path | Purpose | Request | Response / Notes |
|---|---|---|---|---|
| POST | `/v1/sessions/{session_id}/travel` | Travel to another zone via portal | `{portal_id, target_zone_key?, preferred_shard_id?}` + `Idempotency-Key` | `200/202` `{travel_id, status, target: {zone_instance_id, host, port, ticket, expires_at}, loading: {...}}`; errors `409 DESTINATION_FULL`/`409 TRAVEL_NOT_AVAILABLE` with source session preserved |
| POST | `/v1/sessions/{session_id}/reconnect` | Reconnect after drop | `{previous_seat_id?, last_known_zone_instance_id?, reconnect_token}` + idempotency | `200` same `connection` shape; may return `409 RECONNECT_EXPIRED` with `options` to enter another shard without losing progress |
| POST | `/v1/sessions/{session_id}/leave` | Leave world | `{}` | `204`; idempotent; revokes active tickets/voice tokens where possible |
| GET | `/v1/sessions/{session_id}` | Current session state for resync | — | Session summary, current zone, reconnection state; does not include ticket unless renewing |
| POST | `/v1/sessions/{session_id}/heartbeat` | Optional lobby/queue heartbeat only | `{}` | Not used for in-zone movement; zone server/presence handles that |
| GET | `/v1/sessions/active` | Get current active session for account | — | `{session: ...}` or `204`; used on client startup to offer reconnect |

**Reconnect token:** On enter, response should include an opaque `reconnect_token` (or derive from session secret) stored in secure client storage for the session. It is not the access token and is not exposed to other players. Rotate after successful reconnect. Reconnect works only while the server still holds the seat/grace or the platform can offer a replacement; expired means new enter.

**Internal zone callbacks (examples):**

- `POST /internal/v1/zone-instances/{instance_id}/heartbeat` — capacity, tick, state.
- `POST /internal/v1/sessions/{session_id}/zone-events` — `player.joined`, `player.left`, `player.disconnected`, `player.entered_area`, `npc.interaction_started`, `npc.interaction_ended`. Authenticated by instance identity; idempotent `event_id`.
- `POST /internal/v1/zone-instances/{instance_id}/drain` — platform→orchestrator/zone command (or orchestrator direct HTTP); signed, scoped, short TTL.

## 7. Quest Endpoints

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/v1/quests/{quest_id}` | Quest definition/card | Localized for `language`/`Accept-Language`; includes objectives' player-facing descriptions (not hidden evaluator details/facts examples) |
| GET | `/v1/me/quests/available` | Available quests | Filter by `world_id`, `zone_key`, `language`; respects prerequisites, live versions |
| POST | `/v1/quests/{quest_id}/instances` | Accept/start quest | `{world_id, zone_key, language_code}` + `Idempotency-Key`; `201` quest view; `409 QUEST_ALREADY_ACTIVE`, `409 PREREQUISITES_NOT_MET`, `422 UNSUPPORTED_LANGUAGE/BAND` |
| GET | `/v1/me/quests` | Player's quests | Filter `status`, `language`, `zone`; cursor pagination |
| GET | `/v1/me/quests/{instance_id}` | Full quest view | Status, objectives, progress, available hints, parameters visible in-world (e.g., destination/ticket), reward preview/earned |
| POST | `/v1/me/quests/{instance_id}/hints` | Request next hint level | `{}`; returns `{hint_level, hint: {title, body, audio_url?}, next_available_at?}`; rate-limited; never jumps to exact answer unless authored threshold reached |
| POST | `/v1/me/quests/{instance_id}/abandon` | Abandon quest | `{reason_code?}`; idempotent; `200` updated status; rewards kept |
| GET | `/v1/me/quests/{instance_id}/debrief` | Completion debrief | Only when completed; localized; phrases used + one suggestion; no hidden facts |
| POST | `/v1/me/quests/{instance_id}/replay` | Start a replay instance if allowed | Or reuses `POST /quests/{id}/instances` with repeat policy; return new instance. Optional/alpha after first quest |
| GET | `/v1/me/progression` | Progression summary | Query `language` optional; XP, level, badges, streak, daily challenge |
| POST | `/v1/me/daily-challenge/claim` | Claim daily challenge/streak credit (if not automatic) | Prefer automatic server event; explicit endpoint only if product needs it. Idempotent. |
| GET | `/v1/me/quests/{instance_id}/events` | Optional polling for progress events | Client should prefer server push if available; polling fallback `?after=` cursor. At alpha, polling or lightweight push can be used; the quest view itself is the source of truth. |

**Quest view response shape (player-facing):**

```json
{
  "id": "qst_...",
  "quest_id": "station.find_your_platform",
  "version": "1.0.0",
  "language_code": "kn-IN",
  "status": "active",
  "title": "ನಿಮ್ಮ ಪ್ಲಾಟ್ಫಾರ್ಮ್ ಹುಡುಕಿ",
  "summary": "ಟಿಕೆಟ್ ತೆಗೆದುಕೊಂಡು ಸರಿಯಾದ ಪ್ಲಾಟ್ಫಾರ್ಮ್ ತಲುಪಿ.",
  "parameters": { "destination_id": "majestic", "platform_number": 3 },
  "objectives": [
    {
      "id": "obj.get_ticket",
      "status": "active",
      "required": true,
      "title": "ಟಿಕೆಟ್ ಪಡೆಯಿರಿ",
      "progress": { "completed_facts": 1, "total_facts": 2 },
      "hint_available": true
    }
  ],
  "rewards": [{ "type": "xp", "amount": 60 }],
  "started_at": "2026-12-25T10:10:00Z"
}
```

Do not include hidden fact definitions, evaluator thresholds, prompt text, or other players' data. `parameters` only exposes what the player learns in-world; for example, after the ticket is issued, destination/platform may be shown. Before that, the destination may be chosen by the player via speech; exposing it in the API to a modified client is not a gameplay security issue if it's their own choice, but do not expose platform answer before the player is meant to know it. Keep answer-bearing parameters redacted/pending until legitimately known. The content schema should mark parameters as `visible_from_start`, `revealed_by_objective`, or `hidden_gameplay_only`.

## 8. Conversation and Voice Endpoints

### 8.1 Conversation

There is **no public endpoint to create an arbitrary conversation**. The zone server, after validating `BeginInteraction`, asks the AI gateway to open a conversation and returns a scoped token to the client. Client-facing APIs are mainly token/close/feedback; the media/session itself is the WebSocket protocol in [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md#52-client-websocket-protocol-conceptual).

| Method | Path | Purpose | Notes |
|---|---|---|---|
| POST | `/v1/conversations/{conversation_id}/token` | Refresh/reissue the WebSocket token if expired before connect | Requires active zone session and valid conversation binding; short-lived |
| POST | `/v1/conversations/{conversation_id}/close` | Client asks to close conversation | Server/gateway also closes on EndInteraction; idempotent |
| POST | `/v1/conversations/{conversation_id}/feedback` | Optional thumbs/flag on an NPC reply | `{turn_id, rating: up/down/flag, reason_code?, comment?}`; rate-limited; creates a quality/moderation record if flagged |
| WSS | `/v1/ws/conversation?token=...` | Conversation WebSocket | Token in header/subprotocol preferred over URL query where possible; short-lived; never logs token; see AI doc for messages |

**BeginInteraction flow (game not REST):** Client calls UE server RPC `BeginInteraction(npcActorId)`; zone server validates and calls internal AI gateway `POST /internal/v1/conversations` with `{player_id, session_id, zone_instance_id, npc_actor_id, npc_definition_id, zone_key, area, language_code}`. The response contains `conversation_id`, `token`, `ws_url`, `expires_at`, and the client receives it via the RPC reply. The gateway records the conversation as `opening` until the client connects; if it never connects, it expires. One active conversation per player by default; starting a new one closes/invalidates the prior one after grace.

`EndInteraction` or player leaving zone calls internal `POST /internal/v1/conversations/{conversation_id}/close`, cancelling provider streams and closing the WebSocket. The client's connection close is also detected and validated against the conversation binding.

### 8.2 Voice

| Method | Path | Purpose | Request | Response |
|---|---|---|---|---|
| POST | `/v1/voice/token` | Get scoped human-voice token | `{session_id, mode: "proximity"|"party"|"private", channel_id?, target_account_id?}` | `{provider: "vivox", token, channel, participant_id, expires_at, spatial: true|false, constraints}` |
| POST | `/v1/voice/leave` | Release/leave voice channel | `{session_id, channel_id?}` | `204`; idempotent; revokes/expires token where vendor supports |
| POST | `/v1/voice/token/renew` | Renew before expiry | `{session_id, channel_id}` | Same shape; requires active participation |
| GET | `/v1/voice/channels/{channel_id}/participants` | Participant/roster info for current zone (not hidden/blocked users) | Query `session_id` | Minimal visible participant refs needed for nameplates; don't expose blocked players' presence if avoidable |

**Validation:** the server checks the player is admitted to the zone instance, has human-voice consent, is not voice-suspended, target mode is allowed, party/private target is a member/opted in, and channel ID is the one derived for that zone/mode. Return `403 VOICE_NOT_ALLOWED` with a stable reason for UI; never break zone connection.

**Private 1:1:** `POST /v1/voice/token` with `mode=private, target_account_id` requires both players to have accepted the private conversation (or the API includes an invite/accept flow under `/v1/me/conversations/requests` or similar). Do not allow unsolicited private audio.

### 8.3 Reports

`POST /v1/reports`

```json
{
  "category": "harassment",
  "reported_account_id": "ply_...",
  "context": {
    "type": "human_voice",
    "session_id": "ses_...",
    "zone_instance_id": "inst_...",
    "channel_id": "...",
    "conversation_id": null,
    "turn_id": null
  },
  "description": "Optional free-text description",
  "client_context": {
    "client_build": "0.1.42",
    "reported_at": "2026-12-25T10:20:00Z"
  }
}
```

Response `201` `{report_id, status: "received", priority_hint?}`; never returns moderation details about the reported player. The server resolves context references from the authenticated reporter's own history to prevent forged context pointing at other players/sessions. `context.type` ∈ `human_voice`, `npc_dialogue`, `text`, `gameplay`, `profile`. For NPC dialogue, `conversation_id`/`turn_id` and reported NPC definition are captured from the player's own conversation; no `reported_account_id` required.

Rate limits: e.g., a few reports per time window; repeated identical reports deduped; abuse of reports is itself actionable. Reporting does not immediately reveal action taken to the reporter beyond "received"; an optional generic feedback/notification can be added later with privacy review.

## 9. Internal Service API (Non-Public)

Internal routes are served on an internal listener/network or protected by mTLS/service identity; implement authorization at the route/service layer, not just network placement.

| Method | Path | Caller → Callee | Purpose |
|---|---|---|---|
| POST | `/internal/v1/zone-instances/register` | Orchestrator/zone → Platform | Register instance endpoint, capabilities, build, max capacity |
| POST | `/internal/v1/zone-instances/{instance_id}/heartbeat` | Zone → Platform | Status, population, tick, health; TTL in Redis + audit/status update in Postgres |
| POST | `/internal/v1/zone-instances/{instance_id}/drain` | Platform/orchestrator → Zone | Start drain with deadline/reason |
| POST | `/internal/v1/sessions/{session_id}/zone-events` | Zone → Platform | Player joined/left/disconnected/area entered/NPC interaction start/end/trigger events, with event IDs and idempotency |
| GET | `/internal/v1/sessions/{session_id}/quest-context` | Zone/AI → Quest | Active quest/objective context needed for NPC interaction (minimal; not answer key) |
| POST | `/internal/v1/conversations` | Zone → AI gateway | Open conversation after BeginInteraction; binds player/session/zone/NPC; returns token/URL |
| POST | `/internal/v1/conversations/{conversation_id}/close` | Zone/Client-close → AI gateway | Cancel streams, close session with reason |
| POST | `/internal/v1/quests/{instance_id}/evidence` | AI gateway → Quest | Submit evidence batch with idempotency key; returns accepted/rejected; not public |
| POST | `/internal/v1/quests/{instance_id}/world-events` | Zone → Quest | Submit typed world event; idempotent |
| POST | `/internal/v1/voice/moderation/actions` | Platform moderation → Voice provider adapter | Mute/kick/revoke participant; audited |
| POST | `/internal/v1/zone-instances/{instance_id}/kick` | Platform → Zone | Kick player with reason (moderation or admin) |
| POST | `/internal/v1/instances/{id}/queued-join` (or queue callback) | Orchestrator → Platform | Instance ready for prewarmed/queued players |
| POST | `/internal/v1/events/{event_type}` (webhooks) | Voice/payment vendor → Platform (if needed) | Verify signature, replay protection; only for vendor features actually used |

Internal events use `event_id`, `occurred_at`, `schema_version`, `correlation_id`, `causation_id`, and are idempotent. The platform rejects events for a session/instance not matching the caller identity unless the caller is an orchestrator with explicit admin scope. Service authentication design (mTLS client certs, service tokens from secret manager, network policies) is in [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

## 10. WebSocket Protocol Summary

Full conversation protocol is in [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md#5-turn-state-machine). Implementation rules:

- Connect with WSS/TLS only; authenticate with a short-lived conversation token bound to player+conversation+NPC+zone. Token can be passed via a subprotocol/header the client supports; if query params are used, redact logs and keep TTL short.
- JSON control messages + binary audio frames. Enforce max message/frame size, per-session rate limits, and idle timeout.
- Client heartbeats/ping at a defined interval; server closes dead sessions. Do not use WebSocket ping as the only liveness check for billing/provider streams.
- Protocol version negotiated in `session.hello`; unsupported versions get `session.closed` with `VERSION_UNSUPPORTED`.
- Server is the only side that assigns turn IDs; client `speech.start` without an idle/completed state is rejected or treated as barge-in only when enabled.
- Never send provider API keys, raw prompts, other players' data, or hidden quest answers over the socket.

## 11. Idempotency and Retries

| Operation | Idempotency key | Behavior on repeat |
|---|---|---|
| Enter session | Client header; server key includes account + request | Return same active ticket/session if still valid; don't create duplicate session/seat |
| Travel | client key per travel request | Return same travel state/ticket; don't double-reserve destination |
| Reconnect | client attempt key | Return same ticket/connection while valid; don't duplicate reconnect charges/seats |
| Accept quest | client key + account + quest | Return same quest instance |
| Evidence submit | `evidence:{turn_id}` (internal) | Return previous result; don't double-advance |
| World event | `event_id` (internal) | Dedupe; return accepted/already processed |
| Reward grant | reward event unique key | Return existing ledger outcome |
| Report submit | optional `Idempotency-Key`; dedupe by reporter+target+context+short window | Return same report or a duplicate-reference, not multiple queue items for double-click |
| Voice token | optional; do not cache sensitive token long; new token okay if repeated but limit rate | Old token expiry/revocation policy applies |

## 12. Security and Privacy in APIs

- Authenticate every player endpoint; authorize object access by ownership (session, quest instance, conversation, report) not just by knowing an ID.
- Return 404 for resources the caller may not see, unless a 403 is required for an actionable UI state (e.g., forbidden voice mode).
- CORS: no browser-based public API consumption at pilot except possibly an account portal; keep allowed origins tight. This is a desktop game client.
- Do not include secrets/tokens in logs or error responses. Redact authorization headers, conversation tokens, tickets, refresh tokens, and `description` in generic logs.
- Validate/sanitize free-text fields (report descriptions, display names) for length, control characters, and XSS where rendered in operator UIs; never render user-supplied HTML.
- Rate-limit auth, OTP, guest creation, reports, conversation open, voice token, quest accepts, and social actions. Use IP + account/device dimensions.
- Money/purchases (if added): provider-hosted checkout, webhook signature verification, idempotent entitlement grants, never trust client-reported price/entitlement.
- Version/content: reject unsupported client builds for worlds; allow menu browsing/updating without entering. Do not expose internal instance endpoints/hostnames beyond the needed connect endpoint for that session.
- Internal APIs are not reachable from the public ingress; verify service identity on every call. Do not rely solely on "it's on a private network."

Full threat model and data protection: [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

## 13. Open API Decisions

1. Final identity provider and token flow (guest/email OIDC/PKCE), refresh token storage on Windows, and account portal/CORS choices.
2. Real-time quest progress delivery: WebSocket push vs polling vs piggyback on conversation WS. The API must not assume one; a polling fallback works for alpha.
3. Queueing for full shards: return retryable busy vs queue position; start simple, add queue for events if data demands.
4. Exact endpoint names/shapes in generated OpenAPI: this document is the contract intent; `contracts/openapi` is authoritative once frozen in Phase 1.
5. Party/friends/private rooms delivery timing; endpoints are sketched but can be deferred without affecting enter/quests/AI.
6. Localization resolution: server-localized text plus keys vs keys only; ensure one consistent approach across REST and WebSocket events.
7. Voice token placement/transport (header vs subprotocol vs query) per vendor/UE SDK constraints; keep out of logs.
8. Whether `reconnect_token` is a separate token or derived from session/auth; choose after threat modeling and client secure-storage design.
