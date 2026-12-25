# Multiplayer Architecture

> Status: Architecture baseline · Research snapshot: 2026-12-25
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [TECH_STACK.md](TECH_STACK.md) · [API_DESIGN.md](API_DESIGN.md) · [DEPLOYMENT_ARCHITECTURE.md](DEPLOYMENT_ARCHITECTURE.md)

## 1. Goals and Constraints

BhashaVerse is a **social, cooperative immersion world**, not a competitive action game. Multiplayer must make a place feel inhabited, let real learners talk and practice together, and stay understandable when networks are imperfect.

| Goal | Implication |
|---|---|
| Natural shared presence | 24–40 players per zone by hypothesis; smooth movement at 80–150 ms RTT; readable avatars and names |
| Correct game truth | UE5 dedicated servers are authoritative for movement, interaction ranges, doors, role NPC state, triggers |
| Fast, simple join | One platform enter call selects a shard/zone, reserves a seat, returns a short-lived ticket + endpoint |
| No lost progress | Quests, XP, and inventory live in Postgres; reconnecting to a new zone instance never loses progress |
| Explicit zone travel | Loading screens between zones; sub-areas stream inside a zone |
| Human voice is separate and opt-in | Vivox v1 behind a `HumanVoiceProvider`; never mixed with AI NPC audio |
| Low-ops pilot | Containerized zone servers on a few VMs, manual/pre-warmed capacity, Agones later at measured triggers |

**Non-goals for MVP:** seamless city streaming, 100+ player battles, player-hosted listen servers in production, cross-region reconnects, voice chat for large groups, in-game UGC, or deterministic lockstep.

## 2. Topology

```mermaid
flowchart TB
    subgraph Client["UE5 Windows client"]
        Game["Gameplay connection<br/>UE UDP"]
        Voice["Vivox SDK<br/>positional voice"]
        API["HTTP/WS client"]
    end

    subgraph Platform["Platform — FastAPI"]
        Sess["Session service<br/>enter, travel, reconnect"]
        Redis[("Redis<br/>capacity, reservations, queues")]
        PG[("PostgreSQL<br/>sessions, quests, audit")]
        Dir["World / shard directory<br/>zone instance registry"]
    end

    subgraph Orchestration["Zone orchestration"]
        Orch["Instance orchestrator<br/>start, drain, health"]
        Registry["Instance registry<br/>endpoint, zone, state, load"]
    end

    subgraph Shard["Logical shard — bengaluru-kn-01"]
        Z1["Zone server<br/>Railway Station<br/>capacity 40"]
        Z2["Zone server<br/>Cafe<br/>capacity 24"]
        Z3["Zone server<br/>Hospital<br/>capacity 24"]
    end

    subgraph VoiceVendor["Voice vendor"]
        VC["Vivox positional channels"]
    end

    Game <-->|"replication + RPCs"| Z1
    Game <-->|"replication + RPCs"| Z2
    API --> Sess
    Sess --> Redis
    Sess --> PG
    Sess --> Dir
    Dir --> Registry
    Sess -->|"allocate/reserve"| Orch --> Z1
    Orch --> Z2
    Orch --> Z3
    Z1 -->|"heartbeat, capacity, events"| Platform
    Z2 --> Platform
    Voice <-->|"proximity audio"| VC
    API -->|"voice token"| Sess
    Sess -->|"token scoped to zone instance"| VC
```

### Key terms

| Term | Meaning |
|---|---|
| **World** | City + target language variant, e.g. `bengaluru-kn` |
| **Shard** | A logical copy of a world. For pilot, one shard has one live instance per enabled zone. When a zone approaches its soft cap, a new shard is created rather than adding a second instance of that zone inside the same shard. |
| **Zone instance** | One UE5 dedicated server process for one zone in one shard |
| **Seat** | A player slot reserved in a zone instance, with a TTL, owned by a session |
| **Session** | One player's presence in a shard, with a current zone, seat, session ID, and reconnect state |
| **Party** | A small group (e.g., up to 4 or 8) that tries to enter/travel together |
| **Private room** | A host-controlled shard/zone instance joinable by invite code, with its own capacity and moderation controls |
| **Ticket** | Short-lived signed token proving a player may connect to a specific zone instance for a specific session/seat |

### Why one live zone instance per shard at pilot

