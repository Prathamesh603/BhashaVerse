# Multiplayer Architecture

> **Implementation status (2026-12-26):** Not implemented. The game is single player; no room server or voice server exists. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [TECH_STACK.md](TECH_STACK.md) · [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) · [API_DESIGN.md](API_DESIGN.md) · [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) · [DEPLOYMENT_ARCHITECTURE.md](DEPLOYMENT_ARCHITECTURE.md)

## 1. Goals, Constraints, and Topology

BhashaVerse is a **social, cooperative immersion world** played in desktop browsers. Multiplayer must make a place feel inhabited, let real learners talk and practice together, and stay understandable when networks are imperfect. Gameplay runs in authoritative **Colyseus zone rooms on Node.js + TypeScript**; human voice runs separately on **LiveKit WebRTC**; durable truth lives in **PostgreSQL** through the FastAPI platform.

| Goal | Implication |
|---|---|
| Natural shared presence | 24–40 players per zone room (hypothesis); smooth movement at 80–150 ms RTT; readable avatars and nameplates |
| Correct game truth | The Colyseus zone room is authoritative for movement, interaction ranges, doors, role NPC actors, triggers, and world events |
| Simple, fast join | `POST /v1/sessions/enter` selects a shard/zone, reserves a seat, ensures the room, and returns a short-lived ticket plus `roomId` and endpoint |
| No lost progress | Quests, XP, and inventory live in PostgreSQL; reconnecting or changing zone instance never loses durable progress |
| Explicit zone travel | Loading screen between zones; sub-areas stream within a zone; no seamless cross-zone handoff |
| Human voice is separate and opt-in | LiveKit behind a `HumanVoiceProvider`; browser WebRTC; never mixed with AI NPC audio or the Colyseus channel |
| Low-ops pilot | Docker containers on a few VMs or a managed container service in India region; no Kubernetes at pilot; no native game servers |
| Browser-first transport | Colyseus WebSocket (WSS) for gameplay; LiveKit WebRTC for human voice; WSS for AI conversation; HTTPS REST for platform |

**Non-goals for MVP:** seamless city streaming, 100+ player battles, player-hosted listen servers, peer-to-peer gameplay, cross-region reconnects, voice chat for large groups, in-game UGC, deterministic lockstep, or routing human voice through the AI gateway.

There is **no native client and no server-side 3D rendering** in this architecture. Rendering is client-side in the browser (Three.js + WebGPU with WebGL2 fallback); the room server is a lightweight Node process that simulates state and validates inputs but renders and encodes no media.

### 1.1 Topology

```mermaid
flowchart TB
    subgraph Client["Browser client — Three.js + WebGPU"]
        Game["Three.js game loop<br/>input · prediction · interpolation"]
        NetRoom["net-room<br/>Colyseus client (WSS)"]
        REST["REST client<br/>auth · sessions · tickets"]
        Voice["human-voice<br/>LiveKit Web SDK (WebRTC)"]
        Audio["Web Audio<br/>positional panner"]
    end

    subgraph Edge["Edge"]
        CDN["CDN<br/>app bundle · GLB/KTX2 · audio"]
        WAF["TLS · WAF · API gateway"]
    end

    subgraph Platform["Platform — FastAPI modular monolith"]
        API["REST API /v1"]
        Sess["sessions<br/>enter · travel · reconnect"]
        Dir["worlds<br/>shard/room directory"]
        Quest["quests / progression"]
        Mod["moderation / voice tokens"]
        PG[("PostgreSQL<br/>durable truth")]
        Redis[("Redis<br/>seats · presence · tickets · rate limits")]
    end

    subgraph Realtime["Realtime service — Node.js + TypeScript + Colyseus"]
        Reg["Room registry / control API<br/>/internal/v1/rooms/*"]
        R1["Zone room<br/>Railway Station · shard -01<br/>Colyseus schema + Rapier"]
        R2["Zone room<br/>other zone/shard"]
        R3["Zone room<br/>spare / draining"]
    end

    subgraph VoicePlane["Human voice — LiveKit"]
        SFU["LiveKit SFU / Cloud<br/>media rooms"]
    end

    Game --> NetRoom
    REST --> WAF --> API
    NetRoom -->|"WSS: state patches + RPCs"| R1
    NetRoom -->|"WSS"| R2
    Voice <-->|"WebRTC audio + signaling"| SFU
    Audio --- Voice

    API --> Sess --> Dir
    Sess --> PG
    Sess --> Redis
    API --> Quest --> PG
    Mod --> PG
    Mod -->|"tokens · room admin · webhooks"| SFU
    Sess -->|"ensure / reserve-seat / drain kick<br/>internal HTTPS"| Reg
    Reg --> R1
    Reg --> R2
    Reg --> R3
    R1 -->|"internal events<br/>player.joined · player.left · triggers"| API
    R2 --> API
    R1 --> Redis
    R2 --> Redis
    R1 -->|"open/close conversation"| API
    Client --> CDN
```

### 1.2 Key Terms

| Term | Meaning |
|---|---|
| **World** | City + target language variant, e.g. `bengaluru-kn` |
| **Shard** | A logical copy of a world, e.g. `bengaluru-kn-01`. At pilot, one shard has one live zone room per enabled zone |
| **Zone** | Content definition of a place, e.g. `bengaluru.station` (station, colliders, portals, spawn points, NPC placements) |
| **Zone room / zone instance** | One authoritative Colyseus room for a zone in a shard. Platform `instanceId` (`inst_...`) identifies it durably; Colyseus `roomId` identifies it on the realtime process |
| **Seat** | A capacity slot in a zone room, reserved for a player/session with a TTL; counts against capacity from reservation until release |
| **Session** | One player's presence in a shard: `sessionId` (`ses_...`), current zone/room/seat, reconnect state, expiry |
| **Party** | A small group (pilot max 4) that enters/travels together where capacity allows |
| **Private room** | A host-controlled room/shard with invite code, capacity, language, and moderation controls |
| **Zone ticket** | Short-lived, single-use signed token proving a player may connect to a specific room for a specific session/seat |
| **Reconnect token** | Opaque, session-bound secret returned at enter and accepted by `POST /v1/sessions/{id}/reconnect` |
| **Conversation token** | Short-lived token issued by the AI gateway through the room's `BeginInteraction`; used only on the AI conversation WebSocket |

## 2. World, Shard, Zone, Room, and Seat Model

### 2.1 Hierarchy

```text
World: bengaluru-kn
└── Shard: bengaluru-kn-01            (capacity/density unit; one live room per enabled zone at pilot)
    ├── Zone room: bengaluru.station  (instanceId inst_...; Colyseus roomId; hard 40 / soft 32 players — hypothesis)
    ├── Zone room: bengaluru.cafe     (instanceId inst_...; hard 24 / soft 20 — hypothesis)
    └── Zone room: bengaluru.hospital (when enabled)
```

**Why one live zone room per zone per shard at pilot:** it keeps travel predictable. A player in `bengaluru-kn-01` who travels from the station to the café lands in the café room of the same shard. It also keeps social density measurable. If a zone reaches its soft cap, the platform opens a **new shard** with fresh rooms rather than adding a second room of the same zone inside the shard. An "overflow room" inside a shard is a possible later addition, not needed for alpha.

### 2.2 Seat Model

A seat is a reservation-backed capacity slot, not a Colyseus membership by itself:

