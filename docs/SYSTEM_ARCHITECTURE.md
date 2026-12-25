# System Architecture

> Status: Architecture baseline · Research snapshot: 2026-12-25
> Related: [TECH_STACK.md](TECH_STACK.md) · [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) · [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md) · [DATABASE_DESIGN.md](DATABASE_DESIGN.md)

## 1. Architecture at a Glance

BhashaVerse has four planes, deliberately separated:

| Plane | What it does | Real-time protocol | Authority |
|---|---|---|---|
| **Client experience** | Renders the city, captures microphone, plays audio, shows UI and captions | UE replication to zone server; HTTPS/WebSocket to platform | None; predicts locally and renders server-approved state |
| **Gameplay** | Player movement, interaction ranges, NPC actors, doors, triggers, zone travel | UE UDP networking to dedicated zone servers | Zone server |
| **Platform** | Identity, worlds, shards, seats, quests, progression, moderation, content registry, session tickets | HTTPS REST; internal HTTPS events | Platform service + PostgreSQL |
| **Conversation** | Speech-to-text, NPC dialogue generation, text-to-speech, semantic quest evidence | WebSocket audio/control stream | AI gateway orchestrates vendors; quest engine validates evidence |
| **Human voice** | Opt-in player-to-player positional audio | Vivox managed voice network | Voice vendor for media; platform for tokens and moderation actions |

The most important boundary is that **game truth is not produced by an LLM**. AI produces speech, dialogue, and *candidate evidence*; deterministic platform code decides whether a quest step is complete, whether XP is granted, and what a player owns.

A second important boundary is that **human voice never passes through the AI pipeline**. The two audio systems may be active at once, but they use different vendors, tokens, and transports.

## 2. Overall System Architecture

```mermaid
flowchart TB
    subgraph Client["Player client — Unreal Engine 5, Windows"]
        UI["Menus · HUD · captions · settings"]
        Char["Character · camera · interaction"]
        World["Zone maps · streaming · environment"]
        ConvClient["Conversation client · mic capture · playback · lipsync"]
        VoiceClient["Human voice client"]
    end

    subgraph Edge["Edge"]
        CDN["CDN + object storage"]
        Ingress["TLS ingress · API gateway · rate limiting"]
    end

    subgraph Gameplay["Gameplay plane"]
        ZS1["Zone server — railway station"]
        ZS2["Zone server — other zones"]
        Orch["Zone instance orchestrator"]
    end

    subgraph Platform["Platform plane — FastAPI modular monolith"]
        API["REST API"]
        Session["Identity · worlds · sessions · matchmaking"]
        Quest["Quest engine · progression · content"]
        Mod["Moderation · reports · voice tokens"]
        GW["AI conversation gateway · WebSocket"]
        AIOrch["AI orchestrator · context · evaluator · provider adapters"]
        Workers["Async workers · evaluation · summaries · analytics"]
    end

    subgraph Data["Data plane"]
        PG[("PostgreSQL")]
        Redis[("Redis")]
        Obj[("Object storage")]
    end

    subgraph External["External providers"]
        Sarvam["Sarvam AI"]
        AltAI["Secondary AI provider — later"]
        Vivox["Vivox managed voice"]
    end

    subgraph Obs["Observability"]
        OTel["OpenTelemetry · metrics · logs · traces · alerts"]
    end

    Client -->|"HTTPS: auth, world list, quests, tickets"| Ingress
    Ingress --> API
    Client -->|"UE UDP: movement, interaction, replication"| ZS1
    Client -->|"UE UDP"| ZS2
    Client -->|"WebSocket: audio + turns"| GW
    Client <-->|"WebRTC/UDP voice"| Vivox
    Client -->|"HTTPS: builds, patches"| CDN

    API --> Session
    API --> Quest
    API --> Mod
    Session --> PG
    Session --> Redis
    Quest --> PG
    Mod --> PG
    GW --> AIOrch
    AIOrch --> Sarvam
    AIOrch -.-> AltAI
    AIOrch -->|"evidence"| Quest
    Workers --> PG
    Workers --> Redis

    ZS1 -->|"internal HTTPS events, status"| API
    ZS2 --> API
    Orch -->|"start / drain instances"| ZS1
    Orch --> ZS2
    Session -->|"allocate / reserve"| Orch
    Mod -->|"kick / mute / token"| Vivox
    API -->|"token minting"| Vivox

    API --> OTel
    ZS1 --> OTel
    GW --> OTel
    AIOrch --> OTel
    Client -->|"telemetry"| OTel
    Sarvam -.->|"vendor metrics"| OTel
    Vivox -.-> OTel
```

### Notes on the diagram

- The platform and AI orchestrator are **one deployable** at pilot. The diagram separates them conceptually because they scale and fail differently.
- The zone server is authoritative for gameplay and validates its own session tickets. It talks to the platform for facts that must be durable: quest triggers, session status, presence, and moderation events.
- The CDN serves client builds, patches, and static content. Large art is compiled into Unreal `.pak`/IoStore content; source art is not streamed directly from Fab or a stock site.
- Observability is drawn as a side plane for readability; in practice every service exports through the OpenTelemetry SDK/collector.

## 3. Component Architecture

### 3.1 Client Architecture (UE5)

The client is split into Unreal modules with explicit responsibilities. Blueprints are allowed for content wiring, animation, UI composition, and environment setup; systems that touch networking, security, persistence, or protocol are C++.