Having one live instance per zone per shard keeps zone travel predictable: a player in `bengaluru-kn-01` who travels from the station to the café lands in the café instance of the same shard. It also keeps social density measurable. If a zone is full, the platform creates a new shard with fresh zone instances; players who have friends in the old shard can wait for a seat or choose the friends' shard when it has capacity. A future "overflow instance" could be added inside a shard for high-population events, but that is not needed for alpha.

## 3. Core Lifecycles

### 3.1 Entering a world

1. Client calls `POST /v1/sessions/enter` with target world, optional zone ID, party ID, selected shard/region, and idempotency key.
2. Session service validates the player, entitlement, sanctions, client build version, and zone availability.
3. It selects a shard:
   - If the player supplied a shard and it has a free seat in the target zone, use it.
   - Party flow: try to reserve seats in the party leader's selected shard/zone; if insufficient capacity, return a clear error with alternatives rather than splitting silently.
   - Quick Play: filter by region, build compatibility, soft cap, and health; prefer shards with friends/party and lower population imbalance; score by region latency estimate.
4. It reserves a seat in Redis (`seat:{instanceId}:{playerId}`, TTL, plus a capacity counter). The reservation is short-lived until the player connects.
5. If no healthy instance exists for the selected shard/zone (e.g., pre-warmed spare not ready), the session service asks the orchestrator to allocate one. Allocation has a timeout; the client gets a `queued` state or a retryable error, not an indefinite spinner.
6. The service signs a zone ticket and returns `{sessionId, zoneInstanceId, endpoint, ticket, expiresAt, shardId}`. It writes a session/enter audit row in Postgres.
7. Client connects to the zone server and presents the ticket. The server validates signature, audience (instance), expiry, player/session binding, and consumes the one-time nonce.
8. On success, the server checks capacity and live member state, spawns/reconnects the pawn, and reports `player.joined` to the platform. The client requests a Vivox token only after admission if voice is enabled.

### 3.2 Zone travel

Major zone changes are **leave old server, load, join new server**. There is no cross-server seamless handoff in v1.

1. Player interacts with a portal that targets another zone (e.g., station exit to bus station once both exist).
2. Client calls `POST /v1/sessions/travel` with current session, portal ID, optional target shard preference, and idempotency key.
3. Session service checks portal state/content definition, cooldown, and destination capacity. It reserves a seat in the destination zone instance **before** telling the client to leave the current one.
4. If destination is full/unavailable, return `409 / destination_full` or `503 / destination_unavailable` with alternatives (wait, change shard) and keep the player in the current zone.
5. On success, client shows the loading screen, stops input, leaves the current zone server gracefully, and releases the old seat after a handoff hold (so a failed load can return the player quickly, within a short window).
6. Client disconnects from old zone, loads the destination map and initial cells, connects to destination server with a new ticket, and spawns at the portal's arrival point.
7. On server, the old zone marks the player left; the destination marks the player joined. Durable quest/progression state is not tied to the zone server. If the client crashes during the loading screen, the session can be resumed into either destination or old zone based on the last confirmed transition; the server records a travel intent and resolves idempotently.

**Travel state machine:** `in_zone → travel_preparing → travel_loading → joining_destination → in_zone` with error states `travel_failed`, `returned_to_source`, `disconnected`.

### 3.3 Reconnect

Reconnect is a first-class flow, not a side effect of UE's reconnect.

1. On unexpected disconnect, the zone server keeps the pawn and seat for a **grace window** (e.g., 60–120 s, configurable). The player actor is hidden/frozen or left in place with collision disabled; no one can interact with them. The server reports `player.disconnected` with a grace deadline.
2. Client detects loss and shows a reconnect prompt/state, then calls `POST /v1/sessions/reconnect` with the session ID and a reconnect proof (the original refresh/auth context plus a server-issued reconnect token or session secret). The server verifies the player still owns the session.
3. Session service reserves the same seat in the same instance and issues a reconnect ticket. If the instance is draining/gone or the grace window expired, it offers the nearest alternative shard/zone; durable progress is untouched.
4. Client connects with the new ticket. The zone server verifies reconnection (same `sessionId` and player), restores the pawn at its last authoritative position if the seat was held, or spawns at a safe arrival point in a replacement instance.
5. Voice is re-joined separately with a fresh token; AI conversations are restarted at the current NPC (no resumption of an in-flight LLM/TTS turn).

