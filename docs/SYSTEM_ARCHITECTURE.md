# System Architecture

> **Implementation status (2026-12-26):** Built: the browser client only (`apps/web`, `apps/city`, `apps/shared`). No backend service exists. The `services/`, `packages/`, `contracts/`, `content/` and `infra/` folders are not created. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Architecture baseline · Research snapshot: 2026-12-25
> Related: [TECH_STACK.md](TECH_STACK.md) · [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) · [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md) · [DEPLOYMENT_ARCHITECTURE.md](DEPLOYMENT_ARCHITECTURE.md)

## 1. Architecture at a Glance

BhashaVerse is a **browser-only web game** with four separated planes:

| Plane | What it does | Protocol | Authority |
|---|---|---|---|
| **Browser client** | Renders the Three.js/WebGPU city, captures microphone, plays audio, shows DOM UI/captions | WSS to room server; WSS to AI gateway; HTTPS to platform; WebRTC to LiveKit | None; predicts locally and renders server-approved state |
| **Realtime gameplay** | Player movement, interaction ranges, NPC actors, doors/portals, triggers, room state | Colyseus WSS to browser | Colyseus zone room (Node/TS) |
| **Platform** | Identity, worlds, shards, seats, quests, progression, moderation, content registry, tickets | HTTPS REST + internal HTTPS | Platform service + PostgreSQL |
| **Conversation** | STT, NPC dialogue, TTS, semantic quest evidence | WSS audio/control to client; HTTPS/WSS to vendors | AI gateway orchestrates; quest engine validates evidence |
| **Human voice** | Opt-in player-to-player audio | LiveKit WebRTC | LiveKit SFU for media; platform for tokens/moderation |

Two boundaries are non-negotiable:

1. **Game truth is not produced by an LLM.** AI produces dialogue and *candidate evidence*; deterministic quest/room/platform code decides completion, XP, and permissions.
2. **Human voice never passes through the AI pipeline.** LiveKit handles player voice; Sarvam-backed services handle AI NPC voice.

The browser is treated as hostile. Every state-changing request is authorized and validated server-side.

## 2. Overall System Architecture

```mermaid
flowchart TB
    subgraph Browser["Browser — Three.js + WebGPU client"]
        UI["DOM UI · HUD · captions"]
        World["Three.js scene · asset streaming · Web Audio"]
        Game["Input · predicted character · animation"]
        AIClient["AI conversation client · mic capture · playback"]
        VoiceClient["LiveKit client · human voice"]
    end

    subgraph Edge["Edge"]
        CDN["Static CDN<br/>app bundle · GLB/KTX2 chunks · audio"]
        WAF["TLS · WAF · API gateway · rate limits"]
    end

    subgraph Realtime["Realtime plane — Node/TS"]
        R1["Colyseus room<br/>station · shard 1"]
        R2["Colyseus room<br/>other zone/shard"]
        RRouter["Room registry · seat/ticket auth<br/>Redis presence"]
    end

    subgraph Platform["Platform plane — FastAPI modular monolith"]
        API["REST API"]
        Session["Identity · worlds · sessions · matchmaking"]
        Quest["Quest engine · progression · content"]
        Mod["Moderation · reports · voice tokens"]
        GW["AI gateway · WebSocket"]
        AIOrch["AI orchestrator · context · evaluator · adapters"]
        Workers["Workers · cleanup · rollups · summaries"]
    end

    subgraph Data["Data plane"]
        PG[("PostgreSQL")]
        Redis[("Redis")]
        Obj[("Object storage<br/>private evidence/exports")]
    end

    subgraph External["External providers"]
        Sarvam["Sarvam AI<br/>Saaras · 105B · Bulbul"]
        AltAI["Secondary AI provider<br/>before public launch"]
        LiveKit["LiveKit Cloud / SFU"]
    end

    subgraph Obs["Observability"]
        OTel["OpenTelemetry · metrics · logs · traces"]
    end

    Browser -->|"HTTPS: auth, worlds, sessions, quests"| WAF --> API
    Browser -->|"WSS: Colyseus state sync + RPC"| R1
    Browser -->|"WSS"| R2
    Browser -->|"WSS: audio + turn control"| GW
    Browser <-->|"WebRTC: human voice"| LiveKit
    Browser -->|"HTTPS: app, GLB, KTX2, audio"| CDN

    API --> Session
    API --> Quest
    API --> Mod
    API --> PG
    API --> Redis
    Session --> PG
    Session --> Redis
    Quest --> PG
    GW --> AIOrch
    AIOrch --> Sarvam
    AIOrch -.-> AltAI
    AIOrch -->|"candidate evidence"| Quest
    GW --> PG
    Workers --> PG
    Workers --> Redis

    API -->|"reserve/ensure room, drain"| RRouter
    RRouter --> R1
    RRouter --> R2
    R1 -->|"internal HTTPS events, presence"| API
    R2 --> API
    Mod -->|"tokens, remove/mute"| LiveKit
    API -->|"room tokens"| LiveKit
    AIOrch -->|"evidence, usage"| PG

    API --> OTel
    R1 --> OTel
    R2 --> OTel
    GW --> OTel
    AIOrch --> OTel
    Browser -->|"client telemetry, consent-aware"| OTel
    Sarvam -.->|"provider metrics"| OTel
    LiveKit -.->|"webhooks/metrics"| OTel
```