| Module | Responsibility | Must not do |
|---|---|---|
| `BhashaVerseCore` | Auth state, HTTP/WebSocket client, token refresh, settings, telemetry, content manifests | Hold provider API keys or make quest-authoritative decisions |
| `BhashaVerseWorld` | Zone loading, streaming volumes, portals, doors, lighting/weather presets, spatial audio, NPC spawn points | Decide whether a server seat exists |
| `BhashaVerseCharacter` | Player character, movement, camera, interaction trace, push-to-talk input, emotes | Trust the client for NPC proximity or quest completion |
| `BhashaVerseServer` | Dedicated-server game mode, session ticket validation, player spawn, movement authority, NPC actor authority, event reporting | Render, play audio, or load client-only visual cells |
| `BhashaVerseConversation` | Microphone capture, VAD/turn control, conversation WebSocket protocol, audio queue/playback, captions, lipsync driving | Generate NPC responses or bypass zone visibility checks |
| `BhashaVerseVoice` | Human voice provider implementation, join/leave/mute, device changes, private channel calls | Process human voice through the AI gateway |
| `BhashaVerseQuest` | Replicated quest markers, objective HUD, hints, completion presentation | Compute rewards; rewards come from the platform |
| `BhashaVerseUI` | Login/onboarding, language and level selection, server browser, quest journal, settings, report dialogs | Directly modify game state |
| `BhashaVerseSocial` | Party, friends, presence, block/mute lists, private room code flow | Store its own copy of social graph beyond cached state |

**Client state model:** a small client-side store holds `AuthState`, `WorldCatalog`, `SessionTicket`, `ZoneState`, `QuestViewModel`, `ConversationState`, and `VoiceState`. Server events update it; UI listens. Do not scatter network state across widgets.

**Offline/poor-network behavior:** menus and saved content load without a live AI connection. Entering a world requires the platform; NPC conversation failure degrades to in-world retry/static lines. The client should never show an infinite spinner; each async flow has timeout, retry, and a visible error.

### 3.2 3D World and Asset Management

- World definition files load at startup; zone maps are packaged Unreal maps. The client selects the map and streaming plan from the zone definition.
- Zone exterior/intestines are split into streamed cells and sublevels. Major zone changes use a loading screen and a new server connection; sub-area changes inside a zone happen invisibly.
- The **server map** for a zone is a lightweight `_Server` map containing collision proxies, navmesh, gameplay volumes, NPC spawn points, portals, and trigger logic. It does not reference large visual assets. This is the main memory saver for the fleet.
- Full detail is in [GAME_WORLD_DESIGN.md](GAME_WORLD_DESIGN.md).

### 3.3 Player Movement System

- Use UE `ACharacter`/`UCharacterMovementComponent` with server-authoritative movement. The client predicts and sends moves; the server validates and replicates.
- A zone server owns one `APlayerState`/pawn per connected player and runs at a target 30 Hz for movement/input handling (target, to benchmark). Remote pawns can replicate at a lower net update frequency; owner input remains responsive.
- The client submits input, not positions. Server-side checks reject out-of-bounds locations, invalid velocity/teleports, and interactions outside a radius.
- NPC actors can run simple schedules, waypoint movement, idle animation, and look-at behaviour on the server. Heavy animation runs on each client; only state and small parameters replicate.
- Interaction begins with a server RPC `BeginInteraction(NpcActor)`; the server checks distance, line of sight, cooldown, and zone state before issuing a conversation token.

### 3.4 Multiplayer Networking

- Each zone instance is a UE dedicated server. The session service reserves a seat and returns a short-lived, signed ticket plus endpoint. The server validates the ticket locally against a public key and checks the one-time nonce in Redis (or an issued-ticket cache) before admitting the player.
- UE replication handles movement, animations, interaction state, quest markers, and voice mute state. WebSocket is not used for gameplay state.
- The session service chooses shards/instances; the zone server reports capacity, health, tick rate, player count, and events. See [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md).
- No player-hosted/listen servers in production. Listen servers are allowed only in local development.

### 3.5 Voice Communication

