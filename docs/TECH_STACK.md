# Technology Stack

> **Implementation status (2026-12-26):** In use: Three.js, TypeScript, Vite, React (station HUD), Rapier (station only). The city zone is plain JavaScript on WebGL2. Not yet used: Colyseus, FastAPI, PostgreSQL, Redis, LiveKit, Sarvam. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Architecture decision baseline · Research snapshot: 2026-12-25
> "Verified" means the capability appears in official documentation at the snapshot. It does not mean it has been tested in BhashaVerse. Any performance/cost figure is a hypothesis unless labeled measured.

## 1. Selection Criteria

BhashaVerse is a realistic, voice-first, browser 3D social world. The stack must deliver:

- **Visual quality** credible as a grounded contemporary Indian city, in a **browser**, without install.
- **WebGPU rendering** with a practical fallback for browsers without WebGPU.
- **Authoritative multiplayer** for tens of players and NPCs per zone with WebSocket state sync.
- **Streaming voice AI** with low latency, Indian-language coverage, and replaceable providers.
- **Small-team delivery** without a native client, native server fleet, or bespoke media stack.
- **Predictable cost** at pilot with a clear path to scale.

Weights: browser visual quality 25%, realtime/multiplayer fit 20%, AI/voice integration 20%, delivery speed 15%, asset ecosystem 10%, cost/ops 10%.

## 2. Recommendation Summary

| Decision | Recommendation | Primary reason | Main trade-off accepted |
|---|---|---|---|
| Client rendering | **Three.js with `WebGPURenderer` and TSL**, WebGL2 fallback | Browser-native, mature WebGL/WebGPU path, strong PBR/glTF/Web Audio ecosystem, full control | Must assemble engine-level features (streaming, LOD, physics, audio, networking) ourselves |
| Language/build | **TypeScript + Vite** | Fast iteration, typed client/shared packages, small bundles, modern module output | Browser compatibility testing is mandatory |
| UI/HUD | **DOM + React/TypeScript** | Accessible, localizable, testable menus/captions; no in-canvas text rendering for critical UI | Two rendering worlds (DOM + WebGL) to coordinate |
| Physics | **Rapier 3D (WASM)** | Same library client and Node server; character controller, raycasts, rigid bodies | WASM startup and server-side determinism must be tested |
| Realtime gameplay | **Node.js + TypeScript + Colyseus** rooms over WebSocket | Room-based state sync/schema, matchmaking patterns, browser-native transport, shared TS types | Node room servers must be operated; WebSocket head-of-line/latency limitations vs raw UDP/WebTransport |
| Platform API | **Python 3.12 + FastAPI** modular monolith | Best AI/audio ecosystem, async HTTP/WebSocket, typed APIs | Two backend runtimes (Python + Node) to operate |
| AI providers | **Sarvam-first adapters** | Indian-language STT/LLM/TTS, streaming, code-mix support | Vendor concentration until a second provider is integrated |
| Human voice | **LiveKit** (Cloud or self-hosted) behind a `HumanVoiceProvider` | Browser WebRTC, SFU rooms, token auth, moderation APIs, open-source option | Another vendor/service; positional audio is client-side Web Audio work |
| Durable data | **PostgreSQL** | ACID for quests, progression, identity, moderation | Schema/migration discipline |
| Ephemeral data | **Redis** | Seats, presence, queues, rate limits, presence coordination, leaderboards | Another stateful dependency; must not be the sole durable store |
| Static delivery | **CDN + object storage** | Fast large asset loading, instant app updates, no client installer | Asset payload size/streaming discipline is critical |
| Hosting | **Static web hosting + containers in India region**; no Kubernetes at pilot | Lowest ops for alpha; client-side rendering avoids cloud GPU costs | Realtime room scaling/coordination still requires care |

## 3. Client Rendering: Three.js + WebGPU

### 3.1 Compared Options