- **Reserved:** the platform reserves a seat before issuing a ticket. Reservation TTL is short (e.g., 30–60 s) and the reservation counts against capacity immediately.
- **Connected:** the client joins the room and `onAuth` succeeds; the reservation converts to an active member. Capacity count is unchanged (no double count).
- **Retained (grace):** the client disconnects; the seat and pawn are retained for a reconnect grace window (e.g., 60–120 s). The seat still counts against capacity.
- **Released:** explicit leave, kick, grace expiry, or failed join releases the seat.

Redis holds the fast counters; the room is the source of truth for live members. The platform records session and seat state in PostgreSQL for audit/session history, but Redis and room memory are the low-latency admission path.

### 2.3 Room Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Provisioning: ensure room (idempotent)
    Provisioning --> Active: zone config + colliders loaded, ready
    Provisioning --> Failed: load error / timeout
    Active --> Draining: drain command / deploy / unhealthy
    Active --> Disposed: crash / empty beyond retention
    Draining --> Disposed: grace elapsed, clients migrated or disconnected
    Failed --> Disposed
    Disposed --> [*]
```

- **Creation / `ensure`:** the platform never lets the browser choose an arbitrary room. `sessions` calls the realtime service's `POST /internal/v1/rooms/ensure` with `{ shardId, zoneId, requestId }`. The realtime service checks its registry, creates the Colyseus room if needed (`matchMaker.createRoom` with instance metadata), loads the zone's static collider map and configuration (no rendering assets, no durable player data), registers `instanceId → roomId → endpoint → capacity`, and returns `{ instanceId, roomId, endpoint }`. The call is idempotent on `(shardId, zoneId)`; a Redis lock/`SETNX` plus in-process map prevents duplicate rooms. A ready spare room per process is optional at pilot to cut cold ensure latency.
- **Active:** accepts joins validated by `onAuth`. The room ticks simulation, sends state patches, and reports health/capacity to the platform.
- **Draining:** triggered by deploy, unhealthy process, or platform capacity action (`POST /internal/v1/rooms/drain`). The room stops accepting new joins, stops starting new NPC conversations, notifies connected clients ("This world is moving — reconnecting you"), and gives the platform a chance to migrate players to a replacement room/shard. Existing players get a grace window; durable progress is untouched.
- **Disposed:** the room is removed from the registry, Redis seat/presence keys for it expire or are deleted, and the platform marks the instance closed. A room restart loses only ephemeral state: positions, in-flight AI turns, local world state (doors reset), and live conversations. Durable quest/XP/progression lives in PostgreSQL.

### 2.4 Tick and Capacity Hypotheses

| Parameter | Pilot hypothesis | Notes |
|---|---|---|
| Simulation tick | 20 Hz baseline in the 20–30 Hz range | Lower baseline saves CPU; movement prediction hides tick rate; benchmark 30 Hz |
| State patch rate | 20 Hz (50 ms) for players; NPC transforms 5–10 Hz | Remote smoothing/interpolation on client |
| Player capacity (station) | Hard 40, soft 32 | Load-test 24/40/60; other zones may be 24 hard / 20 soft |
| Reservations | TTL 30–60 s; count against hard cap | Never overbook; reject new admissions when uncertain |
| Reconnect grace | 60–120 s, configurable per zone | Seat and pawn retained; see section 7 |
| Party max (pilot) | 4 | Private room capacity host-selected, bounded by room capacity |
| Room process density | 4–8 station-sized rooms per Node process | Measure; event loop lag and tick p95 are the real limits |

**Soft cap vs hard cap:** the soft cap leaves headroom for reconnects, party joins, and uneven churn; the platform opens a new shard when a zone approaches the soft cap during expected demand. A join is rejected with a clear "world full" message when the hard cap is reached; the client is offered another shard rather than being queued indefinitely.

## 3. Join Flow, Tickets, and Admission

### 3.1 Enter Sequence

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant P as Platform API (FastAPI)
    participant S as Session service
    participant R as Realtime control API
    participant Room as Colyseus zone room
    participant Redis as Redis
    participant PG as PostgreSQL

    B->>P: POST /v1/sessions/enter {world, zone, mode, party?, idempotencyKey}
    P->>S: authenticate player, check sanctions, build, entitlement
    S->>S: select shard/room (Quick Play score or explicit choice)
    S-->>R: POST /internal/v1/rooms/ensure {shardId, zoneId, requestId}
    R-->>S: {instanceId, roomId, endpoint}
    S->>Redis: atomic reserve seat (check hard cap, TTL)
    alt room full / unavailable / Redis uncertain
        S-->>P: error (409 world_full / 503 unavailable / queued)
        P-->>B: clear message + alternative shard or retry
    else seat reserved
        S->>PG: write session + seat audit (sessionId, instanceId, expiry)
        S->>S: sign zone ticket (single-use) + reconnect token
        S-->>P: {sessionId, instanceId, roomId, endpoint, ticket, expiresAt, reconnectToken}
        P-->>B: endpoint, roomId, ticket, expiresAt, sessionId, reconnectToken
        B->>Room: WSS joinById(roomId, ticket)
        Room->>Room: onAuth(ticket): verify signature, aud/room, exp, jti, player/session, capacity, sanctions, build
        alt ticket invalid / expired / replay / room draining
            Room-->>B: join rejected (structured error, no state)
            Room->>S: notify failed join → release reservation
            S->>Redis: release seat
        else valid
            Room->>Room: consume ticket nonce, bind player/seat, spawn or restore pawn
            Room-->>B: joined; state snapshot + own player state
            Room->>P: internal player.joined {sessionId, instanceId, eventId}
            B->>P: POST /v1/voice/token (opt-in, later)
        end
    end
```

### 3.2 Ticket Format and Validation

A zone ticket is a compact signed token (JWS over JSON, or equivalent; the signing key never leaves the platform):

```json
{
  "iss": "bhashaverse-platform",
  "aud": "zone-room:inst_01J...",
  "sub": "ply_...",
  "sid": "ses_...",
  "jti": "tkt_...",
  "zone": "bengaluru.station",
  "shard": "bengaluru-kn-01",
  "roomId": "room_...",
  "role": "player",
  "iat": "2026-12-25T10:00:00Z",
  "exp": "2026-12-25T10:02:00Z",
  "build": "client-0.1.42",
  "proto": 1
}
```

`onAuth(client, options, request)` on the Colyseus room performs, in order:

1. **Ticket present and signature valid** against a pinned public key, supporting overlapping key IDs during rotation.
2. **Audience and room match:** `aud`/`instanceId`, `roomId`, `zone`, and `shard` match this room; the room is `active` (not draining).
3. **Not expired** with a small clock-skew allowance (e.g., ±5 s); tickets live 60–120 s. Server clocks are NTP-synced.
4. **Single use:** `jti` is consumed atomically in Redis (`SET ticket:used:{jti} 1 NX EX <ticket lifetime + skew>`). If Redis is unreachable, **fail closed** for new admissions (retryable 503) rather than allow replay.
5. **Player/session binding:** `sub`/`sid` match a session the platform says is current for this room/seat; the seat reservation is still valid or already converted.
6. **Sanctions:** cached moderation lookup (banned/suspended/voice-restricted flags). Authoritative state is the platform; the cache has a short TTL and is refreshed on join and on moderation events.
7. **Capacity:** the room is below hard cap and this player's reservation is the one being consumed; a reconnect ticket restores an existing retained seat. No admission beyond hard cap, ever.
8. **Build and protocol compatibility:** client build meets `min_client_build`; room protocol version matches `contracts/ws`; a mismatch returns a clear "update your browser app" result, not a mysterious disconnect.

