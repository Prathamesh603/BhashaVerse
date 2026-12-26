# API Design

> **Implementation status (2026-12-26):** Not implemented. No HTTP or WebSocket API exists. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Interface baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md) · [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) · [DATABASE_DESIGN.md](DATABASE_DESIGN.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)

## 1. API Conventions

- **Base URL:** `https://api.<environment>.bhashaverse.example` (final domain TBD). Public routes use `/v1`; internal routes use `/internal/v1` on a private listener or authenticated service channel.
- **Transport:** HTTPS with TLS 1.2+ for REST. Real-time flows use secure WebSockets or WebRTC:
  - gameplay state and RPCs: Colyseus WSS room connection;
  - NPC dialogue: browser WebSocket to the FastAPI conversation gateway;
  - human voice: LiveKit WebRTC, with LiveKit signaling handled by the LiveKit SDK;
  - static assets: HTTPS CDN, not the API.
- **Versioning:** path major version for REST (`/v1`). Breaking changes require a new major version and a dual-support window. Additive fields are non-breaking. WebSocket protocols negotiate `protocolVersion` in their hello/join messages; unsupported clients receive a structured version error and update prompt.
- **Format:** JSON (`application/json`; `application/problem+json` for errors), UTF-8. Timestamps are ISO 8601 UTC with `Z`. IDs are opaque, prefixed strings such as `ses_...`, `inst_...`, `qst_...`, `conv_...`.
- **Field naming:** `snake_case` in REST JSON, consistent with the content schemas and database examples. Room-state and conversation protocol fields use `camelCase` where Colyseus/TypeScript schemas already do; the generated contract is authoritative for each protocol, not a mix within one message.
- **Authentication:** player REST calls use `Authorization: Bearer <access_token>`. Access tokens are short-lived JWTs (target 10–15 minutes) scoped to the account and client. Special-purpose operations use single-purpose tokens:
  - zone room join: opaque signed, single-use ticket passed as a Colyseus join option;
  - NPC conversation: short-lived, single-use conversation token bound to player + session + zone instance + NPC + conversation, sent in `session.hello` over WSS;
  - human voice: short-lived LiveKit JWT bound to participant identity and room grants;
  - service-to-service: mTLS or signed service tokens from secret storage plus network allow-list.
- **Browser token handling:** access tokens stay in memory. Refresh tokens are delivered in an `HttpOnly; Secure; SameSite=Lax` cookie scoped to the auth endpoints, not in `localStorage` or JavaScript-readable storage. Cookie-bearing state-changing requests require CSRF protection (same-site cookies plus an anti-CSRF header/token). Development clients may use a response body flow, but production browser guidance is the cookie flow. WebSocket tokens are never placed in query strings or logged.
- **Idempotency:** `Idempotency-Key` is required on retryable state-creating operations: enter, ticket refresh, travel, reconnect, accept quest, report submission, party/private-room creation, and purchase-like flows. Reusing a key returns the original result while its record is live. Idempotency keys are scoped to the authenticated account and route.
- **Correlation:** clients may send `X-Request-Id` (UUID); the server generates one if absent and returns it in the response and logs. `traceparent` is propagated through OpenTelemetry.
- **Localization:** `Accept-Language` plus explicit content `language_code` selects localized UI/errors as applicable. Quest, NPC, and content responses include resolved localized text for the requested language and stable keys for client fallback where defined by the content contract.
- **Pagination:** cursor-based `?limit=&cursor=` returning `{ "items": [...], "next_cursor": "..." }`. Default and maximum limits are route-specific and bounded.
- **Caching:** immutable asset manifests and localization packs may be cached by version/ETag. Player-specific responses are `Cache-Control: private, no-store`.
- **Rate limits:** per account, IP, route, and AI/voice budget. Responses return `429` with `Retry-After` and a stable error code. Guest creation, auth, reports, conversation starts, voice tokens, quest accepts, and social actions have tighter limits.
- **Contracts:** OpenAPI lives under `contracts/openapi`; JSON Schemas for content and WebSocket/game messages live under `contracts/`. CI checks generated types/examples and schema compatibility. Route handlers stay thin; Pydantic models validate requests and responses against the contract intent.

### 1.1 Error model

Errors follow an RFC 9457-style shape:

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