| Criterion | Three.js + WebGPU | Babylon.js | PlayCanvas | Custom WebGPU renderer |
|---|---|---|---|---|
| Browser-native 3D | **Yes** | **Yes** | **Yes** | Yes, huge effort |
| WebGPU readiness | `WebGPURenderer` + TSL node materials; WebGL2 fallback path in recent versions | Strong WebGPU-first engine | WebGPU support evolving | Everything custom |
| Scene/PBR/glTF | Strong PBR, glTF loader, KTX2/Draco/Meshopt, post-processing, Web Audio integration | Strong built-in engine features | Editor-first, component system | Must build |
| Realistic asset pipeline | Blender → glTF/GLB + KTX2 is straightforward | Same | Same | Requires bespoke pipeline work |
| Code-first control | **Excellent** — explicit render loop, TSL, composability | Good; more engine abstractions | Editor-centric, scripting | Maximum control |
| Ecosystem/talent | **Largest Three.js/WebGL/WebGPU community**; many examples and loaders | Strong and focused | Niche but professional | Rare |
| Network integration | Pair with Colyseus or custom WebSocket; no built-in multiplayer | Built-in playground/networking patterns, but we need authoritative custom rooms | Built-in multiplayer/cloud features | Build |
| Delivery size | Small core + only imported modules; asset size dominates | Small-to-medium | Small-to-medium | Small if minimal |
| Fit for BhashaVerse | **Best balance** | **Strong alternative** | Good if editor-first workflow preferred | Rejected |

### 3.2 Why Three.js + WebGPU

- **Product is a web game:** no installer, instant updates, link-based access, and CDN content delivery. This is a product requirement, not just a technical preference.
- **Three.js owns the render loop:** WebGPURenderer with TSL shaders/materials lets us build a tailored realistic pipeline (PBR, baked lightmaps, reflection probes, post-processing) without fighting a heavyweight engine.
- **glTF/KTX2 pipeline:** Blender-exported GLB with KTX2 compressed textures and Meshopt/Draco geometry loads efficiently in the browser. The same format works for zone chunks, props, and characters.
- **Web Audio integration:** spatial NPC voice and human voice are first-class browser audio concerns; DOM UI and accessible captions fit naturally.
- **Colyseus/TypeScript fit:** shared types between client and realtime rooms reduce protocol drift.

**Trade-offs accepted:** Three.js is a renderer, not a full game engine. We must build or choose libraries for physics (Rapier), character controller, streaming, LOD management, navigation, animation state machines, audio mixing, and networking. The plan budgets engineering for these rather than pretending they are free.

**Why not Babylon.js?** It is the strongest alternative and should be reconsidered if the team is already Babylon-fluent or the built-in engine features (physics, navigation, GUI) outweigh the larger abstraction layer. It was not chosen because the team's web/3D plan and library ecosystem target is Three.js-first, and the architecture values explicit control over the render loop.

**Why not PlayCanvas?** PlayCanvas is editor-first and would change the team workflow; it is unnecessary for a code-first Three.js team.

### 3.3 Client Technology Choices

| Concern | Choice | Notes |
|---|---|---|
| Renderer | `THREE.WebGPURenderer` (TSL for custom materials) with WebGL2 fallback | Pin a Three.js release; test WebGPU and WebGL2 paths separately |
| Build/dev | Vite + TypeScript (strict) | Code-split DOM UI, lazy-load non-critical modules |
| UI | React + TypeScript in DOM, portal overlays | No critical UI rendered only in canvas; captions/controls are HTML for accessibility |
| State | Small typed store for UI/app state; scene/world state stays in game systems | Avoid React re-rendering the Three.js scene graph |
| Physics/collision | Rapier 3D WASM (`rapier3d-compat` or equivalent) | Client prediction + server authority; share collision definitions |
| Loading | GLTFLoader + DRACOLoader/MeshoptDecoder + KTX2Loader | HTTP cache + CDN; chunk manifests; preload next area |
| Animation | `AnimationMixer`, animation graphs/state machines, LOD-specific clips | Lipsync via blendshapes/jaw bones driven by TTS audio amplitude or timing if available |
| Audio | Web Audio API (`AudioContext`, PannerNode/HRTF, AudioWorklet where needed) | Browser autoplay policies require user gesture; handle resume/gesture flows |
| Input | Pointer Lock + Keyboard/Mouse; later gamepad/touch | Accessibility: remappable keys, hold/toggle PTT |
| AI voice transport | WebSocket (WSS) binary PCM + JSON control | 16 kHz mono linear16 capture via AudioWorklet/web audio; streaming playback |
| Gameplay transport | Colyseus WebSocket (WSS) | State sync + RPC/events; WebTransport is a future optimization if available/needed |
| Human voice | LiveKit WebRTC Web SDK | Separate SFU room per zone instance; positional audio via Web Audio panner |
| Telemetry | Batch/queued OTLP/HTTP or vendor SDK; consent-aware | Never log tokens/audio/transcripts |