- **Human voice:** opt-in, vendor-managed positional channels. Platform issues a scoped token after the player has entered a zone and accepted the voice settings. The zone server may provide position updates to the voice SDK on the client; the platform tracks moderation actions and channel membership.
- **NPC voice:** not sent through Vivox. The AI gateway streams synthesized audio to the client over the conversation WebSocket, and the client plays it spatially. The two systems never share audio sessions, so an LLM outage cannot break player voice and a human-voice vendor issue cannot silence NPCs.
- Full design and the vendor bake-off: [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md#6-human-voice-architecture).

### 3.6 NPC Interaction System

An NPC is composed of:

| Part | Location | Contents |
|---|---|---|
| NPC definition | `content/npcs/*.yaml` | Stable ID, role, zone, persona, default languages, knowledge scope, voice persona per language, greeting lines, fallback lines, allowed tools, safety notes |
| NPC actor | Zone server | Spawn point, schedule, interaction radius, animation state, current conversation session ID |
| Quest binding | `content/quests/*.yaml` | Which NPC roles can satisfy which objectives; which facts they may know |
| Conversation context | AI orchestrator | Persona + localized scene facts + relevant quest state + recent turns + player level |
| Visual/audio presentation | Client | Nameplate, role icon, captions, voice playback, lipsync, gestures |

NPCs remain in character. A ticket clerk does not answer medical questions; they redirect or say they do not know. This is enforced by the prompt, knowledge scope, and tool permissions, and tested with an adversarial prompt suite.

### 3.7 AI Orchestration

The AI orchestrator is a module inside the platform service initially. It owns:

- **Conversation gateway:** authenticates the client conversation token, maintains the WebSocket, sequences turns, enforces quotas/timeouts, handles barge-in.
- **Context assembler:** builds a bounded per-turn prompt from immutable NPC definition, localized scene/NPC facts, current quest objective context, recent transcript, and player proficiency policy. It never includes other players' private data or provider secrets.
- **Dialogue service:** calls the configured LLM provider with streaming, cancellation, timeouts, retries where safe, and usage accounting.
- **Speech services:** STT and TTS adapters; manages streaming sessions, chunking, and cached greetings.
- **Evaluator:** asynchronously (or in parallel) classifies player turns into allow-listed quest evidence with confidence and a short rationale; never mutates state directly.
- **Usage/cost meter:** records provider, model, tokens/characters/seconds, and latency per turn/session.
- **Fallback controller:** chooses a secondary adapter or static NPC lines based on error rate, latency, budget guard, and feature flags.

Detailed turn protocol and provider contracts are in [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md).

### 3.8 Speech-to-Text

- The client captures mono 16 kHz linear16 audio for NPC conversations. Push-to-talk is the MVP control; hands-free VAD is a later option with echo cancellation.
- In the target pipeline, the gateway holds a Saaras v4 realtime WebSocket per active conversation and forwards audio frames; partial transcripts can drive "listening" UI, final transcripts end the turn.
- `language_code`: use the target language locale (e.g., `kn-IN`) by default. Auto-detect (`auto`) may be used in diagnostic/onboarding flows, but quest evaluation uses the world's target language. `mode=transcribe` or `codemix` is a per-language setting; test both for Kannada/Marathi/Hindi.
- Keyterm prompting can include scene-specific names (platform numbers, station name) after testing that it does not bias too strongly.
- Raw audio is streamed to the provider for transcription. Retention is governed by vendor DPA and our settings; default policy is no storage of raw audio.
- STT confidence/empty transcript handling: retry once, show "I didn't catch that", never pass empty/garbage text to the dialogue model as if understood.

### 3.9 LLM Conversation Engine

- Default model: `sarvam-105b-conversations` at `POST /v2/chat/completions` (OpenAI-compatible, streaming, 32K context, reasoning off).
- The model receives only what it needs: a concise system policy, NPC persona, scene state, quest objectives relevant to this NPC, player level, and last N turns. Target far below the context limit; long sessions are summarized.
- **Output shape:** natural spoken text for the NPC. Keep replies short (target 1–2 sentences, especially at L0/L1). The gateway splits streamed text into sentence/phrase chunks for TTS, starting audio before the full response is finished.
- **Tools and side effects:** by default the dialogue model has no state-changing tools. If a scripted world action is needed (e.g., issuing a ticket), the server exposes a narrow validated endpoint/action the AI orchestrator may request only under allowed conditions; the quest engine and zone server remain authoritative. Do not give the model direct database or arbitrary tool access.
- **Evaluator model:** separate call, preferably `sarvam-105b` with structured output or a cheap secondary model, prompts designed for evidence extraction. The evaluator does not write quest state.
- **Memory:** conversation transcript is short-term per NPC/player session. A compact summary can persist for continuity within a session. Cross-session NPC memory is out of MVP scope.

### 3.10 Text-to-Speech

- Default: `bulbul:v4-flash`, with a voice persona pinned per NPC per language. Audition voices in every launch language; do not assume a voice works equally well across languages.
- Use **HTTP streaming** when the text is ready in one piece, or **WebSocket** when it arrives incrementally from the LLM. Prefer sentence-chunked synthesis so first audio is fast and barge-in can cancel the remainder.
- Indic text must be in native script for best quality. Prompts ask the model for native script; post-processing normalizes whitespace, removes stage directions/markdown, and protects against empty output.
- Cache pre-synthesized greetings, common instructions, retries, and static fallback lines. Cache is keyed by model+voice+language+pace+text hash and stored in object storage/CDN or local cache, with a versioned invalidation path.
- NPC playback uses spatial attenuation, subtitles, and lipsync. TTS output is never stored as a permanent user recording.

### 3.11 Quest Engine

- Data definitions in `content/quests` are validated at CI and loaded by the platform's content registry.
- Quest instances live in PostgreSQL. State transitions happen only in the quest engine, driven by (a) deterministic gameplay events from the zone server, and (b) evaluated evidence from conversation turns.
- Facts are allow-listed per quest/objective, typed, and have confidence thresholds. The engine re-checks prerequisites, NPC role, language, quest version, and duplicate/idempotency keys.
- Friends/parties have individual quest instances by default. Shared quest objectives are a later feature; do not let one player's conversation complete another's personal evidence without an explicit rule.
- Full design: [QUEST_ENGINE.md](QUEST_ENGINE.md).

### 3.12 User Management

- Identity service handles guest accounts, OIDC/email OTP (final provider TBD), token issuance/refresh, account linking, and deletion/export requests.
- Access tokens are short-lived JWTs; refresh tokens rotate and are stored hashed. Platform roles (`player`, `support`, `moderator`, `admin`) are separate from game progression.
- Account state includes display name, locale, target languages, learning bands, consent flags, block/mute lists, and entitlements.
- Game clients never receive other players' emails, billing identifiers, or private profile fields. Public profiles show display name, avatar, and opt-in badges only.

### 3.13 Progression System

- XP is a ledger, not a mutable counter. Each award has a unique idempotency key, rule version, source, amount, and timestamp; the player's balance is derived or cached with the ledger as truth.
- Progression modules subscribe to domain events (`quest.completed`, `objective.completed`, `streak.credited`, `community.helped`). They compute awards using versioned rules and write ledger entries in the same transaction as the source event when possible.
- Achievements and streaks are separate ledgers. Leaderboards are Redis sorted sets rebuilt from durable data; Redis loss is recoverable.
- Rewards never affect whether a quest can be evaluated fairly. Cosmetics and titles are the safest first unlocks.

### 3.14 Persistence Layer

| Data | Store | Pattern |
|---|---|---|
| Users, profiles, consents, entitlements | PostgreSQL | Transactional; soft-delete/anonymization jobs |
| World/zone definitions, NPC/quest definitions | Git + content registry; snapshot metadata in Postgres | Versioned files; platform loads validated content |
| Shards/instances, seats, presence | Redis + Postgres instance records | Redis TTL for ephemeral; Postgres for allocation/audit history |
| Session tickets, nonces | Redis with TTL | One-time use; short expiry |
| Quest instances, objectives, evidence | PostgreSQL | JSONB for evidence; unique constraints for idempotency |
| Progression ledger, achievements, streaks | PostgreSQL | Append-only; unique source keys |
| Conversation metadata, turn text summaries | PostgreSQL | Raw audio not stored by default; transcript retention configurable |
| Optional reported audio/evidence | Object storage + metadata row | Encrypted, short retention, access-audited, legal hold where required |
| Caches, common TTS audio, static content | Redis/object storage/CDN | Versioned keys |
| Analytics events | Append-only event stream or warehouse later | Pseudonymized; not used to enforce gameplay |

### 3.15 Monitoring and Infrastructure

- OpenTelemetry traces span HTTP/WebSocket requests and internal calls: one conversation turn trace contains STT → LLM → TTS spans, provider latency, token counts, and quest evidence submission.
- Metrics: zone tick time, player count, joins/leaves, disconnects, reconnect success, network RTT/jitter proxies, conversation first-audio latency, provider errors/timeouts, queue depth, AI spend per minute, moderation backlog.
- Logs are structured JSON, with PII minimized. Never log raw API keys or full audio payloads.
- Alerts: provider error-rate spikes, first-audio p95 breach, zone server unhealthy, ticket validation failures, payment/entitlement issues, moderation backlog, spend anomaly.
- Infrastructure details and scaling triggers are in [DEPLOYMENT_ARCHITECTURE.md](DEPLOYMENT_ARCHITECTURE.md).

## 4. Communication Patterns

| From → To | Protocol | Payload | Sync/async | Auth |
|---|---|---|---|---|
| Client → Platform | HTTPS REST/JSON | Auth, world catalog, enter/travel/reconnect, quests, reports, tokens | Sync request/response | User bearer token; refresh cookie/rotation |
| Client → AI gateway | WSS | Binary audio frames + JSON turn/control events | Bi-directional streaming | Short-lived conversation token scoped to player + NPC + zone |
| Client ↔ Zone server | UE UDP replication/RPC | Movement, interaction, actor state, quest markers | Real-time | Zone session ticket + server validation |
| Client ↔ Voice vendor | Vendor realtime (WebRTC/UDP) | Human audio | Real-time | Vendor token minted by platform |
| Zone server → Platform | Internal HTTPS | Presence, interaction starts, deterministic quest triggers, player disconnect | Async event + request/response | mTLS or service token; source allow-list |
| Platform → Zone server | Internal HTTPS | Drain, kick, config update, instance status query | Request/response | mTLS/service token; signed command with expiry |
| Session service → Orchestrator | Internal HTTPS/queue | Allocate, reserve, drain instance | Async accepted + poll/callback | Service identity; idempotency key |
| AI orchestrator → Sarvam | HTTPS / WSS | Audio, prompts, TTS text | Streaming | Provider key from secret manager; egress-only |
| AI orchestrator → Quest engine | In-process or internal HTTPS | Evidence batch | Async or sync with idempotency | Internal service identity; schema validation |
| Services → Observability | OTLP | Traces, metrics, logs | Async | Network-restricted collector |
| Services → Data stores | Native protocols | SQL, Redis commands, object PUT/GET | Mixed | Least-privilege credentials, TLS, private network |

### Delivery guarantees

- Gameplay RPCs are **at-most-once** by default; anything that grants a reward or consumes currency must use an idempotency key and a server-side confirmation/ledger.
- Quest evidence submission is **at-least-once** from the gateway and **idempotent** in the quest engine. A duplicate turn/evidence ID cannot advance a quest twice.
- Provider requests are not blindly retried on timeouts after partial audio has been emitted; the gateway cancels the turn and uses a controlled fallback/retry policy.
- Internal events have `event_id`, `occurred_at`, `schema_version`, `correlation_id`, and `causation_id`.

## 5. Key Lifecycles

### 5.1 Client-to-Server Communication

```mermaid
sequenceDiagram
    autonumber
    participant C as Player client
    participant P as Platform API
    participant S as Session service
    participant Z as Zone server
    participant A as AI gateway
    participant V as Voice vendor

    C->>P: HTTPS login + profile + target language
    P-->>C: access token, worlds, shards
    C->>P: POST /sessions/enter {world, zone, party?}
    P->>S: choose shard + reserve seat
    S-->>P: instance endpoint + seat reservation
    P-->>C: zone ticket + server endpoint + expiry
    C->>Z: connect (UE networking) + present ticket
    Z->>Z: validate signature, audience, nonce, capacity
    Z-->>C: accept, load zone, spawn player
    C->>P: request human voice token (opt-in)
    P-->>C: scoped Vivox token
    C<->>V: join positional voice channel
    Z->>P: presence + interaction + trigger events
    C->>Z: BeginInteraction(npcActorId)
    Z-->>C: conversation token + gateway URL
    C<->>A: WSS audio + turn events
    A->>P: evidence + usage records
    C->>P: leave / travel / reconnect requests
```

### 5.2 NPC Voice Conversation Lifecycle

The required pipeline is:

**Microphone → audio capture → Saaras (STT) → conversation context → Sarvam 105B → Bulbul (TTS) → audio playback → NPC response animation.**

Quest state and NPC context enter at the context-assembly stage and at evaluation time. The diagram shows the target streaming path; the MVP can start with a simpler push-to-talk turn (record → STT → LLM → TTS) behind the same protocol.

```mermaid
sequenceDiagram
    autonumber
    participant C as Player client
    participant Z as Zone server
    participant G as AI gateway
    participant STT as Saaras v4 realtime STT
    participant CTX as Context + quest snapshot
    participant LLM as Sarvam 105B conversations
    participant EV as Quest evaluator
    participant Q as Quest engine
    participant TTS as Bulbul v4 Flash
    participant P as PostgreSQL

    C->>Z: BeginInteraction(npcActorId)
    Z->>Z: check distance, line of sight, NPC availability, cooldown
    Z->>G: OpenConversation(playerId, npcActorId, zoneInstanceId)
    G->>Q: GetQuestContext(playerId, npcDefinitionId, zone)
    Q-->>G: active quest, objective state, allowed facts
    G->>G: load NPC definition, language, band, persona, static lines
    G-->>Z: conversationId + token + WSS URL
    Z-->>C: interaction accepted + conversation token

    C->>G: WSS connect + conversation token
    C->>G: mic PCM frames (16 kHz mono linear16) + speech_start
    G->>STT: realtime session: target locale, codemix mode, keyterms
    STT-->>G: transcript.partial events
    G-->>C: listening / partial caption state
    STT-->>G: transcript.final
    G->>CTX: assemble turn context
    CTX-->>G: system policy + NPC persona + scene facts + quest state + recent turns + user text
    G->>LLM: POST /v2/chat/completions stream=true
    LLM-->>G: response tokens (SSE)
    G->>TTS: synthesize sentence chunks (HTTP stream or WebSocket)
    TTS-->>G: audio chunks
    G-->>C: text deltas + audio chunks
    C->>C: play spatial audio, captions, lipsync, gesture state
    C-->>G: playback started / playback finished / barge-in cancel

    par Evidence evaluation (after final transcript, can run in parallel)
        G->>EV: evaluate(player turn + NPC reply + objective rubric)
        EV-->>G: allow-listed facts + confidence + rationale
        G->>Q: SubmitEvidence(conversationId, turnId, evidence)
        Q->>P: validate prerequisites + idempotency, update quest state
        Q-->>G: accepted / rejected / objective completed
        Q-->>C: quest progress event (via platform push/poll)
    end

    opt Player interrupts NPC
        C->>G: barge_in(turnId)
        G->>LLM: cancel stream
        G->>TTS: cancel / close audio stream
        G-->>C: flush NPC audio, listening state
    end

    C->>Z: EndInteraction (walk away, ESC, or timeout)
    Z->>G: CloseConversation(conversationId)
    G-->>C: session closed
```

**Design rules shown here:**

- `BeginInteraction` is validated by the zone server, not the client. A modified client cannot open a conversation with an NPC across the station.
- The context assembler includes **NCP persona + scene facts + current quest objective state + allowed facts + learner band**. It does not reveal hidden answer keys wholesale; it gives the NPC only what that role would know.
- The dialogue model's output is speech, not state. The evaluator output is **evidence**, not state. The quest engine applies the state transition.
- Provider latency and cost are recorded per stage (STT, LLM, TTS) per turn.
- NPC animation is driven from the client's audio playback state (start, viseme/amplitude, stop). It does not wait for the quest evaluator.

### 5.3 Multiplayer Connection Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant C as Player client
    participant P as Platform API
    participant S as Session service
    participant R as Redis
    participant D as PostgreSQL
    participant O as Zone orchestrator
    participant Z as Zone server
    participant V as Voice vendor

    C->>P: enter world/zone (or travel/reconnect)
    P->>S: SelectInstance(world, zone, party, region)
    S->>R: read live instance capacity + soft caps
    alt no warm instance with capacity
        S->>O: allocate zone instance
        O->>Z: start server process with zone map
        Z-->>O: ready + instanceId + endpoint
        O-->>S: allocated
    end
    S->>R: reserve seat (TTL, playerId, instanceId)
    S->>D: write session/travel audit row
    S-->>P: ticket grant (signed, short TTL, one-time nonce)
    P-->>C: zone ticket + endpoint + expiry
    C->>Z: open UE connection + ticket
    Z->>Z: verify signing key/audience/expiry
    Z->>R: consume one-time nonce
    Z->>Z: check instance capacity + ban/sanction cache
    Z-->>C: admit + spawn/reconnect existing pawn
    Z->>P: player joined event
    C->>P: request human voice token (opt-in)
    P-->>C: scoped voice token
    C<->>V: join voice channel, publish mic, subscribe spatially
    loop presence
        Z->>P: zone status + player count + tick metrics
        C->>P: API heartbeat only for lobby/queue (not movement)
    end
    alt network loss
        Z->>P: player disconnected (grace window starts)
        C->>P: POST reconnect + previous session proof
        P->>S: reserve same instance seat
        S-->>P: reconnect ticket
        P-->>C: endpoint + ticket
        C->>Z: reconnect + ticket
        Z-->>C: restore pawn within grace window
    end
    C->>P: leave zone
    Z->>P: player_left; persist session end
```

### 5.4 Quest Execution Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant C as Player client
    participant P as Platform API
    participant Q as Quest engine
    participant Z as Zone server
    participant G as AI gateway
    participant E as Evaluator
    participant D as PostgreSQL
    participant XP as Progression

    C->>P: GET available quests (zone, language, band)
    P-->>C: quest cards + recommended order
    C->>P: POST accept quest
    P->>Q: CreateInstance(player, questId, language, band, seed)
    Q->>D: insert quest_instance, objectives, base facts
    Q-->>C: quest view + current objective + hints
    Z->>P: player entered zone; load active quest markers

    alt deterministic world action
        C->>Z: reach platform 3 / enter trigger
        Z->>P: internal event arrived_at_platform_3
        P->>Q: ApplyWorldEvent(eventId, playerId, fact)
        Q->>D: validate + idempotent insert evidence/fact
    else spoken objective
        C->>Z: BeginInteraction(ticket clerk)
        Z-->>C: conversation token (see NPC lifecycle)
        C->>G: speak + receive NPC reply
        G->>E: evaluate turn against objective rubric
        E-->>G: candidate facts + confidence
        G->>Q: SubmitEvidence(turnId, candidates)
        Q->>D: validate allow-list, confidence, role, version
        Q->>D: advance objective if required facts satisfied
    end

    Q->>Q: evaluate completion conditions
    alt quest complete
        Q->>D: mark completed, write reward event
        Q->>XP: award XP (idempotency key = questInstanceId + ruleVersion)
        XP->>D: append ledger + update cached totals
        Q-->>C: quest.completed + rewards + debrief
    else still in progress
        Q-->>C: objective progress + updated hint
    end
```

### 5.5 World Loading and Streaming Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant C as Player client
    participant P as Platform API / Session
    participant CDN as CDN + local pak
    participant Z1 as Source zone server
    participant Z2 as Destination zone server

    Note over C: Already in railway station zone
    C->>C: player approaches platform hall
    C->>C: World Partition streams nearby cells; level streaming loads interior sublevel
    C->>CDN: request optional preload bundle for platform-hall detail
    CDN-->>C: assets (cached, signed)
    C->>C: HLOD replaces distant city; occlusion culling hides occluded rooms
    Note over C: player walks through portal to another major zone
    C->>P: POST travel {targetPortalId, partyId?}
    P->>P: reserve seats in destination instance
    P-->>C: loading-screen data + destination ticket + endpoint
    C->>C: show loading screen; stop input; leave voice channel
    C->>Z1: graceful disconnect / travel handoff
    C->>CDN: load destination map + required bundles (local cache first)
    C->>Z2: connect with destination ticket
    Z2-->>C: admit, spawn at portal arrival point, replicate zone state
    C->>C: hide loading screen; resume streaming + voice opt-in
    Z2->>P: player joined, zone presence
```

Server-side equivalent: each zone server runs a lightweight `_Server` map, not the visual map. Major zone changes are explicit server connections; within a zone, server-side gameplay volumes are small enough to stay loaded. See [GAME_WORLD_DESIGN.md](GAME_WORLD_DESIGN.md).

### 5.6 Deployment Architecture

```mermaid
flowchart TB
    subgraph Users["Players"]
        PC["Windows UE5 clients"]
    end

    subgraph Edge["Global edge / India region"]
        DNS["DNS + TLS"]
        WAF["API gateway / WAF / rate limits"]
        CDN["CDN + object storage<br/>builds, patches, optional audio evidence"]
    end

    subgraph App["Platform region — India"]
        API1["Platform container A<br/>REST + AI gateway"]
        API2["Platform container B<br/>REST + AI gateway"]
        WORK["Worker containers<br/>evaluations, summaries, moderation jobs"]
        PG[("Managed PostgreSQL<br/>primary + PITR backup")]
        REDIS[("Managed Redis<br/>HA")]
    end

    subgraph Game["Game server fleet — India"]
        ZA["Zone server pool A<br/>railway station"]
        ZB["Zone server pool B<br/>other zones"]
        AGONES["Orchestrator<br/>manual scripts → Agones later"]
    end

    subgraph Vendor["Vendor cloud"]
        SARVAM["Sarvam AI"]
        VIVOX["Vivox voice network"]
        ALT["Secondary AI provider — later"]
    end

    subgraph Ops["Operations"]
        OTEL["OTel Collector"]
        OBS["Metrics · logs · traces · dashboards · alerts"]
        SECRET["Secret manager"]
        CI["CI/CD + artifact registry"]
    end

    PC --> DNS --> WAF --> API1
    WAF --> API2
    PC --> CDN
    PC <-->|"UE UDP"| ZA
    PC <-->|"UE UDP"| ZB
    PC <-->|"voice"| VIVOX
    PC <-->|"WSS audio"| API1
    PC <-->|"WSS audio"| API2
    API1 --> PG
    API2 --> PG
    API1 --> REDIS
    API2 --> REDIS
    WORK --> PG
    WORK --> REDIS
    API1 --> SARVAM
    API2 --> SARVAM
    API1 -.-> ALT
    API1 --> VIVOX
    API1 -->|"allocate / drain"| AGONES --> ZA
    AGONES --> ZB
    ZA --> WAF
    ZB --> WAF
    API1 --> OTEL
    API2 --> OTEL
    WORK --> OTEL
    ZA --> OTEL
    ZB --> OTEL
    OTEL --> OBS
    SECRET -.-> API1
    SECRET -.-> WORK
    SECRET -.-> AGONES
    CI -.-> API1
    CI -.-> ZA
```

For pilot, `API1/API2`, `WORK`, `ZA/ZB`, and orchestrator may run on one or two VMs/containers. The diagram shows the first horizontal-scaling shape, not a requirement to provision all boxes on day one.

## 6. Repository Architecture

The repository is a **polyglot monorepo**: one Unreal project, one Python service, shared contracts and content. Unreal binary assets need Git LFS (or a closely integrated art version-control workflow) and large packs should not be committed blindly; see the binary-asset policy in `ASSET_STRATEGY.md`.

```text
bhashaverse/
├── README.md
├── .gitignore
├── .gitattributes                 # Git LFS rules for .uasset, .umap, .png, .wav, etc.
├── docs/                          # This documentation set + ADRs + runbooks
│   └── adr/                       # One decision record per accepted ADR (optional split)
├── apps/
│   └── game/                      # Unreal Engine 5 project
│       ├── BhashaVerse.uproject
│       ├── Config/                # DefaultEngine, DefaultGame, input, network, platform settings
│       ├── Source/
│       │   ├── BhashaVerse/       # Game bootstrap, game modes, map registry
│       │   ├── BhashaVerseCore/   # Auth, HTTP/WS clients, settings, telemetry
│       │   ├── BhashaVerseCharacter/
│       │   ├── BhashaVerseWorld/
│       │   ├── BhashaVerseConversation/
│       │   ├── BhashaVerseVoice/
│       │   ├── BhashaVerseQuest/
│       │   ├── BhashaVerseSocial/
│       │   ├── BhashaVerseUI/
│       │   └── BhashaVerseServer/ # Dedicated-server target and authority logic
│       ├── Content/
│       │   ├── Worlds/
│       │   ├── Characters/
│       │   ├── EnvironmentKits/   # Imported licensed kits, provenance files alongside
│       │   ├── UI/
│       │   ├── Audio/
│       │   └── Localization/
│       └── Plugins/               # Pinned third-party SDKs / project plugins
├── services/
│   └── platform/
│       ├── pyproject.toml
│       ├── alembic/               # Database migrations
│       ├── app/
│       │   ├── main.py
│       │   ├── core/              # Config, security, DB, Redis, telemetry, errors
│       │   ├── api/v1/            # Thin HTTP route definitions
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
│       │   │   ├── gateway/       # WebSocket protocol, turn state machine
│       │   │   ├── orchestrator/
│       │   │   ├── context/
│       │   │   ├── evaluator/
│       │   │   ├── providers/     # base interfaces + sarvam + secondary
│       │   │   ├── prompts/       # Versioned prompt templates
│       │   │   └── usage/
│       │   └── workers/           # Async tasks (evaluation, summaries, cleanup)
│       ├── tests/                 # Unit + integration tests for the service
│       └── scripts/               # Local seed, content load, smoke checks
├── contracts/
│   ├── openapi/                   # Versioned OpenAPI documents (source reviewed in CI)
│   ├── ws/                        # Conversation WebSocket JSON Schemas
│   ├── events/                    # Internal domain event schemas
│   ├── content/                   # JSON Schemas for quests, NPCs, worlds, language packs
│   └── generated/                 # Generated DTOs/types checked in or built in CI
├── content/
│   ├── languages/                 # Locale packs: codes, fonts, policy defaults
│   ├── worlds/                    # Bengaluru, etc.; zone/travel metadata
│   ├── npcs/                      # NPC personas, roles, voices, fallbacks
│   ├── quests/                    # Quest definitions and scenario templates
│   ├── localizations/             # en-IN, hi-IN, kn-IN, mr-IN
│   └── provenance/                # Asset license register, not source art
├── infra/
│   ├── docker/                    # Platform, worker, zone server Dockerfiles
│   ├── compose/                   # Local development stack
│   ├── terraform/                 # Cloud resources (cloud provider TBD)
│   ├── game-servers/              # Zone server image build, startup, drain scripts
│   └── k8s/                       # Later: Agones/Kubernetes manifests
├── tools/
│   ├── content-validator/         # Schema + cross-reference + localization checks
│   ├── load-sim/                  # Synthetic zone clients and conversation load tests
│   ├── asset-pipeline/            # Import/validation/naming/thumbnail helpers
│   └── moderation/                # Operators' import/export helpers (no secrets)
└── tests/
    ├── contract/                  # Provider adapters, WS protocol, OpenAPI validation
    ├── integration/               # Platform + DB + Redis with real containers
    ├── e2e/                       # Headless/scripted client + server flows
    ├── load/                      # Zone capacity, reconnect storms, AI concurrency
    └── security/                  # AuthZ, ticket replay, prompt injection suites
```

### 6.1 Directory Responsibilities

| Directory | Responsibility | Change cadence | Notes |
|---|---|---|---|
| `apps/game` | Client executable and dedicated server targets; all Unreal runtime code and art references | Milestone-based; source daily | Keep gameplay authority in `BhashaVerseServer`/core modules; avoid Blueprint-only network state |
| `services/platform` | Platform REST API, AI gateway/orchestrator, workers, database migrations | Daily | One deployable at first; modular package boundaries inside |
| `contracts` | Machine-readable source of truth for client/server and service/provider interfaces | On contract change, versioned | Breaking changes bump major version and require dual-support window |
| `content` | Human-authored definitions for NPCs, quests, worlds, localizations | Content sprints, frequent | Validated in CI; no executable code or provider secrets |
| `infra` | Repeatable environments, images, cloud resources, deployment scripts | With operational changes | Terraform plan reviewed; no state files in git |
| `tools` | Developer/operator utilities and test simulators | As needed | Simulators must not require production secrets |
| `tests` | Cross-package verification that cannot live inside one package | Continuous | Contract tests are the gate for provider swaps |
| `docs` | Architecture, product, decisions, runbooks | Continuous | ADR supersedes rather than silently rewrites decisions |

### 6.2 Module Boundaries Inside the Platform Service

Use a **modular monolith**: each module owns its tables, domain services, and public functions. API routes are thin. Other modules call an explicit service interface, not another module's ORM models. Domain events may be handled in-process at first and moved to a bus when modules split.

Modules:

- `identity` — accounts, sessions, tokens, roles, consents, account deletion.
- `players` — profile, languages, learning bands, preferences, social graph.
- `worlds` — world/zone definitions, shard directory, instance capacity observations.
- `sessions` — enter/travel/reconnect, seat reservations, ticket signing, party coordination.
- `quests` — definitions registry, instances, evidence validation, completion.
- `progression` — XP ledger, levels, achievements, streaks, leaderboards.
- `conversations` — conversation metadata, turn records, context snapshots, provider usage.
- `voice` — human voice token issuance, channel policy, mutes/kicks, vendor callbacks.
- `moderation` — reports, sanctions, audit log, evidence retention.
- `content` — content registry, schema validation, version activation, localization completeness.
- `ai` — gateway, orchestrator, context, evaluator, provider adapters, prompts, usage.

### 6.3 When to Split a Service

Do not split because a diagram looks nicer. Split when one or more triggers is measurable:

| Trigger | Likely split | Why |
|---|---|---|
| Conversation WebSocket connections or streaming audio saturate API workers, or AI deploys need an independent cadence | `conversation-gateway` / `ai-orchestrator` deployable | Independent scaling, SLO, and failure isolation |
| Evaluation/analytics backlog delays turn UX | Evaluator workers/queue | Keep latency-sensitive audio path free of batch work |
| Zone allocation/drain requires a scheduler with host-level knowledge | `game-server-orchestrator` | Different lifecycle and infrastructure permissions |
| Social features grow (friends, chat, guilds) beyond simple profiles | Social service or managed social platform | Separate ownership and load profile |
| Moderation team needs a separate tool with strict PII controls | Moderation/admin service | Least privilege and audit isolation |
| Multiple games/products share accounts, entitlements, progression | Identity/entitlements service | Cross-product reusable boundary |

Until a trigger fires, keep the code modular and the deployable single. Use database schemas/table prefixes per module and an outbox table for reliable domain events; that makes later extraction mechanical.

## 7. Non-Functional Architecture Notes

- **Failure isolation:** AI provider failure affects only NPC replies. Human voice runs through its own vendor. Gameplay continues without the platform for a short read-only window? At alpha, assume gameplay requires platform for new joins and quest state; existing zone sessions continue with local state and queue events when the platform is unavailable.
- **Idempotency:** client-generated UUIDs for requests that can be retried; server stores key + result for a bounded window (Redis or unique DB constraint). Rewards and ticket consumption use idempotency.
- **Backpressure:** per-player and per-provider concurrency limits; queue evaluations; reject new conversations with a clear "NPC is busy, try again" instead of unbounded growth.
- **Data minimization:** no raw audio default retention; hash/pseudonymize telemetry; do not put display names in logs when a player ID suffices.
- **Versioning:** content definitions have `version`; quest instances store the version they started with. API version in path (`/v1`); WebSocket protocol has `protocolVersion`. Deploy backward-compatible changes during an active session.
- **Testing seams:** provider adapters have contract tests and recorded fixtures; zone servers can run a fake session service; client has a mock gateway mode for UI development.
- **Migration path:** Postgres read replicas for analytics; event outbox into a warehouse; message broker only when cross-service async volume justifies it.

## 8. Architecture Risks and Mitigations

| Risk | Architectural mitigation |
|---|---|
| AI latency makes conversation feel sluggish | Streaming at every stage, prompt minimization, cached static lines, prewarmed provider connections, sentence chunking, staged latency SLOs |
| AI cost from open microphones | Push-to-talk default, server-side quotas, VAD gating, max reply length, cheap evaluator, cache, per-user budget, provider circuit breaker |
| Vendor outage/rate limit | Provider adapters, secondary provider, queue + fallback static dialogue, circuit breaker, alerting, multi-key within account only where vendor terms allow |
| Reconnect/travel lose state | Quest/progression in Postgres before acknowledgement; seat reservations and reconnection tokens; zone server stateless with respect to durable progress |
| Zone server fleet is hard to operate | Lightweight server maps, containerized builds, health/drain endpoints, one zone-instance API, pre-warmed pilot capacity, Agones later |
| Human voice integration risk | Vivox first, VoiceProvider interface, offline voice-disabled path, Phase 7 bake-off, moderation/report plan from day one |
| Prompt injection/cheating | Allow-listed facts, deterministic quest rules, no sensitive tools, server-side interaction checks, output constraints, security test suite |
| Moderation does not scale | Opt-in voice, proximity limits, mute/block/report, vendor review hooks, short evidence retention, staffing model |
| Repository grows unwieldy | Clear module ownership, content validation, contract versioning, LFS policy, no generated junk checked in, CI time budgets |