**Idempotency:** reconnect requests are keyed by `sessionId + reconnectAttempt`; repeated calls return the same active ticket until it expires or is consumed.

### 3.4 Leaving

- Explicit leave: `POST /v1/sessions/{id}/leave`. Zone server removes the pawn, releases the seat after confirmation, and platform ends the session.
- Kicked: platform/moderation or host removal issues a signed kick command to the zone server; client receives a reason and returns to the menu. The player can rejoin another shard if not banned.
- Server drain: zone server notifies clients, stops accepting new joins, stops new conversations, and gives a grace period. Players are migrated to a replacement shard/instance or returned to the menu without losing durable progress.
- Crash: same as disconnect; the orchestrator marks the instance unhealthy, stops allocating seats to it, and waits for players' grace windows or migrates them when a replacement is ready.

## 4. Session Tickets and Admission

A zone ticket is a compact signed token (JWT-style or JWS over CBOR/JSON) with claims:

```json
{
  "iss": "bhashaverse-platform",
  "aud": "zone-instance:inst_01J...",
  "sub": "ply_...",
  "sid": "ses_...",
  "jti": "tkt_...",
  "zone": "bengaluru.station",
  "shard": "bengaluru-kn-01",
  "role": "player",
  "iat": "2026-12-25T10:00:00Z",
  "exp": "2026-12-25T10:02:00Z",
  "build": "client-0.1.42"
}
```

### Admission checks on the zone server

1. Signature valid against a pinned public key (support overlapping keys during rotation; key ID in header).
2. `aud` matches this instance ID, `zone` matches the loaded zone, and `exp` is in the future with a small clock-skew allowance.
3. `jti` has not been consumed (atomic SETNX in Redis or a local nonce cache with TTL > ticket lifetime; on Redis outage, fail closed for new admissions rather than allow replay).
4. Player is not banned/suspended for the world/zone (cached sanction lookup; authoritative platform check for appeals/unbans).
5. Instance is not draining/full beyond the seat.
6. Client build meets the minimum supported protocol/content version. Content mismatch yields a clear "update your game" message, not a mysterious disconnect.

Tickets are short-lived (e.g., 60–120 s) and one-time. They are not reusable across instances or sessions. The client never receives the signing key. Zone server clocks are synced via NTP; expiries include skew tolerance but stay short.

## 5. Gameplay Authority and Replication

### 5.1 Authority split

| State | Authority | Replicated? | Notes |
|---|---|---|---|
| Player position/velocity | Zone server (`CharacterMovementComponent`) | Yes | Client predicts, sends moves; server validates |
| Player animation state | Derived on clients from replicated movement/state + local animation graph | Minimal state replicated | Avoid replicating animation curves |
| Player nameplate, avatar, badges | Platform profile + zone server | Yes | Display name from platform; no emails/private fields |
| Interaction prompt target | Client proposes, server validates | Interaction state replicated | Server checks distance, LOS, cooldown |
| Role NPC actor location/state | Zone server | Yes, at lower net update frequency | Schedule/animation heavy work on clients |
| Ambient crowd | Client, seeded per area/time | No | Must never be a quest target |
| Doors/portals/triggers | Zone server | Yes | Deterministic events |
| Quest markers | Platform quest state → replicated via server/API | Yes, lightweight | Reward state comes from platform |
| Human voice | Voice vendor media plane; platform for membership/token | No (gameplay server) | Positions provided to voice SDK client-side |
| Quest/progression/XP | Platform + Postgres | Eventual UI view | Never authored by client or chat channel |

### 5.2 Tick rates and relevancy (targets to benchmark)

- Server movement tick: **30 Hz target** (range 20–30 Hz). UE dedicated server processes player input and movement; remote pawn replication can be lower than owner input.
- Owner input RPCs are unreliable/unreliable-ordered where movement prediction tolerates loss; reliable RPCs only for discrete events.
- Remote pawn `NetUpdateFrequency`: tiered. Near players (e.g., < 15 m) get high update rate; mid-range medium; distant low. Use `NetCullDistanceSquared`/relevancy and distance-based update rates.
- Role NPCs: lower net update frequency than players (e.g., 5–10 Hz for transform when idle, higher while moving/gesturing). Animation is driven client-side from state and playback.
- Interaction RPCs are reliable and rate-limited server-side. Spamming `BeginInteraction` is throttled per player/NPC.
- Voice is not replicated through UE; only mute/speaking-state indicators for nameplates are replicated at low frequency.