- `detail` is for developers and may be localized. The browser maps stable `code` values to localized user text.
- Never expose stack traces, SQL, provider messages, internal hostnames, or whether a forbidden resource exists. Use `404` where appropriate.
- Common codes: `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `WORLD_FULL`, `DESTINATION_FULL`, `TICKET_EXPIRED`, `RECONNECT_EXPIRED`, `VOICE_NOT_ALLOWED`, `VERSION_UNSUPPORTED`, `MAINTENANCE`, `DEPENDENCY_UNAVAILABLE`, `INTERNAL_ERROR`.

## 2. API Surface Overview

```mermaid
flowchart LR
    subgraph Browser["Browser client"]
        UI["DOM UI / game client"]
        RoomClient["Colyseus client"]
        ConvClient["Conversation WSS client"]
        VoiceClient["LiveKit WebRTC SDK"]
    end

    Platform["FastAPI platform API"]
    Realtime["Realtime service<br/>room ensure / tickets / registry"]
    Room["Colyseus zone room"]
    Gateway["AI conversation gateway"]
    LiveKit["LiveKit SFU"]

    UI -->|"HTTPS /v1"| Platform
    RoomClient -->|"WSS + ticket"| Room
    Room -->|"internal HTTPS"| Platform
    ConvClient -->|"WSS + conversation token"| Gateway
    Room -->|"internal create conversation"| Gateway
    VoiceClient -->|"WebRTC + LiveKit JWT"| LiveKit
    Platform -->|"server token / admin API"| LiveKit
    Platform -->|"internal HTTPS"| Realtime
    Realtime -->|"control"| Room
