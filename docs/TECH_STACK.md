# Technology Stack

> Status: Architecture decision baseline · Research snapshot: 2026-12-25
> "Verified" below means the capability was found in the vendor's official documentation at the snapshot. It does not mean it has been tested in BhashaVerse. Anything marked "assumption" requires a spike or benchmark.

## 1. Selection Criteria

BhashaVerse is not a typical match-based game. The technology must support:

- **Visual quality** close to a modern realistic city experience, with interiors and crowds.
- **Large but partitioned environments** that load by zone and stream sub-areas.
- **Authoritative social multiplayer** where a zone holds tens of players and persists between matches.
- **Voice AI** with low latency, Indian-language accuracy, code-mixing tolerance, and replaceable providers.
- **A small team's delivery speed** without committing to a microservice fleet or a custom voice stack on day one.
- **Predictable cost** at pilot scale, with a clear path to hundreds or thousands of concurrent players.

Weights: visual realism 25%, multiplayer fit 20%, AI/voice integration 15%, asset ecosystem 15%, delivery speed 10%, cost/ops 10%, portability/future 5%.

## 2. Recommendation Summary

| Decision | Recommendation | Primary reason | Main trade-off accepted |
|---|---|---|---|
| Game engine | **Unreal Engine 5** | Highest fit for realistic city environments, Lumen/Nanite, World Partition, ready-made environment packs | Heavier build/iteration and larger binaries than Unity/Godot |
| Client platform | **Windows PC first** | Keeps CPU/GPU and memory budget for realism; no browser sandbox or mobile thermal limits | No instant-play web link; install friction |
| Gameplay networking | **UE5 dedicated servers** with custom platform session/matchmaking service | One authority for movement, doors, triggers, NPC actors, and replication | Server fleet operations and no built-in global matchmaker |
| Platform backend | **FastAPI modular monolith** | Fast iteration, async WebSocket support, strongest AI/audio ecosystem | Python CPU cost; needs attention to latency/process model |
| Human voice | **Vivox Unreal SDK** for v1, behind a provider boundary | Native Unreal positional channels, managed service, server-issued tokens | Vendor dependency, cost to validate, less control than self-hosted WebRTC |
| Durable database | **PostgreSQL** | Strong consistency and relational modeling for quests, progression, entitlements | Needs schema discipline and migrations |
| Cache/ephemeral | **Redis** | Reservations, presence, rate limits, queues, leaderboards | Another stateful dependency; must handle persistence/HA |
| Object storage + CDN | **S3-compatible storage + CDN** | Builds, patches, optional voice evidence, static content | Egress and vendor selection matter at scale |
| AI providers | **Sarvam first**, provider-agnostic interfaces | Indian-language STT/LLM/TTS with current code-mix support | Real vendor-concentration and rate-limit risk until second provider is integrated |
| Infrastructure | **Docker + managed containers/VMs in India region**; Agones/Kubernetes later | Lowest operational load for alpha | Manual game-server capacity management at first |

## 3. 3D Engine Evaluation

### 3.1 Compared Options

| Criterion | Unreal Engine 5 | Unity 6 | Godot 4 | Three.js | Babylon.js |
|---|---|---|---|---|---|
| Realistic city visuals out of the box | **Excellent** — Lumen global illumination/reflections, Nanite virtualized geometry, VSM, post-processing | **Strong with HDRP**, but requires more art/lighting setup to match high-end UE looks | **Fair/improving**; not yet a realistic AAA city default | **Limited at this scope**; custom renderer and optimization burden | **Limited to moderate**; strong web 3D engine but not high-fidelity city at scale |
| Large-world tooling | **World Partition, HLOD, Data Layers, Level Instancing** (verified) | Additive scenes, Addressables, custom streaming; workable but more custom | Scene/level streaming; workable, more manual | Manual scene/culling/LOD; very custom | Manual or community tooling; custom |
| Dedicated server support | **Native** (`NM_DedicatedServer`, replication, RPCs; verified) | Netcode for GameObjects / third-party | High-level multiplayer; dedicated server possible, ecosystem smaller | You build/operate Node server; client trust issues | You build/operate Node server; client trust issues |
| Ready realistic environment assets | **Largest** — Fab has UE-native environment/interior kits; Quixel/Megascans integration | Large Asset Store, but conversion and URP/HDRP material work | Growing, mostly stylized/indie | Khronos glTF/KTX2 pipelines, manual adaptation | glTF/KTX2, manual adaptation |
| Character/animation tools | MetaHuman, Control Rig, IK, StateTree, sequencer; steep learning curve | Strong humanoid/animation ecosystem, timeline, cinematics | Good for indie, smaller realistic character ecosystem | Custom or third-party | Custom or third-party |
| Web deployment | **Pixel Streaming** only for full UE fidelity; native web export not equivalent | WebGL/WebGPU builds possible with quality reductions | Web export possible with quality reductions | Native to web | Native to web |
| Mobile fit | Possible but not the same experience | Strongest cross-platform story | Strongest lightweight/mobile story | Mobile browsers limited | Mobile browsers limited |
| Team accessibility | C++/Blueprints; highest learning curve | C#; large talent pool | GDScript/C#; easiest onboarding | JS/TS; web talent | JS/TS; web talent |