`onAuth` returns identity/session data to Colyseus (player ID, display name, role, seat reservation ID, reconnect flag). `onJoin` then creates or restores the player's server avatar and schema entry. The ticket is never accepted from a query string in access logs; Colyseus `joinById(roomId, { ticket })` options carry it.

### 3.3 Auth Failure and Rollback Paths

| Failure point | Behavior | Rollback |
|---|---|---|
| `enter` validation (auth, build, sanctions) | 4xx with stable error code | No seat reserved |
| Room ensure timeout / no healthy capacity | 503 `room_unavailable` or 202 `queued` with retry-after; client shows retry | No seat reserved; ensure idempotent retry safe |
| Redis reserve seat fails or is uncertain | Reject with 503 `admission_unavailable` (fail closed) | No ticket issued; client retries |
| Ticket expires before client connects | Join rejected; client calls enter or a ticket-refresh endpoint (ticket renewal is a session operation) | Reservation TTL expiry releases seat |
| `onAuth` rejects invalid/expired/replayed ticket | Structured join error; no state exposed | Room notifies platform `player.join_failed`; `sessions` releases the reservation immediately |
| Client connects but socket dies during join | Room's `onLeave`/join timeout triggers release | Reservation TTL expiry as backstop |
| Seat reserved twice accidentally | Composite key `seat:{instanceId}:{playerId}` plus atomic counter script; second reservation is idempotent or rejected | Reconciler compares Redis counts with live room members |
| Duplicate `enter` retries (network) | Idempotency key returns the same session/ticket while still valid; a consumed ticket triggers a fresh ticket for the same reservation if the session is still current | No double seat, no double player |

### 3.4 Redis Seat Model

- `seat:{instanceId}:{playerId}` → reservation/session ID, TTL (reserved: 30–60 s; connected: refreshed by room heartbeat; retained: grace expiry).
- `seats:{instanceId}:used` → integer count of reserved + connected + retained seats. Reservation, conversion, release, and reconnect are implemented with a small Lua script (or `WATCH/MULTI`) so check-and-increment is atomic and `used` never exceeds the hard cap.
- `ticket:used:{jti}` → single-use marker with TTL > ticket expiry.
- `rooms:registry` / `presence:{instanceId}` → instance ID → endpoint/roomId/status/load, and the live player set for presence and reconciliation.
- If Redis is lost, the platform rebuilds seat counts from live room member counts (rooms are authoritative for connected players) and **fails closed** for new admissions until counts are consistent. Losing Redis never loses quest/XP data.

## 4. Room State, Schema, and Replication

### 4.1 Authority Split

| State | Authority | Replicated to clients? | Notes |
|---|---|---|---|
| Player position/velocity/yaw | Zone room (Colyseus + Rapier) | Yes, quantized | Client predicts locally, sends inputs; server validates |
| Player animation state | Derived from replicated movement/flags; client animation graph | Minimal enum + flags | Do not replicate animation curves |
| Nameplate, display name, badges | Platform profile → room at join | Yes (public display fields only) | Never email, private profile, or band unless the player opts to show it |
| Interaction prompt/target | Client proposes; room validates | Lightweight interaction state | Distance, line-of-sight, cooldown checked on server |
| Role NPC actor pose/state | Zone room | Yes, lower rate | NPC persona, prompts, memory, conversation text are never in room state |
| Ambient crowd | Client, seeded per area/time | No | Must never be a quest target |
| Doors, portals, seats, ticket machines, departure board | Zone room | Yes | Deterministic events; departure board may be derived from server clock + schedule |
| Quest markers / progress | Platform quest state | Only the player's own view (RPC/API or direct message) | Not public room state; reward state comes from platform |
| Human voice media | LiveKit SFU | No (room server) | Only low-rate speaking/muted flags for nameplates |
| AI conversation internals | AI gateway | No | Never put transcripts/prompts in Colyseus state |
| Quest/progression/XP | Platform + PostgreSQL | Eventual UI view | Never authored by client or room schema |

The rule: **Colyseus state carries what every nearby client needs to render and validate proximity; everything sensitive or durable goes elsewhere.**

### 4.2 Illustrative Schema

Schemas live in `services/realtime/src/rooms/schema.ts` and shared types/constants in `packages/shared`. Quantized numeric types are part of the protocol; never send float64 positions at full precision.

```ts
import { Schema, MapSchema, type } from "@colyseus/schema";

export class PlayerState extends Schema {
  @type("string") id: string = "";
  @type("string") displayName: string = "";   // public nameplate text only
  @type("uint8") avatarId: number = 0;
  @type("int16") x: number = 0;                // centimeters, quantized
  @type("int16") y: number = 0;                // centimeters
  @type("int16") z: number = 0;                // centimeters
  @type("uint16") yaw: number = 0;             // 0..65535 maps to 0..2π
  @type("uint8") anim: number = 0;             // idle/walk/run/crouch/interact
  @type("uint8") flags: number = 0;            // crouch, speaking, voice enabled, muted, seated
  @type("uint32") seatId: number = 0;          // 0 = not seated; index into room seat table
}

export class NpcActorState extends Schema {
  @type("string") npcId: string = "";
  @type("int16") x: number = 0;
  @type("int16") y: number = 0;
  @type("int16") z: number = 0;
  @type("uint16") yaw: number = 0;
  @type("uint8") state: number = 0;            // idle/busy/unavailable/walking
  @type("uint8") gesture: number = 0;
}

export class WorldObjectState extends Schema {
  @type("string") objectId: string = "";
  @type("uint8") kind: number = 0;             // door/portal/machine/bell/etc.
  @type("uint8") state: number = 0;            // closed/open/locked/ready/busy
  @type("uint16") flags: number = 0;
}

export class ZoneState extends Schema {
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: NpcActorState }) npcs = new MapSchema<NpcActorState>();
  @type({ map: WorldObjectState }) objects = new MapSchema<WorldObjectState>();
  @type("uint32") tick: number = 0;
  @type("uint32") zoneVersion: number = 0;
}
```

- `NPCActorState` is a **summary**: placement, pose, availability, coarse gesture. No persona, prompt, transcript, knowledge, or quest rubric. A player cannot read an NPC's hidden state from the schema.
- Conversations are coordinated through the room: the room validates proximity/availability and calls the AI gateway (`POST /internal/v1/conversations`), then returns the conversation token/URL to that one player only. Other clients see only the NPC's `busy` state and, for nameplates, a low-rate speaking flag.
- `zoneVersion`/`protocolVersion` mismatch at join yields a content-update message.

### 4.3 Snapshot, Patch, and Serialization

- Colyseus serializes schema state to a compact **binary** format. On join, the client receives a full snapshot; afterwards the room broadcasts binary **patches** at `patchRate` (target 50 ms / 20 Hz) containing only changed fields. Colyseus handles reliable, ordered delivery over WSS per room/connection.
- The simulation ticks at 20–30 Hz; patches are batched per patch interval. Position fields change every patch for moving players; stationary players cost little because only deltas are sent.
- Quantization: positions as `int16` centimeters (±327 m range, 1 cm resolution) and yaw as `uint16` (≈0.0055° resolution) are far beyond what interpolation needs. Animation is an enum plus client-side blend, not curves. Do not send velocities except in correction messages.
- Discrete events (interaction request, door toggle, trigger, conversation start) use reliable RPCs/events with request IDs and server-side idempotency/cooldowns; continuous movement uses input messages that can be superseded.
- Join snapshot budget (hypothesis): full room state for 40 players + ~12 NPCs is well under ~100 KB on the wire; measure with the pinned Colyseus version and compressed transport settings (per-message deflate where available and measured beneficial).