### 5.3 Movement validation

UE's `CharacterMovementComponent` gives server-authoritative movement with client prediction. On top of it:

- Server-side movement component settings (max walk speed, sprint, crouch, jump, acceleration, step height, slope limits) match design; clients cannot raise them.
- Reject server-invalid positions/velocities that exceed plausible bounds for the elapsed time, teleport the player back to last valid state, and rate-limit corrections. Use UE's built-in validation and server-side sanity checks.
- Tag player-blocking volumes in the server map; server collision and kill/out-of-bounds recovery are authoritative.
- Roles/interactions are checked server-side: distance ≤ per-NPC interaction radius, line of sight (trace on server collision, not client), player not dead/incapacitated, NPC not speaking with another player if single-conversation, zone state allows it, cooldown passed.
- `BeginInteraction` returns a conversation token only after those checks. The AI gateway validates the token again against its own issued-conversation record.

### 5.4 Doors, seats, and world state

Discrete world objects (doors, portals, benches, ticket machines) run on the zone server. Player interaction sends a request; server changes state and replicates. For doors that could trap a player, server logic includes an anti-lock mechanism. Benches/seats can be server-reserved to avoid two players occupying the same seat; this is a small replicated state table per zone.

### 5.5 NPC state on the server

Role NPCs have a small server-side state machine: `idle`, `busy_with_player` (one active conversation per NPC by default), `walking` (if scheduled), `unavailable`. Player conversations use server interaction and AI gateway sessions; the NPC does not need to run LLM calls on the game server. Conversation tokens/session state are coordinated by the platform. If the zone server restarts, NPCs respawn in default idle positions; in-flight conversations are dropped and the client can start a new one.

## 6. Human Voice Architecture

### 6.1 Requirements

- Opt-in, off by default until the player enables it.
- Positional/proximity for nearby players, with distance attenuation and clear falloff.
- Not routed through the AI gateway; independent of NPC voice and platform REST availability after token issue (within token lifetime).
- Mute/disable per player and globally; report/block; host moderation in private rooms.
- Token scoped to the player, zone/shard/voice channel, role, and short expiry; issued only after zone admission.
- Legal/privacy compliance for voice recordings and moderation.

### 6.2 Why Vivox first

Verified from Vivox docs at the snapshot: official **Vivox Unreal SDK** (C++ and Blueprints), **positional channels** with 3D spatial audio and distance attenuation, access-token-based server auth, and server APIs for moderation/kick/mute. That is the shortest path to working proximity voice in UE.

**Risk:** commercial terms for India/alpha, actual voice quality/latency on Indian networks, UE version compatibility, and moderation depth are unvalidated. LiveKit has an official C++ SDK but no first-party Unreal plugin at snapshot, so it requires a UE plugin wrapper spike.

**Decision:** implement `VivoxHumanVoiceProvider` for v1. Run a 5–10 day **Phase 7 bake-off** if Vivox commercial terms or integration fail: wrap the LiveKit C++ SDK as a UE plugin behind the same `HumanVoiceProvider` interface. Do not build a custom WebRTC/SFU stack.

### 6.3 Channel model

| Voice mode | Channel | Audience | Spatial? | Notes |
|---|---|---|---|---|
| Zone proximity | One positional channel per zone instance (or per large area if vendor/bandwidth requires) | All opted-in players in the zone instance | Yes | Client updates 3D position/orientation; distance attenuation |
| Party voice | Non-positional party channel (or vendor equivalent) | Party members in the same shard/world | No | Optional; party members must be in the same world; cross-zone party voice can be a later feature |
| Private 1:1 | Non-positional private channel | Two accepted players | No | Both must accept; no recording by default |
| Private room host/event | Same as zone/party for room members | Room capacity | Configurable | Host can mute/kick; room code controls access |

For **proximity channels**, channel isolation is per zone instance so players in different shards cannot hear each other. The platform computes the vendor channel ID deterministically from `zoneInstanceId` (and area if sub-channels are used). The client joins after zone admission and leaves on zone exit/disconnect.

### 6.4 Token issuance