### Notes

- Browser rendering is client-side. There are **no cloud GPU rendering servers** at pilot; the CDN serves the app and assets.
- The realtime room server is a lightweight Node process, not a native game server. It does not render video or audio.
- AI orchestrator and platform are one FastAPI deployment at pilot; they are drawn separately because they scale/fail differently. Workers may be a separate process/deployment from day one.
- Object storage for private evidence is separate from the public/CDN asset bucket.

## 3. Component Architecture

### 3.1 Browser Client (Three.js + WebGPU)

Use TypeScript modules with explicit boundaries. React/DOM handles menus, HUD, captions, forms, and settings; Three.js owns the 3D canvas and game loop. Do not render critical UI only inside the canvas.

| Module | Responsibility | Must not do |
|---|---|---|
| `app-shell` | Boot, auth state, routing between login/character/world UI, settings, feature flags, service worker/update prompt | Hold game truth or provider secrets |
| `renderer` | WebGPURenderer/TSL setup, WebGL2 fallback, post-processing, color management, quality tiers, resize/visibility handling | Decide gameplay state |
| `world` | Zone scene graph, GLB chunk loading, lighting, reflection/lightmaps, LODs, environment audio hooks | Load the whole city at once |
| `assets` | Manifest loading, GLTF/KTX2/Meshopt/Draco loaders, cache, budgets, placeholder fallbacks, preload queue | Trust client files for rewards or answers |
| `character` | Local player controller, camera, input, animation state, Rapier controller, prediction/interpolation | Send authoritative positions; server validates |
| `net-room` | Colyseus client, auth/ticket join, schema listeners, RPC/event publishing, reconnect handling | Use WebSocket for AI or human voice |
| `interaction` | Proximity prompt, raycast/LOS hint, `BeginInteraction` request, interaction state UI | Open an NPC conversation without the room's token |
| `conversation-client` | Mic permission/capture (AudioWorklet), 16 kHz PCM framing, WSS protocol, sentence-chunk audio playback, captions, lipsync/gesture driver, barge-in flag | Generate replies or call Sarvam directly |
| `human-voice` | LiveKit join/leave, mic publish, participant subscriptions, Web Audio positional panner, mute/block, speaking indicators | Route voice through AI gateway |
| `quest-ui` | Quest journal, objectives, hints, debrief, completion notifications | Compute rewards/completion |
| `social-ui` | Friends/party/private room UI, reports, blocks/mutes, account settings | Store an independent copy of social graph beyond cache |
| `telemetry` | Consent-aware client errors/perf events, crash reporting, correlation IDs | Send tokens/audio/transcripts/PII |

**Client state:** a small typed store holds `AuthState`, `WorldCatalog`, `SessionState`, `RoomState` (network/room), `QuestViewModel`, `ConversationState`, `VoiceState`, and `Settings`. Server events update the store; UI subscribes. The Three.js world reads the store/systems rather than React state.

**Browser/UX constraints:**

- WebGPU is used when available; `WebGPURenderer`'s WebGL2 fallback (or a clearly documented alternate renderer path) supports browsers without WebGPU at reduced quality. Run automated compatibility checks; do not assume all browsers behave identically.
- Audio requires a user gesture to unlock `AudioContext`; onboarding naturally provides clicks/mic permission.
- The game handles tab visibility/background throttling: pause or lower render/network rate appropriately, but room presence/voice rules must be explicit.
- Network loss shows reconnect UI; the client never displays an infinite spinner. Each async flow has timeout/error states.