### 4.4 Interest Management, Cells, and Bandwidth

At 40 players a station is small enough that full-room replication might fit, but cells are the default design because zones grow and because clients should not receive useless or sensitive updates.

- **Spatial hash:** cells of ~15 m × 15 m (configurable per zone). Each cell lists players, NPC actors, and dynamic objects.
- **Relevance radius:** players relevant to a client within ~45 m; NPC actors within ~60 m; dynamic objects per kind (doors/portals larger, small props smaller). Add 8–10 m hysteresis before dropping an entity to prevent thrash at the boundary.
- **Per-client filtering:** use Colyseus per-client state views (`@view()`/StateView) if the pinned release supports entry-level filtering for the players/npcs maps; otherwise replicate cell membership and send far-entity presence via coarse custom messages while keeping the schema for the local cell. Verify the exact Colyseus capability in the Phase 6 spike; the client abstraction (`net-room` + entity visibility layer) must not care which mechanism is used.
- **Client transitions:** when an entity enters range, the client receives its full current state (schema re-add or explicit enter message) and spawns it with a short fade-in; on leave, it is removed after a small delay. Animation/audio states reset on re-entry.
- **Nameplates/voice proximity** use separate radii: voice subscription is tighter (~30–40 m) than visual relevance, so visual presence can extend beyond hearing.

Bandwidth budgets (hypotheses for a dense 40-player station; measure in load tests):

| Stream | Target | Notes |
|---|---|---|
| Downstream gameplay patches | p95 ≤ 25 KB/s typical; ≤ 60 KB/s worst-case burst | 24 nearby players × ~20 B quantized state × 15–20 Hz plus overhead |
| Upstream gameplay inputs | p95 ≤ 5 KB/s | Client input at ≤ 30 Hz, small binary/JSON payloads, RPCs rare |
| Join snapshot | ≤ 100 KB one-time | Full state; cached zone config comes from CDN |
| AI NPC audio | Separate (WSS, typically tens of KB/s while speaking) | Not part of Colyseus budget |
| Human voice | Separate (LiveKit/WebRTC Opus) | Not part of Colyseus budget |
| Client total network | Playable on typical Indian broadband; voice + AI within ~1–2 Mbps while active | Test at 100–200 ms RTT and 1–3% loss |

## 5. Movement and Authority

### 5.1 Input Model

The browser client never sends authoritative positions. It samples input and sends compact move commands to the room:

```json
{ "seq": 1841, "dtMs": 16, "mx": 0.0, "mz": 1.0, "yaw": 1.5708, "buttons": 0 }
```

- `seq` is a per-player monotonic counter; `dtMs` is the client's frame delta capped server-side; `mx/mz` is a normalized move vector in camera-yaw space (server clamps length to 1); `yaw` is the facing direction; `buttons` is a bitmask for sprint, crouch, jump, and interact intent.
- Sent at most 30 Hz (server rejects/clamps faster input), coalesced if the client renders faster. Inputs are the only continuous client→server gameplay stream.
- Camera look/pitch is client-local; only yaw is replicated because it affects movement and avatar orientation. The server never uses camera pitch for gameplay.

### 5.2 Server Simulation and Validation

- Each tick, the room drains each player's latest queued inputs (inputs are ordered by `seq`; stale inputs are discarded, and at most the last 2–3 are simulated if the queue lags).
- Player movement uses a **Rapier 3D kinematic character controller** against the zone's static collider map (capsule collider, step height, slope limit, snap-to-ground). The same RAPIER WASM package is used in the browser for prediction, with server config authoritative.
- Server-side tuning (authoritative, not client-settable): max walk speed, sprint speed, acceleration, deceleration, gravity, jump impulse, crouch height. Representative hypotheses: walk 2.2 m/s, sprint 4.6 m/s, jump apex ~0.6 m; tune for feel in Phase 2.
- Every input is validated: finite numbers only, `mx/mz` clamped, `yaw` normalized, `buttons` allow-listed bits, `dtMs` clamped to a sane window (e.g., 1–100 ms), input rate capped. Inputs that arrive after a long stall are not simulated as if all time elapsed.
- The server checks displacement against the achievable maximum for elapsed time × speed × tolerance (e.g., 1.10–1.20 to allow for step-up/snap). If a player is in a bad state (out of bounds, inside geometry, NaN), the server resets them to the last valid position or zone spawn and records an anomaly.
- Static zone colliders are versioned with the zone; the client and server must load the same `zoneVersion` (hash) or the join is rejected with a content-update error.

### 5.3 Reconciliation, Interpolation, and Extrapolation

- **Owner prediction:** the client simulates the local player immediately from input using the same movement rules and keeps a small pending-input buffer (e.g., last ~1 s). The server's authoritative state for the owner (quantized position/yaw plus `lastProcessedSeq` in a direct correction/ack message) is compared with the client's predicted state at that sequence.
- **Correction:** if error is below a small threshold (e.g., 0.10–0.25 m), the client blends toward the server state; if it exceeds the threshold (collision divergence, speed clamp, teleport), the client snaps to the authoritative state and replays pending inputs after `lastProcessedSeq`. Corrections are rate-limited on the server and should be rare for honest clients.
- **Remote players:** rendered with a 100–150 ms interpolation buffer (two most recent snapshots, local clock offset estimated from server timestamps). If the buffer starves, extrapolate along velocity for at most ~150–200 ms, then hold; never extrapolate through walls indefinitely. Remote yaw is interpolated with shortest-arc smoothing; animation state is derived from replicated movement speed/flags with local blending.
- **NPC actors and dynamic objects** use the same interpolation logic at their lower update rate; doors/portals snap with a short animation on state change.
- **Teleport/portal transitions** are explicit server events (`teleport` direct message with destination and reason); the client clears prediction buffers and hard-snaps. These do not use reconciliation.
- **Clock:** clients estimate server time offset from room messages; server timestamps govern cooldowns and trigger ordering. Ordering of discrete events per player uses server sequence numbers where it matters.

### 5.4 Interaction Authority

- The client prompts when a nearby target exists (local hint), but `rpc BeginInteraction(npcActorId)` and `rpc Interact(objectId)` requests are validated by the room: distance ≤ per-target interaction radius, line of sight from the server's Rapier raycast against the same colliders, target available/not busy, player not disconnected/incapacitated, zone state permits, and cooldown passed.
- `BeginInteraction` returns the conversation token/URL **only after** those checks, issued by the AI gateway via `POST /internal/v1/conversations`. The AI gateway validates the conversation token again and binds it to `player + session + zoneInstance + npc + conversationId`.
- Interaction RPCs are rate-limited per player (e.g., a few per second) and per NPC; repeated invalid attempts increment an anomaly counter and trigger throttling or review.

### 5.5 Anti-Cheat Basics

Multiplayer is cooperative; the threat model is cheating for status/cost, harassment, state tampering, and bypassing world rules—not competitive aimbot prevention.