### 3.2 Why Unreal Engine 5

BhashaVerse's main product risk is **not looking like an educational game**. UE5's lighting, material, geometry, and streaming features provide the shortest credible path to a realistic modern station and city interior, and the Fab marketplace has the most directly usable UE-native realistic environment kits. Dedicated-server replication is core engine functionality, not an add-on. The cost is engineering complexity and iteration speed; that is manageable with a disciplined C++/Blueprint boundary and an early build pipeline.

### 3.3 Why Not Unity, Godot, or Web Engines

- **Unity 6** is a credible alternative and would be chosen if the team were already Unity-strong or if mobile/web parity mattered more. For a realistic, interior-heavy, desktop city with a dedicated-server social world, UE5 has the stronger default tool and asset fit. Do not run two engines.
- **Godot 4** is excellent for a lean stylized multiplayer game, but realistic city content and high-end rendering/asset availability are weaker for this brief.
- **Three.js / Babylon.js** would force the team to build large parts of the rendering, streaming, LOD, character, animation, and networking stack. They make sense for a lightweight web-first product, not for this visual target.
- **Browser delivery trade-off:** Full UE5-level realism in a browser is effectively **Pixel Streaming** — GPU-rendered frames from the cloud. That introduces per-user GPU cost, video bitrate/latency sensitivity, and scaling economics that conflict with a low-cost language product. A native WebGL/WebGPU build would require reducing geometry, lighting, texture sizes, NPC detail, and effects; it is a different product scope. Browser/mobile can be revisited after the desktop world and unit economics are proven.

### 3.4 Engine Version and Platform Policy

- Pin one UE 5.x minor and patch release for each milestone. Do not auto-upgrade mid-milestone.
- Validate plugins (Vivox SDK, backend HTTP/WebSocket, audio capture, facial animation, build tools) against the pinned release in Phase 1.
- Ship **Windows x64** first with DX12 and a documented minimum/recommended spec after the visual target and performance spike.
- Build **Linux dedicated servers** from the same project; keep server maps free of client-only visual content.
- Do not invest in console/mobile ports before v1. The reproduction/portability/documentation burden is not justified.

## 4. Backend Evaluation

| Criterion | Python + FastAPI | Node.js + TypeScript | Go |
|---|---|---|---|
| AI/STT/LLM/TTS SDK and audio tooling | **Best** — official Sarvam Python SDK, ML/audio libraries, async HTTP/WebSocket | Good — Sarvam JavaScript SDK, strong WebSocket ecosystem | Weakest for AI libraries; generally requires HTTP clients and more custom code |
| Handwritten async APIs | Strong (Pydantic, async), good OpenAPI generation | Strong (Fastify/Nest), very strong realtime ecosystem | Strong performance, more boilerplate |
| Realtime WebSocket handling | Good with uvicorn/WS; must control event loop and process model | **Best** default choice for high-connection WebSocket fan-out | Excellent raw concurrency; more engineering effort |
| CPU efficiency per connection | Lowest of the three | Medium | **Highest** |
| Delivery speed for small team | **Best for AI orchestration and product APIs** | Good, especially if team is TypeScript-heavy | Slower for AI-heavy logic |
| Operational simplicity | Simple single deployable; GIL limits CPU-bound work | Simple with Node runtime | Simple static binary |

**Recommendation:** **FastAPI modular monolith** for platform APIs and AI orchestration. It matches the AI/audio ecosystem and lets one team iterate quickly. Use async I/O and a process manager; keep CPU/GPU-heavy work (audio processing, local STT if ever added) out of the web workers. If AI WebSocket connection volume becomes a measured bottleneck, split the conversation gateway into its own horizontally scaled deployment and, if profiling proves it necessary, rewrite the hot realtime transport in Go or Node. That is a scale-triggered extraction, not a day-one architecture.