```

| Group | Prefix | Auth | Notes |
|---|---|---|---|
| Health/meta | `/v1/health/live`, `/v1/health/ready`, `/v1/meta` | None/public (limited) | Build versions, maintenance, minimum client, feature flags |
| Auth/account | `/v1/auth/*`, `/v1/account/*` | Public token endpoints; bearer for account | Guest, OTP/login, refresh, logout, delete/export, consent |
| Player profile/social | `/v1/me`, `/v1/parties`, `/v1/me/friends/*`, `/v1/me/blocks` | Player | Profile, languages/bands, settings, blocks, friends, parties |
| Worlds/content | `/v1/worlds`, `/v1/content/*` | Player/public as noted | Catalog, live shard population, zone content, localization |
| Sessions | `/v1/sessions/*` | Player | Enter, ticket refresh, travel, reconnect, leave, current state, active session |
| Quests | `/v1/quests/*`, `/v1/me/quests/*` | Player | Catalog, accept, view, hint, abandon, history, debrief |
| Progression | `/v1/me/progression`, `/v1/leaderboards` | Player | Summary, badges, streak, opt-in leaderboards |
| Conversations | `/v1/conversations/*`, WSS `/v1/ws/conversation` | Scoped conversation token | Open via zone `BeginInteraction`; close/feedback; WebSocket dialogue |
| Voice | `/v1/voice/*` | Player | Human voice only: LiveKit token, leave, private-call requests |
| Reports | `/v1/reports` | Player | Player-voice/AI/content/gameplay reports |
| Internal | `/internal/v1/*` | Service identity + network allow-list | Room registry, room events, AI evidence, moderation; never public |

## 3. Auth, Account, and Social Endpoints

### 3.1 Guest and login

| Method | Path | Purpose | Request | Response |
|---|---|---|---|---|
| POST | `/v1/auth/guest` | Create/recover a guest account with a server-issued device credential | `{device_id?, client_build}` or device cookie | `201` `{account_id, display_name, access_token, expires_in, token_type, is_guest}` plus refresh cookie |
| POST | `/v1/auth/email/otp/request` | Request email one-time code | `{email}` | `202` `{request_id, expires_in}`; no account enumeration |
| POST | `/v1/auth/email/otp/verify` | Verify code; create, link, or sign in | `{email, code, request_id}` | Access token + refresh cookie + account summary |
| POST | `/v1/auth/link` | Link an identity to a guest/current account without losing progress | `{provider, proof}` | Account summary and updated auth tokens |
| POST | `/v1/auth/refresh` | Rotate refresh token from HttpOnly cookie | No body (cookie) + CSRF header | New access token and rotated refresh cookie; reuse revokes the token family |
| POST | `/v1/auth/logout` | Revoke current session/token family | No body or `{all_devices?: true}` | `204`; clears refresh cookie |
| GET | `/v1/me` | Current account/profile summary | — | `{account_id, display_name, locale, timezone, is_guest, roles[], flags, profile...}` |

Guest accounts are real accounts with quota limits. Do not grant unlimited AI or voice access to anonymous devices. Guest creation and guest upgrade paths are rate-limited and abuse-monitored. Final identity provider (email OTP vs OIDC with PKCE) is a Phase 1 decision; the API keeps access tokens opaque and rotates refresh tokens on every use.

### 3.2 Account lifecycle

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/v1/account/consents` | Current consent states and policy versions | Includes `ai_voice_processing`, `human_voice`, `telemetry`, etc. |
| PUT | `/v1/account/consents/{consent_type}` | Grant/revoke a consent | `{granted, policy_version, source}`; history recorded; required consents gate AI voice/human voice |
| POST | `/v1/account/export` | Request data export | `202` `{request_id, status}`; delivered by signed URL/email link per policy |
| GET | `/v1/account/export/{request_id}` | Check export status | Returns expiry and signed download URL when ready |
| POST | `/v1/account/delete` | Request account deletion | `{reason?}`; pending status, grace window, idempotent |
| GET | `/v1/account/deletion` | Check/cancel pending deletion | Per policy; deletion finalization is asynchronous |
| DELETE | `/v1/account/deletion` | Cancel pending deletion within grace | Only if no legal hold prevents it |

Account deletion revokes auth sessions, room tickets, conversation tokens, and voice tokens, and schedules durable data deletion/anonymization under the retention policy in [DATABASE_DESIGN.md](DATABASE_DESIGN.md) and [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

### 3.3 Profile, languages, and settings

| Method | Path | Purpose | Notes |
|---|---|---|---|
| PATCH | `/v1/me` | Update display name, locale, timezone | Validate display name, reserved names, length; return updated profile |
| GET | `/v1/me/languages` | List language tracks | Band, XP summary, active flag per language |
| PUT | `/v1/me/languages/{language_code}` | Set/update band for a language | `{learning_band: "L1"}`; never auto-lower without explicit action; language must be supported |
| GET | `/v1/me/settings` | Get client/gameplay/privacy settings | Captions, gloss, voice opt-in, push-to-talk mode, telemetry opt-in, reduced motion |
| PATCH | `/v1/me/settings` | Update settings | Validation; some values require matching consent records |
| GET | `/v1/me/blocks` | List blocked accounts | Cursor paginated |
| POST | `/v1/me/blocks` | Block an account | `{account_id, reason_code?}`; idempotent; affects social, matching, and voice visibility |
| DELETE | `/v1/me/blocks/{account_id}` | Unblock | Idempotent |
| GET | `/v1/me/friends` | List friends and pending requests | Presence summary only when allowed |
| POST | `/v1/me/friends/requests` | Send friend request | `{to_account_id}`; block/consent checks; rate-limited |
| POST | `/v1/me/friends/requests/{request_id}/accept` | Accept friend request | Creates friendship and notifies |
| DELETE | `/v1/me/friends/{account_id}` | Remove friend / decline request | Idempotent |

### 3.4 Parties and private rooms (alpha-later unless needed for events)

| Method | Path | Purpose | Notes |
|---|---|---|---|
| POST | `/v1/parties` | Create a party | `{world_id, max_size?}`; creator becomes leader |
| GET | `/v1/parties/{party_id}` | Party summary | Members, leader, join code if permitted |
| POST | `/v1/parties/{party_id}/invites` | Invite a player or create an invite code | `{account_id?}` or code policy; permission checks |
| POST | `/v1/parties/{party_id}/join` | Join party by invite/code | Capacity and block checks |
| DELETE | `/v1/parties/{party_id}/members/{account_id}` | Leave or kick member | Self-leave or leader kick |
| DELETE | `/v1/parties/{party_id}` | Disband party | Leader only |
| POST | `/v1/private-rooms` | Create a host-owned private zone/shard room | `{world_id, zone_key?, max_size, settings?}`; returns join code once |
| POST | `/v1/private-rooms/join` | Join by code | `{join_code}`; returns room metadata; does not bypass moderation |
| DELETE | `/v1/private-rooms/{room_id}/members/{account_id}` | Kick member or self-leave | Host controls kick; audit record stored |

Party and private-room schema is reserved now, but first playable does not depend on social features. Private-room voice uses the LiveKit room-name scheme in [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md); host actions are validated server-side.

## 4. World, Shard, and Content Catalog

| Method | Path | Purpose | Response highlights |
|---|---|---|---|
| GET | `/v1/meta` | Client bootstrap/meta | `{api_version, min_client_build, content_manifest_version, maintenance, feature_flags, browser_support}` |
| GET | `/v1/worlds` | List available worlds (city × language) | `{worlds: [{id, city, language_code, display_name, display_name_key, status, zones[], regions[]}]}` |
| GET | `/v1/worlds/{world_id}` | World detail | Zones, status, regions, capacity hints |
| GET | `/v1/worlds/{world_id}/shards` | Live shard browser | Query `region`, `zone`; aggregate per-zone `players`, `capacity_soft`, `capacity_hard`, `available_seats`, `health`; friend presence only where permitted |
| GET | `/v1/worlds/{world_id}/zones` | Zones in world | Display names/keys, enabled status, portals, recommended quests, load manifest version |
| GET | `/v1/me/quests/available` | Available quests for player/world/language | Query `world_id`, `zone`, `language`; filtered by prerequisites; cards only |
| GET | `/v1/content/manifest` | Versioned content manifest | Current content version, zone/quest/NPC revisions, asset chunk hashes, required locale packs, cache hints |
| GET | `/v1/content/localizations/{locale}` | Localized strings for a locale/version | Versioned, cacheable, ETag; fallback metadata |

**Population privacy:** expose aggregate counts and health, not identities, unless a friend/party relationship permits presence. Estimated latency is a client-side hint and is never a guarantee.

## 5. Session and Ticket Endpoints

### 5.1 Enter world

`POST /v1/sessions/enter` — requires `Idempotency-Key`.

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

`mode` is one of `quick_play`, `shard`, `private_room`, or `party`. `preferred_shard_id` is used only when the client explicitly selected a shard. The platform selects a healthy shard, asks the realtime service to ensure the zone room, reserves a seat atomically through Redis, records the reservation/ticket metadata in PostgreSQL, and signs a single-use ticket.

**Response `201` (or `200` on idempotent replay):**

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
    "transport": "colyseus",
    "endpoint": "wss://realtime-...bhashaverse.example",
    "room_id": "room_...",
    "instance_id": "inst_...",
    "ticket": "<opaque signed ticket>",
    "expires_at": "2026-12-25T10:02:00Z",
    "protocol_version": 1
  },
  "reconnect_token": "<opaque session-bound token>",
  "voice": {
    "eligible": true,
    "token_endpoint": "/v1/voice/token"
  }
}
```

The browser connects with the Colyseus client using `endpoint`, `room_id`, and `ticket` as a join option. It must connect before `ticket.expires_at`. If the ticket expires or is lost, the client calls `POST /v1/sessions/{session_id}/ticket` while the seat reservation is still current; otherwise it calls enter again. Tickets are never put in query strings or logs.

**Errors:**

- `409 WORLD_FULL` — no shard/zone capacity, with `alternatives: [{world_id, shard_id?, zone_key?}]` or `retry_after_seconds`.
- `409 PARTY_PLACEMENT_FAILED` — capacity/placement failure; do not silently place only part of a party.
- `409 PRIVATE_ROOM_CLOSED` / `409 PRIVATE_ROOM_FULL` — private-room join failure.
- `426 VERSION_UNSUPPORTED` — returns `min_client_build` and `required_content_version`.
- `409 ACCOUNT_SANCTIONED` — generic scope/expiry for UI.
- `403 VOICE_NOT_ALLOWED` never blocks entering a world; voice eligibility is a separate field.

**Queue behavior (optional):** if all shards are full and queueing is enabled for events, return `202 Accepted` with `{queue_id, position_estimate?, poll_after_ms}`. The client polls `GET /v1/sessions/queue/{queue_id}`. At alpha, a simple `409 WORLD_FULL` with alternatives is acceptable. Do not hold HTTP requests open indefinitely.

### 5.2 Session operations

| Method | Path | Purpose | Request | Response / Notes |
|---|---|---|---|---|
| POST | `/v1/sessions/{session_id}/ticket` | Reissue a ticket for the current reserved seat/room | `{}` + `Idempotency-Key` | Same `connection` shape; only while reservation is current and room is active; rate-limited |
| POST | `/v1/sessions/{session_id}/travel` | Travel to another zone via portal | `{portal_id, target_zone_key?, preferred_shard_id?, idempotency_key?}` + `Idempotency-Key` | `200/202` `{travel_id, status, target: {instance_id, room_id, endpoint, ticket, expires_at}, loading: {...}}`; `409 DESTINATION_FULL` or `409 TRAVEL_NOT_AVAILABLE` preserve the source session |
| POST | `/v1/sessions/{session_id}/reconnect` | Reconnect after a dropped WebSocket | `{reconnect_token, previous_seat_id?, last_known_instance_id?}` + `Idempotency-Key` | `200` `session` + `connection` shape; may return `409 RECONNECT_EXPIRED` with options to enter another shard without losing durable progress |
| POST | `/v1/sessions/{session_id}/leave` | Leave world/room | `{}` | `204`; idempotent; revokes active tickets and requests voice disconnect |
| GET | `/v1/sessions/{session_id}` | Current session state for resync | — | Session summary, current zone/instance, reconnection state; no ticket unless freshly issued |
| GET | `/v1/sessions/active` | Active session for the current account | — | `{session: ...}` or `204`; used at startup to offer reconnect |
| POST | `/v1/sessions/{session_id}/heartbeat` | Optional lobby/queue heartbeat only | `{}` | Not used for in-zone movement; room presence handles that |

**Reconnect token:** returned on enter and rotated after a successful reconnect. It is bound to the player/session, is not the access token, and never appears in other players' state or logs. Reconnect succeeds only while the room still retains the seat/grace window or the platform can offer a replacement. Expired reconnect means a fresh enter; durable quest and progression state is unaffected.

**Travel:** the source room remains the player's room until the destination reservation and ticket are issued. During the loading screen the client may finish leaving the source room and then joins the destination room with `joinById`; the server-side transition is idempotent. If the destination join fails, the platform resolves to the source or a safe replacement without double seats.

**Internal room callbacks (examples):**

- `POST /internal/v1/rooms/ensure` — platform → realtime service: ensure a room for `(shard_id, zone_id)`, return `instance_id`, `room_id`, `endpoint`, `capacity`.
- `POST /internal/v1/rooms/reserve-seat` — platform → realtime service: atomically reserve capacity for a session; returns reservation ID and expiry.
- `POST /internal/v1/rooms/drain` — platform/orchestrator → realtime service: stop admissions, notify clients, provide replacement path.
- `POST /internal/v1/rooms/kick` — platform/moderation → realtime service: remove a participant with a reason.
- `GET /internal/v1/rooms/registry` / `GET /internal/v1/rooms/health` — capacity, heartbeat, and build status.
- `POST /internal/v1/sessions/{session_id}/zone-events` — room → platform: `player.joined`, `player.left`, `player.disconnected`, `player.entered_area`, `npc.interaction_started`, `npc.interaction_ended`, world triggers. Authenticated by room/service identity and idempotent by `event_id`.

## 6. Quest and Progression Endpoints

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/v1/quests/{quest_id}` | Quest definition/card | Localized; includes player-facing objectives, not hidden evaluator facts or thresholds |
| GET | `/v1/me/quests/available` | Available quests | Filter `world_id`, `zone_key`, `language`; prerequisites and active content version |
| POST | `/v1/quests/{quest_id}/instances` | Accept/start quest | `{world_id, zone_key, language_code}` + `Idempotency-Key`; `201` quest view; `409 QUEST_ALREADY_ACTIVE`, `409 PREREQUISITES_NOT_MET`, `422 UNSUPPORTED_LANGUAGE` |
| GET | `/v1/me/quests` | Player's quests | Filter `status`, `language`, `zone`; cursor pagination |
| GET | `/v1/me/quests/{instance_id}` | Full quest view | Status, objectives, progress, available hints, legitimately visible parameters, rewards |
| POST | `/v1/me/quests/{instance_id}/hints` | Request next hint level | Rate-limited; never jumps to the exact answer earlier than authored policy |
| POST | `/v1/me/quests/{instance_id}/abandon` | Abandon quest | Idempotent; updates status; already-earned rewards are not clawed back |
| GET | `/v1/me/quests/{instance_id}/debrief` | Completion debrief | Only when completed; localized; phrases used plus one suggestion |
| POST | `/v1/me/quests/{instance_id}/replay` | Start a replay instance | Optional; returns a new instance under the repeat policy |
| GET | `/v1/me/quests/{instance_id}/events` | Poll progress events fallback | `?after=cursor`; room/WebSocket push is preferred; quest view remains the source of truth |
| GET | `/v1/me/progression` | Progression summary | Query `language`; XP, level, badges, streak, daily challenge |
| GET | `/v1/leaderboards` | Opt-in leaderboard | Query `language`, `scope`, `period`; no sensitive fields; only aggregated ranks/aliases |

**Quest view shape (player-facing):**

```json
{
  "id": "qst_...",
  "quest_id": "station.find_your_platform",
  "version": "1.0.0",
  "language_code": "kn-IN",
  "status": "active",
  "title": "ನಿಮ್ಮ ಪ್ಲಾಟ್ಫಾರ್ಮ್ ಹುಡುಕಿ",
  "summary": "ಟಿಕೆಟ್ ಪಡೆದು ಸರಿಯಾದ ಪ್ಲಾಟ್ಫಾರ್ಮ್ ತಲುಪಿ.",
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

Do not include hidden fact definitions, evaluator thresholds, prompts, or other players' data. Parameters must be marked in content as `visible_from_start`, `revealed_by_objective`, or `hidden_gameplay_only`; answer-bearing values stay redacted or pending until the player legitimately learns them in-world. Completion and XP are server-authoritative. There is no public endpoint to mark objectives complete or submit evidence from the browser.

## 7. Conversation and Voice Endpoints

### 7.1 NPC conversation

There is **no public endpoint to create an arbitrary conversation**. A conversation starts from an in-world interaction validated by the Colyseus zone room.

**BeginInteraction flow (game message, not public REST):**

1. The browser sends a zone-room RPC `BeginInteraction(npc_actor_id)`.
2. The room validates distance, line of sight, NPC availability, player state, cooldown, and one-active-conversation policy.
3. The room calls the internal AI gateway: `POST /internal/v1/conversations` with `{player_id, session_id, zone_instance_id, npc_actor_id, npc_definition_id, zone_key, area, language_code}`.
4. The gateway returns `conversation_id`, `token`, `ws_url`, `expires_at`, protocol version, and minimal NPC presentation metadata.
5. The room returns that payload to that player only as the RPC result. Other clients see only the NPC's busy/speaking state.
6. The browser opens the conversation WebSocket and sends the token in `session.hello`.

The gateway records the conversation as `opening` until the client connects; it expires if unused. Each player has one active NPC conversation by default. Starting a new one closes/invalidates the prior one after a short grace. `EndInteraction` or leaving/travel causes the room to call `POST /internal/v1/conversations/{conversation_id}/close`, cancelling provider streams and closing the socket. A client socket close is validated against the conversation binding.

| Method | Path | Purpose | Notes |
|---|---|---|---|
| POST | `/v1/conversations/{conversation_id}/close` | Client asks to close conversation | Idempotent; gateway also closes on room end/disconnect |
| POST | `/v1/conversations/{conversation_id}/feedback` | Optional rating/flag on an NPC reply | `{turn_id, rating: "up"|"down"|"flag", reason_code?, comment?}`; rate-limited; flagged items create quality/moderation records |
| WSS | `/v1/ws/conversation` | Conversation gateway | Connect without a token in the URL; first message is `session.hello` with the scoped conversation token; see [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) for full protocol |

Conversation tokens are short-lived, single-use for connection, and bound to `player + session + zone_instance + npc + conversation_id`. Reconnect is a new conversation with a fresh token; completed turns are not replayed and in-flight turns never survive. Provider keys, raw prompts, hidden evaluator facts, and other players' data never reach the browser.

### 7.2 Human voice (LiveKit)

| Method | Path | Purpose | Request | Response |
|---|---|---|---|---|
| POST | `/v1/voice/token` | Get a scoped LiveKit join token | `{session_id, mode: "proximity"|"party"|"private"|"private_room", party_id?, private_room_id?, conversation_request_id?, idempotency_key?}` | `{provider: "livekit", url, room_name, token, identity, participant_name, expires_at, mode, spatial, constraints}` |
| POST | `/v1/voice/leave` | Best-effort leave/release from voice channel | `{session_id, room_name?}` | `204`; idempotent; client must also disconnect from LiveKit |
| POST | `/v1/me/private-conversations` | Request a private 1:1 voice/chat channel | `{target_account_id}` | `201` `{request_id, status: "pending"}`; target accepts/declines |
| POST | `/v1/me/private-conversations/{request_id}/accept` | Accept private conversation request | `{}` | `200` `{request_id, status: "accepted", expires_at}`; both users may now request `mode=private` token |
| DELETE | `/v1/me/private-conversations/{request_id}` | Decline or end private request | — | `204`; revokes eligibility for future tokens |

**Validation:** before minting a LiveKit token, the platform checks that the player is admitted to the zone instance, has `human_voice` consent, is not voice-suspended, the mode is allowed, and for private/party modes the target membership or accepted request exists. The LiveKit room name is derived server-side from the zone instance, party, private room, or private conversation request; the browser cannot choose an arbitrary room. LiveKit tokens grant only the publish/subscribe capabilities needed for that mode and are short-lived.

Return `403 VOICE_NOT_ALLOWED` with a stable reason for UI. Voice failure never breaks the zone connection or NPC conversations. LiveKit webhooks are handled server-side under `/internal/v1/webhooks/livekit` with signature verification, replay protection, and audit logging.

**Private 1:1:** requesting a `mode=private` token without an accepted private-conversation request is rejected. Do not allow unsolicited private audio channels.

### 7.3 Reports

`POST /v1/reports`

```json
{
  "category": "harassment",
  "reported_account_id": "ply_...",
  "context": {
    "type": "human_voice",
    "session_id": "ses_...",
    "zone_instance_id": "inst_...",
    "room_name": "zi:inst_...:proximity",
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

Response `201` `{report_id, status: "received", priority_hint?}`. Never return moderation details about the reported player. Resolve context references against the authenticated reporter's own session/conversation history; do not accept forged references to other players' sessions. `context.type` is one of `human_voice`, `npc_dialogue`, `text`, `gameplay`, or `profile`. For NPC dialogue, capture `conversation_id`/`turn_id` and the NPC definition from the reporter's own conversation; no `reported_account_id` is required.

Rate-limit reports and dedupe identical submissions by reporter + target + context over a short window. Reporting does not reveal immediate action taken beyond "received"; optional generic follow-up requires privacy review.

## 8. Internal Service API (Non-Public)

Internal routes are served on an internal listener/network or protected by mTLS/service identity plus network allow-list. Authorization is enforced at the route/service layer, not only by network placement. Events carry `event_id`, `occurred_at`, `schema_version`, `correlation_id`, and `causation_id`, and are idempotent.

| Method | Path | Caller → Callee | Purpose |
|---|---|---|---|
| POST | `/internal/v1/rooms/ensure` | Platform sessions → Realtime service | Ensure a zone room for `(shard_id, zone_id)`; return `instance_id`, `room_id`, endpoint, capacity; idempotent |
| POST | `/internal/v1/rooms/reserve-seat` | Platform sessions → Realtime service | Atomically reserve/release a seat for a session; returns reservation TTL |
| POST | `/internal/v1/rooms/drain` | Platform/orchestrator → Realtime service | Stop admissions, notify clients, drain with deadline/reason |
| POST | `/internal/v1/rooms/kick` | Platform moderation/admin → Realtime service | Remove a participant with a reason; audited |
| GET | `/internal/v1/rooms/registry`, `/health` | Platform/ops → Realtime service | Room registry, capacity, heartbeat, build/health |
| POST | `/internal/v1/sessions/{session_id}/zone-events` | Zone room → Platform | Player joined/left/disconnected/area entered/NPC interaction start-end/world trigger events |
| GET | `/internal/v1/sessions/{session_id}/quest-context` | Zone room / AI gateway → Quest module | Minimal active-quest context for NPC interaction; not the answer key |
| POST | `/internal/v1/conversations` | Zone room → AI gateway | Open a conversation after validated `BeginInteraction`; returns scoped token and WS URL |
| POST | `/internal/v1/conversations/{conversation_id}/close` | Zone room / client action → AI gateway | Cancel streams and close conversation with reason |
| POST | `/internal/v1/quests/{instance_id}/evidence` | AI gateway → Quest module | Submit evaluator evidence batch with idempotency key `evidence:{turn_id}`; returns accepted/rejected |
| POST | `/internal/v1/quests/{instance_id}/world-events` | Zone room → Quest module | Submit typed world event (trigger, item, portal); idempotent by `event_id` |
| POST | `/internal/v1/webhooks/livekit` | LiveKit → Platform | Voice room/participant webhooks with signature verification and replay protection |
| POST | `/internal/v1/voice/moderation/actions` | Platform moderation → Voice adapter | Mute/kick/remove participant and revoke tokens; audited |

The room server never awards XP or marks quests complete in Postgres. It emits events/evidence to the platform's authenticated internal API; only the quest/progression modules commit durable state and return authoritative results.

## 9. WebSocket Protocol Summary

### 9.1 Colyseus zone room WebSocket

**Connection:** use the returned endpoint and Colyseus `joinById(room_id, options)` where `options` includes `{ ticket, client_build, protocol_version }`. Do not put the ticket in the URL; the room's `onAuth` validates signature, audience/room/instance, expiry, single-use nonce, player/session binding, sanctions, and capacity.

**State schema (high level):**

| State | Fields | Notes |
|---|---|---|
| Room state | `instance_id`, `zone_key`, `protocol_version`, `tick`, `server_time_ms`, `phase` | Static/metadata; state changes through deterministic room logic |
| Players map | `session_id`/player key; `display_name`, position, yaw, animation state, movement flags, speaking/muted indicators, quest marker hints | Position/rotation are server-authoritative; do not include private profile fields |
| NPC actors | `npc_actor_id`, `npc_definition_id`, position, yaw, animation state, `busy`, `speaking` | AI internals, prompts, tokens, and transcripts are never in room state |
| World objects | Door/portal/seat/ticket-machine/departure-board state and interaction availability | Derived from deterministic zone scripts and scheduled updates |
| Zone events | Low-rate public event feed only as needed | No hidden quest facts or other players' private evidence |

**Client → server messages:**

| Message | Shape | Notes |
|---|---|---|
| `input` | `{seq, dt_ms, move_x, move_z, yaw, buttons}` | Continuous movement intent at up to 30 Hz; server clamps delta and speed; `buttons` bitmask for sprint/crouch/jump/interact intent |
| `rpc` | `{rpc_id, name, args}` | Reliable discrete actions with request IDs; examples: `BeginInteraction {npc_actor_id}`, `EndInteraction {conversation_id}`, `Interact {object_id}` |
| `ping` | `{client_time_ms}` | Application-level liveness/latency measurement; transport ping is separate |

**Server → client messages:**

| Message | Shape | Notes |
|---|---|---|
| schema patches | Colyseus state sync | Ordered per connection; clients interpolate remote entities and reconcile own movement |
| `rpc_result` | `{rpc_id, ok, result?, error?}` | Correlated to `rpc_id`; repeated RPCs are idempotent or rejected with a stable code |
| `room_event` | `{event_id, type, payload}` | Examples: `interaction.ended`, `conversation.closed`, `room_notice`, `kicked`, `quest.hint_available` |
| `pong` | `{client_time_ms, server_time_ms}` | Latency estimate |

The conversation token/WS URL is returned through the `rpc_result` for `BeginInteraction` to the requesting player only. It is never broadcast in room state. Movement inputs are rate-limited and validated server-side; the browser never sends authoritative positions. Interaction RPCs are validated for distance, line of sight, availability, and cooldown in the Rapier-backed room. The room-tick, movement validation, ticket, and LiveKit details are in [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md).

### 9.2 Conversation WebSocket

Full message list, binary audio framing, and turn-state rules are in [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md). Implementation rules:

- Connect with WSS/TLS only. Do not put the conversation token in the URL query string; send it in the first `session.hello` message, which must arrive within a short connection timeout.
- Messages are JSON control frames plus binary audio frames (client PCM16LE 16 kHz mono; server audio format negotiated in `session.ready`/`npc.audio.format`). No base64 audio.
- Enforce maximum message/frame size, per-session rate limits, one active turn, and idle/turn-count/session-duration timeouts.
- The gateway owns turn IDs and state transitions; the client cannot create turns in invalid states or forge transcripts/evidence.
- Never send provider keys, raw prompts, other players' data, or hidden quest answers over the socket.
- Provider errors are mapped to stable client error codes; raw errors and stack traces are never forwarded.
- Reconnect is a new conversation with a fresh token; in-flight turns are discarded and completed turns are not replayed.

## 10. Idempotency and Retries

| Operation | Idempotency key | Behavior on repeat |
|---|---|---|
| Enter session | Client header, scoped to account + request | Return same active session/ticket while valid; no duplicate session/seat |
| Ticket refresh | Client header + session + current reservation | Return same valid ticket or freshly signed ticket for the same reservation; no extra seat |
| Travel | Client key per travel request | Return same travel state/ticket; no double destination reservation |
| Reconnect | Client attempt key + session | Return same ticket/connection while valid; no duplicate seat |
| Accept quest | Client key + account + quest | Return same quest instance |
| Evidence submit | `evidence:{turn_id}` (internal) | Return previous result; never double-advance |
| World event | `event_id` (internal) | Dedupe; return accepted/already processed |
| Reward grant | Unique reward event key | Return existing ledger outcome |
| Report submit | Optional `Idempotency-Key`; dedupe by reporter+target+context+window | Return existing report or duplicate reference |
| Voice token | Optional; rate-limited; short-lived token may be reissued | Do not cache sensitive tokens beyond their lifetime; old token expiry/revocation policy applies |
| Room join | Single-use ticket `jti` | Second use is rejected; reconnect requires a new ticket |

Client retry policy: retry safe reads and idempotent writes with exponential backoff and jitter only on network errors/5xx/timeouts with a bounded attempt count. Never retry non-idempotent writes without an idempotency key. For WebSocket disconnects, show reconnect UI and obtain fresh tickets/tokens; do not blindly re-send in-flight RPCs after the room notices a disconnect unless the server confirms idempotent handling.

## 11. Security and Privacy in APIs

- Authenticate every player endpoint. Authorize object access by ownership/membership (session, quest instance, conversation, report, party, private room), not merely by knowing an ID. Return 404 where hiding existence is appropriate; use 403 only for actionable UI states such as voice not allowed.
- **Browser CORS:** allow only explicit HTTPS origins for the web app and account portal; no `Access-Control-Allow-Origin: *` for credentialed endpoints. Allow `Authorization`, `Content-Type`, `Idempotency-Key`, `X-Request-Id`, and CSRF headers only. Enable credentials only on routes that use the refresh cookie, with `SameSite` cookie settings and CSRF defenses.
- **CSP and headers:** the static app is served with a strict CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, and frame-ancestors restrictions; the API returns no HTML. Full policy is in [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).
- **WebSocket hardening:** verify `Origin` on browser WebSocket handshakes against the allowed app origins; authenticate via ticket/token in protocol messages or Colyseus options, not URL query strings; enforce connection/rate/message-size limits and idle timeouts; never reflect untrusted input into broadcasts without sanitization.
- Do not include secrets, access/refresh tokens, room tickets, conversation tokens, LiveKit JWTs, or provider responses in logs or error responses. Redact `Authorization`, `Cookie`, `ticket`, `token`, `reconnect_token`, and free-text report descriptions in generic logs.
- Validate and sanitize free-text fields (report descriptions, display names, private-room names) for length, control characters, and script injection. React escapes text by default; never use untrusted HTML or `dangerouslySetInnerHTML` for user content. Operator UIs must also render untrusted text safely.
- Rate-limit auth, OTP, guest creation, ticket refresh, reports, conversation starts, voice token issuance, quest accepts, party/private-room operations, and social actions. Use IP + account/device dimensions and Redis-backed counters.
- Purchases, if added: provider-hosted checkout, verified webhook signatures, idempotent entitlement grants, never trust client-reported price or entitlement.
- Version checks: reject unsupported client builds for live rooms with a clear update path; allow menu browsing and content/update loading without entering a world. Do not expose internal instance hostnames/endpoints beyond the WSS endpoint required for the player's own session.
- Internal APIs are not reachable from public ingress. Verify service identity on every call, enforce least privilege per service, rotate signing keys and LiveKit secrets, and audit moderation/admin actions.

Full threat model, privacy, and data protection: [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md). Durable ticket/session tables and Redis keys: [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

## 12. Open API Decisions

1. Final identity provider and token flow (guest/email OTP/OIDC with PKCE), exact refresh-cookie domain/path, CSRF token mechanism, and account portal origin.
2. Exact naming/shape in generated OpenAPI once frozen in Phase 1; this document is contract intent, not the final machine schema. All examples are illustrative.
3. Real-time quest progress delivery: room event push, conversation WebSocket event, REST polling, or a combination. Quest view remains authoritative; polling is a fallback.
4. Queueing for full shards: retryable busy vs queue position. Start simple; add queue only for events or measured demand.
5. Party/friends/private-room endpoint timing and the private 1:1 request shape; the sketched endpoints can be deferred without affecting enter/quests/AI.
6. Localization resolution: server-localized text plus keys vs keys only; keep one consistent approach across REST, room events, conversation messages, and content manifests.
7. Whether `reconnect_token` is a separate opaque token or derived from session auth; decide after threat modeling and browser token-storage review.
8. Final Colyseus message names and whether discrete RPCs use one `rpc` envelope or named message types; freeze in `contracts/` before Phase 6 and version them with the room protocol.
9. Whether a client-side ticket refresh endpoint is needed before public alpha or whether enter/reconnect covers all retry cases; measure expired-ticket failures.
10. Voice channel membership endpoint needs: prefer LiveKit participant metadata/state for nameplates and avoid exposing blocked users' presence through a REST roster.