1. Client calls `POST /v1/voice/token` with zone session ID and desired mode after admission.
2. Platform verifies session is active, player is in the zone instance, player has accepted voice settings/consent, not blocked from voice for this world, and requested channel(s) are allowed.
3. Platform asks the voice vendor (server-side) for a scoped access token or creates one per vendor's documented server auth flow, bound to participant identity, channel, and permissions (publish, subscribe, mute).
4. Token is short-lived and renewable; the client never holds a vendor API secret, only the scoped participant token.
5. On join failure (vendor down, channel full, token rejected), the client shows "voice unavailable" and continues gameplay; NPC conversations and movement are unaffected.

### 6.5 Positional audio and send/update rules

- Client updates its voice SDK participant position/orientation from the local player (or pawn) transform, typically at 10–20 Hz or on meaningful movement thresholds.
- Distance model: near field full-volume radius, falloff range, maximum audible range. Exact values tuned in engine and mirrored in the voice SDK spatial settings; test in station noise.
- Voice is hearable only within the same channel and, for proximity, within range; players who leave the zone are removed from the channel by the provider token expiry/leave call.
- The client shows a speaking indicator on nameplates based on voice activity; the gameplay server replicates only a low-rate speaking/muted state (not audio).

### 6.6 Mute, block, and moderation