- Server-authoritative movement, collision, interaction range/LOS, cooldowns, capacity, and triggers. Client-sent positions, hit results, quest completions, or claimed rewards are ignored.
- Speed/teleport/fly anomalies are corrected and rate-limited; sustained anomalies are logged and can trigger temporary restrictions.
- Conversation tokens are scoped and short-lived; a client cannot start an arbitrary NPC conversation, read another player's conversation, or reuse a ticket on another room/shard.
- Ticket replay is blocked by Redis nonce consumption; ticket audience prevents cross-room use.
- Rate limits apply to joins, reconnect/travel, movement inputs, RPCs, interactions, conversation starts, reports, and voice token requests (Redis token buckets + in-process limits).
- Names/badges come from the platform profile; staff/moderator impersonation is prevented by reserved names and badges. Display names are escaped in DOM UI and never rendered as HTML.
- No admin/debug commands in the production client bundle; load simulators live in `tools/load-sim` and never use production secrets.
- Full threat model: [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

## 6. Reconnect and Travel

### 6.1 Reconnect

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant Room as Colyseus source room
    participant P as Platform API
    participant S as Session service
    participant R as Realtime control API
    participant Redis as Redis

    Note over B,Room: WebSocket drops or browser sleeps
    Room->>Room: detect disconnect; retain pawn/seat for grace window; mark ghost
    Room->>P: internal player.disconnected {sessionId, graceUntil}
    B->>B: reconnect UI (prompt within ~5 s of detection)
    B->>P: POST /v1/sessions/{id}/reconnect {reconnectToken, attempt}
    P->>S: verify player owns session, room still alive, grace window
    alt room alive and grace active
        S->>Redis: reserve same seat (idempotent on sessionId+attempt)
        S->>R: check instance health
        S->>S: issue new single-use zone ticket
        S-->>B: new ticket + same roomId/endpoint
        B->>Room: joinById(roomId, ticket)
        Room->>Room: onAuth verifies ticket; restore pawn at last authoritative position
        Room-->>B: joined; current snapshot
        Room->>P: player.joined (reconnected)
    else grace expired or room gone/draining
        S->>S: select replacement room/shard (if capacity) and reserve a seat
        S-->>B: new roomId/endpoint/ticket + safe spawn info
        B->>Room: join new room; spawn at safe arrival point
    end
```

- **Ghost/retention:** on disconnect the room keeps the seat and the last authoritative transform. The pawn is marked disconnected: removed from interaction targets, AI conversation eligibility, and voice; it is hidden from other clients after a short fade (or shown as an inactive placeholder), player-player collision is off, and it does not block NPCs/doors. It remains in the server's seat count until grace expiry.
- **Reconnect token:** issued at `enter`, bound to `sessionId` + `playerId`, stored hashed server-side. It is accepted only with a valid access token for the same player. Rotation on each successful reconnect is recommended; it is not the only auth factor.
- **Idempotency:** reconnect requests are keyed by `sessionId + reconnectAttempt`; repeating the call returns the same active ticket until it is consumed or expires. A consumed ticket during an active connection cannot open a second connection; duplicate joins for the same session replace/close the older connection or are rejected, never create a duplicate pawn.
- **What survives:** durable quest/progress (PostgreSQL); world state only while the room lives; the seat/pawn position only within the grace window and same room.
- **What is lost:** in-flight AI turns (the client re-initiates `BeginInteraction`; a new conversation starts), LiveKit connection (needs a fresh token), transient movement buffers, and pending RPCs (client retries with request ID once).
- **Client behavior:** reconnect prompt within ~5 s of disconnect detection; automatic retry with jittered backoff; explicit "Reconnect" or "Leave" choices. If the room is full or gone, show alternatives without losing progress. Never an infinite spinner.

### 6.2 Zone Travel

Major zone changes are **reserve destination, leave old room, load zone, join new room**. There is no seamless cross-room handoff in v1.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant P as Platform API / Session
    participant R as Realtime registry
    participant Redis as Redis
    participant DB as PostgreSQL
    participant R1 as Source Colyseus room
    participant R2 as Destination room
    participant LK as LiveKit

    B->>P: POST /v1/sessions/{id}/travel {portalId, idempotencyKey}
    P->>P: validate portal (content/zone), cooldown, player state
    P->>R: ensure destination room + reserve seat (idempotent)
    R->>Redis: atomic capacity check + reservation
    alt destination full/unhealthy
        R-->>P: unavailable/full
        P-->>B: 409 destination_full / 503 unavailable; source room unchanged
    else reserved
        P->>DB: record travel request (pending, idempotencyKey)
        P-->>B: destination roomId, endpoint, ticket, arrival, loading manifest
        B->>B: loading screen; stop input; flush NPC audio; leave voice
        B->>R1: graceful leave (travel handoff)
        R1->>P: player.left (reason travel)
        B->>B: load destination zone manifest + chunks from CDN; build scene
        B->>R2: WSS joinById(roomId, ticket)
        R2->>R2: onAuth + capacity + spawn at portal arrival point
        R2-->>B: joined; room state
        B->>P: POST /v1/voice/token if voice enabled
        P-->>B: new LiveKit token/room for destination
        B->>LK: join new voice room
        P->>DB: travel request completed
    end
```

- **Reservation before leaving:** destination seat is reserved before the client disconnects from the source. If reservation fails, the player stays in the source room with a clear error. Source seat is held briefly during loading (handoff hold) so a failed load can return the player quickly; after the hold it is released.
- **Travel state machine (client):** `in_zone → travel_preparing → travel_loading → joining_destination → in_zone`, with `travel_failed → returned_to_source` or `disconnected`. UI states map directly to these; errors always offer retry or return.
- **Idempotency:** the travel request keyed by `idempotencyKey` returns the same reservation/ticket while valid. A repeated request after the destination join returns the current destination state rather than reserving a second seat. If the client crashes during loading, the platform resolves the last confirmed transition: if the destination join was confirmed, the session resumes in the destination; otherwise it resumes in the source or a safe replacement, without double seats.
- **What is lost/gained:** position resets to destination arrival portal; local scene assets load; NPC conversations close (no in-flight turn survives); voice leaves and rejoins; room-local world state does not transfer (doors reset); durable quests, progression, inventory, and evidence accepted before the close are unchanged. Zone travel is a fresh room connection, not a state handoff.
- **Chat/party:** party membership persists across travel; the party tries to travel together when each member is ready, with per-member destination reservations. Party voice is a separate LiveKit room (section 8) and can persist or be re-joined per mode.
- **Leaving:** explicit leave goes through `POST /v1/sessions/{id}/leave`; the room removes the pawn and releases the seat after confirmation. Kicks come from platform/moderation via `POST /internal/v1/rooms/kick`; the client receives a reason and returns to the menu. Drain is handled as in section 2.3.

## 7. Scaling, Operations, and Failure Handling

### 7.1 Per-Process Baseline and Metrics

Room logic runs inside one Node.js process per container (with its own memory; `@colyseus/schema` encoding on the event loop). Baseline hypotheses to measure in Phase 6:

| Resource | Hypothesis |
|---|---|
| CPU per 40-player station room at 20 Hz | ~10–25% of one vCPU including Rapier + patch encoding |
| Rooms per Node process (2 vCPU, 4 GB) | 4–8 station-sized rooms; fewer when rooms are dense with NPCs/objects |
| Process memory | 150–400 MB with several rooms; collider maps are shared per zone |
| Event loop lag p95 | < 20 ms; tick duration p95 < 50% of tick budget |
| Patch encode time | Included in tick; watch p99 at full rooms |
| Room cold ensure | Zone config + collider load; target < 1–2 s; prewarm spare for the station at pilot |

**Metrics:** rooms active, players connected, reservations, joins/leaves/disconnects, reconnect success rate/time, tick duration p50/p95/p99, patch bytes/s per room and per player, message rate, event loop lag, CPU/memory, Rapier step time, RPC latency/rate-limit hits, ticket failures by reason, drain duration, room crashes/restarts, client-reported latency/jitter/FPS tiers.

### 7.2 Horizontal Scaling and Draining

- Room processes are **stateless with respect to durable progress**. The platform selects a room and endpoint per session; clients connect directly to that process's WSS endpoint. No sticky load balancer is needed for room connections beyond TCP routing to the selected process.
- A Redis-backed **registry** maps `instanceId → { roomId, endpoint, zoneId, shardId, status, capacity, load, processId, heartbeatAt }`. Each room/process heartbeats; stale entries are marked unhealthy and removed from allocation before connections die.
- **Adding capacity:** deploy another realtime container, register it, and let `ensure` place new shards/rooms there. At pilot, capacity is planned manually/scheduled from metrics; autoscaling comes later.
- **Draining and restart:** rolling deploy sends `drain` to rooms on the old process. Each room stops admissions, notifies clients, and lets the platform issue replacement tickets (new shard/room) or returns players to the menu. A bounded drain window (e.g., 2–5 minutes for a full room) is configurable; then remaining connections are closed and the process exits. Crash recovery: orchestrator marks the process unhealthy, stops allocation, and players reconnect to replacement rooms at safe spawns; a replacement shard/room is ensured.
- **Connection storm:** after a process restart or platform incident, many clients reconnect at once. Mitigations: jittered exponential backoff on clients (e.g., base 0.5–2 s + jitter, capped), server admission rate limits per IP/session, reservations consumed atomically, ensure idempotency, and a small admission queue with `retryAfter` rather than instant rejection when the platform is healthy but temporarily saturated. Retry-After/429 is returned at the edge for storms that exceed capacity.
- **Seat reconciliation:** a periodic worker compares Redis seat counts with room-reported member counts, repairs drift, and expires orphaned reservations/retained seats.
- **Multi-region (later):** shards are region-placed; players route to the nearest healthy region. Durable data stays in the primary region (India) with data-residency review for expansion. Do not add regions until latency/demand data justifies it.
- **No Kubernetes at pilot:** Docker/Compose or a managed container service on a few VMs. Realtime processes start fast, and manual/scheduled capacity is enough for 20–50 peak concurrent players. Move to orchestration when many room processes need automated placement/failover.

### 7.3 Cost Drivers

- Realtime containers (vCPU hours, memory) — main variable cost; scales with concurrent rooms, not registered users.
- Redis operations and managed HA; PostgreSQL HA; object storage/CDN for static assets.
- Bandwidth (gameplay patches are small; LiveKit media and AI audio are separate budgets).
- Observability volume (sample traces; keep high-cardinality room IDs bounded).
- At pilot, idle capacity is intentional headroom; track cost per peak-concurrent-player-hour and cost per room-hour.

## 8. Human Voice via LiveKit (Separate from Colyseus)

Human voice is opt-in and completely independent of NPC AI audio. LiveKit handles media/SFU and signaling; Colyseus handles gameplay truth; the platform handles admission, tokens, and moderation. If LiveKit is down, gameplay and NPC conversations continue; if the room server is down, players disconnect regardless of voice.

### 8.1 Channel Model

Avoid one huge global voice room. Voice rooms are scoped so players in different shards/zones never share a media room, and private conversations use separate rooms entirely.

| Mode | LiveKit room name (deterministic) | Who joins | Spatial | Token scope |
|---|---|---|---|---|
| `proximity` | `zi:{zone_instance_id}:proximity` | Opted-in players in that zone room | Yes (client Web Audio panner) | `roomJoin`, canPublish, canSubscribe; room = that zone's voice room |
| `party` | `party:{party_id}` | Party members in the same world/shard (cross-zone party voice is later) | No | `roomJoin`; room = party voice room; publish/subscribe as party member |
| `private` | `private:{conversation_request_id}` | Two accepted players | No | `roomJoin`; only those two identities; short TTL |
| `private_room` | `room:{private_room_id}` | Members of that private room (host-moderated) | Configurable (station proximity within that room) | `roomJoin`; host/moderation controls |

- **Room naming:** deterministic from platform IDs, e.g., `zi:{zone_instance_id}:proximity`, `party:{party_id}`, `private:{conversation_request_id}`, or `room:{private_room_id}`. The platform computes the name and returns it with the token; clients never choose arbitrary LiveKit room names. Names are not secrets; access is controlled by signed tokens.
- **Proximity is one LiveKit room per zone instance**, not per cell. Inside it, clients subscribe selectively by distance (below) so the SFU does not forward every track to everyone and nearby conversation feels local.
- **Why not a global voice room:** everyone would receive every stream (cost, bandwidth, privacy, moderation blast radius), and token scoping could not isolate zones. Per-zone-instance scoping aligns voice with gameplay presence and travel/disconnect semantics.
- **Why not one room per grid cell for proximity:** moving players would constantly switch rooms and voices would cut at cell boundaries. A single room per zone instance with subscription-radius logic avoids boundary artifacts; evaluate if zone instances grow much larger than the station.

### 8.2 Token Issuance and Join

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant P as Platform API
    participant D as PostgreSQL
    participant LK as LiveKit (Cloud or self-hosted SFU)
    participant Z as Colyseus zone room

    B->>P: POST /v1/voice/token {sessionId, mode, partyId?/privateId?/privateRoomId?, idempotencyKey}
    P->>P: verify session active in zone instance, consent, voice sanction, membership, block rules
    P->>P: compute LiveKit roomName from mode + platform IDs
    P->>P: mint scoped LiveKit JWT (identity, room, grants, TTL, metadata)
    P->>D: audit voice token issuance (session, mode, roomName, jti)
    P-->>B: { token, url, roomName, expiresAt }
    B->>LK: connect(url, token) WebRTC
    LK-->>B: connected; participant list, tracks
    B->>Z: read nearby player positions (already replicated)
    B->>B: subscribe within radius; Web Audio PannerNode per participant
    LK-->>P: webhooks: participant_joined / left / track published
```

- The endpoint is `POST /v1/voice/token` (as in SYSTEM_ARCHITECTURE), called only after room admission for proximity and after membership validation for party/private rooms. The client never holds the LiveKit API key/secret.
- Token claims (LiveKit JWT): `sub`/identity = platform player ID (or a per-connection participant identity), `name` = public display name, `video`/room grant for the computed room name, `canPublish` (true for modes where the participant may speak), `canSubscribe`, `canPublishData` false at pilot, TTL short (e.g., 10–15 minutes) and renewable, plus non-sensitive metadata (mode, session ID optional). Refresh happens before expiry via the same endpoint with the active session.
- Platform validates: session is current and player is in the matching zone instance; human-voice setting is enabled (consent); player is not voice-suspended; for party/private, the player is a member and the target is not blocked; for `private`, both parties have accepted. Block relationships are checked at token time for private/party rooms; in shared proximity rooms, block is enforced on the client and by subscription filtering, with the limitation documented below.
- On join failure (LiveKit down, invalid token, room full), the client shows "voice unavailable" and continues gameplay; NPC conversations and movement are unaffected.
- LiveKit webhooks (`participant_joined`, `participant_left`, `track_published`, `room_finished`) update platform presence/audit. Webhooks are signature-verified; recording is disabled by default.

### 8.3 Client SDK, Capture, and Playback

- Use the LiveKit browser SDK (`livekit-client`, pin version). Create the room with adaptive stream/dynacast settings if they help audio-only rooms; test. Publish microphone with echo cancellation/noise suppression as available and Opus codec. Opus is the default audio codec; sample rate is negotiated by WebRTC (Opus 48 kHz internal, adaptive bitrate).
- **Opt-in:** human voice is off until the player enables it in settings or the voice panel. Joining a voice mode requires an explicit action (or a clear "join voice" prompt); never auto-publish the mic.
- **Push-to-talk:** PTT is supported for human voice as a separate keybinding from NPC PTT. Preferred implementation: connect to the LiveKit room and publish the mic track **muted**, then unmute on key down and mute on key up (`setMicrophoneEnabled`/track mute). This avoids connection setup latency when the player speaks. Voice-activity mode (always-on mic when joined) is the alternative setting; both show a clear mic state.
- **Deafen:** stops all remote voice output (local gain to zero and/or unsubscribe) and optionally mutes the mic; persists as a setting. **Mute:** local mic muted; indicator shown on nameplate through low-rate room state. Per-player volume sliders supported.
- **Positional audio (proximity):** subscribe to a remote participant's audio track when their replicated player position is within the subscribe radius (e.g., 30–35 m) and unsubscribe with hysteresis beyond it (e.g., 40–45 m). Re-evaluate at 2–4 Hz, not per frame. Build a Web Audio chain per participant: `MediaStreamTrack → MediaStreamAudioSourceNode → GainNode (user volume/mute) → PannerNode → master voice gain → destination`, with `panningModel: "HRTF"`, `distanceModel: "inverse"` (or exponential), `refDistance` ~2 m, `maxDistance` ~35 m, `rolloffFactor` ~1.0–1.5, and small cone settings. Update the panner from the interpolated Colyseus position of that participant; update `AudioContext.listener` from the local camera. Test HRTF cost with 10–20 audible sources; drop to equal-power or lower-quality panner if CPU-bound.
- **Where positions come from:** Colyseus player state (already replicated and interpolated). No separate position channel via LiveKit metadata is needed for proximity at pilot; if voice-only participants outside visual range are needed later, add a low-rate position message.
- **Privacy limitation:** LiveKit does not enforce a spatial radius in the SFU; a modified client with a valid proximity token could subscribe to any track in the same zone-instance room. Proximity is an audio/UX boundary, not a privacy boundary — all players in a zone instance are co-present by design. For strong privacy, use separate rooms (party/private/private_room). Blocking relies on client-side subscription filtering in shared rooms; token-time exclusion covers private/party rooms. Re-verify whether the chosen LiveKit tier exposes server-side participant subscription controls; if not, document the limitation and prefer separate-room designs for sensitive conversations.
- **Reconnect:** LiveKit SDK handles signaling/ICE reconnection automatically within a session; if the token expires or the room is recreated, request a fresh token. Leaving the zone, disconnecting from Colyseus beyond grace, or toggling voice off leaves the LiveKit room and stops capture. If voice cannot rejoin, gameplay continues.

### 8.4 Moderation for Human Voice

| Tool | Enforcement point | Notes |
|---|---|---|
| Local mute / individual volume | Client Web Audio / subscription | Persisted per player on the platform so it follows the account |
| Deafen / global voice off | Client | Leaves or silences all voice; stops capture when voice is off |
| Block | Platform social graph; token-time exclusion for private/party; client filter in shared proximity rooms | Block also prevents party/matchmaking/private placement with the blocked player. Shared-room media blocking is best-effort per the limitation above |
| Report (voice/text/behavior) | Platform reports API | Records reporter, reported player, zone instance, timestamp, channel/mode, category, description, and available session/text context; raw voice is not recorded continuously |
| Host controls (private room) | Platform → LiveKit RoomService admin API | Mute/unmute participant, remove participant (kick), lock room, set capacity; audit row per action |
| Global voice suspension | Platform moderation sanction; token issuance refuses and LiveKit admin removes participant | Applied with audit; appeals process |
| Recording | Disabled by default | If ever added: explicit consent, visible indicator, encrypted storage, short retention, access audit, jurisdiction review |

Reports from nameplates/scoreboard should capture the minimum context; if a short rolling evidence buffer is introduced later it is opt-in, consent-based, encrypted, short-retention, access-audited, and never used for anything else. At alpha, reports use metadata, text/chat context where present, and player history; repeat reports trigger temporary voice restrictions and review.

### 8.5 LiveKit Cloud vs Self-Hosted Trade-offs

| Factor | LiveKit Cloud | Self-hosted LiveKit SFU |
|---|---|---|
| Time to pilot | Fast: project, API key/secret, token minting, analytics | Must deploy SFU, Redis, TURN, TLS, scaling, monitoring |
| Region/latency | Managed regions; verify nearest POP to India and measured RTT/jitter | Full control of region/placement (India VMs) and network tuning |
| Cost | Per-minute/participant + egress pricing; validate at 20–50 peak concurrent voice users and model at 100–300 | VM egress bandwidth + ops labor + Redis + TURN; cheaper at steady high volume, more engineering |
| Ops burden | Low; webhooks/admin API still needed | Significant: upgrades, failover, capacity, monitoring, security patching |
| Features | Room admin APIs, webhooks, recording (disabled), noise cancellation add-ons (check plan) | Same core OSS features, but some managed features/egress regions may differ; verify |
| Data residency/compliance | Review DPA, data region, retention settings | Self-host gives strongest control; still needs DPA/legal review for India DPDP |
| Lock-in | Medium; token/room/webhook boundaries behind `HumanVoiceProvider` reduce it | Low vendor lock-in, high self-lock-in on ops |

**Pilot recommendation:** LiveKit Cloud unless self-hosting is already an operational strength. Keep the client integration and server token/admin calls behind a `HumanVoiceProvider` boundary so switching between Cloud and self-host is a configuration/deployment change, not an app rewrite. Pricing, India latency, participant limits, and egress are inputs to validate in the Phase 7 voice spike; no exact price is asserted here.

## 9. Presence, Friends, Party, and Private Rooms

| Feature | Data/authority | Behavior |
|---|---|---|
| Presence | Platform; Redis live presence + PostgreSQL last-seen/visibility | Shows world/shard/zone and coarse status (in menu, exploring, in conversation, in private room) only to friends/party or according to visibility settings. Never exposes exact position to non-friends |
| Friends | PostgreSQL social graph; requests/accept/remove/block | Friend requests require consent; presence fan-out via platform; client polls/subscribes to platform presence, not the Colyseus room |
| Party | PostgreSQL party membership + Redis/in-memory party state | Pilot max 4. Leader selects world/zone/Quick Play. Session service attempts atomic multi-seat reservation in the same room; if full, offers wait, switch shard, or explicit split (never silent splitting). Party persists across zone travel; party voice is a separate LiveKit room |
| Private rooms | Platform records (host, code hash, zone, language, capacity, access mode); dedicated room/shard capacity from a small pool or reserved shard | Created by host with capacity 4–16 (bounded by room capacity) and invite code (high entropy, rate-limited attempts, hashed at rest). Host can lock, mute, kick, start quests, end room. Per-player progress persists |
| Private 1:1 voice | Platform request/accept flow; LiveKit private room | Both parties must accept before token issuance; token scoped to their two identities; no recording |
| Quick Play | Platform scoring | Compatible build/content/region → healthy room below soft cap → friends/party in shard (preferred) → lower population to spread until density target reached → latency estimate. No skill/level separation; band stays private and only changes NPC output |
| Reporting/blocking | Platform moderation | Report from nameplate/scoreboard; block prevents social placement and is enforced at token time for private modes |

Social UI is DOM (React), not in-canvas. The room server sees only party/private binding as needed for spawn placement and nameplate badges; it is not the source of truth for social graphs.

## 10. Observability, Load Testing, and Failure Modes

### 10.1 Load Tests (`tools/load-sim`)

Synthetic Colyseus clients (headless Node bots using the same protocol as the browser client) and synthetic LiveKit clients; never ship cheat/dev commands in the production client.

| Test | Setup | Pass criteria (hypotheses) |
|---|---|---|
| Station capacity | 24, 40, 60 synthetic players moving, interacting, starting conversations | Tick target holds at 40; admission stops cleanly at hard cap; at 60, over-cap joins are rejected with no crash and no overbooking |
| Patch/bandwidth | 40 players in dense cells; measure per-client bytes/s and patch sizes | Downstream p95 within budget; cell filtering removes far players as expected |
| Zone cold start | Ensure + 40 joins over 60 s | Room active within target; tickets single-use; no duplicate seats |
| Reconnect storm | 40 players disconnect and reconnect within 60 s | All reconnect within grace when capacity holds; no duplicate pawns; Redis counts consistent |
| Travel burst | 20 players travel to a second zone at once | Reservations correct; no over-cap; failed travels keep source seat; idempotent retries |
| Conversation concurrency | 20 simultaneous NPC conversations per room/platform | Gateway queues/limits; no AI request storm; gameplay tick unaffected |
| Voice soak | 30 players in proximity voice for 30 min + 10 in party | LiveKit joins stable; no gameplay tick regression; voice bandwidth within budget |
| Platform outage drill | Platform API/AI gateway unavailable | Existing rooms keep ticking; NPC conversations degrade per AI doc; no state corruption on recovery; events replay idempotently |
| Process crash/drain | Kill or drain a room process mid-session | Clients detect, reconnect to replacement room/shard; durable progress verified in PostgreSQL |

Record results in the deployment capacity table; update soft/hard caps from measurements.

### 10.2 Failure Modes

| Failure | Effect | Behavior/mitigation |
|---|---|---|
| Colyseus room process crash | Players in those rooms disconnect | Platform marks instance unhealthy; clients reconnect to a replacement room/shard; durable progress safe; in-flight conversations lost |
| Room full at enter | Join refused | 409 `world_full` + alternative shard; no overbooking |
| Redis unavailable | New admissions/tickets uncertain | Fail closed for new admissions with retryable 503; existing rooms continue; seat counts reconciled when Redis returns |
| PostgreSQL unavailable | Platform writes fail | Room simulation continues; joins/evidence/quest updates fail or queue via outbox; no partial truth; alert |
| LiveKit unavailable | Human voice off | "Voice unavailable" state; gameplay, movement, NPC AI, and quests continue |
| Colyseus WS degraded/lossy | Movement jitter, RPC delays | Prediction/interpolation hides small loss; input rate limits drop stale inputs; reconnect on disconnect; AI audio is a separate connection |
| Ticket/key rotation mismatch | Join failures | Overlapping key IDs; health check probes ticket validation; rollback key rotation |
| Duplicate/ghost pawn after reconnect | Visual confusion | Idempotent reconnect keyed by session/attempt; room replaces old connection and removes duplicate on leave |
| Mobile/background tab | Client stops simulating/throttles | Server continues; client resumes with snapshot; disconnect after missed heartbeats/grace |

### 10.3 Security and Abuse Summary

- Tickets are signed, scoped, short-lived, single-use; conversation tokens are scoped to player+NPC+zone; LiveKit tokens are scoped to room/identity/grants and short-lived.
- All state-changing gameplay requests are rate-limited and validated server-side; capacity is enforced in Redis atomically; bans/sanctions are checked at join and token issuance.
- No secrets in the browser bundle or repo; LiveKit API secret and signing keys live in the secret manager; WAF/CSP/TLS at edge; WebSocket origin and auth checks.
- Room state contains only public display fields; no private profile, email, quest internals, or conversation content.
- Human voice is opt-in, reportable, mutable, blockable, and never recorded by default; LiveKit admin actions are audited.
- Denial-of-service: per-IP/connection limits at the edge, input flood limiting, oversized message rejection, connection cap per IP, and jittered reconnect. Load-sim tools run in isolated staging with synthetic accounts.
- Full threat model: [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

## 11. Decisions and Open Questions

### Settled Decisions

- Browser-only client; Colyseus zone rooms on Node.js + TypeScript are authoritative for gameplay; FastAPI platform owns durable truth; PostgreSQL durable; Redis ephemeral.
- One live zone room per zone per shard at pilot; open a new shard when a zone approaches the soft cap.
- Platform-issued short-lived single-use tickets; room `onAuth` validation; Redis nonce consumption and atomic seat reservation; fail closed on uncertainty.
- Quantized Colyseus schema for state, cells/relevance for interest management, server-authoritative movement with Rapier and client prediction/reconciliation.
- Zone travel via destination reservation, loading screen, and a new room join; reconnect with grace retention and a new ticket.
- Human voice on LiveKit WebRTC, separate from Colyseus and from AI NPC audio, with platform-issued scoped tokens and per-zone-instance/per-party/per-private room naming.
- No Kubernetes at pilot; Docker on VMs/managed containers; drain/restart and horizontal room processes with Redis registry.

### Open Questions / Spikes

1. **Capacity on target hardware:** measure 24/40/60-player stations; set hard/soft caps and rooms-per-process from measured tick/CPU/bandwidth, not assumptions.
2. **Colyseus interest management:** confirm the pinned version's per-client state filtering (`@view()`/StateView) behavior for map entries vs a cell-membership fallback; measure patch overhead and join snapshot size.
3. **Tick/patch tuning:** 20 Hz vs 30 Hz simulation; input rate and interpolation buffer values at 80–150 ms and 100–200 ms RTT with loss.
4. **Reconnect grace length:** balance courtesy for refreshes/network blips against seat hoarding; per-zone config; whether retained ghosts should count toward capacity at full rooms.
5. **Travel rollback API:** finalize explicit seat release vs TTL/notification rollback; freeze the internal release semantics in API_DESIGN.
6. **Redis seat script and reconciliation:** implement and test Lua atomic reservation/release/convert; define reconciliation cadence and behavior on Redis failover.
7. **Voice room model and LiveKit tier:** validate LiveKit Cloud India latency/pricing/limits and whether server-side subscription/block controls exist; decide Cloud vs self-host with the Phase 7 bake-off.
8. **Positional audio tuning:** HRTF panner CPU with many sources, reference/max distances, station noise levels, PTT vs open-mic defaults, echo cancellation behavior with game audio.
9. **Party/private capacity pool:** whether private rooms reserve dedicated headroom or share public shard capacity at pilot; cost/ops decision.
10. **Zone travel for parties:** atomic multi-member destination reservations vs per-member sequential with clear failure states.
11. **Multi-region timing:** single India region at pilot; criteria for adding a second region based on player latency and shard demand.
12. **Parental/minor policy impact:** voice restrictions and private-room defaults for minors, pending legal review.

## 12. Sources

- Colyseus documentation (rooms, schema, StateView, matchmaker, reconnection): https://docs.colyseus.io/
- Rapier 3D physics documentation: https://rapier.rs/docs/
- LiveKit documentation (tokens, rooms, web SDK, admin APIs, webhooks, self-hosting): https://docs.livekit.io/
- LiveKit Web SDK: https://docs.livekit.io/client-sdk-js/
- Web Audio API (MDN): https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API
- PannerNode (MDN): https://developer.mozilla.org/en-US/docs/Web/API/PannerNode
- WebRTC / RTCPeerConnection (MDN): https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
- Three.js WebGPURenderer: https://threejs.org/docs/#api/en/renderers/WebGPURenderer
- Full source register: [SOURCES.md](SOURCES.md)