## 4. Realtime Gameplay: Node.js + Colyseus

| Option | Fit | Assessment |
|---|---|---|
| **Colyseus (Node/TS)** | **Chosen** | Room-based authoritative servers, schema/state synchronization, browser SDK, matchmaking patterns, shared TypeScript types with client. Room logic can run Rapier for collision and validate inputs. |
| Custom Node.js + `ws` | Viable but slower to build | Maximum control, but we would rebuild room lifecycle, serialization, matchmaking, and reconnection patterns. Consider only if Colyseus proves constraining. |
| Socket.IO / PartyKit | Good for chat/lobbies, not state sync | No schema state sync for a 3D world; not chosen for gameplay. |
| Nakama | Good social backend | Realtime multiplayer is client-relay/match-handler oriented; would duplicate room/state logic or require custom authoritative code. Reconsider only if social features outgrow FastAPI. |
| WebRTC data channels / peer-to-peer | Poor fit | No reliable authoritative server, poor for 30–40 player social zones. |
| WebTransport | Future transport option | Lower head-of-line blocking than WebSocket; not universally available and adds server/proxy complexity. Keep transport behind an interface and revisit after profiling. |

**Architecture fit:** platform FastAPI owns worlds/shards/seats/tickets/quests; Node Colyseus owns each zone room's simulation and state. The platform reserves a seat and asks the realtime service to reserve/ensure a room; client joins the room via WebSocket with a short-lived ticket; `onAuth` validates it. This is a clear split of durable truth vs ephemeral simulation.

**Why not put realtime rooms in FastAPI?** Python async WebSocket fan-out and CPU simulation are workable at small scale but weaker than Node/TS for event-loop-heavy room logic and shared TypeScript types. AI/quest APIs benefit more from Python. Two runtimes are accepted; the boundary is explicit and small.

**Why not use DB for room state?** Positions/interactions are ephemeral and high-frequency; they live in room memory and Redis where needed (presence, seat reservations), never in Postgres per tick.

## 5. Platform Backend: FastAPI Modular Monolith

| Criterion | FastAPI (Python) | Node.js (TypeScript) | Go |
|---|---|---|---|
| AI/STT/LLM/TTS SDK and audio tooling | **Best** | Good | Weakest |
| Async APIs/WebSocket for AI gateway | Strong | **Strong** | Strong raw performance |
| Delivery speed | **Best for AI/product** | Good | More boilerplate |
| CPU efficiency | Lower | Medium | High |
| Fit with realtime rooms | Separate service via HTTP/Redis | Could unify TS | Separate service |

**Recommendation:** FastAPI modular monolith for identity, worlds, sessions, quests, progression, moderation, content registry, and AI orchestration. At pilot it is one deployable plus a worker. Split the AI conversation gateway only when measured WebSocket/connection load or independent deploy cadence requires it.

**Why not microservices now?** Identity/quests/progression/conversations share transactions and evolve together. Keep modules and schemas separate inside one deployable; use an outbox and explicit service interfaces so extraction is mechanical later.

## 6. Human Voice: LiveKit vs Alternatives

| Option | Browser fit | Positional audio | Auth/moderation | Ops/lock-in |
|---|---|---|---|---|
| **LiveKit** | **Web SDK, WebRTC**; broad browser support | Client-side Web Audio panner over subscribed audio tracks (validate echo cancellation/mixing) | JWT access tokens; admin APIs; webhooks; self-host or cloud | Medium; open-source SFU can be self-hosted |
| Agora / 100ms | Strong web SDKs, managed | Spatial audio features may exist (verify plan/SDK) | Managed dashboards/tokens | Vendor lock-in, pricing |
| Daily.co | Good web SDK | Client-side spatialization | Managed APIs | Vendor lock-in |
| Custom WebRTC + SFU | Full control | Build all spatial/mixing | Build all | Highest engineering/ops burden; rejected |
| Discord/third-party overlay | Not integrated | No | Off-platform moderation | Breaks immersion/safety; rejected |