### 3.2 Realtime Zone Room Server (Node.js + Colyseus)

| Component | Responsibility |
|---|---|
| `room-on-auth` | Validates signed zone ticket (audience, expiry, one-time nonce via Redis/room cache), player/session binding, build/protocol version, sanctions cache, capacity |
| `zone-room` | Colyseus room for one zone instance/shard: room state schema, tick loop, player join/leave, reconnect grace, room lifecycle |
| `player-state` | Authoritative position/yaw/animation state, interaction state, nameplate fields; per-player input processing |
| `physics` | Rapier world from static zone collider data; kinematic character controller for inputs; raycasts for line-of-sight/interaction range; triggers |
| `npc-actors` | Role NPC presence, placement, schedule/idle state, busy state, interaction radius; attaches conversation session to player/NPC |
| `world-state` | Doors, portals, seats, ticket machines, departure board state, zone triggers |
| `events-out` | Authenticated internal events to platform: joined/left/disconnected, area entered, NPC interaction started/ended, triggers, violation/anomaly reports |
| `lifecycle` | Health/heartbeat, capacity reporting, drain/kick commands, graceful shutdown, snapshot/resume not required for durable progress |
| `telemetry` | OTel metrics/traces, room tick/patch size/CPU, reconnect events |

Rooms are intentionally stateless with respect to durable progress: a restart loses only ephemeral positions/in-flight turns. Quest/XP/progression live in Postgres.

**Internal realtime API:** `/internal/v1/rooms/ensure`, `/reserve-seat`, `/drain`, `/kick`, `/health`, `/registry`. The platform's session service is the only caller with orchestration permission (mTLS/service auth).

### 3.3 Platform Service (FastAPI Modular Monolith)

Modules:

- `identity` — accounts, identities, sessions/tokens, roles, consents, deletion/export.
- `players` — profiles, languages/bands, settings, social graph (friends/blocks/party).
- `worlds` — world/zone registry, shard directory, room instance registry.
- `sessions` — enter/travel/reconnect/leave, seat reservation with realtime service, tickets, party placement.
- `quests` — content registry, quest instances, evidence validation, completion.
- `progression` — XP ledger, levels, badges, streaks, leaderboards.
- `conversations` — conversation/turn metadata, context snapshots, usage.
- `voice` — LiveKit token issuance, channels, moderation actions, webhooks.
- `moderation` — reports, evidence, sanctions, audit.
- `content` — schema validation, version activation, localization completeness, manifest.
- `ai` — gateway, orchestrator, context assembler, evaluator, provider adapters, prompts, usage.

Routes are thin. Modules own their tables and expose public service functions; no module reads another module's ORM models directly. In-process domain events/outbox at pilot.

### 3.4 AI Orchestration and Conversation Gateway

- **Gateway (WSS):** authenticates conversation token issued via room's `BeginInteraction`; owns turn state machine, audio framing, quotas, timeouts, and backpressure.
- **Context assembler:** bounded prompt from immutable NPC card, trusted scene facts, active quest objective context, level band, and recent transcript. No other players' data, no secrets, no hidden answer keys.
- **Dialogue service:** streams `sarvam-105b-conversations` via `/v2/chat/completions`; sends tokens to client and sentence chunks to TTS; no tools/state mutation.
- **Speech services:** Saaras v4 realtime STT and Bulbul v4 Flash TTS adapters, streaming and prewarming.
- **Evaluator:** separate model call returning allow-listed facts; submits to quest engine with idempotency.
- **Fallback controller:** circuit breakers, secondary provider (after integration), static lines/cache.
- **Usage meter:** provider/model/units/latency/cost per turn; budgets/quotas.

Detailed protocol: [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md).

### 3.5 Quest Engine and Progression

Quest definitions live in Git (`content/quests`) and are validated in CI. Quest instances/evidence/rewards are stored in PostgreSQL. Only the quest engine applies state transitions from (a) validated room events and (b) evaluator candidate facts. XP is an append-only ledger; Redis leaderboards are rebuildable. Full design: [QUEST_ENGINE.md](QUEST_ENGINE.md).

### 3.6 Human Voice (LiveKit)