**Why not a full microservice fleet now:** identity, quests, progression, and conversations share tight data and evolve together in early phases. Splitting them now multiplies deployment, tracing, contract, and failure-mode work before product-market fit.

## 5. Multiplayer Infrastructure Evaluation

| Option | Fit | Assessment |
|---|---|---|
| **UE dedicated servers + custom session service** | **Chosen for gameplay** | Authoritative movement, replication, NPC actors, doors, proximity checks, quest triggers. The platform service owns world/shard directory, seat reservation, tickets, reconnection, and zone travel. |
| Nakama | Good general game backend | Has an Unreal SDK (UE 5.3+ verified) and matchmaking/social features. But using it for realtime state would duplicate UE's replication, and using it only for accounts/social adds another platform next to FastAPI. Revisit if social features (friends, guilds, chat) become large enough to justify it. |
| Colyseus | Strong Node.js room framework | Quickmatchmaking and state sync for browser/Unity projects. Its Unreal path at the research snapshot relies on a beta native SDK; not the lowest-risk fit for a high-fidelity UE city with UE-native replication. Rejected for gameplay. |
| Photon Fusion for Unreal | Mature managed realtime | Stable UE packages and cloudy managed scaling. It would replace UE dedicated servers with a third-party networking model and pricing; for a cooperative social world, native UE servers are more direct. Keep as a contingency if dedicated-server operations prove too costly. |
| Custom WebSocket movement sync | Not recommended | WebSockets are fine for social and conversations, but not for movement replication with packet loss/latency in a UE action-style character controller. |
| Human voice vendor | **Separate decision** | See section 6. Never use the gameplay replication channel for live voice. |

**Decision:** one city shard equals a group of UE zone-server instances, coordinated by the session service. Players connect directly to a zone server for gameplay (UDP via UE), and separately to the voice vendor for voice.

## 6. Human Voice: Vivox vs LiveKit

This is distinct from AI NPC audio. It must be delayed until Phase 7, opt-in, and independently disableable.

| Criterion | Vivox | LiveKit | Custom WebRTC |
|---|---|---|---|
| Unreal integration | **Official Unreal SDK with C++ wrapper and Blueprints**; positional/3D channels documented | Official **C++ SDK** (Windows/Linux/macOS), but no official first-party Unreal plugin at the snapshot; wrapping it as a UE plugin is project work | Very high effort: libwebrtc, signaling, SFU, TURN, echo cancellation, client integration |
| Positional audio | **Built-in positional channels** with distance attenuation, directionality, participant range events | Selective subscription and client spatialization; server APIs can control subscriptions | Build everything |
| Moderation/ops | Server APIs for mute/kick; SDK mentions server-side recording and STT/TTS accessibility | Self-host/open-source control; room admins and subscription APIs; build recording/moderation tooling | Build everything |
| Infrastructure control | Managed vendor | Managed cloud or self-host SFU | Full control |
| Cost/ops | Vendor pricing to validate | Cloud pricing or self-hosted infra plus bandwidth | Highest engineering + ops |
| Lock-in | High unless hidden behind interface | Medium; open-source SFU reduces lock-in | None |

**Recommendation:** **Vivox Unreal SDK for v1** with a `HumanVoiceProvider` interface and a short Phase 7 bake-off against a LiveKit C++ wrapper spike. Vivox gives the fastest path to credible 3D positional voice in UE with an official plugin. The main risk is commercial terms and moderation depth; that is a time-boxed validation item, not an architecture blocker. Build no custom voice stack.

## 7. Data and Storage Evaluation