**Decision:** **LiveKit** behind `HumanVoiceProvider`. Use LiveKit Cloud for the pilot unless self-hosting is already an operational strength; both use the same SDK/room model. Server-issued tokens scope participant identity, room, publish/subscribe permissions, and expiry. Each zone instance owns a LiveKit room; participants who can hear each other are in the same room. Proximity/subscription logic is client-side using participant audio tracks + Web Audio PannerNodes. Block/mute enforcement uses LiveKit server APIs where possible and client-side subscription filtering where not; private rooms use separate LiveKit rooms.

**Risks to validate in Phase 7 spike:** browser autoplay/mic permissions, positional mixing with Web Audio, echo cancellation on game audio, LiveKit Cloud latency from India, pricing, and whether block/private-room isolation can be enforced server-side enough.

## 7. Data and Storage

| Store | Product | Why |
|---|---|---|
| **PostgreSQL** | Accounts, profiles, consents, quests, evidence, progression ledger, conversations metadata, moderation, audit | ACID transactions and relational integrity; JSONB for flexible payloads |
| **Redis** | Seats, room presence, queues, rate limits, idempotency, leaderboards, circuit state | Low-latency ephemeral state with TTLs |
| **S3-compatible object storage** | Static app/asset builds, optional reported audio evidence, exports, large artifacts | Durable, CDN-friendly, lifecycle/access control |
| **CDN** | App bundle, GLB/KTX2 chunks, audio, static content, updates | Fast delivery in India and elsewhere; immediate updates |
| **Vector store** | **Not at launch** | NPC memory/quest scope is small; no RAG corpus yet |

Postgres is the system of record. Redis loss may reset caches/rates/leaderboards but must not lose quest completion, XP, entitlements, or moderation records.

## 8. AI Provider Stack

Verified from official Sarvam docs at snapshot:

| Function | Model | Verified capability | Role |
|---|---|---|---|
| STT | **Saaras v4** (`saaras:v4`) | Realtime WebSocket `wss://api.sarvam.ai/speech-to-text-realtime/ws`; 16 kHz mono linear16; partial/final; VAD/manual endpointing; auto language detection; 22 Indian languages + English; `codemix`/`transcribe`; keyterms | Player speech → text |
| Dialogue | **`sarvam-105b-conversations`** | `POST /v2/chat/completions`, OpenAI-compatible, 32K context, tuned for realtime conversation/voice agents, streaming, no reasoning mode | In-character NPC replies |
| TTS | **`bulbul:v4-flash`** | HTTP streaming and WebSocket; 11 languages; 200+ persona voices (voices page reported 261 v4 Flash IDs); code-mixed text; limits 3,500 chars HTTP stream / 2,500 REST/WS | NPC speech audio |
| Evaluator | `sarvam-105b` or configured structured-output model | 128K context, reasoning-capable, structured outputs/tool calling | Allow-listed quest evidence extraction |
| Secondary/failover | OpenAI-compatible LLM + second STT/TTS provider or self-hosted | To select and validate before public launch | Remove single-vendor dependency |

**Rules:** provider keys only server-side; `SttProvider`, `DialogueProvider`, `TtsProvider`, `QuestEvaluator` interfaces; contract tests; secondary provider required before public launch; no direct state mutation by models; human voice separate from AI voice.

## 9. Infrastructure and Hosting

| Need | Pilot recommendation | Scale path |
|---|---|---|
| Web client/assets | Static site on CDN (Cloudflare/Vercel/Netlify/S3+CloudFront) | Multi-CDN/edge caching; immutable hashed assets; delta/zone chunk loading |
| Platform API/AI gateway | Managed Python container service or Docker on small VMs in India region; 2 instances | Autoscale; split conversation gateway; regional replicas |
| Realtime rooms | Node/Colyseus containers on small VMs or managed container service; Redis presence; 1–3 processes | Horizontal room servers with routing; WebTransport later if needed |
| PostgreSQL | Managed HA + PITR, India region | Read replicas/warehouse; partitioning |
| Redis | Managed HA/persistence | Redis Cluster or managed scale tier |
| Object storage | S3-compatible + lifecycle | Content-addressed immutable assets; optional evidence bucket private |
| Human voice | LiveKit Cloud (or self-host SFU) | LiveKit Cloud scaling or self-host regional SFUs |
| Observability | OpenTelemetry → managed or Grafana stack | Same plus SLO alerting/cost dashboards |