- Client enables voice → calls `POST /v1/voice/token` with active session and mode (`proximity`, `party`, `private`, `private_room`).
- Platform validates admission, consent, sanction, party/private membership, computes LiveKit room name from zone instance/party/private ID, mints a scoped JWT with publish/subscribe grants and participant identity, returns token + LiveKit URL + room name.
- Client connects with LiveKit Web SDK, publishes mic, subscribes to allowed participant audio, and spatializes via Web Audio PannerNode using participant positions/nameplates. Client updates own position for others' panner calculations (via low-rate room state or LiveKit participant metadata—choose one and keep rate low).
- LiveKit server APIs handle room admin (mute/remove participant, room metadata) for moderation and private-room hosts; webhooks update membership/audit.
- Voice is independent of NPC AI audio; a LiveKit outage leaves rooms/NPC conversations running (and vice versa).

Full design: [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md).

## 4. Communication Patterns

| From → To | Protocol | Payload | Sync/async | Auth |
|---|---|---|---|---|
| Browser → Platform | HTTPS REST | Auth, worlds, sessions, quests, reports, tokens | Request/response | Access token; refresh token rotation |
| Browser ↔ Room server | WSS (Colyseus) | Schema state patches, input RPCs, interactions, chat/events | Real-time bi-directional | Zone ticket in join/auth; room session |
| Browser ↔ AI gateway | WSS | Binary mic PCM + JSON turn/control, text deltas, audio chunks | Streaming | Short-lived conversation token bound to player+NPC+zone |
| Browser ↔ LiveKit | WebRTC (signaling + media) | Human voice | Real-time | LiveKit JWT room token |
| Browser ← CDN | HTTPS | App bundle, GLB/KTX2/audio chunks, manifests | Request/response + cache | Public immutable content; integrity hashes |
| Room server → Platform | Internal HTTPS | Room heartbeat/status, player join/leave/disconnect, area/interaction/trigger events | Async events/request | Service identity/mTLS; per-room credentials |
| Platform → Room service | Internal HTTPS | Reserve/ensure room, drain, kick, config | Request/response + idempotency | Service identity/mTLS |
| Room server → AI gateway | Internal HTTPS | Open/close conversation after validated interaction | Request/response | Service identity; no public exposure |
| Platform ↔ LiveKit | HTTPS | Access token generation, admin APIs, webhooks | Request/response | LiveKit API key/secret server-side; signed webhooks |
| AI orchestrator → Sarvam/Alt | HTTPS/WSS | Audio, prompts, TTS text | Streaming | Provider key from secret manager; egress-only |
| Services → Data | Native | SQL, Redis, S3 | Mixed | Least-privilege credentials, TLS |
| Services → OTel | OTLP | Traces/metrics/logs | Async | Private collector/auth |

### Delivery semantics

- Room state patches are ordered per room/connection; client RPCs carry request IDs; interaction RPCs are acknowledged/retried carefully with server-side idempotency.
- Quest evidence submission is at-least-once from gateway, idempotent by `turn_id`; room events idempotent by `event_id`.
- Room events to platform may be buffered briefly during platform hiccups, but durable quest completion requires platform acceptance. The room never awards XP locally.
- Provider calls are not blindly retried after partial audio has been emitted; cancel and use controlled retry/fallback.
- Internal events include `event_id`, `occurred_at`, `schema_version`, `correlation_id`, `causation_id`.

## 5. Key Lifecycles

### 5.1 Enter World and Reconnect

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant P as Platform API
    participant S as Session service
    participant R as Realtime service
    participant Room as Colyseus zone room
    participant V as LiveKit

    B->>P: POST /v1/sessions/enter {world, zone, mode, party?}
    P->>S: select shard/room + reserve seat
    S->>R: ensure room / reserve seat (idempotent)
    R-->>S: roomId, endpoint, instanceId
    S->>S: issue signed zone ticket + reconnect token
    S-->>P: session + ticket
    P-->>B: endpoint, roomId, ticket, expiresAt
    B->>Room: WSS joinById(roomId, ticket)
    Room->>Room: onAuth: verify ticket audience/expiry/nonce/capacity/sanctions
    Room-->>B: joined, room schema + own player state
    Room->>P: internal player.joined event
    B->>P: POST /v1/voice/token (opt-in)
    P-->>B: LiveKit JWT + room name/url
    B↔V: WebRTC join, publish mic, subscribe audio
    Note over B,Room: Player moves/interacts via WSS input/RPCs

    alt disconnect
        Room->>P: player.disconnected; start grace window
        B->>P: POST /v1/sessions/{id}/reconnect with reconnect token
        P->>S: verify owner + room still available
        S->>R: reserve same seat (or alternative)
        S-->>B: new ticket + same/new roomId
        B->>Room: WSS rejoin with ticket
        Room->>Room: restore pawn within grace or spawn safely
    end