| Store | Product | Why | Alternatives considered |
|---|---|---|---|
| **PostgreSQL** | Users, identities, entitlements, quest definitions metadata, quest instances, quest evidence, conversations metadata, progression ledger, moderation records, reports | ACID transactions and relational integrity for progression and entitlements; JSONB for flexible evidence payloads | MySQL (viable, weaker JSON/extension ecosystem for this use); DynamoDB (not ideal for relational quest/progression queries); single database for everything (rejected) |
| **Redis** | Session tickets/nonces, seat reservations, matchmaking queues, presence, rate-limit buckets, leaderboards, provider circuit state | Sub-millisecond ephemeral state; TTLs; sorted sets | In-memory per service (does not survive scale-out); Postgres advisory locks (too slow/hot for heartbeat paths) |
| **S3-compatible object storage** | Client builds/patches, optional reported-audio evidence, exported content, backups of large artifacts | Durable, cheap at rest, CDN-friendly | Serving large files from API servers or database (rejected) |
| **CDN** | Game builds, static website, asset patches, optional short-lived audio downloads | Regional latency and egress reduction | Single-origin downloads (poor for large Indian user base) |
| **Vector store** | **Not at launch** | NPC memory and quest semantics are small and scoped; no need for RAG over large corpora | Add only when a real knowledge base exceeds prompt budgets |

Do not store real-time positions, transient conversation audio, or matchmaking state in PostgreSQL. Do not use Redis as the sole durable record for quest completion or purchases.

## 8. AI Provider Stack

Recommended first implementation:

| Function | Provider / model | Verified capability (official docs) | Role |
|---|---|---|---|
| Speech-to-text | Sarvam **Saaras v4** (`saaras:v4`) | Realtime WebSocket at `/speech-to-text-realtime/ws`, partial/final transcripts, VAD or manual endpointing, 16 kHz mono linear16, language auto-detection, `codemix`/`transcribe` modes, keyterm prompting, 22 Indian languages + English | Convert player mic turn to text |
| Dialogue | Sarvam **`sarvam-105b-conversations`** via `POST /v2/chat/completions` | 32K context, tuned for real-time dialogue/voice agents, OpenAI-compatible schema, streaming supported, no reasoning mode | In-character NPC reply generation |
| Text-to-speech | Sarvam **`bulbul:v4-flash`** | HTTP streaming and WebSocket, 11 languages, 200+ persona voices, code-mixed text support; limits 3,500 chars (HTTP stream) / 2,500 chars (REST, WebSocket message) | NPC voice playback |
| Optional evaluator/strong reasoning | `sarvam-105b` or secondary provider | 128K context, reasoning-capable, structured outputs/tool calling | Quest evidence extraction, offline content checks |
| Secondary/failover | OpenAI-compatible LLM adapter, second STT/TTS provider or self-hosted models | Not yet selected/tested | Remove single-vendor dependency before public launch |

> Voice count and limits: the Sarvam voices page reports 261 Bulbul v4 Flash persona IDs at the snapshot; other pages describe "200+". Use the voice catalog at implementation time and pin valid speaker IDs. TTS input limits are 3,500 characters for HTTP streaming, 2,500 for REST/WebSocket messages per docs; keep NPC replies far shorter.

**Why Sarvam first:** official realtime STT with code-mix and Indian-language coverage, a conversational 105B variant, TTS with persona voices, and published list pricing. **Why not Sarvam-only:** the adapter boundary is mandatory (`SttProvider`, `DialogueProvider`, `TtsProvider`, `QuestEvaluator`). A second provider must pass contract tests before launch because account-level rate limits, regional latency, commercial terms, and outages are all real risks.

## 9. Infrastructure and Cloud

| Need | Pilot recommendation | Scale path |
|---|---|---|
| Compute for platform/AI | Managed container service or 2 small VMs running Docker Compose, in an India region | Autoscaled container service; split conversation workers; regional replicas |
| PostgreSQL | Managed PostgreSQL with point-in-time recovery | Read replicas for analytics if needed; partition high-volume event tables |
| Redis | Managed Redis with persistence | Redis Cluster or managed HA |
| Object storage/CDN | S3-compatible bucket + CDN with signed URLs for private audio | Multi-region CDN; lifecycle rules |
| Zone servers | Dedicated Linux VMs or bare-metal game hosting in India; Docker images; one process per zone instance | Agones on Kubernetes or a game-server hosting platform; autoscaling pools per zone type |
| Voice | Vivox managed | Vivox regional/channel scaling or LiveKit migration if justified |
| Observability | OpenTelemetry SDKs → managed metrics/logs/traces or Grafana stack | Same, plus SLO alerting, cost dashboards, per-provider tracing |
| CI/CD | GitHub Actions (or equivalent) for build/test/images; Unreal build agents for client/server binaries | Dedicated build farm; signed client builds |

**Why not Kubernetes/Agones on day one:** a social-world pilot does not need cluster orchestration. Managed Postgres/Redis/object storage plus a small number of zone VMs is cheaper and easier to debug. Move to Agones when zone-instance allocation, draining, and autoscaling are frequent enough to justify the platform complexity. See `DEPLOYMENT_ARCHITECTURE.md` for triggers.