**Why not Kubernetes at pilot:** static web hosting + a few containers/VMs + LiveKit Cloud is operationally simpler. Move to Kubernetes when many realtime room processes need orchestration/autoscaling, or multiple services need independent scaling/deploy cadence.

## 10. Verified Capabilities vs Assumptions

| Claim | Status | Test needed |
|---|---|---|
| Three.js has `WebGPURenderer`/TSL and a WebGL2 fallback path in recent versions | Verified in official docs/repo; pin version | Validate pinned release on target browsers; WebGPU and fallback visual parity/performance |
| WebGPU browser support is substantial on desktop Chrome/Edge and improving elsewhere | Verified in browser/vendor docs; changes fast | Browser-compatibility matrix at target date; no promise for all browsers |
| Web Audio/WebRTC mic capture works with user gesture/permission on target browsers | Verified platform capability | Echo cancellation, Bluetooth mics, autoplay unlock, Safari/Edge quirks |
| Colyseus supports rooms, schema state sync, matchmaking, reconnection | Verified in docs | Benchmark 40 players per room, state patch size, reconnect behavior, Node CPU |
| Rapier 3D runs in browser WASM and Node | Verified in docs | Determinism/kinematic character behavior, start time, bundle size, server CPU at 40 players |
| LiveKit Web SDK supports browser WebRTC rooms and server token/admin APIs | Verified in docs | Positional audio via Web Audio, echo, India latency, block enforcement, cost |
| Sarvam STT/LLM/TTS capabilities | Verified in docs | Real noisy Kannada/Marathi/Hindi audio, latency, cost, native-script quality |
| 24–40 players per zone room | **Assumption** | Load test at 24/40/60 with NPCs |
| First-audio targets (median ≤ 2.5 s, p95 ≤ 4.5 s) | **Target** | End-to-end staging measurements |
| 60 fps at 1080p on reference desktop in WebGPU | **Target** | Visual/performance spike with station content |
| Cost envelopes | **Planning hypotheses** | Replace with actual usage/pricing after spikes |

## 11. Rejected Alternatives and Revisit Triggers

| Rejected | Why | Revisit when |
|---|---|---|
| Native desktop client | Product is explicitly browser-based; install friction and native-specific ops are unnecessary | Browser cannot hit the agreed visual/performance bar after optimization, or product scope changes |
| Babylon.js | Viable; chosen Three.js for code-first control and ecosystem | Three.js development velocity/framework gaps become a measured drag |
| Custom WebRTC/SFU | High engineering/ops burden | LiveKit pricing/features make self-host or alternative necessary; we already keep provider interface |
| P2P networking / peer-hosted rooms | No reliable authority/anti-cheat, poor 40-player social world | Never for production; dev-only if at all |
| WebSocket for live human voice media | Latency/jitter/echo; WebRTC is the right transport | Never for voice |
| Full microservices now | Premature ops/contract overhead | A module needs independent scaling/SLO/team boundary |
| Kubernetes at pilot | More ops than value at alpha scale | Multiple room processes/services need autoscaling/orchestration |
| Building all art in-house | Too slow; quality risk | A hero/cultural asset cannot be licensed or adapted acceptably |
| Sarvam-only AI | Vendor outage/rate-limit concentration | Never before public launch; secondary provider required |
| Mobile/VR at launch | Browser/GPU/input/thermal scope creep | Desktop web retention and performance are proven |

## 12. Reference Sources

- Three.js WebGPURenderer: https://threejs.org/docs/#api/en/renderers/WebGPURenderer
- Three.js TSL / WebGPU: https://threejs.org/docs/#api/en/nodes/TSL
- Three.js manual / examples: https://threejs.org/manual/ · https://threejs.org/examples/
- WebGPU API (MDN): https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API
- Web Audio API (MDN): https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API
- Rapier: https://rapier.rs/docs/
- Colyseus: https://docs.colyseus.io/
- LiveKit docs: https://docs.livekit.io/
- Sarvam realtime STT: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws
- Sarvam chat completions: https://docs.sarvam.ai/api/token-factory/chat-completions
- Sarvam-105B: https://docs.sarvam.ai/api/token-factory/models/sarvam-105b
- Sarvam Bulbul: https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul
- Full register: [SOURCES.md](SOURCES.md)