```

### 5.2 NPC Conversation Lifecycle

Required pipeline: **mic → Web Audio capture → Saaras STT → context + Sarvam 105B conversations → Bulbul TTS → Web Audio playback → NPC animation/lipsync**.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant Z as Colyseus room
    participant G as AI gateway
    participant STT as Saaras v4 STT
    participant C as Context assembler
    participant L as Sarvam 105B conversations
    participant E as Evaluator
    participant Q as Quest engine
    participant T as Bulbul v4 Flash
    participant DB as PostgreSQL

    B->>Z: rpc BeginInteraction(npcActorId)
    Z->>Z: validate distance, LOS, NPC availability, cooldown
    Z->>G: POST /internal/v1/conversations {player, session, zoneInstance, npc}
    G->>Q: get active quest/objective context (minimal)
    Q-->>G: active objective facts/context
    G-->>Z: conversationId + token + wsUrl
    Z-->>B: conversation token + wsUrl + npc metadata

    B->>G: WSS connect + token
    B->>G: speech.start + PCM frames (16kHz mono linear16)
    G->>STT: realtime session: target locale, codemix, keyterms
    STT-->>G: transcript.partial
    G-->>B: listening / partial captions
    B->>G: speech.end
    STT-->>G: transcript.final
    G->>C: assemble context (NPC card + scene + quest + band + recent turns)
    C-->>G: prompt
    G->>L: POST /v2/chat/completions stream=true
    L-->>G: text deltas
    G->>T: synthesize sentence chunks (HTTP/WS streaming)
    T-->>G: audio chunks
    G-->>B: npc.text.delta + binary audio chunks
    B->>B: Web Audio spatial playback + captions + lipsync/gesture

    par Evidence evaluation
        G->>E: evaluate (final transcript + prompt/version + allowed facts)
        E-->>G: candidate facts + confidence + rationale
        G->>Q: SubmitEvidence(turnId, facts)
        Q->>DB: validate idempotency/role/source/threshold; update objectives
        Q-->>B: quest progress (push/poll)
    end

    B->>Z: rpc EndInteraction / walk away / timeout
    Z->>G: close conversation
    Note over G,STT: Cancel provider streams on close/error/barge-in
```

**Rules shown:** room validates proximity/LOS before issuing token; gateway validates token again; prompt contains only scoped context; dialogue has no tools/DB; evaluator returns only allow-listed facts; quest engine decides state; TTS/audio streams while evidence evaluates in parallel.

### 5.3 Multiplayer Join/Travel Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant P as Platform API/Session
    participant R as Realtime service/registry
    participant R1 as Source Colyseus room
    participant R2 as Destination room
    participant Redis as Redis
    participant DB as PostgreSQL

    B->>P: POST /v1/sessions/{id}/travel {portalId}
    P->>R: reserve seat in destination room (idempotent)
    R->>Redis: capacity check + reservation
    alt destination full/unhealthy
        R-->>P: unavailable/full
        P-->>B: 409 error; source room unchanged
    else reserved
        P->>DB: record travel request
        P-->>B: destination roomId/endpoint/ticket + loading info
        B->>B: show loading screen; stop input; leave voice
        B->>R1: graceful leave / travel handoff
        R1->>P: player left (travel)
        B->>B: load destination zone manifest + chunks from CDN
        B->>R2: WSS join with ticket
        R2->>R2: onAuth + capacity + spawn at portal arrival
        B->>P: POST /v1/voice/token if voice enabled
        P-->>B: new LiveKit token for destination room
    end