- **Per-player local mute** is enforced in the client voice SDK immediately; persisted on the platform so it follows the player.
- **Global voice off** leaves all channels and stops mic capture; a persistent setting.
- **Block** goes further than mute: platform records the block relationship. For proximity, the client filters blocked participants; to make block robust against modified clients, the voice provider/server must not grant subscription/presence or must forcibly mute between blocked participants if vendor APIs permit. Where vendor APIs cannot enforce a hard server-side block, document the limitation and use channel/room separation for private interactions (not joining a blocked player's private room). Block also prevents matchmaking/party placement where practical.
- **Private-room host controls:** host can mute/unmute, kick, lock, and set capacity; these call platform moderation APIs that invoke vendor admin APIs and write an audit row.
- **Reports:** a report from a nameplate/scoreboard records reporter, reported player, zone instance, time, channel, and a short description/category. Raw voice is not recorded continuously. If a short rolling evidence buffer is introduced later, it must be opt-in/consented, jurisdiction-reviewed, encrypted, short-retention, access-audited, and never used for anything else. At alpha, voice reports are handled with session metadata, available text/chat context, and player history; repeat reports trigger temporary voice restrictions and review.
- Moderation/PRD requirements: [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md), [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

### 6.7 Voice degradation

- If the voice vendor is unavailable, voice toggles off with a clear message; gameplay and NPC conversations continue.
- If the voice connection drops, the client tries a bounded reconnect with a fresh token; after failure, voice stays off until the player re-enables.
- If the game server is still connected but voice is down, do not disconnect the player from the game session.

## 7. Matchmaking, Shards, and Capacity

### 7.1 Capacity model

- Each zone has a **hard capacity** (never exceed) and a **soft cap** (start opening a new shard at this level, leaving headroom for reconnects/parties). Example hypothesis: hard 40, soft 32 for the station. Validate with load tests.
- Reservations count against capacity from the moment they are made, even before the player connects. Expired reservations release seats.
- Instance health includes tick time, player count, conversation count, and error state. An unhealthy instance is removed from allocation before it stops accepting connections entirely.
- Pre-warm spare instances for the station at pilot: at least one ready spare or fast-start capability so a new shard can open within the allocation timeout.

### 7.2 Quick Play scoring

For an ungrouped player requesting Quick Play, score candidate shards/zones:

1. Compatible build/content version and region.
2. Zone instance healthy and below soft cap with a free seat.
3. Friends/party in the shard (preferred).
4. Lower population in the target zone (spread players until social density target is reached, then fill).
5. Region/latency estimate and shard age.

Do not skill-match or level-separate players by default. A player's learning band is private and not used to split the world; NPC output adapts per player. A later opt-in "study room" can group by level via private rooms.

### 7.3 Party behavior

- Party creation/invite is platform-level. The party leader selects world/shard or Quick Play; the session service attempts atomic-ish multi-seat reservation in the same zone instance.
- If the party's full size does not fit in one instance, return options: wait, split (only with explicit player consent), or switch shard. Never silently put friends in different instances.
- Party voice and party UI are optional; party membership does not grant access to a player's private conversation with an NPC.
- Max party size for pilot: 4; private room capacity: host-selected, e.g., 4–16 (bounded by zone capacity).

### 7.4 Private rooms

- A private room is a host-created shard/zone instance (or reserved capacity in a dedicated shard) with an invite code, language, activity (station/café), capacity, and access mode (`invite_code`, `friends`, `open_to_party`).
- Platform reserves the instance from a pre-warmed/dedicated pool or allocates new capacity. Room code is a high-entropy short code; rate-limit code attempts.
- Host controls capacity, lock, kick, mute, start quest; room can be ended at any time. Per-player quest/progression persists.
- Private room billing/capacity is a product decision; at alpha, rooms are bounded by available capacity and host entitlements.

## 8. Replication Details and Network Conditions

### 8.1 Relevancy and bandwidth

- Use UE actor relevancy and `NetCullDistanceSquared` per class. Distant players/role NPCs can stop replicating transforms when outside relevance, with a clean re-entry state.
- Dormancy for static NPCs/objects when not near any player; wake on player proximity via server-side checks or relevancy.
- Tiered update rates by distance (see 5.2); owner input stays responsive.
- Don't replicate visual-only data (lipsync visemes, cloth sim, particles, ambient audio). Replicate logical state + minimal animation state. Clients derive presentation.
- Bandwidth budgets to measure: baseline per player with 40 players + 12 role NPCs + voice; target is a playable experience on typical Indian broadband (e.g., 10–50 Mbps down, 2–10 Mbps up, 40–150 ms RTT). Test at 100–200 ms RTT and 1–3% packet loss; ensure controls/interactions remain understandable even if movement feels less smooth.

### 8.2 High-latency and loss behavior

- Client prediction for movement; server reconciliation corrects. Visual smoothing avoids jitter for remote players.
- Interaction RPCs may time out; client shows pending state and retries once with idempotency; server-side cooldown prevents double actions.
- Voice uses adaptive jitter buffer/codec settings from the vendor; NPC audio streams over WSS and buffers a small amount before playback to avoid stutter (first-audio target includes buffer).
- On severe packet loss, gameplay degrades in movement smoothness first; voice may drop; NPC text/audio may buffer. The client shows connection quality warnings and a reconnect prompt only after actual disconnect/timeout.

### 8.3 Clock and ordering

- Server timestamps are authoritative for gameplay events. Clients use server time offset for cooldown/quest UI.
- Discrete events carry server sequence numbers per player/zone where ordering matters (e.g., quest triggers). Durable platform events use idempotency keys and at-least-once handling.
- AI turn ordering is enforced by the conversation state machine (one active turn), not by wall-clock race.

## 9. Anti-Cheat and Abuse Resistance

Multiplayer is cooperative, so the threat model is **cheating for status/cost, harassment, and state tampering**, not competitive aimbot prevention.

- Server-authoritative movement, interaction range, LOS, cooldown, seat/capacity, and world triggers. Client-sent positions/hit results are never trusted.
- Quest completion and XP come from the quest engine after validating evidence and world events. A modified client can speak/claim anything, but cannot mint XP or complete an objective without accepted evidence.
- Conversation tokens are scoped, short-lived, bound to player+NPC+zone, and validated by the AI gateway; clients cannot open arbitrary NPC conversations or access other players' conversations.
- Ticket replay is blocked by nonce consumption; ticket audience prevents using a station ticket on another zone.
- Rate limits: zone RPCs, interaction starts, conversation starts, reconnect/travel requests, reports, and voice token issuance.
- Speed/teleport anomalies and repeated out-of-range interactions trigger server correction and, at thresholds, temporary restrictions; logs for review.
- Chat/text and human voice moderation via reports, mute/block, and private-room controls.
- No client trust for display names or badges; profile data comes from platform. Prevent impersonation of staff/moderators through reserved name/badge rules.
- Do not expose server endpoint lists, admin commands, or internal IDs beyond what the client needs.

Full threat model: [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

## 10. Observability and Load Testing

### 10.1 Metrics per zone instance

- Player count, reserved seats, join/leave/disconnect rates, reconnect success rate and time.
- Tick time p50/p95/p99, actor counts, replication bandwidth per player, relevant-actor counts.
- Interaction RPC latency/failures, conversation starts, voice join success, RPC rate-limit hits.
- Server CPU/memory/network; zone load duration; crash/restart count; drain duration.
- Per-player reported latency/jitter proxies where available from the client/telemetry.

### 10.2 Load tests (tools/load-sim)

| Test | Setup | Pass criteria (hypotheses) |
|---|---|---|
| Station capacity | 24, 40, 60 synthetic players moving, interacting, and starting conversations | Tick target holds at 40; graceful admission stops at hard cap; no crash at 60 with over-cap rejected |
| Zone load | Cold server start + 40 joins over 60 s | Ready within target; no seat overbooking |
| Reconnect storm | 40 players disconnect and reconnect within 60 s | All reconnect within grace window when capacity holds; no duplicate pawns |
| Travel burst | 20 players travel to a second zone at once | Reservations correct; no over-cap; failures return clear errors and keep source seat |
| Conversation concurrency | 20 simultaneous NPC conversations per instance (or per platform capacity) | Gateway queues/limits per design; no AI request storm; fallback works |
| Voice soak | 30 players in proximity voice for 30 min | Vendor join stability, no gameplay tick regression beyond budget |
| Platform outage drill | AI gateway or platform API unavailable | Zone continues existing sessions; NPC conversations degrade; no state corruption on recovery |

Use synthetic clients without shipping cheat/dev commands to end users. Run in staging against production-like zone images and record results in the deployment capacity table.

## 11. Scaling Path

| Trigger | Action |
|---|---|
| Zone near soft cap during expected peak | Pre-warm more zone instances/spares; open new shards; monitor |
| Many zones and frequent allocate/drain operations | Adopt Agones/Kubernetes or a game-server hosting platform with a fleet controller; keep the same orchestrator API |
| Single region cannot meet latency/peak | Add region(s) with separate shards; route players by region; keep durable data in a primary region and design data residency per market |
| Conversation WebSocket/audio load affects gameplay? | They are separate services: scale AI gateway horizontally first; zone servers unaffected |
| Player count requires more than one live zone instance per zone per shard | Introduce overflow instances and update travel resolution; keep shard-scoped social graph semantics |
| Party/private room demand grows | Add dedicated room capacity pools and queueing; avoid letting public capacity be starved |
| Auto-scaling costs too high at low traffic | Use scheduled pre-warm + manual capacity at pilot; add metrics-driven scaling only when demand is predictable |

## 12. Decisions and Open Questions

### Settled decisions

- UE5 dedicated servers for gameplay; no listen servers in production.
- One live zone instance per zone per shard at pilot; new shard when full.
- Platform-issued short-lived tickets; server validation; Redis nonce consumption.
- Quest/progression durable in Postgres; zone server stateless with respect to durable progress.
- Vivox first behind `HumanVoiceProvider`; target channel isolation per zone instance.
- Zone travel via loading screen and new server connection; reservations before leaving.
- Retain disconnected pawn/seat for a grace window; reconnect restores same seat when possible.

### Open questions / spikes

1. Exact hard/soft capacity per zone on target hardware: measure with 24/40/60-player load tests; station may need lower capacity than a simpler zone.
2. Tick rate and remote replication frequency tuning per class; test at Indian broadband RTT/loss profiles.
3. Vivox pricing, India latency, channel limits, and server-side block enforcement: Phase 7 bake-off.
4. Whether private rooms share public shard capacity or use a dedicated pool at pilot; decide with cost/ops review.
5. Reconnect grace window length and whether reconnection should hold a seat while the client is offline; balance fairness/ghost players vs user experience.
6. Cross-zone party voice: not at launch; evaluate after retention data.
7. Region strategy for v1: single India region is the baseline; multi-region only when data shows latency/demand.
8. Evidence retention for voice moderation: default no audio; legal review of consent-based short buffer if chosen later.

## 13. Sources

- Unreal Engine networking overview: https://dev.epicgames.com/documentation/unreal-engine/networking-overview-for-unreal-engine
- Unreal Engine dedicated servers and replication docs: https://dev.epicgames.com/documentation/en-us/unreal-engine/dedicated-server-guidelines · https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-relevancy-in-unreal-engine
- Vivox Unreal SDK: https://docs.unity.com/en-us/vivox-unreal
- Vivox positional channels: https://docs.unity.com/en-us/vivox-unreal/developer-guide/channels/positional-channels
- Vivox access tokens / server auth: https://docs.unity.com/en-us/vivox-unreal/developer-guide/authentication
- LiveKit C++ SDK: https://docs.livekit.io/transport/sdk-platforms/cpp/
- Full source register: [SOURCES.md](SOURCES.md)