## 10. Verified Capabilities vs Assumptions

| Claim | Status | Evidence / test needed |
|---|---|---|
| UE5 has World Partition, HLOD, Lumen/Nanite, dedicated servers and replication | **Verified in official docs** | Still benchmark with BhashaVerse map and target hardware |
| Sarvam Saaras v4 realtime STT supports partials, auto language, code-mix, 16 kHz linear16 | **Verified in official docs** | Measure latency/accuracy on noisy game audio, Kannada/Marathi, code-mix |
| Sarvam 105B conversations supports streaming, 32K context | **Verified in official docs** | Measure TTFT, quality, prompt-injection resistance, cost per turn |
| Bulbul v4 Flash supports HTTP/WebSocket streaming and 11 languages | **Verified in official docs** | Measure TTFB, voice quality per language, Kannada/Marathi voice auditions |
| Vivox has an official Unreal SDK with positional channels | **Verified in official docs** | Validate UE version compatibility, India latency, pricing, moderation APIs |
| LiveKit C++ SDK works inside UE on Windows | **Plausible, not verified in BhashaVerse** | Requires a 5–10 day spike wrapping it as a UE plugin |
| UE dedicated server capacity per zone (24–40 players) | **Assumption** | Load test with 20/40/60 synthetic players + NPCs + voice |
| Target voice latency | **Target, not measured** | Instrument first audio, STT final, LLM TTFT, TTS TTFB in staging |
| Cost ranges | **Planning envelopes** | Replace with actual usage after Phase 4/7 |

## 11. Rejected Alternatives and Revisit Triggers

| Rejected | Why | Revisit when |
|---|---|---|
| Browser-first realistic world | Pixel Streaming GPU costs and latency; WebGL fidelity and asset size limits | Unit economics work with cloud GPU rendering, or a deliberately stylized web experience is approved |
| Custom WebRTC/SFU and TURN infrastructure | High engineering and 24/7 ops burden; voice is not the core differentiator | Scale pricing makes managed voice uneconomic and a dedicated realtime team exists |
| Full microservices now | Premature operational load | A module needs independent scaling, different availability/latency SLO, or ownership split |
| Building city assets from scratch | Time and quality risk; mature licensed kits exist | A specific hero asset or culturally critical set is unavailable with acceptable rights |
| Nakama/Colyseus/Photon for gameplay | Duplicates UE replication or adds unproven UE integration | UE dedicated-server ops become unsustainable or social platform features outgrow FastAPI |
| Sarvam-only AI | Vendor concentration and account-level limits | Never before public launch; secondary provider required |
| Mobile in v1 | Thermal, GPU, memory, and control complexity dilute first experience | Desktop world and retention are proven; separate mobile design exists |
| Single giant open-world map | Empty-city risk, server complexity, poor content density | Multiple dense zones retain players and shared-world traversal becomes a retention driver |

## 12. Reference Sources

- Unreal Engine World Partition: https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine
- Unreal Engine networking overview: https://dev.epicgames.com/documentation/unreal-engine/networking-overview-for-unreal-engine
- Sarvam realtime STT: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws
- Sarvam chat completions: https://docs.sarvam.ai/api/token-factory/chat-completions
- Sarvam Sarvam-105B: https://docs.sarvam.ai/api/token-factory/models/sarvam-105b
- Sarvam Bulbul: https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul
- Sarvam TTS HTTP streaming: https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/streaming-api/http-stream
- Sarvam pricing and rate limits: https://docs.sarvam.ai/api/getting-started/pricing · https://docs.sarvam.ai/api/getting-started/rate-limits
- Vivox Unreal SDK: https://docs.unity.com/en-us/vivox-unreal · positional channels: https://docs.unity.com/en-us/vivox-unreal/developer-guide/channels/positional-channels
- LiveKit C++ SDK: https://docs.livekit.io/transport/sdk-platforms/cpp/ · selective subscription: https://docs.livekit.io/transport/media/subscribe/
- Nakama Unreal SDK: https://heroiclabs.com/docs/nakama/client-libraries/unreal/
- Colyseus native SDK (beta): https://docs.colyseus.io/getting-started/native-sdk
- Photon Fusion for Unreal SDK downloads: https://www.photonengine.com/sdks
- Full source register: [SOURCES.md](SOURCES.md)