```

### 5.4 Quest Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant P as Platform/Quest API
    participant Q as Quest engine
    participant Z as Colyseus room
    participant G as AI gateway
    participant E as Evaluator
    participant DB as PostgreSQL
    participant Pro as Progression

    B->>P: POST /v1/quests/{id}/instances
    P->>Q: validate prereqs/band/language; create instance + seed params
    Q->>DB: insert quest/objective instances
    Q-->>B: quest view + objectives
    Z->>P: load active quest markers (room restart/sync)
    alt world action
        B->>Z: reach area/trigger or interact with object
        Z->>P: internal world event (idempotent)
        P->>Q: apply event
    else spoken objective
        B->>Z: BeginInteraction + speak to NPC
        Z-->>B: conversation token
        B->>G: audio/turn
        G->>E: evaluate allowed facts
        E-->>G: facts
        G->>Q: submit evidence (turnId)
    end
    Q->>DB: validate and apply evidence/event in one transaction
    alt quest complete
        Q->>DB: mark completed + reward events
        Q->>Pro: award XP/badges (idempotent ledger)
        Pro->>DB: append ledger
        Q-->>B: quest.completed + debrief
    else progress
        Q-->>B: objective progress
    end
```

### 5.5 World Loading and Streaming

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant CDN as CDN
    participant P as Platform
    participant R as Colyseus room

    B->>P: enter world/zone (or select world)
    P-->>B: session + zone manifest URL
    B->>CDN: fetch zone manifest (chunks, LODs, audio, hashes)
    CDN-->>B: manifest
    B->>CDN: fetch boot chunk (station shell/forecourt) + shared textures/models
    CDN-->>B: GLB/KTX2/audio chunks (cached immutable)
    B->>B: build scene; load collider map; start render loop
    B->>R: join room; receive other players/room state
    Note over B: Player moves near area boundary
    B->>CDN: prefetch next chunk when within prefetch radius
    CDN-->>B: next GLB/KTX2 chunk
    B->>B: swap high-detail chunk; drop distant nonessential chunk from scene
    Note over B: Railings/trigger data remain loaded from collider map
```

### 5.6 Deployment Shape

```mermaid
flowchart TB
    subgraph Users["Players"]
        Browser["Desktop browsers<br/>WebGPU / WebGL2 fallback"]
    end

    subgraph Edge["Edge"]
        CDN["CDN<br/>app + assets + audio"]
        WAF["TLS/WAF/API gateway"]
    end

    subgraph India["India region"]
        API["Platform containers<br/>FastAPI API + AI gateway"]
        Worker["Workers<br/>evals, cleanup, rollups"]
        RT["Realtime containers<br/>Colyseus rooms"]
        PG[("Managed PostgreSQL HA")]
        Redis[("Managed Redis HA")]
        Obj[("Private object storage")]
    end

    subgraph External["External services"]
        Sarvam["Sarvam AI"]
        Alt["Secondary AI"]
        LK["LiveKit Cloud / SFU"]
    end

    subgraph Ops["Ops"]
        OTel["OTel Collector"]
        Obs["Metrics/logs/traces/alerts"]
        Secret["Secret manager"]
        CI["CI/CD"]
    end

    Browser --> CDN
    Browser --> WAF --> API
    Browser <-->|"WSS"| RT
    Browser <-->|"WSS AI audio"| API
    Browser <-->|"WebRTC"| LK
    API --> PG
    API --> Redis
    API --> Obj
    API --> Sarvam
    API -.-> Alt
    API --> LK
    Worker --> PG
    Worker --> Redis
    RT --> Redis
    RT --> API
    API --> RT
    API --> OTel
    RT --> OTel
    Worker --> OTel
    OTel --> Obs
    Secret -.-> API
    Secret -.-> RT
    CI -.-> API
    CI -.-> RT
