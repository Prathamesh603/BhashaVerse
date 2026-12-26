# Architecture Decisions

> **Implementation status (2026-12-26):** ADR-002 (WebGPU with WebGL2 fallback) holds for the station. The city zone deviates: it runs WebGL2 only, because the adopted project uses custom GLSL shaders. This is item A-03, **pending approval by Satyam Tiwari**. City collision uses the upstream walker, not Rapier (ADR-004). See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
>
> This is the decision log for BhashaVerse. All decisions marked **Accepted** are the planning baseline documented in the other architecture files; they are not a substitute for Gate G0/Phase 1 validation. Decisions marked **Proposed** still need a named owner and explicit sign-off before implementation. Numbers in consequences are hypotheses to validate, not measured results or vendor quotes.

## Status Index

| ID | Decision | Status | Primary revisit trigger |
|---|---|---|---|
| [ADR-001](#adr-001-browser-only-client-no-native-app) | Browser-only client, no native app | Accepted | Browser rendering cannot reach visual/performance bar after quality-tier optimization |
| [ADR-002](#adr-002-threejs--webgpu-with-webgl2-fallback) | Three.js + WebGPU with WebGL2 fallback | Accepted | Spike S1/G2 shows unacceptable perf/visuals vs alternative browser renderer |
| [ADR-003](#adr-003-domreact-ui-for-menus-hud-and-captions) | DOM/React UI for menus, HUD, captions | Accepted | DOM/UI performance or input-latency problem on target devices |
| [ADR-004](#adr-004-rapier-3d-wasm-for-client-and-server-physics) | Rapier 3D WASM for client and room physics | Accepted | Cross-runtime drift, insufficient character-controller behavior, or server CPU cost |
| [ADR-005](#adr-005-colyseus-authoritative-zone-rooms) | Colyseus authoritative zone rooms | Accepted | Room capacity/tick/patch budgets or operational fit fail at alpha load |
| [ADR-006](#adr-006-fastapi-modular-monolith) | FastAPI modular monolith | Accepted | Scaling, team boundaries, or failure isolation justify splitting a module |
| [ADR-007](#adr-007-postgresql-redis-and-object-storage-split) | PostgreSQL + Redis + S3/CDN data split | Accepted | Measured bottlenecks or residency/retention requirements demand change |
| [ADR-008](#adr-008-sarvam-first-ai-with-provider-adapters) | Sarvam-first AI behind provider adapters; secondary mandatory before public launch | Accepted | S2/G4 fails latency/quality/cost for a launch language; vendor terms change |
| [ADR-009](#adr-009-livekit-for-human-voice-separate-from-ai) | LiveKit for human voice, separate from AI | Accepted | S3/G7 shows unacceptable economics, latency, moderation, or reliability |
| [ADR-010](#adr-010-server-authoritative-quest-completion-ai-evidence-only) | Server-authoritative quest completion; AI produces candidate evidence only | Accepted | None expected; any change would be a product/security redesign |
| [ADR-011](#adr-011-web-streamed-glbktx2-content-chunks) | Web-streamed GLB/KTX2/Meshopt chunks, not a full-city download | Accepted | Cold load/chunk/perf budgets fail after optimization; or a different streaming tech proves superior |
| [ADR-012](#adr-012-regional-managed-web-infrastructure-no-kubernetes-or-gpu-render-fleet-at-pilot) | Regional managed web infrastructure; no Kubernetes/GPU render fleet at pilot | Accepted | Room fleet/ops complexity or explicit scale/contract requirements cross thresholds |
| [ADR-013](#adr-013-platform-issued-single-use-room-tickets-with-redis-seat-reservations) | Platform-issued single-use room tickets + Redis seat reservations | Accepted | Admission/reconnect failure rates or room capacity architecture change |
| [ADR-014](#adr-014-data-driven-versioned-content-for-languages-zones-quests-and-npcs) | Data-driven, versioned content for languages/zones/quests/NPCs | Accepted | Content authoring throughput or runtime content needs outgrow schema/versioning |
| [ADR-015](#adr-015-voice-privacy-by-default-no-raw-mic-retention-or-livekit-recordings) | Voice privacy by default: no raw mic retention/LiveKit recordings | Accepted | Legal requirement or explicitly consented safety feature requires narrow storage |
| [ADR-016](#adr-016-moderation-and-abuse-controls-through-deterministic-platform-tools) | Moderation/abuse controls through deterministic platform tools | Accepted | Safety data shows controls inadequate for public launch |
| [ADR-017](#adr-017-event-driven-persistence-with-idempotent-outbox-and-ledgers) | Event-driven persistence with idempotent outbox/ledgers | Accepted | Simpler synchronous path proves sufficient at measured alpha scale |
| [ADR-018](#adr-018-browser-auth-with-short-lived-access-tokens-and-httponly-refresh-cookies) | Browser auth: short-lived access tokens + HttpOnly refresh cookies | Proposed | Phase 1 identity/token design and threat review |

---

## ADR-001: Browser-Only Client, No Native App

**Status:** Accepted (baseline)
**Date:** 2026-12-25
**Owners:** Product lead + client lead

### Context

BhashaVerse is a voice-and-immersion multiplayer WebGPU game for language learners. The product's first value is a social, browser-accessible practice space where updates and world entry are frictionless. Most learners already have a capable desktop browser and do not want to install a large client for a practice session or a community event.

### Decision

BhashaVerse is delivered as a **browser-only website game**. There is no native desktop/mobile/VR client at launch. The browser client connects to web services for identity, room state, AI conversation, and human voice. Rendering runs on the player's device in the browser; BhashaVerse does not operate cloud GPU rendering or pixel streaming.

### Alternatives Considered

- **Native desktop client:** adds an installer, native build/release pipeline, and platform-specific operations without changing the core browser-first product.
- **Cloud-streamed 3D:** removes client hardware requirements but introduces significant recurring GPU cost, input latency, and India-region infrastructure complexity not justified for this audience at pilot.

### Consequences

**Positive:** one URL and no installer; web deployment and content iteration; browser-native social/sharing; team focuses on TypeScript/Three.js and web operations; no native graphics-driver matrix.

**Negative:** browser GPU/WebGPU support varies; download size and CDN discipline matter; realistic visuals must fit web memory/frame budgets; browser security/audio permission constraints are first-class; no native store distribution.

**Revisit trigger:** Browser rendering cannot reach the agreed visual/performance/quality bar after documented optimization and quality-tier reduction, or the product strategy changes to require offline/native-only capabilities.

---

## ADR-002: Three.js + WebGPU with WebGL2 Fallback

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Client lead

### Context

The client needs realistic contemporary Indian environments, PBR materials, indoor/outdoor lighting, animation, spatial audio, and precise input at 60 fps target on desktop browsers. WebGPU is the modern browser graphics API; WebGL2 remains the broad compatibility fallback. Three.js has an active ecosystem, a WebGPURenderer with node/TSL materials, broad glTF utilities, and direct access to the rendering loop. The team needs realistic visuals without building a custom engine.

### Decision

Use **Three.js `WebGPURenderer` + Three Shading Language (TSL)** behind a small rendering boundary, with a **WebGL2 fallback path** at a reduced quality tier. Use TypeScript and Vite. Scene content is glTF/GLB with KTX2 textures and compression. Feature-detect capabilities and expose a browser compatibility page; do not block supported desktop browsers solely because WebGPU is absent.

### Alternatives Considered

- **Babylon.js:** strong browser 3D engine with WebGPU/WebGL and PBR; viable fallback if Three.js fails the S1/G2 quality/perf/team-fit test.
- **PlayCanvas:** capable browser engine/editor; less control over the custom netcode/asset pipeline fit and more product/editor coupling than desired.
- **Raw WebGPU:** maximal control but unacceptable schedule/feature risk for a small team.

### Consequences

**Positive:** browser-native deployment, full render-loop control, TypeScript end-to-end, large glTF/asset ecosystem, predictable engine debugging, independent UI layer.

**Negative:** no built-in editor or complete game framework; must assemble LOD/streaming/physics/gameplay systems; WebGPU backend and driver differences require real-device testing; realistic assets are constrained by browser GPU memory/bandwidth.

**Revisit trigger:** S1 or Gate G2 shows Three.js/WebGPU cannot meet the agreed visual/performance envelope after quality tiers and asset optimization; evaluate Babylon.js or reduced visual scope rather than defaulting to a native app.

---

## ADR-003: DOM/React UI for Menus, HUD, and Captions

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Client lead + accessibility reviewer

### Context

BhashaVerse has substantial text UI: sign-in, consent, language/band selection, shard browser, quest journal, captions, hints, debrief, settings, reports, moderation, and account flows. The game also needs accessible focus management, localization (Kannada/Devanagari/Latin), captions with live text, keyboard navigation, and form validation. Rendering all of this in WebGL would duplicate browser accessibility and text-layout solutions.

### Decision

Use **DOM + React/TypeScript** for app shell, menus, HUD, captions, settings, quest panels, and forms. The Three.js canvas handles the 3D world; UI overlays it with a small typed client store bridge. Use an accessible component approach, system/bundled fonts with proper script coverage, and localized string keys. Keep HUD input handling separate from gameplay input capture to avoid focus/pointer-lock conflicts.

### Alternatives Considered

- **In-canvas UI:** better visual integration for diegetic signs but poor accessibility, text shaping complexity, and slower iteration for forms/captions.
- **Third-party game UI framework only:** unnecessary layer over React; DOM/React already fits team skills and browser conventions.
- **Hybrid all-canvas:** adds complexity without solving accessibility.

### Consequences

**Positive:** keyboard/screen-reader-friendly flows, reliable Indic-script text layout, fast UI iteration, CSP-friendly architecture, easy localization and analytics on UI events.

**Negative:** two rendering surfaces (DOM and WebGL) must coordinate focus, resize, safe areas, and pointer-lock/visibility; designers must align DOM overlay styles with the 3D aesthetic; DOM performance must be monitored during heavy scenes (keep HUD updates batched/debounced).

**Revisit trigger:** UI/HUD performance or input latency problem on reference/low-end devices, or accessibility review shows DOM overlay cannot meet requirements.

---

## ADR-004: Rapier 3D WASM for Client and Server Physics

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Client lead + realtime lead

### Context

Players need natural walking/running, collisions with station geometry, stairs, interaction raycasts, line-of-sight checks, and server-side movement validation. The same rules must hold in the browser and in the Node room server so that client prediction agrees with server authority. A JS-native physics engine must be fast, deterministic enough for validation, and usable via WASM in both runtimes.

### Decision

Use **Rapier 3D (WASM)** on both browser and Node server:

- **Client:** character controller, collision, local prediction, camera collision, interaction hints.
- **Server:** same static collider map, kinematic character controller for input validation, raycasts for line of sight and interaction range, trigger volumes.
- Keep authoritative collision geometry separate from render meshes and versioned per zone.
- Fix physics timestep; simulate movement from client input commands (`seq, dt, direction, yaw, buttons`), not from client-sent positions.

### Alternatives Considered

- **Client-only physics with server checks:** simpler but easier to cheat and produces more disagreement; not acceptable for room interactions and doors.
- **Three.js custom raycast/collision only:** inadequate for stairs/capsules and complex interiors; expensive to maintain.
- **Cannon-es / Ammo.js:** viable but less suitable fit for current Rapier WASM performance/tooling and character controller needs; revisit if Rapier proves unstable on target runtimes.
- **Jolt/PhysX bindings:** potential evaluation if character-controller quality or performance fails.

### Consequences

**Positive:** one physics model on client/server, robust character controller and raycasts, deterministic-friendly fixed step, Rust/WASM performance, open-source license (verify current license before adoption).

**Negative:** WASM payload/startup cost in browser and Node; server CPU per room; cross-platform floating-point/serialization discipline needed (validate tolerances, not bit-identical claims); Rapier API/version upgrades need coordinated client/server changes; colliders must be generated and tested alongside art.

**Revisit trigger:** cross-runtime drift causes frequent reconciliation/rubber-banding, character controller quality is inadequate, or server physics CPU exceeds room budget. Evaluate Jolt or a server-optimized validation approach before changing.

---

## ADR-005: Colyseus Authoritative Zone Rooms

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Realtime engineer

### Context

The social core requires multiple players to share a zone, see each other move, interact with deterministic world objects/NPCs, and reconnect/travel cleanly. The game needs room lifecycle, schema-based state sync, matchmaking, and ticket-based admission in Node/TypeScript. At pilot each zone room has a modest player cap (24–40 hypothesis). The team needs a focused realtime framework, not a bespoke netcode stack or a full engine server.

### Decision

Use **Node.js + TypeScript + Colyseus** for authoritative zone rooms:

- One Colyseus room per `(shard, zone instance)`.
- Server owns player positions/animation state, interaction validation, world object state, triggers, and authoritative room events.
- Colyseus schemas encode replicated state; state patches and reliable RPCs go over WSS.
- The platform ensures/reserves rooms through an internal realtime service API; clients join with a single-use ticket via `joinById`.
- Rooms are stateless for durable progress: quest/XP state lives in PostgreSQL; room restarts lose only ephemeral positions/in-flight interactions and trigger reconnect/replacement.

### Alternatives Considered

- **Raw WebSocket + custom room server:** total control but re-implements schema sync, matchmaking, reconnection plumbing, and operational patterns; slower to validate.
- **Socket.IO + custom state sync:** familiar but still custom replication/room semantics.
- **Separate native game servers:** rejected under ADR-001; unnecessary for Node-authoritative social zone rooms.
- **Nakama/other game backend:** broader feature set than needed and another runtime/operational dependency; revisit if it reduces total complexity at larger scale.

### Consequences

**Positive:** room abstraction fits shard/zone model; schema replication reduces custom serialization code; TypeScript shared types/schemas; easier local test harness; Node room processes can scale horizontally behind a registry; no rendering/media burden on room server.

**Negative:** Colyseus version/API choices become core dependencies; server physics plus state sync CPU/bandwidth must be measured; custom interest management and reconnect/travel logic still required; Colyseus is not a media server (LiveKit handles voice); default in-memory rooms require explicit registry/reservation/idempotency design.

**Revisit trigger:** G6 fails at 24–40 player target after optimization/room-cap tuning, or operational failure modes (room crashes, total service outage causing zone loss) can't meet alpha reliability without a heavier orchestration platform.

---

## ADR-006: FastAPI Modular Monolith

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Backend lead + AI/audio lead

### Context

The platform owns identity, profiles/social, worlds/shards, sessions/tickets, quests, progression, conversations metadata, voice tokens, moderation, content, and AI orchestration. At pilot scale, these domains share one PostgreSQL and are developed by a small team. Microservices would add deployment, contract, tracing, and consistency overhead before there is evidence of scaling needs. Meanwhile, AI/voice integration benefits from Python's async ecosystem.

### Decision

Build the platform as a **Python 3.12 + FastAPI modular monolith** with explicit internal modules (`identity`, `players`, `worlds`, `sessions`, `quests`, `progression`, `conversations`, `voice`, `moderation`, `content`, `ai`) and clear module boundaries. Run API and background workers as separate processes from the same codebase/image when needed. Include the AI gateway/orchestrator in the same deployable at pilot, with bounded interfaces so the gateway can be split when measurements justify independent scaling. Use SQL migrations, Pydantic/OpenAPI, typed service functions, and an outbox for durable domain events.

### Alternatives Considered

- **Microservices from day one:** premature for pilot; huge operational/consistency overhead for a small team.
- **Node-only backend:** shares language with client/realtime but loses Python AI/streaming ecosystem and FastAPI velocity; possible later for frontend-for-frontend only if needed.
- **Django/Django REST Framework:** mature but heavier for async WebSocket streaming/AI adapters; FastAPI gives more direct async/control and typed contracts.
- **Serverless functions only:** cold starts/socket lifetimes poorly fit conversation streaming and room/platform interactions; not a good default for the monolith.

### Consequences

**Positive:** one deploy artifact for API/workers at pilot; strong Python AI/audio ecosystem; explicit modules and transactional consistency; easy local dev and contract tests; can split AI gateway or realtime-facing services later with proofs.

**Negative:** one deploy couples failure domains unless modules are isolated; team must enforce module ownership and avoid cross-module ORM coupling; DB can become contested; Python streaming CPU/latency must be measured and provider calls must not block the event loop; worker/API scaling needs separate process configuration.

**Revisit trigger:** a module's scaling or failure profile demonstrably harms others (for example AI streaming CPU/connection count vs REST API), or team size/module ownership demands separate deployables; split behind existing interfaces with a measured trigger.

---

## ADR-007: PostgreSQL, Redis, and Object Storage Split

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Backend lead + DevOps

### Context

BhashaVerse has durable facts (accounts, entitlements, quest instances, evidence, XP ledger, moderation actions), ephemeral real-time state (seats, presence, rate limits, idempotency, LiveKit room registry, room tickets), and large binary media (GLB/KTX2 chunks, audio, localization packs, exports, optional evidence). Using one store for everything creates risk and cost problems.

### Decision

- **PostgreSQL** is the system of record for durable relational facts, transactions, constraints, and audit/outbox records. Use module-owned schemas, SQL migrations, and transactional writes for quest completion + XP + outbox.
- **Redis** holds ephemeral/high-churn data: seat reservations, ticket nonces, presence, rate-limit counters, idempotency caches, room registry/heartbeats, live leaderboards (rebuildable), queues. Redis loss must fail closed for new admissions but not corrupt durable progress.
- **S3-compatible object storage + CDN** holds static zone assets, audio, app builds, content manifests, generated exports, and optional moderation evidence under lifecycle/access policies.
- **No raw microphone audio or LiveKit recordings** in general storage by default.

### Alternatives Considered

- **Postgres for seats/presence/tickets:** fewer systems, but row contention/timeouts and hot-row writes at room scale; Redis atomic counters/TTLs fit better.
- **Redis as primary database:** unacceptable durability/complexity for financial-like ledger/quest facts.
- **DynamoDB/Firestore as primary:** viable managed alternative but relational quest/social/reporting invariants and team SQL familiarity favor Postgres at pilot.
- **MongoDB as primary:** less natural for the ledger/transaction relationships; not needed for flexible content because content is versioned JSON in Git/Postgres JSONB.

### Consequences

**Positive:** each store fits its access pattern; transactional integrity for progression; fast ephemeral operations; CDN offload for large media; Redis keys can be rebuilt or expired; clear privacy boundaries.

**Negative:** more moving parts and consistency boundaries; need reconciliation/rebuild jobs (seat counts, leaderboards, registry); Redis outage affects admissions; Postgres connection management and migration discipline required; object storage lifecycle/CORS/access review needed; costs across several providers.

**Revisit trigger:** measured bottlenecks/contention or provider consolidation that materially reduces cost/ops without weakening guarantees; residency/retention requirements change; or Redis losing durability properties needed for a new feature.

---

## ADR-008: Sarvam-First AI with Provider Adapters

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** AI/audio lead

### Context

The conversation loop runs real-time speech recognition, LLM dialogue in target Indian languages, TTS, and evidence evaluation. Sarvam provides Indian-language-focused APIs covering realtime STT (Saaras v4), chat completions (`sarvam-105b-conversations`), TTS (Bulbul v4 Flash), and a model suitable for structured evaluator calls. The browser must never call providers directly. Vendor capabilities/pricing/limits are research-snapshot facts to re-verify and measure; no single vendor should make the game unshippable for a launch language.

### Decision

Use **Sarvam-first provider adapters**:

- STT: Saaras v4 realtime over provider WebSocket (`wss://api.sarvam.ai/speech-to-text-realtime/ws`), 16 kHz mono linear16, with manual push-to-talk endpointing at pilot.
- Dialogue: `sarvam-105b-conversations` via `POST /v2/chat/completions`, streaming, spoken text only, short replies, no tools/state access.
- TTS: `bulbul:v4-flash`, streaming/sentence chunking and a curated set of persona voices per language.
- Evaluator: separate JSON-schema call (Sarvam 105B or a configured structured-output model); evaluator never speaks and is not in the dialogue persona prompt.
- Wrap every provider behind `SttProvider`, `DialogueProvider`, `TtsProvider`, and `QuestEvaluator` interfaces with contract tests.
- **Mandatory secondary provider(s)** passing the same contract tests before public launch; fallback paths, static lines, circuit breakers, quotas, and cost dashboards are part of the gateway.

### Alternatives Considered

- **Single global LLM for dialogue + TTS + STT:** easier procurement but weaker Indian-language speech quality/control and single-vendor risk; some components can be mixed via adapters.
- **Build in-house speech models:** far outside team/budget for alpha; may be evaluated only as a later strategic option.
- **Browser-direct provider calls:** exposes API keys and makes rate limiting/cost controls impossible; rejected.
- **One model handles dialogue + evaluation:** risks prompt leakage/role confusion and couples safety/evaluation; separated evaluator gives schema control and auditability.

### Consequences

**Positive:** strong Indian-language capability; separate STT/LLM/TTS roles let each be optimized; provider abstraction supports secondary/alternate vendors and testing with fakes; evaluator separation protects quest truth; usage metering/cost controls centralized in gateway.

**Negative:** multi-provider orchestration adds latency hops and failure modes; realtime STT/TTS streaming semantics need careful integration; provider rate limits/terms/DPAs/data-use must be negotiated; India-region network path matters; secondary provider integration and evaluation sets are real work, not a checkbox; vendor pricing changes affect unit economics.

**Revisit trigger:** S2/G4 fails first-audio/quality/cost for a launch language after tuning; Sarvam terms/DPAs/rate limits block launch; a secondary provider outperforms a component; or a change in model/API breaks the adapter contract.

---

## ADR-009: LiveKit for Human Voice, Separate from AI

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Realtime lead + voice/product lead

### Context

Human-to-human voice in a browser needs WebRTC, an SFU for multi-party rooms, echo cancellation/device handling, token-scoped joins, server-side participant administration/moderation, optional recording controls, and an India-region deployment. The product needs positional attenuation based on player positions and private/party channels. AI NPC audio is a different problem: single-speaker streaming TTS over app WebSocket, not multi-party conferencing. Mixing voice chat into the AI gateway would create privacy, moderation, and scaling coupling.

### Decision

Use **LiveKit WebRTC** behind a `HumanVoiceProvider` boundary for opt-in real-player voice:

- Platform mints short-lived LiveKit JWTs via `/v1/voice/token` bound to participant identity and room grants.
- Room names are server-derived from zone instance, party, private room, or accepted private conversation request.
- Client uses LiveKit browser SDK to publish/subscribe; spatializes remote participant audio with Web Audio `PannerNode` driven by player positions/nameplates.
- LiveKit server/admin APIs/webhooks handle room administration, participant mute/remove, and audit.
- Human voice is opt-in, off by default, and never routed through the LLM/AI gateway.
- Recording is off by default. Reported voice evidence is captured only within an explicit policy and retention limit.

### Alternatives Considered

- **Raw WebRTC mesh or custom SFU:** expensive to build/operate and hard to scale/moderation; avoid.
- **Third-party voice SDKs (Agora, Daily, etc.):** viable alternatives; LiveKit offers open-source/self-host parity and browser SDK/token/room-admin controls that fit the architecture. Reevaluate if India latency/price/terms fail spike.
- **LiveKit Cloud vs self-host:** pilot recommendation is Cloud unless self-hosting is already an operational strength; keep provider boundary so switching is deployment/config, not app rewrite.

### Consequences

**Positive:** browser-native WebRTC; managed or self-hosted SFU; scoped JWT joins; admin/webhooks for moderation; human voice scales independently of Colyseus/AI; private/party channels can be isolated via room naming; good fit for spatial audio implemented client-side.

**Negative:** new vendor/operational dependency; participant-minute costs and egress; client positional audio requires position plumbing and tuning; moderation of live voice is difficult even with controls; token/webhook security must be correct; cloud region/DPA/pricing must be verified; self-hosting adds media-server ops burden.

**Revisit trigger:** S3/G7 shows unacceptable latency/quality/economics/DPA terms; self-host vs Cloud decision changes at scale; or human voice fails safety/moderation readiness and is deferred/restricted.

---

## ADR-010: Server-Authoritative Quest Completion; AI Evidence Only

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Backend/quest lead + AI lead

### Context

NPC dialogue is probabilistic. Players can say anything, prompt-inject NPCs, or try to convince the model that an objective is complete. Progression/badges/quest state must be fair, auditable, resilient to provider failures, and consistent across reconnects. At the same time, rigid keyword matching would frustrate natural language use.

### Decision

- The **deterministic quest engine** in the platform owns quest instance state, completion, XP, rewards, and persistence.
- NPC dialogue model has **no tools, no database/state access, and no authority** to complete quests or mutate progression.
- A separate evaluator model receives a bound transcript turn plus allow-listed objective facts/entities and returns a strict schema of **candidate evidence** only.
- The quest engine validates evidence against trusted world state, NPC role/zone context, rate/sequence rules, and completion policy; world events from the Colyseus room are also validated.
- Completion + XP ledger + outbox commit in one PostgreSQL transaction; repeated evidence/world events are idempotent.
- Hidden evaluator rubrics, facts, thresholds, and prompts are never sent to the browser, and the dialogue model receives only the minimal trusted quest context needed to role-play.

### Alternatives Considered

- **LLM directly sets quest status/XP:** fast to prototype but unsafe, unexplainable, susceptible to prompt injection, and inconsistent across retries/providers.
- **Pure keyword matching:** deterministic but brittle for natural phrasing/code-mixing and difficult to maintain across languages.
- **Evaluator trusts raw client text/events:** client can forge evidence; rejected.

### Consequences

**Positive:** fair and auditable progression; provider outage doesn't corrupt progress; replay/idempotency possible; decouples dialogue quality from game rules; allows swapping models/providers; hidden answers remain server-side; easier to test rules with deterministic fixtures.

**Negative:** evaluator adds a model call/latency/cost for spoken objectives; needs golden conversation sets and precision/recall tuning per language; world event schema and NPC role binding must be authored carefully; some valid phrasing may be missed/retried; quest authoring is more complex than keyword lists.

**Revisit trigger:** never weaken server authority; revisit only evaluator implementation/rollout thresholds if quality or cost fails. If false negatives harm UX, improve rubrics/models/hints rather than granting the NPC/dialogue model direct state authority.

---

## ADR-011: Web-Streamed GLB/KTX2 Content Chunks

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Technical artist + client lead

### Context

A realistic station with props, textures, lighting, characters, signage, audio, and animations can easily be hundreds of MB to multiple GB in source form. Desktop browsers have memory, decode, network, and GPU constraints, and a full-city download would make entry slow and iteration painful. Zones are independent, and even within a zone the player only needs nearby geometry/detail.

### Decision

- Author/import assets in Blender-like tools; export runtime content as **glTF/GLB** with **KTX2/Basis** compressed textures and **Meshopt** (or Draco where justified) geometry compression.
- Each zone ships a manifest with **asset chunks** (exterior, concourse, ticket hall, platforms, interiors, audio beds, localization/signage variants, character/crowd kits). Load chunks by player position/progress; unload distant/unused chunks.
- Use baked lightmaps and carefully limited real-time lights; LODs, impostors/cards for distant props, instancing for repeated props/crowd, texture atlases, and collision-only geometry separate from render meshes.
- Keep fixed budgets for triangles, draw calls, texture memory, JS heap, compressed bytes, and load time per zone/chunk; enforce them in asset import/CI. Quality tiers exist for WebGL2/low-end devices.
- Static assets are immutable and versioned for CDN cache busting; source files and provenance are archived, never served to players.

### Alternatives Considered

- **Download full city/zone as one bundle:** simpler pipeline but slow first load, high memory, poor iteration, wasteful bandwidth; rejected.
- **Procedural geometry everything:** small download but visually/artistically wrong for grounded Indian realism and hard to author/dress.
- **Runtime asset generation/AI 3D:** provenance/quality/consistency/licensing risk; not a production pipeline for alpha.
- **Pixel/cloud streaming:** rejected by ADR-001.

### Consequences

**Positive:** fast entry and lower default bandwidth; caching; scales content/languages; predictable GPU/JS budgets; quality tiers and fallback; easy zone-level content releases.

**Negative:** chunk streaming/LOD/unload logic adds client complexity; seams/popping must be managed; manifest and asset versioning must be tightly coupled to game build; KTX2/Meshopt/glTF extension support needs browser testing; chunking requires tooling/authoring discipline; caching/version invalidation bugs can mix old/new assets if not careful.

**Revisit trigger:** cold-load/chunk/perf budgets fail after optimization; or a new format/streaming method clearly improves load/memory/visual quality without unacceptable complexity.

---

## ADR-012: Regional Managed Web Infrastructure; No Kubernetes or GPU Render Fleet at Pilot

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** DevOps + product lead

### Context

At closed alpha the target is roughly 100–300 registered players and 20–50 peak concurrent users in India. The workload is a static CDN app, a small FastAPI API/AI gateway, lightweight Node Colyseus room processes, managed PostgreSQL/Redis, object storage/CDN, and LiveKit Cloud (or a small self-hosted SFU). Cloud GPU rendering is unnecessary because browsers render 3D. Kubernetes, multi-region, and a custom game-fleet orchestrator would be premature complexity.

### Decision

- Host the web client on a **CDN/static hosting** service with atomic versioned deploys.
- Host API/AI/workers and Colyseus room processes on a **managed container service or managed VMs in an India region**, behind load balancers with autoscaling health checks. Keep an internal room registry and drain/kick control plane.
- Use **managed PostgreSQL (HA, PITR)** and **managed Redis** in-region; S3-compatible object storage plus CDN for assets/exports.
- Use **LiveKit Cloud** at pilot unless self-host is already an operational strength; keep `HumanVoiceProvider` boundary.
- Use Docker and IaC; CI/CD with staging, canary/rolling deploys, room draining, feature flags, backups/DR drills, OpenTelemetry.
- No Kubernetes, Agones, service mesh, or multi-region active-active at pilot. Add orchestration only when measured room/process/ops complexity triggers it.

### Alternatives Considered

- **Kubernetes/Agones from day one:** powerful for game fleets but high ops/learning cost; overkill for 20–50 concurrent alpha users.
- **Single large VM:** cheapest initially but weak isolation/rollout/HA and risky connection storms; managed container service balances simplicity and operations.
- **Multi-region active-active:** not needed for first alpha; adds data residency/consistency/latency testing complexity. Start one India region.
- **Self-host LiveKit immediately:** possible if team has media-server operations experience; otherwise Cloud reduces risk and can be swapped behind the provider boundary.
- **Cloud GPU render fleet/pixel streaming:** rejected by browser-only rendering decision.

### Consequences

**Positive:** low ops burden and cost at pilot; CDN scales static load; room processes scale horizontally as simple containers; managed data HA/PITR; ability to add Kubernetes/Agones later behind registry/control API; no GPU infrastructure bill.

**Negative:** managed container autoscaling may be coarser than custom game-fleet scheduling; room cold starts/admission bursts require prewarm/ensure logic; one region means no latency locality outside India and no regional failover at pilot; vendor lock-in risks mitigated by standard containers/Postgres/Redis/object storage; self-host LiveKit switching still requires ops work; India region service availability/features vary.

**Revisit trigger:** sustained room count/process churn makes manual/registry allocation an operational bottleneck; multi-region expansion or regulatory requirements appear; or managed container costs/flexibility become worse than a dedicated orchestrator over a measured period.

---

## ADR-013: Platform-Issued Single-Use Room Tickets with Redis Seat Reservations

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Backend/sessions + realtime lead

### Context

Anyone can open a browser and inspect/modify WebSocket traffic. Room admission must not trust a client-supplied player ID, room ID, or seat claim. Capacity must be enforced atomically under concurrent joins, reconnects, and travel. Retries from flaky connections must not double-book seats or create duplicate pawns. Colyseus `joinById` alone is not a security boundary; the room needs an authenticated admission proof and a reservation that accounts for pre-connection seats.

### Decision

- The platform's session service selects/ensures a room, atomically reserves a seat in Redis, records the reservation/ticket metadata in PostgreSQL, and signs a short-lived (60–120 s) single-use ticket bound to account/player, session, zone instance/room, shard, and seat reservation (`jti`).
- The ticket is delivered only to the authenticated player and passed as a Colyseus join option (not URL query). The room's `onAuth` verifies signature (overlapping key rotation), audience/instance/room match, expiry, target reservation, sanctions, build/protocol version, and consumes the `jti` nonce atomically in Redis (`SET NX`). If Redis is unavailable, new admissions fail closed with retryable `503`.
- Reconnect/travel issues a fresh single-use ticket for the same/new reservation; prior unconsumed tickets are revoked. Idempotency keys return the same result/ticket during their validity window; consumed tickets are not reusable.
- A Redis-backed room registry maps instance to room/endpoint/capacity/heartbeat; platform and realtime reconcile reservations and room membership.

### Alternatives Considered

- **Client sends player/session ID to room:** spoofable; rejected.
- **Long-lived JWT with account claims:** if leaked, reusable until expiry and difficult to bind to one seat/room; no atomic seat accounting.
- **Room-only matchmaking/capacity:** bypasses platform ticket/session state and complicates cross-zone travel/moderation; race-prone.
- **Ticket in WebSocket URL query:** leaks into logs/history/proxies; avoided.

### Consequences

**Positive:** admission is independently verifiable and not forgeable by a modified browser; atomic capacity; replay blocked; clear audit/revocation; reconnect/travel consistent; room process doesn't need DB credentials for every join.

**Negative:** pre-connect reservations can hold seats briefly if clients fail; Redis outage blocks new admissions (accepted fail-closed trade-off); key rotation/clock skew/clock sync must be managed; ticket size/expiry and join latency need tuning; more moving parts in the join flow; Colyseus `onAuth` integration must be tested carefully.

**Revisit trigger:** admission failure/reconnect-time metrics show the reservation model or Redis dependency harms reliability at target scale; or room capacity architecture moves to a single admission service with equivalent guarantees.

---

## ADR-014: Data-Driven, Versioned Content for Languages, Zones, Quests, and NPCs

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Content lead + backend lead

### Context

BhashaVerse launches with four languages and grows to multiple zones, quests, NPCs, and daily variants. Hard-coding quests, dialogue policies, localization strings, or zone data in client/server code would make four-language review expensive, prevent safe content updates, and tie game logic to one language/city. Writers/native reviewers are not engine engineers and need reviewable, validated content files.

### Decision

- Store zone definitions/manifests, NPC cards, quest definitions/evidence rules, localization packs, item/static lines, and content activation metadata as **versioned data** under `content/` (JSON/YAML plus assets in object storage), validated by JSON Schemas in `contracts/content`.
- Content is authored/reviewed in Git, validated in CI for references, missing localization keys, hidden/visible field rules, provenance, and schema; activated by content versions. Quest instances/rooms pin the active version and remain stable across updates.
- Language packs are data; adding a language requires content/config, not a database schema migration. Launch languages are flagged and reviewed before activation.
- Server resolves authoritative quest/NPC rules from content; browser only receives player-facing content/views. Hidden evaluator facts/thresholds never ship to the client.
- Code changes for new game mechanics are separate from data changes for new content; new mechanics still require code/review, but routine zones/quests/variants do not.

### Alternatives Considered

- **Hard-coded quests/strings:** fast initial hack but unmaintainable across languages/zones and impossible to review/activate safely; rejected.
- **WYSIWYG database admin as source of truth:** useful later for ops, but Git-versioned review is better for alpha and aligns with CI/native review. A controlled content editor can be added on top later.
- **Client-side content/evaluation:** exposes hidden facts and allows cheating; rejected.
- **Universal dialogue/content generation at runtime:** inconsistent/unreviewable for a learning product; AI is a dialogue supplier, not the content source of truth.

### Consequences

**Positive:** native reviewers/writers work with readable content; CI catches missing references/keys; safe staged activation/rollback; language/zone reuse; easy to evolve content without client releases; clear audit trail; allows daily variants/templates.

**Negative:** schema/tooling/content pipeline must be built early; content authoring has a learning curve; versioning/activation adds operational complexity; schema migrations can be costly if v1 is poorly designed; generated assets/manifests must stay in sync with CDN builds; Git workflow may be heavy for non-technical writers (mitigate with preview tools/templates later).

**Revisit trigger:** authoring throughput blocks content launch or the schema forces repeated code changes for routine content; or operational needs require a content management UI. Change tooling/schema, not the principle of server-authoritative versioned content without a solid contract.

---

## ADR-015: Voice Privacy by Default: No Raw Mic Retention or LiveKit Recordings

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Privacy/legal + backend/AI lead

### Context

Voice is central to the product and also the most sensitive data. Players speak in a language-learning context, may be minors, and may discuss personal situations with NPCs or others. In India, the Digital Personal Data Protection Act and platform/child-safety expectations require purpose limitation, consent, minimization, retention limits, and vendor DPAs. Retaining raw microphone audio or recording all human voice by default would create breach/safety/legal risk and discourage speaking practice.

### Decision

- **Do not store raw microphone audio by default** for NPC conversations. Audio streams are processed to produce transcripts/turn state and are otherwise discarded/expired from transient buffers after provider processing; no browser-side recording.
- **Human voice:** LiveKit recordings are **off by default** and not part of normal operation. Voice media is ephemeral SFU traffic. Participant membership/quality metrics are metadata; content is not stored.
- **Transcripts** for NPC conversation are retained only as long as needed for session continuity/debugging/quality review with defined retention and consent; per-turn content may be shorter-lived than account. Evaluator evidence metadata retention is separate.
- **Reports/moderation:** if a player reports a voice/dialogue incident, capture the minimal relevant evidence under explicit policy (for example, reporter-provided text, message IDs, narrow transcript snippet or consented short recording segment only if legally approved and technically supported). Use short retention, restricted access, audit, and deletion schedules.
- **Minors/age policy:** age declaration/consent controls and, if required, restrictive voice/human-voice defaults; legal review before public launch.
- Vendors (Sarvam, LiveKit, cloud/CDN/observability) must have appropriate DPAs/terms; no provider training on BhashaVerse user data unless explicitly negotiated and consented. Treat this as a contract requirement to verify, not an assumption.
- Player controls: visible mic indicator, consent screens, voice off/mute/text-only exploration, export/delete, privacy notice, subprocessor list.

### Alternatives Considered

- **Record all voice for quality/safety:** simplest safety review maybe, but high privacy/breach/legal burden and chilling effect on learners; rejected by default.
- **Record all NPC turns for model debugging:** risky and unnecessary at pilot; use consented, minimized sample sets/fixtures instead.
- **No transcripts/logs at all:** breaks debugging/abuse handling and quest evidence; balances via short retention and minimization.
- **Anonymized recordings universally:** anonymization of voice is hard and still sensitive; not a default alpha feature.

### Consequences

**Positive:** lower breach/legal exposure; stronger user trust; simpler storage minimization; aligns with DPDP purpose limitation; easier vendor/DPA posture; less storage cost.

**Negative:** harder to debug bad conversations/quality regressions; moderation of real-time voice is reactive; incident evidence may be limited unless captured narrowly; evaluation data requires separate consented collection; transcript/evidence handling still needs robust access/retention controls; legal-policy engineering work is required.

**Revisit trigger:** a specific legal/safety requirement demands narrow recording/retention; or consented opt-in quality program justifies collecting limited data with separate controls. Do not default to recording for convenience.

---

## ADR-016: Moderation and Abuse Controls Through Deterministic Platform Tools

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Moderation lead + backend/product

### Context

Multiplayer voice with learners and potentially minors creates harassment, spam, griefing, scam, and safety risks. AI NPCs can be prompted with abuse/sexual content, hate, self-harm, or manipulation attempts. Live voice is not scanned with an LLM in real time; real-time human moderation cannot be the primary control. At pilot, moderation needs to be practical, auditable, and privacy-minimized.

### Decision

- **Human voice is opt-in** (off by default), proximity-scoped and live-voice is not routed through AI or recorded by default. Provide one-click mute/block/report from nameplates/social UI, private 1:1 requiring acceptance, host controls for private rooms, and server-side kick/ban/mute via LiveKit admin APIs.
- **Reports** create immutable moderation records with context resolved from the reporter's own session/conversation; operator tools triage, sanction, appeal, and audit. Repeated abuse/rate-limit circumvention triggers account-level sanctions across devices/sessions where lawful.
- **AI NPC safety:** policy/persona controls, output sanitization, prohibited-topic refusals/redirects, no tools/state access, hidden evaluator facts kept server-side, prompt-injection tests/red teams, and kill switches per model/provider/feature. AI outputs are not trusted for moderation or quest truth.
- **Preventive controls:** account/guest quotas, verification/rate limits, new-account restrictions, blocklists, device/IP/account abuse signals, room capacity/kick/drain, server-side rate limits on reports/messages/interactions, and a visible reporting path at onboarding.
- **Operational readiness:** moderation policy/community rules, response targets, on-call/rota during alpha, escalation for imminent harm/legal requests, transparency/escalation paths, and tabletop exercises before launch.
- **Transparency:** clearly label AI NPCs versus real players; explain what is/isn't recorded; provide safety resources and age policy.

### Alternatives Considered

- **AI real-time moderation of all voice:** costly, latency/privacy/accuracy/false-positive problems, and recording/transcription required; not acceptable as primary control for alpha.
- **No human voice at all:** safest but loses a core social product bet; opt-in alpha with controls is measured and can be gated/limited.
- **Fully automated bans:** error-prone and appeal-heavy; combine operator review and graduated sanctions.
- **Trust players / reactive only:** inadequate for public launch; alpha must have reporting/action paths from the first human-voice test.

### Consequences

**Positive:** workable safety posture at pilot; privacy-minimized; clear operator actions; clear labels; human voice can be gated/invite-only if needed; deterministic reporting/audit helps appeals and legal compliance.

**Negative:** live voice harassment can happen before action; operator staffing cost; report abuse/false reports need triage; AI safety is never complete and needs ongoing red-teaming; cross-account bans are imperfect; minors require policy work before public launch; no recorded evidence may make some reports hard to adjudicate.

**Revisit trigger:** alpha shows unacceptable harassment/incident rates, operator capacity can't meet response targets, or public-launch legal/safety review requires additional controls (verification, restricted voice, narrowly consented evidence capture). Re-scope human voice availability or add controls, not ignore the reports.

---

## ADR-017: Event-Driven Persistence with Idempotent Outbox and Ledgers

**Status:** Accepted
**Date:** 2026-12-25
**Owners:** Backend lead + realtime lead

### Context

Quest completion, XP, badges, entitlements, moderation actions, and notifications span modules and sometimes need asynchronous side effects (room notifications, content analytics). Network retries and provider/room failures mean duplicate events are normal. Writing progress directly from room/AI/client processes would create split-brain state and fraud vectors. At the same time, the data model must stay understandable enough for a small team.

### Decision

- **PostgreSQL is the source of truth**; state changes happen in domain modules inside transactions with invariants and idempotency keys.
- Use an **outbox table** in the same transaction as durable state changes for reliable asynchronous delivery (room notifications, analytics, search/index, email/export jobs). Workers dispatch with retries and dedupe; consumers are idempotent by `event_id`.
- **Append-only ledgers** (XP, currency/entitlement if added) record facts; balances/projections are derived/rebuildable and reconciled. Quest evidence acceptance, completion, and reward grant are tied to unique keys/transactions so retries cannot double-award.
- Room→platform zone events and AI→quest evidence carry stable `event_id`/`turn_id` idempotency keys; late/duplicate/out-of-order events are handled by state/version checks.
- Tests include duplicate submissions, transaction rollback, worker crash/restart, outbox replay, ledger rebuild/reconciliation. No full event-sourcing rewrite unless a module's requirements justify it.
- Not every read/write is asynchronous: request-critical reads and idempotent accepts remain synchronous API calls. Outbox is for reliable side effects/integration, not a distributed-transaction fantasy.

### Alternatives Considered

- **Direct cross-module writes or room-server DB mutations:** couples authority, duplicates logic, and risks partial state; rejected.
- **Synchronous service calls for every side effect:** simpler initially but fragile under retries/timeouts; use only where synchronous consistency is required.
- **Full event sourcing/CQRS everywhere:** high learning/operational cost for a small team; not justified at pilot.
- **External message broker from day one:** extra dependency/ops; Postgres outbox + workers fits pilot scale. Add Kafka/NATS/SQS only when throughput/consumer patterns require it.

### Consequences

**Positive:** reliable effects despite retries/crashes; auditable XP/rewards; easier reconciliation/replay; room/server failures don't corrupt progress; abstract provider/notification failures from player flow; helps idempotency and testing.

**Negative:** outbox/reconciliation/ledger projections add code and worker operations; eventual consistency for side effects must be explained in UX where relevant; duplicate/ordering logic must be tested; outbox backlog monitoring/alerting required; not a silver bullet for every race (row locking/constraints still required).

**Revisit trigger:** outbox lag/throughput/table growth or cross-domain delivery needs outgrow Postgres worker model; or module boundaries/scaling require a managed broker. Migrate behind event contracts and measured need.

---

## ADR-018: Browser Auth with Short-Lived Access Tokens and HttpOnly Refresh Cookies

**Status:** Proposed
**Date:** 2026-12-25
**Owners:** Security/backend lead + product
**Decision target:** Phase 1 auth spike and threat model review

### Context

The client is a browser SPA game. Tokens stored in `localStorage` are accessible to any XSS/compromised dependency and are a common account-takeover vector. The client needs to call the API from a cross-origin or same-site app domain, refresh credentials securely, support guest play and guest upgrade, and work without exposing provider secrets. Browser cookie handling, CORS, CSRF, and third-party cookie restrictions make auth flow design a real architectural choice.

### Decision (proposed)

- Access tokens are short-lived JWTs held **in memory** by the client (not persisted in localStorage/sessionStorage); sent as `Authorization: Bearer`.
- Refresh tokens are **opaque, rotated on every use**, delivered in `HttpOnly; Secure; SameSite=Lax` cookies scoped narrowly to auth refresh/logout routes, with reuse detection revoking the token family. CSRF is mitigated by SameSite plus a synchronizer token/custom header and strict CORS allow-list.
- Guest accounts use a server-issued device credential/cookie; upgrading to a permanent identity preserves progress and rotates tokens.
- WebSocket auth never uses URL query tokens: rooms use single-use join tickets in Colyseus options; conversation WebSocket sends its scoped token in `session.hello`; LiveKit tokens are passed via the SDK's supported mechanism and are short-lived.
- Cookies/cross-origin deployment topology (same-site `app.example` + `api.example` vs a BFF on the web origin) is decided in Phase 1 with security review. If cross-origin cookie/CSRF complexity harms reliability, evaluate same-origin API proxy/BFF while keeping tokens out of JS-readable storage.
- CSP, Trusted Types (where supported), dependency review, CORS, rate limits, and secret scanning are release gates.

### Alternatives Considered

- **Access + refresh tokens in localStorage:** simple but exposes long-lived credentials to XSS; not preferred.
- **Access token in memory with refresh in JS memory only:** forces frequent re-login on tab refresh unless another persistence mechanism exists; poor UX and still dependent on XSS prevention.
- **Auth0/Clerk/Supabase/Auth0-like managed identity provider:** could reduce implementation risk; evaluate at Phase 1 based on India region, cost, data residency, DPA, and guest/upgrade fit. This ADR is about token handling, not necessarily building identity from scratch.
- **OIDC Authorization Code + PKCE with BFF:** viable; mandatory if tokens can't be protected otherwise. Keep as Phase 1 evaluation.
- **Long-lived JWT in cookie only:** simpler but needs robust CSRF/replay/revocation design; short-lived access + rotating refresh is safer and more standard.

### Consequences

**Positive:** reduces token theft impact from XSS/local storage dumps; rotation/reuse detection limits refresh compromise; WebSocket/URL tokens stay out of logs; guest upgrade path can preserve progress; clear CORS/CSRF posture.

**Negative:** HttpOnly cookies add CSRF/CORS/SameSite/cross-subdomain configuration complexity; browser third-party cookie restrictions/privacy settings can affect refresh; in-memory access tokens require careful page-refresh bootstrap via refresh endpoint; need token-family/device tracking and logout-everywhere; managed identity may impose vendor/region constraints; CSP and XSS prevention become launch-critical.

**Revisit trigger:** Phase 1 threat model/auth spike shows chosen cookie/CORS topology fails reliability/privacy requirements, identity provider choice changes deployment topology, or security review requires stronger phishing-resistant/MFA flows for operators/admins. Admin accounts should have MFA regardless of player auth choice.

---

## Decision Process and Change Policy

- These ADRs are maintained in Git with each substantive design change. New decisions add an ADR; changed decisions add a new ADR and mark the old one **Superseded** with a link.
- **Accepted** means the planning baseline is chosen and the team proceeds unless evidence triggers a revisit. It does not mean every technical risk is resolved; spikes S1–S3 and phase gates exist to produce that evidence.
- **Proposed** means a decision is needed by a named gate/owner; do not silently implement a different solution. Record the owner, target date, and outcome.
- Each ADR's "Revisit trigger" is reviewed at gate meetings. If a trigger fires, the product/architecture owners record a decision (adjust scope, change design, or accept risk) in the roadmap/decision log.
- Numbers in this log (capacity 24–40, 60 fps target, 60–120 s tickets, retention ranges, etc.) are planning hypotheses and must be replaced by measurements when available. Vendor pricing/terms/features must be re-verified before commitments.