```

Details and sizing/cost: [DEPLOYMENT_ARCHITECTURE.md](DEPLOYMENT_ARCHITECTURE.md).

## 6. Repository Architecture

```text
bhashaverse/
├── README.md
├── .gitignore
├── .editorconfig
├── docs/
│   └── adr/                       # Optional split ADR files; summary in ARCHITECTURE_DECISIONS.md
├── apps/
│   └── web/                       # Three.js + WebGPU browser client
│       ├── package.json
│       ├── vite.config.ts
│       ├── index.html
│       ├── public/                # Fonts, favicon, tiny static assets
│       └── src/
│           ├── main.ts
│           ├── app/               # Boot, routing, React shell, settings, auth UI
│           ├── renderer/          # WebGPURenderer, TSL nodes, post-processing, quality tiers
│           ├── world/             # Scene graph, chunk streaming, lighting, LODs, audio emitters
│           ├── assets/            # Manifest, loaders, cache, budget/fallback
│           ├── character/         # Controller, camera, input, prediction/interpolation, animation
│           ├── physics/           # Rapier wrapper, colliders, character controller
│           ├── net/               # Colyseus client, room protocol, reconnect
│           ├── interaction/       # Prompts, BeginInteraction/EndInteraction, range hints
│           ├── conversation/      # Mic capture, AI WSS protocol, playback, captions, lipsync
│           ├── voice/             # LiveKit client, positional Web Audio, mute/block
│           ├── quest/             # Quest store/view models, hints, debrief
│           ├── social/            # Party/friends/private room UI
│           ├── telemetry/
│           └── styles/
├── services/
│   ├── realtime/                  # Node/TS + Colyseus zone room service
│   │   ├── package.json
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── rooms/             # zone-room.ts, schema.ts, onAuth.ts
│   │   │   ├── simulation/        # tick, movement validation, Rapier world, triggers
│   │   │   ├── npc/               # role NPC actors/state
│   │   │   ├── platformClient.ts  # internal API events
│   │   │   ├── registry.ts        # room registry, seat reservation, drain/kick
│   │   │   └── telemetry.ts
│   │   └── tests/
│   └── platform/                  # FastAPI modular monolith
│       ├── pyproject.toml
│       ├── alembic/
│       ├── app/
│       │   ├── main.py
│       │   ├── core/              # config, security, DB, Redis, OTel, errors
│       │   ├── api/v1/            # thin REST routes
│       │   ├── modules/
│       │   │   ├── identity/
│       │   │   ├── players/
│       │   │   ├── worlds/
│       │   │   ├── sessions/
│       │   │   ├── quests/
│       │   │   ├── progression/
│       │   │   ├── conversations/
│       │   │   ├── voice/
│       │   │   ├── moderation/
│       │   │   └── content/
│       │   ├── ai/
│       │   │   ├── gateway/       # WSS protocol + turn state machine
│       │   │   ├── orchestrator/
│       │   │   ├── context/
│       │   │   ├── evaluator/
│       │   │   ├── providers/     # SttProvider, DialogueProvider, TtsProvider, QuestEvaluator
│       │   │   ├── prompts/
│       │   │   └── usage/
│       │   └── workers/
│       ├── tests/
│       └── scripts/
├── packages/
│   └── shared/                    # TS types, protocol constants, schemas/validators used by web + realtime
├── contracts/
│   ├── openapi/                   # REST contract
│   ├── ws/                        # AI conversation + room event JSON Schemas
│   ├── events/                    # Internal domain event schemas
│   ├── content/                   # Quest, NPC, world, localization schemas
│   └── generated/                 # Generated client/server types/DTOs
├── content/
│   ├── languages/
│   ├── worlds/                    # Zone definitions, chunk manifests, portals, spawn points
│   ├── npcs/
│   ├── quests/
│   ├── localizations/
│   ├── audio/                     # Ambient/static line scripts, announcements, cues
│   └── provenance/                # Asset license register (no source art)
├── infra/
│   ├── docker/                    # Platform, worker, realtime, optional local LiveKit
│   ├── compose/                   # Local stack + fake AI/voice
│   ├── terraform/                 # Cloud resources (provider TBD)
│   ├── static/                    # CDN/static hosting config, headers, cache rules
│   └── k8s/                       # Later: room/platform orchestration
├── tools/
│   ├── content-validator/
│   ├── load-sim/                  # Synthetic Colyseus/AI load test clients
│   ├── asset-pipeline/            # glTF transform, KTX2, meshopt, LOD/thumbnail validation
│   └── moderation/
└── tests/
    ├── contract/
    ├── integration/
    ├── e2e/                       # Playwright browser + local services (headless Chrome)
    ├── load/
    └── security/
```

### 6.1 Directory Responsibilities

| Directory | Responsibility | Change cadence | Notes |
|---|---|---|---|
| `apps/web` | Browser client, rendering, input, UI, voice clients | Daily | Keep gameplay authority out of client |
| `services/realtime` | Authoritative Colyseus rooms and ephemeral simulation | Daily | No durable truth; calls platform for facts/events |
| `services/platform` | REST API, AI gateway/orchestrator, quest/progression, workers | Daily | One deployable + worker at pilot |
| `packages/shared` | Shared TS types/schemas/protocol constants | On protocol change | Published/imported by web and realtime |
| `contracts` | Machine-readable contracts for REST, WS, content, events | Versioned | Breaking changes bump major and dual-support |
| `content` | Authored definitions and localization | Content sprints | Validated in CI; no secrets/executable code |
| `infra` | Repeatable environments/hosting | With ops changes | Terraform plan reviewed; no state files in git |
| `tools` | Validators, simulators, asset conversion helpers | As needed | Simulators must not use production secrets |
| `tests` | Cross-package contract/integration/e2e/load/security | Continuous | E2E uses real browser engine where possible |

### 6.2 Module Boundaries and Service Split Triggers

The Python platform remains modular; realtime is a separate Node service from day one because of runtime fit. Split the AI gateway from FastAPI when:

- WebSocket/audio connections saturate API workers or require independent scaling/deploy cadence.
- AI provider latency/outage isolation needs a different autoscaling policy.
- Evaluator backlog slows the conversational path.

Split workers/evaluator earlier if async queue load affects API latency. Keep DB schemas/module ownership explicit so extraction is mechanical. A message broker is added only when cross-service async volume justifies it; at pilot internal HTTPS + Postgres outbox + Redis is enough.

## 7. Architecture Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Browser visual quality/perf falls short | Visual/perf spike in Phase 2 with real station art; quality tiers; baked lighting; LOD/impostors/instancing; WebGL2 fallback; set measurable budgets before content lock |
| WebGPU/browser fragmentation | Test matrix (Chrome/Edge, Firefox/Safari where supported); feature detection; fallback renderer; automated smoke tests in CI; clear unsupported-browser message |
| Three.js "not an engine" gaps (streaming, physics, nav, audio) | Budget explicit modules/libraries; prove with spikes; don't rebuild commodities; use Rapier/Colyseus/Web Audio |
| Colyseus/WebSocket scaling or latency | Load test at 24/40/60 players; room CPU headroom; tick/patch budgets; Redis presence; horizontal rooms; transport interface leaves room for WebTransport |
| AI latency/cost | Streaming, prompt minimization, push-to-talk, cached static lines, sentence chunking, quotas, circuit breakers, secondary provider |
| Browser/device audio quirks | User gesture unlock; permission onboarding; echo/autoplay tests across OS/browser/headsets; fallback text/retry paths |
| LiveKit voice integration/moderation | Phase 7 bake-off; server-issued tokens; room admin APIs; client positional panner tests; default no recording; kill switch |
| Room/travel/reconnect loses state | Durable quest/progress in Postgres; tickets/reservations; reconnect grace; travel reservation before leaving; idempotent events |
| Prompt injection/cheating | Server authority; no LLM tools; allow-listed facts; client never decides completion; tests |
| Asset weight/slow loads | Budgets, compressed textures, meshopt, zone chunks/prefetch, CDN caching, load screens, fallback placeholders |
| Web security exposure | CSP, token handling, XSS/CORS/CSRF, WebSocket auth/origin checks, dependency scanning, rate limits |
| Content/asset licensing | License gate/register; web-compatible license check before purchase; no editorial/NC assets |

## 8. Non-Functional Architecture Notes

- **Fail closed on truth, degrade on experience:** if Redis/room lookup is uncertain, reject new admissions with retry rather than overbook; if AI/LiveKit is down, keep exploration/quest state safe and show clear degraded states.
- **Idempotency:** client-generated request IDs on retryable APIs; server stores key + result; evidence/events/reward ledger unique constraints.
- **Backpressure:** per-player/per-room/per-provider limits; queue evaluator calls; reject new NPC conversations with "NPC is busy" when saturated.
- **Data minimization:** no raw audio default; no tokens/audio/transcripts in logs/telemetry; hashed/pseudonymous IDs where possible.
- **Versioning:** API `/v1`, WebSocket `protocolVersion`, content versions on definitions/instances; clients receive `min_client_build`; room protocol versions enforced at join.
- **Testing seams:** fake AI/LiveKit providers locally; contract tests for providers and room protocol; Playwright browser E2E; synthetic load simulator.
- **Migration path:** CDN/asset manifest versioning, Postgres read replicas/warehouse later, WebTransport if profiling justifies, room orchestration platform when scale requires.
