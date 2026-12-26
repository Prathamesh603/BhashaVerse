# Development Roadmap

> **Implementation status (2026-12-26):** Phase 2 (player movement) is working in the browser. Phase 3 (station environment) is partly done: walkable, but not final art and not measured on a discrete GPU. The city foundation from Phase 8 was started early. Phases 4-7 are not started. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU

This is the delivery plan for BhashaVerse as a browser-only 3D multiplayer language-immersion game: Three.js `WebGPURenderer` + TSL with a WebGL2 fallback, TypeScript/Vite client, Rapier 3D WASM, Node.js/TypeScript Colyseus zone rooms, a Python 3.12 FastAPI modular monolith with AI orchestration, PostgreSQL/Redis/S3/CDN, LiveKit human voice, and Sarvam-first AI adapters.

**How to read this document**

- The nine phases match the [README Delivery Roadmap](../README.md#delivery-roadmap-at-a-glance). A separate **Phase 0** pre-work gate (three time-boxed spikes) sits before Phase 1 and is not a tenth delivery phase.
- Every duration, headcount, capacity number, frame-rate target, latency target, and cost range is a **planning hypothesis**, not a commitment or measurement. Replace hypotheses with measured values after each gate.
- Exit gates are written to be testable. A phase is not "done" because the calendar ran out; it is done when its exit gate passes or a scope decision gate explicitly accepts a reduced scope.
- Detailed designs live in the companion documents: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md), [TECH_STACK.md](TECH_STACK.md), [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md), [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md), [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md), [QUEST_ENGINE.md](QUEST_ENGINE.md), [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md), [DEPLOYMENT_ARCHITECTURE.md](DEPLOYMENT_ARCHITECTURE.md). Decisions and their rationale are in [ARCHITECTURE_DECISIONS.md](ARCHITECTURE_DECISIONS.md).

---

## 1. Roadmap Principles

| Principle | What it means in practice | What we refuse to do |
|---|---|---|
| **Vertical slices** | Build one thin path end to end early: enter browser → load station block → move → talk to one NPC → complete one quest → see another player → use voice. Each phase ends with something demoable in a browser, not just infrastructure. | Long infrastructure-only phases; building all zones before one zone works; building the full platform before the first conversation. |
| **Risk-first spikes** | Spend the first weeks proving the things most likely to kill the product: browser visual quality/frame budget, Sarvam latency/cost/quality in Indian languages, LiveKit browser voice, and Rapier/Colyseus at room scale. | Writing game systems on unvalidated assumptions; buying large asset packs before the visual spike. |
| **Buy before build** | License web-ready environment kits, characters, animations, and audio; convert to GLB/KTX2/Meshopt; use custom art only for gaps and cohesion. Treat asset licensing as an engineering gate, not an afterthought. | Building a city from scratch; bespoke engine features that libraries already provide; using assets with unclear licenses. |
| **Server-authoritative truth** | Position, interactions, triggers, doors, seats, quest completion, XP, and permissions are decided by Colyseus rooms and the platform. The browser predicts and renders; the LLM produces dialogue and *candidate evidence* only. | Client-trusted completion, client-trusted join, LLM-mutated state, human voice through the AI pipeline. |
| **Browser performance gates** | Frame budget, load time, memory, bundle size, and network patch budgets are defined before content lock and enforced continuously in CI and on real devices. Quality tiers are explicit, not accidental. | "Optimize later"; letting a hero asset land without a budget; assuming WebGPU availability or desktop GPU headroom. |
| **Don't scale prematurely** | At pilot: one India region, managed containers/VMs, no Kubernetes, no cloud GPU rendering fleet, no multi-region, no microservices. Scale by adding shards and room processes when measured triggers fire. | Building for millions of users before 20–50 concurrent players work; splitting the AI gateway before measurements demand it. |
| **Content is code-adjacent and reviewable** | Quest definitions, NPC cards, language packs, and localization live in Git, validated by schemas in CI and signed off by native-language reviewers. | Hard-coded quests or strings; machine-translated launch content; silent edits to released quest rules. |
| **Feature-flag everything risky** | Languages, zones, quests, model versions, AI providers, human voice, moderation controls, and quality tiers sit behind server-controlled flags with kill switches. | Shipping an irreversible vendor or content change; launching a language that did not pass native review. |

---

## 2. Phase 0: Pre-Work and Three Time-Boxed Spikes (Gate G0)

Phase 0 runs before Phase 1. It exists because several assumptions carry most of the product risk and can invalidate architecture choices. It is deliberately short and time-boxed; its output is evidence and decisions, not production code. Findings are fed back into the phase plans below and into the ADR revisit triggers.

**Goal:** answer four questions with measured evidence: (1) can a browser deliver the agreed visual bar at the target frame rate with realistic station assets, (2) do Sarvam speech models meet latency, quality, and cost targets for English/Hindi/Kannada/Marathi including code-mixing, (3) does LiveKit browser voice work acceptably from India including positional audio and moderation controls, and (4) do Rapier + Colyseus hold a station-scale room worth of players?

### 2.1 Spike S1 — Web visual, asset, and frame budget (time-box: 1–2 weeks)

| Item | Detail |
|---|---|
| Questions | Can a Three.js `WebGPURenderer` scene with station-style PBR assets hit the visual bar in screenshots and motion? What is the real frame budget on reference hardware? Does the WebGL2 fallback remain usable? What do station assets cost in MB, texture memory, and authoring hours? |
| Work | Build a test station block (platform edge, concourse wall, ticket counter, signage, two characters, ambient props) with a small licensed/adapted kit; render via WebGPURenderer + TSL and WebGL2 fallback; test KTX2 + Meshopt; measure cold load, frame time, GPU memory, draw calls; test on two or three real machines including one integrated-GPU laptop. |
| Outputs | Reference-hardware definition; measured frame-time table for WebGPU and WebGL2; asset size/memory table; shortlist of asset sources with license notes; first version of quality tiers; go/adjust recommendation. |
| Exit signal | A scene that a reviewer would call "convincing contemporary Indian station" runs at the target frame rate on the reference desktop in WebGPU and at an acceptable fallback rate in WebGL2, with a credible asset cost per zone. |
| Pivot / kill signals | If the browser cannot reach an acceptable visual/performance bar after a reasonable quality-tier cut, decide at Gate G0 between reducing fidelity/zone density, switching renderer (for example evaluating Babylon.js), or re-scoping the visual promise. Do not buy large asset packs first. |

### 2.2 Spike S2 — Sarvam speech latency, quality, and cost (time-box: 1–2 weeks)

| Item | Detail |
|---|---|
| Questions | What is end-of-speech → first-NPC-audio latency (median and p95) through Saaras v4 realtime STT → `sarvam-105b-conversations` → `bulbul:v4-flash` TTS from an India-region gateway? How good are transcripts on noisy, code-mixed Kannada/Marathi/Hindi/English? What does a representative turn cost, and how do `transcribe` and `codemix` modes compare? Can a secondary provider fit behind the same interfaces? |
| Work | Build a throwaway harness (or thin prototype gateway) with the four provider interfaces; run scripted and human-spoken turns per launch language; test push-to-talk manual endpointing; test sentence-chunked TTS streaming; measure STT finalization, LLM TTFT, TTS TTFB, full first-audio, error/fallback behavior; collect usage units and compute cost from a configurable rate card. |
| Outputs | Latency table per language and stage; transcript/NPC quality notes from native speakers; cost-per-turn and cost-per-10-minute-session ranges; provider config defaults (mode, keyterms, max tokens, chunking); fallback/circuit-breaker sketch; secondary-provider shortlist and contract-test plan. |
| Exit signal | Latency is within a believable path to the product targets (median ≤ 2.5 s, p95 ≤ 4.5 s) or a credible improvement plan exists (prewarm, shorter replies, streaming, region placement); quality is acceptable to native reviewers for at least Kannada and English; cost per session is inside an acceptable envelope or has explicit controls. |
| Pivot / kill signals | If p95 cannot approach the target across reasonable options, narrow scope to push-to-talk with shorter/static replies, or de-prioritize a language until quality/latency improves. If quality for a launch language fails native review, that language does not launch; do not paper over it with evaluator thresholds. |

### 2.3 Spike S3 — LiveKit browser voice integration (time-box: 1 week, can overlap S1/S2)

| Item | Detail |
|---|---|
| Questions | Can two or more browser clients join a LiveKit room from India with acceptable audio quality and latency? Can the client spatialize participant audio with Web Audio `PannerNode` over LiveKit tracks? Do tokens, room admin (mute/remove), webhooks, and self-host/Cloud parity work behind a `HumanVoiceProvider`? What are the echo/autoplay/device quirks? What does the cost model look like from public pricing (to be re-verified)? |
| Work | Minimal two-browser demo with server-issued scoped JWT; push-to-talk or open mic; positional panner test; mute/remove via admin API; token expiry/revocation; measure join time and mouth-to-ear latency; test laptop speakers, headset, and Bluetooth mic; document Cloud versus self-host decision inputs. |
| Outputs | Working demo and notes; measured latency/quality observations; device/echo findings; token/admin API verification; cost inputs and open questions; recommendation for Phase 7 (Cloud pilot versus self-host). |
| Exit signal | A browser demo where two players hear each other with usable positional attenuation and moderation controls, and the team has a clear, costed provider plan. |
| Pivot / kill signals | If economics or safety controls fail at acceptable quality, alpha ships without human voice (opt-in pilot only), or self-host is evaluated; human voice can move to v1 without blocking the core loop. |

### 2.4 Gate G0 — decision review

**Attendees:** product lead, client lead, technical art, backend/AI lead, realtime lead. **Inputs:** three spike reports. **Outputs:** updated ADRs (or explicit revisit notes), revised phase duration hypotheses, asset budget, launch-language confidence, and a go/adjust decision.

**Gate G0 passes when:** reference hardware is fixed; frame/asset budgets are written down; latency and cost measurement method and rate card exist; LiveKit demo works; the launch stack is confirmed; the first hire/contract gaps are identified.

---

## 3. Team Composition and Ownership

Planning assumption: a small multidisciplinary team of **6–12 people**, with some roles combined for a smaller team and some roles part-time or contracted. The hardest capability to hire is a **technical artist with both Indian urban environment experience and web 3D (glTF/KTX2/Three.js) delivery experience**; start that search during Phase 0.

| Role | Core accountabilities | Typical background | Staffing hypothesis |
|---|---|---|---|
| **Product lead / founder-PM** | Scope and priority, gates and kill decisions, user research/playtests, success metrics, vendor/business decisions, content plan sign-off | Product/game production | 1 full-time |
| **Client / Three.js engineer(s)** | Renderer, TSL materials, quality tiers, asset streaming, character controller/camera/input, physics integration, animation, audio hooks, client performance | TypeScript, Three.js/WebGL/WebGPU, game client | 1–2 full-time (lead required) |
| **Technical artist / Blender artist** | Art direction, station kit selection/adaptation, Blender → GLB/KTX2/Meshopt pipeline, PBR/material library, LODs, lighting, colliders/nav handoff, scene dressing, visual QA | Blender, PBR, glTF, real-time lighting, asset optimization; Indian urban reference sense | 1–2 (contract-to-hire acceptable) |
| **Backend / FastAPI engineer** | Identity/sessions/worlds/quests/progression APIs, PostgreSQL schema, Redis reservations, content registry, moderation tools, workers, contract/OpenAPI discipline | Python 3.12, FastAPI, Postgres, Redis, async APIs | 1–2 full-time |
| **Realtime / Node engineer** | Colyseus zone rooms, schemas, tick loop, Rapier server physics, interaction validation, reconnect/travel, tickets, room registry, load simulation | Node/TypeScript, Colyseus, WebSocket, game server state sync | 1 full-time |
| **AI / audio engineer** | Conversation gateway WSS, turn state machine, provider adapters (Sarvam + secondary), prompt/context assembly, evaluator, TTS cache/static lines, usage/cost meter, latency tuning | Python/async, streaming audio, STT/LLM/TTS integration, prompt design | 1–2 full-time (one can be backend-flexible) |
| **Content lead + native-language writers/reviewers** | NPC personas/cards, dialogue style guides, quest definitions and evidence rubrics, localization keys, native-language authoring and review for English/Hindi/Kannada/Marathi, cultural review, TTS persona auditioning | Native/near-native fluency and writing; instructional/UX writing; four-language coverage | 1 content lead + 2–4 writers/reviewers (part-time/contract) |
| **QA / DevOps engineer (may be two people or combined)** | CI/CD, environments, IaC, observability, load tests, browser/device matrix, e2e automation, performance regression, release/rollback, cost dashboards | Playwright, CI, Docker/Terraform/cloud, load testing, OTel | 1–2 (DevOps can be part-time at pilot) |
| **Moderation / community operator** | Report triage, sanctions, appeals, community policy, alpha player communications, feedback synthesis | Community ops, trust and safety | Part-time/contract from Phase 7; on-call during alpha |
| **Legal / privacy counsel** | DPDP notices/consent, age/minor policy, vendor DPAs, asset license review, privacy impact review, incident obligations | Indian tech/privacy law | Part-time/contract; gates before alpha and public launch |
| **Security reviewer** | Threat model review, auth/ticket/prompt-injection test review, pen test coordination, CSP/header review | AppSec | Part-time/contract at Phase 1 and Phase 9 |

### 3.1 Ownership (RACI-style)

Legend: **A** = accountable owner (one per row), **R** = does the work, **C** = consulted, **I** = informed. Names roll up as the team is hired; combined roles merge columns.

| Workstream | Product | Client | Tech art | Backend | Realtime | AI/audio | Content | QA/DevOps | Moderation | Legal | Security |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Scope, gates, priorities | A/R | C | C | C | C | C | C | C | I | I | I |
| Architecture baseline and ADRs | A | R | C | R | R | R | I | C | I | C | C |
| Phase 0 spikes | C | R | R | C | C | R | C | R | I | I | I |
| Client renderer, performance, streaming | I | A/R | R | I | C | I | I | C | I | I | I |
| Art direction, asset pipeline, station kits | C | C | A/R | I | C | I | C | C | I | C | I |
| Contracts (REST, WS, events, content) | I | R | I | A/R | R | R | C | C | I | I | C |
| Platform APIs and data model | C | C | I | A/R | C | C | C | C | C | C | C |
| Realtime rooms, movement, sync | I | R | C | C | A/R | I | I | C | I | I | C |
| AI gateway, providers, evaluator | C | R | I | C | C | A/R | C | C | I | C | C |
| Quest definitions and evidence rubrics | A | C | I | R | C | C | R | C | I | I | I |
| NPC scripts, localization, cultural review | C | I | C | I | I | C | A/R | C | C | I | I |
| Human voice and moderation controls | C | R | I | C | C | C | I | C | C | C | C |
| Security, privacy, legal gates | I | C | I | C | C | C | I | C | C | A/R | R |
| QA strategy, CI/CD, observability | I | R | R | R | R | R | C | A/R | I | I | C |
| Alpha operations and moderation | A | I | I | C | C | C | C | R | R | C | C |

### 3.2 Capability gaps and hiring plan

| Gap | Why it matters | Plan | Timing |
|---|---|---|---|
| Technical artist (Indian urban + web 3D) | Asset quality/cohesion is a top product risk; marketplace packs alone will not look Indian enough or be web-optimized | Contract-to-hire; brief includes source files, licenses, GLB/KTX2 delivery, and an art test on a station corner | Search in Phase 0; start by Phase 1/2 |
| Realtime/game-server engineer | Colyseus authority, movement validation, reconnect/travel, and room load are specialized | Hire before Phase 6 (can contribute to Phase 1 contracts earlier) | Phase 1–2 |
| AI/audio streaming engineer | Turn state machine, provider adapters, latency tuning, and cost controls are the product's core interaction | Hire/contract before Phase 4; backend engineer can build scaffolding earlier | Phase 2–3 |
| Native-language writers/reviewers for Kannada, Marathi, Hindi | Quality and cultural credibility cannot be machine-translated or deferred | Contract per language; start style guides and NPC cards in Phase 3–4 | Phase 3 onward |
| Trust and safety / moderation operator | Human voice without moderation is not launchable | Part-time from Phase 7; on-call for alpha | Phase 7 |
| Legal counsel and pen tester | DPDP, age policy, vendor DPAs, and public launch gates | Engage counsel before alpha data collection expands; book pen test in Phase 9 | Phase 8–9 |
| QA/automation (or DevOps+QA combined) | Browser/GPU matrix and performance regression need dedicated ownership | One full-time or two part-time | Phase 1 |

---

## 4. Phase Details

The phases below are the nine README phases. Durations assume 6–12 people working with the parallelism shown in Section 5; they are hypotheses to replace after Gate G0 and each subsequent gate.

### Phase 1 — Architecture and technical foundation

**Goal:** a working skeleton of the real system: monorepo, contracts, auth, CI/CD, CDN asset pipeline, content schemas, and approved ADRs, with a deployable hello-world client and fake AI/voice providers.

**Key workstreams**

- Monorepo layout (`apps/web`, `services/platform`, `services/realtime`, `packages/shared`, `contracts`, `content`, `infra`, `tools`, `tests`) with strict TypeScript and Python tooling.
- Freeze version 1 contracts: auth/session, session enter/travel/reconnect, zone tickets, Colyseus room messages, AI conversation WebSocket, internal room→platform events, content schemas (NPC, quest, world/zone, localization), error model.
- Platform skeleton: identity/guest/account, sessions, worlds, content registry, health, feature flags; PostgreSQL migrations; Redis abstraction.
- Realtime skeleton: Colyseus zone room with a trivial schema, onAuth ticket validation stub, room registry, drain/kick endpoints.
- AI skeleton: provider interfaces plus fake STT/dialogue/TTS/evaluator implementations for local and CI use; gateway protocol stub.
- Client shell: Vite + TypeScript + React DOM shell, routing, settings, compatibility check (WebGPU/WebGL2), mic permission UX copy; Three.js canvas mount with a placeholder scene.
- Asset pipeline v1: Blender/glTF → GLB, KTX2, Meshopt; manifest format; provenance/license register; size/content validator; CDN upload with immutable caching; staging static hosting.
- CI/CD: lint, typecheck, unit, contract tests, content validation, secret scan, dependency audit, build size budget, staging deploy; Docker Compose local stack; environment config and secret management; OTel baseline.
- ADRs reviewed and approved; any stale engine/native assumptions are removed from canonical docs.

**Deliverables / artifacts:** repository skeleton; contracts v1 + generated types; auth/session API; content JSON Schemas and sample content; local dev stack with fake providers; CI pipeline and quality gates; staging deployment; threat model v1; ADR approval record; asset pipeline and license register; first skeleton zone room.

**Dependencies:** Gate G0 (spikes) and team start. Legal/security review of the auth/consent baseline starts here.

**Exit gates (measurable)**

- A developer can clone, run the local stack, sign in as a guest, call a protected endpoint, and open the client shell via one documented command.
- CI is blocking on lint, strict typecheck, unit tests, contract tests, content schema validation, secret scan, and build size budget; pipeline is green on the baseline.
- Contracts for enter/travel/reconnect/ticket, room protocol, and AI conversation WebSocket are frozen as v1 and versioned; a contract-diff job fails on unapproved breaking changes.
- Staging deploys the client shell from CDN and the platform/realtime containers; health checks and rollback are exercised once.
- Fake AI and fake voice providers pass the same contract tests the real providers will use.
- ADRs 001–017 are approved or explicitly marked Proposed with an owner and decision date.

**Primary risks and mitigations:** contract churn later → freeze thin v1 and use generated types, schema-version fields, and dual-support rules; environment sprawl → Compose locally, one staging and one production account from day one; premature platform breadth → only the modules needed for Phases 2–5 are built now.

**Rough duration/effort (hypothesis):** 4–6 weeks; roughly 20–40 person-weeks.

---

### Phase 2 — Basic 3D world and player movement

**Goal:** one player explores a test station block in the browser with acceptable frame rate and movement feel on both the WebGPU and WebGL2 paths, using the real renderer, physics, streaming, and input modules.

**Key workstreams**

- Renderer module: pinned Three.js `WebGPURenderer` + TSL; WebGL2 fallback; color management, tone mapping, post-processing baseline; resize/visibility handling; quality tiers; feature detection and unsupported-browser messaging.
- World module: scene graph, zone manifest and chunk loader, GLTFLoader/KTX2Loader/Meshopt/Draco loaders, prefetch/unload rules, placeholder/fallback assets, ambient audio hooks.
- Character module: third-person/first-person camera, WASD/run/crouch/jump/interact, pointer lock, remappable keys; Rapier kinematic character controller; stairs/ramps/colliders from the test block; animation state machine with placeholder character.
- Physics/collision integration: shared collider map format from the asset pipeline; client-side prediction baseline; collision/trigger debug view.
- Client telemetry and performance harness: frame-time capture by GPU/browser, load timing, FPS tiers; automated performance benchmark on a fixed flythrough/walk path.
- Browser matrix v1: verify WebGPU and WebGL2; headless E2E fallback in CI; manual/perf runs on real hardware.
- Fix the desktop reference machine and minimum machine from this spike; write down budgets. Accessibility basics: rebindable keys, sensitivity, reduced motion.
- Server-validation-ready movement: client sends inputs/moves in the shape the Colyseus room will validate in Phase 6; a clearly marked local-only debug mode is non-authoritative.

**Deliverables / artifacts:** test station block (shell, platform edge, stairs, counter, a few props); playable movement build on staging; asset budget report; performance baseline report; quality-tier definitions; collider pipeline; reference hardware spec; Playwright movement smoke test; perf benchmark tooling.

**Dependencies:** Phase 1 (client shell, asset pipeline, content schemas, contracts). Phase 0 S1 findings drive the asset and perf choices.

**Exit gates (measurable)**

- Reference desktop at 1080p on WebGPU: target 60 fps on the test block (p95 frame time within the agreed budget), no hitching that breaks movement feel; budgets recorded (draw calls, triangles, texture memory, active chunk bytes, CPU frame).
- WebGL2 fallback: ≥ 30 fps at 1080p on the reference machine at reduced quality, with a coherent visual result and no broken materials.
- The test block loads cold within the agreed budget (well under the 10–20 s full-station cold-load target) and subsequent loads come from cache/CDN.
- A keyboard/mouse player can walk, run, crouch, use stairs, collide correctly, and interact with a test object; quit/visibility/background behavior is defined and tested.
- The perf benchmark runs in CI/nightly on a fixed GPU runner or device lab and fails on regression beyond the agreed threshold.

**Primary risks and mitigations:** Three.js "not an engine" gaps → buy/adapt libraries, keep modules small, reuse Rapier/Web Audio; WebGPU/TSL churn → pin version, wrap renderer initialization, test fallback every build; character feel → short feel iterations with the team and playtesters before content lock; asset weight → enforce budgets at import.

**Rough duration/effort (hypothesis):** 4–6 weeks; roughly 20–40 person-weeks.

---

### Phase 3 — Railway station environment

**Goal:** the first playable zone, the Railway Station, is visually cohesive, streamed, dressed, and navigable on WebGPU with a credible WebGL2 fallback: forecourt, concourse, ticket hall, and platforms.

**Key workstreams**

- Station kit: purchase/adapt licensed environment kits; build the shared master material library, decals, signage frames, props, and hero pieces (ticket counter, departure board, platform edge, seating, stalls).
- Zone construction: blockout (scale, sightlines, quest-critical paths) → art pass → lighting pass (baked lightmaps plus real-time where appropriate) → dressing → audio pass → collision/nav/interaction volumes.
- Chunking: zone manifest, boot chunks (forecourt/concourse), platform chunks, prefetch radius, distant unload; separate collider/trigger data that stays loaded; no full-zone-at-once loading.
- Signage and language variants: bilingual/realistic station signage system; static sign textures or material variants per language; dynamic text through localization keys; fictional station identity and brands (no real trademarks without permission).
- Ambience: layered room tones, crowd, announcements, PA/foley; zone music policy; accessibility captions for non-speech cues where needed.
- Interaction dressing: NPC spawn/home points, ticket counter, ticket machine, departure board, platform triggers, portals (stubbed), benches/seats; test interactables.
- Asset quality gates: license, scale, visual, culture, gameplay, performance, localization, provenance; all entries in the asset register.
- Lighting/perf pass on reference and low-end hardware; walkthrough video for internal/external review.

**Deliverables / artifacts:** station zone content and chunk manifests; master material library; asset/provenance register; collider/trigger data; zone audio kit; station walkthrough video/screenshots; zone performance report; localization-ready sign inventory; zone QA checklist.

**Dependencies:** Phases 1–2; art direction and kit shortlist from Phase 0. NPC dialogue content (Phase 4) and quest objects (Phase 5) are placed here in minimal form and finalized in those phases.

**Exit gates (measurable)**

- Station zone approves on the visual bar: screenshots and motion look like a cohesive contemporary Indian railway station; no obvious placeholder/marketplace-seam art in player-visible spaces; native/regional culture review sign-off.
- Render-performance gate passes on reference desktop WebGPU at 1080p (target 60 fps; agreed frame-time budget) and on the WebGL2 fallback at ≥ 30 fps with the defined reduced tier; memory/draw-call/active-asset budgets are within limits.
- Cold load for the station is within the 10–20 s target on broadband with a warm CDN; chunk transitions stay within budget with no game-breaking hitches at chunk boundaries.
- A player can traverse the full quest-critical route (forecourt → ticket hall/counter → platform trigger) without leaving the world or falling through geometry; colliders and stairs are solid; portals stub out cleanly.
- All text-bearing assets pass localization fit for English, Hindi, Kannada, and Marathi (Devanagari and Kannada glyphs render correctly in DOM and in-world signage).
- The license/provenance register is complete for every station asset; no unregistered or non-commercial/editorial assets are in the build.

**Primary risks and mitigations:** patchwork look → master materials, shared decals, limited kit count, art-direction reviews; scope creep in dressing → fix the zone completion list and gate extra props behind "quest or readability value"; perf regression → budgets enforced at import and in CI; cultural inaccuracy → early native/regional review; licensing surprises → license gate before purchase and a register required by the content build.

**Rough duration/effort (hypothesis):** 6–10 weeks; roughly 30–70 person-weeks (depends heavily on the buy-versus-build ratio).

---

### Phase 4 — NPC conversation and Sarvam integration

**Goal:** a player can hold a voice conversation with one station NPC end to end in the browser: mic capture → Saaras v4 realtime STT → context + `sarvam-105b-conversations` → Bulbul v4 Flash TTS → spatial Web Audio playback → captions and lipsync/animation, with graceful fallback and measured latency/cost.

**Key workstreams**

- Conversation token flow: room `BeginInteraction` validates distance/LOS/NPC availability/cooldown; platform issues short-lived conversation token + WS URL; gateway validates token against its own record.
- Client conversation module: mic permission and device selection, AudioWorklet 16 kHz mono linear16 capture, push-to-talk framing, WSS protocol, streaming playback, captions, lipsync/gesture driver, barge-in flag (later), visible mic/speaking states, autoplay unlock.
- AI gateway: WSS server, explicit turn state machine (Connecting/Idle/Listening/Finalizing/Thinking/Speaking/Interrupted/Retry/Closed), timeouts, backpressure, quotas, connection limits, idle and turn caps.
- Providers: real `SarvamSttProvider` (realtime Saaras v4, manual endpointing, `codemix`/`transcribe` per language, keyterms), `SarvamDialogueProvider` (`sarvam-105b-conversations`, streaming, `max_tokens` caps, native-script constraint), `SarvamTtsProvider` (`bulbul:v4-flash`, sentence-chunked streaming, pinned persona per NPC per language), `SarvamEvaluator` (stub until Phase 5, then real).
- Context assembler: NPC card + scoped scene facts + active quest context + band + windowed recent turns; prompt budget roughly 1.5K–3K tokens; no secrets, no other players' data, no hidden rubrics.
- Fallback and safety: pre-synthesized static lines per NPC per language (greet, didn't catch, one moment, trouble hearing, safety refusal, close), circuit breakers, timeouts, sanitized model output, in-character scope redirects, prompt-injection test set.
- Usage/cost: record provider/model/units/latency/status per turn; central versioned rate card; dashboards; per-player quotas and kill switches.
- NPC content v1: station NPC cards, personas, knowledge scopes, static lines, band policies; TTS persona audition in four languages; native-speaker quality review of dialogue and pronunciation.

**Deliverables / artifacts:** conversation gateway and client module; four real Sarvam adapters; NPC cards/static-line packs; test harness with recorded fixtures and live-sandbox tests; latency/cost dashboards; prompt-injection and safety test sets; native-speaker quality report; NPC placement and interaction behavior in the station; conversation close/cleanup on walk-away/timeout/disconnect.

**Dependencies:** Phase 3 for in-station NPC placement and the audio environment; Phase 1 contracts; S2 findings. Evaluator/quest-specific facts wait for Phase 5, but the evidence submission interface exists.

**Exit gates (measurable)**

- End-to-end voice conversation with at least one station NPC works in the browser for Kannada and English, with Hindi and Marathi functional at the same protocol quality (final launch-quality sign-off by Phase 8).
- On staging from the India region: end-of-speech → first NPC audio median ≤ 2.5 s and p95 ≤ 4.5 s on a healthy network across the launch languages; STT finalization median ≤ 0.5 s on a prewarmed connection; all stages broken out in dashboards.
- Failure behavior passes: STT empty/timeout, LLM timeout, TTS failure mid-stream, provider outage, and token expiry all produce honest retry/fallback UI (or in-character static audio) with no fabricated understanding, no blank screen, and no stuck state.
- No provider keys, prompts, or model routing are exposed to the browser; the gateway rejects invalid/expired/replayed tokens; tests cover token binding to player+NPC+session.
- The cost meter reconciles with provider usage for test turns; per-player/per-session quotas and spend alerts work; cost per turn and per 10-minute conversation are recorded for all launch languages.
- Native-language reviewers sign off on NPC tone, script/language choice, and pronunciation for the station NPC roster, or file tracked defects with owners.
- Prompt-injection and off-scope tests: NPCs stay in role, refuse harmful/off-scope requests via in-character redirect or static refusal, and dialogue output never mutates state.

**Primary risks and mitigations:** latency tail → prewarm streams, shorten replies/prompts, sentence chunking, region placement, static lines; Indian-language/code-mix quality → per-language mode/keyterm tuning, native review, evaluator thresholds; vendor outage → circuit breakers, static fallback, secondary provider before public launch; cost abuse → PTT-only, quotas, turn caps, budgets; browser mic quirks → device matrix, explicit permission UX, retry paths.

**Rough duration/effort (hypothesis):** 6–8 weeks; roughly 28–52 person-weeks. Backend/AI scaffolding can begin during Phase 3 as a parallel track.

---

### Phase 5 — Quest engine and scenario progression

**Goal:** the quest engine and scenario progression are live: "Find Your Platform" completes reliably from speech evidence and world actions, persists across reconnects, and produces a clear debrief; all four launch languages support at least one full station quest chain.

**Key workstreams**

- Quest engine: definitions registry, versioned instances, objective instances, evidence records (accepted and rejected), reward events, append-only XP ledger, idempotency constraints, optimistic locking, quest event log, audit/replay.
- Content schema and validator: YAML/JSON quest definitions, seed parameter domains, fact allow-lists/thresholds, completion conditions (all/any/composite), hints, localization keys; CI validation and content version activation.
- Evidence pipeline: evaluator call per turn (async, off the first-audio path) with final transcript + scoped prompt version + allow-listed facts; gateway submits candidate facts idempotently by `turn_id`; quest engine validates role/source/threshold/version; deterministic room events for world actions (area reached, ticket object, portal trigger).
- Progression: XP rules, levels per language, badges, streaks, daily challenge templates, opt-in leaderboards rebuilt from Postgres; debrief UI showing what worked and one next step; no punitive failure.
- Client quest UI: journal, objectives, hints, progress notifications, completion debrief; room-side quest markers/actors sync after restart/reconnect.
- Scenario content: "Find Your Platform" chain for the station in English/Hindi/Kannada/Marathi with variants, hints, retry handling, golden evaluator sets, and observed playtests; NPC quest-context integration.
- Anti-cheat/authority tests: forged evidence, client-side completion attempts, cross-quest evidence, replay/idempotency, wrong NPC/role, threshold bypass.

**Deliverables / artifacts:** quest engine modules and DB migrations; quest definitions + validator; evaluator adapter with golden test sets; progression ledger and UI; full "Find Your Platform" quest chain in four languages; playtest protocol and session notes; debrief copy; quest admin/ops view for support; evidence audit queries.

**Dependencies:** Phase 4 (conversation, evaluator interface, NPCs); Phase 3 (station interactables and triggers). Room events contract from Phase 1.

**Exit gates (measurable)**

- Four out of five observed new players complete "Find Your Platform" without developer assistance; median time to first quest completion is within the 10–15 minute target (validate and adjust).
- NPC conversations tolerate at least three different phrasings per required intent and recover from one misunderstanding; native reviewers confirm intent coverage is natural, not keyword trivia.
- Evaluator golden-set precision/recall meets agreed thresholds per language on a fixed set of real and adversarial turns; every accepted fact is traceable to a transcript, prompt/model version, and rule version.
- Authority tests pass: a client cannot complete objectives directly; forged/unknown/out-of-role/low-confidence evidence is rejected and recorded; retries are idempotent; duplicate submissions do not double-award.
- A dropped WebSocket, page refresh, or room restart does not lose quest progress, XP, or badges; the audit trail reproduces every completion decision.
- All quest text, hints, debriefs, and fact rationales pass localization and native-language review for the four launch languages; no missing keys in CI.
- At least one full station quest chain is playable in all four launch languages.

**Primary risks and mitigations:** evaluator false accept/reject → confidence gates, golden sets, per-language tuning, human review of misses, conservative facts; authoring cost → templates and reusable scenario grammar, content tooling, start with one chain; over-strict success rules → observed playtests and multiple phrasings before freeze; quest logic bugs → event-sourced tests, idempotency tests, replay audit.

**Rough duration/effort (hypothesis):** 5–7 weeks; roughly 20–40 person-weeks. Content authoring for the chain runs in parallel from Phase 4.

---

### Phase 6 — Multiplayer players and synchronization

**Goal:** multiple browsers share the station room, see each other move/look/crouch/interact with acceptable smoothness and bandwidth, and reconnect cleanly; the platform controls entry, seats, shards, and travel.

**Key workstreams**

- Colyseus zone room: authoritative player state, input processing, Rapier kinematic character controller, movement validation/anti-teleport, interaction range/LOS, doors/portals/triggers/seats, NPC actors and busy state, room lifecycle/heartbeat.
- Schema and replication: compact player state schema, tick at 20–30 Hz, interpolation/extrapolation buffers, input RPCs, reliable versus unreliable event paths, distance-based relevancy and update tiers, patch byte budget.
- Admission: platform sessions (enter/travel/reconnect/leave), Redis atomic seat reservation with TTL and capacity counter, short-lived one-time signed zone tickets, nonce consumption, sanction/build checks, fail-closed behavior, room registry and internal ensure/reserve/drain/kick API with service auth.
- Shards, matchmaking, and party: quick-play scoring by region/health/capacity/friends, party co-placement without silent splits, private room codes/capacity/host controls, zone travel reservation-before-leave, spawn points.
- Reconnect and lifecycle: disconnect detection and grace window, reconnect token/ticket, pawn restore, voice/camera cleanup, draining/migration notices, crash handling.
- Load and soak testing: synthetic Colyseus bot clients (`tools/load-sim`) with realistic movement/interaction; measure CPU, tick time, patch bandwidth, memory at 24/40/60 players with NPCs; soak for hours; packet-loss/latency shaping.
- Observability: per-room metrics (players, tick p50/p95, patch bytes/s, disconnect reasons), traces across platform→room→platform events, alerts.

**Deliverables / artifacts:** multiplayer zone room; session/ticket/seat services; shard and party selection; reconnect/travel flow; load-sim tool and load-test reports; capacity model with measured numbers; anti-cheat test suite; room dashboards/alerts; room drain and migration runbook.

**Dependencies:** Phase 3 (station colliders/triggers/portals) and Phase 1 contracts. Can run in parallel with Phases 4–5 once the Phase 3 blockout and movement are stable; NPC conversation integration happens at the interaction-token boundary.

**Exit gates (measurable)**

- A measured room capacity is established: target 24–40 concurrent players with NPCs in a station room at 20–30 Hz tick with room tick p50/p95 inside budget, CPU headroom, and patch bandwidth inside the per-player budget; load tests at 24/40/60 players document the curve and the safe cap.
- Two or more real browsers see each other move, look, crouch, and interact; name tags distinguish players from NPCs; distant players are culled by relevancy.
- Movement validation rejects teleport/fly/out-of-bounds/speed hacks and corrects the client; interaction requires server distance/LOS checks; door/seat/portal state is server-owned.
- Admission security tests pass: ticket replay, wrong audience/instance, expired ticket, wrong player/session, overbooked seat, sanction bypass, missing nonce check, Redis outage behavior; seat overbooking never occurs under concurrent enter/travel load.
- Reconnect prompt appears within 5 s of disconnect detection, and the same seat is restored within 30 s when the room is available; travel never strands a player in the source zone on destination-full errors.
- Load at the alpha concurrency hypothesis (20–50 peak) passes with pre-warmed spares and a documented open-a-new-shard procedure; room drain/migration completes without losing durable progress.
- A soak test (for example 2–4 hours at target load) shows no memory leak or unbounded room growth.

**Primary risks and mitigations:** WebSocket latency/loss → interpolation, input buffering, relevant-only updates, tick at 20–30 Hz; revisit transport only if profiling demands; room CPU at 40 players → lighten NPC logic, tiered updates, horizontal rooms; overbooking → atomic Redis Lua/transactions and fail-closed; reconnect storms → rate limits and idempotent reconnect keys; scope creep toward a seamless open world → explicitly leave-old-server/join-new-server for zone travel.

**Rough duration/effort (hypothesis):** 5–7 weeks; roughly 20–40 person-weeks.

---

### Phase 7 — Human voice communication

**Goal:** opt-in, positional LiveKit voice between real players works in the browser, is separate from AI NPC audio, and is moderated/reportable with a kill switch and no recording by default.

**Key workstreams**

- `HumanVoiceProvider` interface and LiveKit adapter: platform-minted scoped JWTs (identity, room, publish/subscribe grants, expiry, mode), room naming per zone instance/party/private/private-room, admission checks (consent, sanctions, party membership, capacity), token refresh/revocation.
- Client human-voice module: LiveKit Web SDK join/leave, mic publish, subscription filtering, Web Audio `PannerNode` positional attenuation using player positions, speaking/mute indicators on nameplates, push-to-talk and open-mic options, device selection, volume controls, echo/autoplay handling, voice-onboarding consent.
- Proximity and channels: proximity radius behavior, party/private voice channels with mutual acceptance, private-room host controls (mute/kick/lock), clear labels and notices for human voice (no transcription by default).
- Moderation and safety: local mute, block (restrict matching/channels as far as vendor APIs allow), in-game report with minimal context metadata, platform sanctions enforced at token issuance and via LiveKit admin APIs (mute/remove participant), webhooks into the audit log, feature flags/kill switches, no recording/transcription by default.
- Operations: LiveKit Cloud project or self-host decision inputs from S3 and the Phase 7 bake-off; cost dashboard per participant minute and peak concurrency; incident runbook for voice outage/abuse wave.
- UX: clear AI vs Player labeling, "voice is live" notice, who-can-hear-me explanation, easy disable, and a coherent game when voice is off (all quests and NPC conversations unaffected).

**Deliverables / artifacts:** voice token API and provider adapter; client human-voice module; positional audio tuning report; moderation/report flow and audit records; consent/notice copy; voice dashboards and cost inputs; kill-switch and abuse runbook; device/echo test report.

**Dependencies:** Phase 6 (rooms, positions, reconnection, moderation base) and Phase 1 auth/moderation skeleton; S3 findings.

**Exit gates (measurable)**

- Two or more players in the same zone can opt in, hear each other with working proximity attenuation and mute, and keep using NPC conversations and quests with no human audio routed through the AI gateway.
- Voice can be fully disabled per player and globally; toggling it on never exposes provider credentials; token issuance respects consent withdrawal, blocks, and sanctions.
- Moderation actions work within the alpha SLA: a report creates an immutable record; mute/block take effect immediately; platform voice suspension and LiveKit participant removal are enforced; private-room host controls work.
- No LiveKit recording or transcription is enabled by default; a configuration check/test fails the release if recording flags are turned on without explicit approval.
- Measured join time, mouth-to-ear latency from India, and audio quality are acceptable on the device matrix (laptop speakers, wired headset, Bluetooth headset); echo/autoplay issues have documented workarounds.
- Voice cost per participant-minute and peak-concurrency cost model are recorded from real usage; spend alerts and a global kill switch are tested.
- Alpha safety review signs off on the voice moderation design (or alpha runs with voice invite-only/off).

**Primary risks and mitigations:** voice safety → opt-in default, reports, block/mute, server-side tokens/admin, staffing; no-recording limits evidence → accepted at alpha, revisit with legal if reports require it; echo/device issues → device lab, PTT option, user controls; economics → measure early, proximity-only rooms, negotiate/self-host later; vendor lock-in → provider interface; scope → human voice can slip to v1 without blocking the core loop.

**Rough duration/effort (hypothesis):** 4–6 weeks; roughly 16–30 person-weeks.

---

### Phase 8 — Additional locations and languages

**Goal:** at least two more zones (beyond the Railway Station) and all four launch languages are content-complete for the launch surface, proving that zones and languages scale through data and reusable kits rather than new engineering.

**Key workstreams**

- Zone selection and production: deliver at least two additional zones from the planned eight. Recommended order: Hospital, Café and Restaurant, then Bus Station or Shopping Market; Office Complex, Residential Area, and Government Office follow later toward the eight-zone total. Reuse environment kits, modular kits (interior shell, street, character, audio, signage), shared materials, and quest templates.
- Per-zone content: blockout → art pass → lighting/audio → dressing → colliders/triggers → NPC placement → portals; one or two quest chains per zone; ambient audio; localization.
- Portal/zone-travel content for connected zones; zone manifests, CDN uploads, cache/versioning.
- Language completion: English, Hindi, Kannada, and Marathi content-complete across UI, NPC scripts/static lines, quest definitions, hints, debriefs, signs, and TTS personas (auditioned and pinned per NPC per language). An optional additional language pack pilot only if it is config-only and does not delay launch.
- Content tooling: validator upgrades, localization completeness reports, missing-key CI failure, in-context review tools, provenance checks, content version activation workflow.
- Efficiency measurement: engineering hours per new zone/language; identify reusable kits/templates to reduce the cost of the remaining zones.

**Deliverables / artifacts:** two or more additional distinct, dressed, playable zones; quest chains for them; four-language content-complete launch surface; zone × language launch matrix and flags; content freeze candidate; remaining-zones production plan (toward eight zones total); localization QA report; per-zone performance reports.

**Dependencies:** Phases 3–7 (pipeline, conversation, quest engine, multiplayer, voice); content work begins in parallel from Phase 3/4 with style guides, scripts, and localization keys. Zone order may be re-planned after alpha data.

**Exit gates (measurable)**

- At least three zones (station plus two new) are playable in the browser: each passes performance, load, visual, culture, license/provenance, localization, and accessibility gates on the supported browser/GPU matrix.
- All four launch languages are content-complete: zero missing localization keys; native-language sign-off on UI, NPC content, quest content, and signs; TTS persona and pronunciation review complete for every NPC in every language.
- Every launch zone has at least one full quest chain playable in all four launch languages.
- Adding a zone or a language requires content/config and asset pipeline work only, with no schema migration and no new client/server code path (verified by the second zone and language delivered).
- Per-zone cold load, frame rate, and memory pass the budgets; CDN cache-hit behavior is measured; chunk prefetch/unload works across portal travel.
- A launch-scope matrix lists each zone × language × quest chain × browser as enabled or flagged off, with owners and reasons.
- Alpha scope decision is explicit: the minimum committed alpha surface is the station plus one additional zone; the PRD's "1–2 zones" alpha envelope is respected even if three zones are content-complete.

**Primary risks and mitigations:** scope explosion toward all eight zones before alpha → launch with a limited zone set and keep the rest flagged; quality variance across zones → shared kits/materials and the same quality gates; localization quality → native writers and in-context review, not machine translation; asset cost → reuse-first rule and budget per zone; schedule pressure → reduce enabled zones at alpha rather than lowering gates.

**Rough duration/effort (hypothesis):** 8–12 weeks; roughly 56–120 person-weeks depending on the number of zones and the buy-versus-build ratio. Overlaps with Phases 5–7 for content work.

---

### Phase 9 — Optimization, testing, and deployment

**Goal:** closed alpha runs reliably on production web infrastructure with observability and cost controls: 100–300 registered users, 20–50 peak concurrent, one India region, station plus enabled additional zone(s), and the operational/legal/security gates in place for alpha and for a later public launch.

**Key workstreams**

- Performance hardening: quality tiers by GPU/browser, shader/material/LOD/instancing passes, texture/mesh budgets, load-time optimization, bundle splitting, CDN cache tuning, asset delta/versioning, room tick/patch tuning, memory/GC profiling, low-end laptop pass, WebGL2 fallback parity.
- Reliability and scaling: pre-warmed spare room pool, shard-opening runbook, room drain/migration drills, reconnect and travel chaos tests, provider outage drills (Sarvam, LiveKit, CDN, Redis, Postgres), backup/PITR restore test, Redis-loss fail-closed test.
- Security and privacy: external penetration test (auth, tickets, voice tokens, prompt injection/quest economy, moderation access, IDOR, WebSocket abuse), OWASP ASVS L2-equivalent review, CSP/Trusted Types/header review, dependency/SBOM audit, secret rotation, DPDP notice/consent flows, age policy, account deletion/export, vendor DPAs, retention jobs.
- QA: full browser/GPU/device-lab matrix, localization QA in context, accessibility audit (keyboard, screen reader, captions, contrast, reduced motion, photosensitivity), end-to-end quest playthroughs in every language and zone, load tests at 1× and 2× alpha peak, soak tests, regression suite.
- Operations: dashboards/alerts/SLOs for API, rooms, AI, voice, CDN, cost; on-call rotation and runbooks; status page and player comms templates; moderation queue staffing, SLA, escalation, tabletop exercises; support process; incident severity matrix.
- Deployment: production cloud account/India region, Terraform-reviewed infra, environment separation, canary/rollback, feature flags for zones/languages/quests/models/voice/quality tiers, spend caps and kill switches, domain/TLS/WAF, privacy/terms/support pages.
- Closed alpha soft launch: invite cohorts by language, onboarding/feedback instruments, daily/weekly review of metrics and cost, fast content/model iteration loop, hotfix process.
- Public-launch readiness (after alpha stabilizes): mandatory secondary AI provider integrated and contract-tested for STT, dialogue, and TTS; approved pricing/business model; legal/safeguarding sign-off; scaled capacity plan; pen test close-out.

**Deliverables / artifacts:** alpha-ready production deployment; load and chaos test reports; penetration test report and remediation log; accessibility/localization QA reports; runbooks and on-call schedule; dashboards and alert rules; cost model with unit economics; alpha cohort plan, consent/notice, and support materials; public-launch readiness checklist; alpha retrospective and v1 roadmap.

**Dependencies:** Phases 3–8; continuous QA from Phase 1; legal/vendor due diligence starting Phase 8.

**Exit gates (measurable) — closed alpha**

- Production infrastructure is live in the India region with managed Postgres HA/PITR (restore tested), Redis HA, object storage lifecycle, CDN, secret manager, WAF/TLS, and least-privilege service identities.
- Load test at 2× alpha peak (for example 100 concurrent browsers across zones, room caps set at measured capacity) passes with latency/error SLOs inside targets and a documented shard-open procedure; room capacity numbers are recorded, not assumed.
- No open critical or high security findings from the penetration test and internal security suite; CSP and header checks pass; no provider secrets in client artifacts; ticket/voice-token replay tests pass.
- Legal/privacy gates signed off for alpha scope: DPDP notice and consent, age policy, vendor DPAs/retention settings, moderation policy, incident contacts; no raw audio stored by default; no LiveKit recording enabled.
- Observability shows the full path: client telemetry → API → AI providers → evaluator → quest completion, plus room tick/patch/CPU, voice cost, CDN egress, and AI spend dashboards with alerts.
- Alpha cohort (100–300 registered invitations) can onboard, complete the first spoken turn, and complete "Find Your Platform" in each enabled language; four out of five observed sessions succeed without developer help; no loss of quest progress on refresh/reconnect.
- Runbooks are exercised: AI provider outage, voice kill switch, room drain, Redis loss, bad client build rollback; on-call, moderation queue, and support are staffed.
- Cost per active user, cost per completed quest, and monthly infra envelope are measured and within the approved budget; spend alerts and quotas are active.

**Exit gates (measurable) — public launch readiness (after alpha learnings)**

- Secondary AI provider passes the same STT/dialogue/TTS contract tests, quality gates, latency targets, and privacy review; routing/failover is exercised in staging.
- Public capacity plan, pricing/business model, terms, and customer support are approved; external pen test retest is clean for high/critical items; moderation staffing scales with expected concurrency.
- Retention, D7/D28, safety, and cost metrics from alpha meet the agreed go/no-go thresholds or have explicit mitigation plans.

**Primary risks and mitigations:** alpha instability under real network/device variety → device lab, chaos drills, conservative room caps; AI/LiveKit spend surprise → budgets, quotas, dashboards, kill switches, secondary provider; legal delay → start counsel/DPA work in Phase 8; security finding late → pen test booked early in Phase 9, remediation buffer; scope creep during alpha → freeze launch scope, capture requests for v1.

**Rough duration/effort (hypothesis):** 4–8 weeks to closed alpha plus an alpha period (for example 4–6 weeks) and a separate public-launch readiness window; roughly 24–72 person-weeks for the engineering/QA phase, excluding alpha operations and post-alpha work.

---

## 5. Milestones, Dependencies, and Parallel Tracks

### 5.1 Milestone map

| Milestone | When | What it proves | Gate type |
|---|---|---|---|
| **M0 / G0** | End of Phase 0 | Browser visual/perf, Sarvam latency/cost/quality, LiveKit voice, and room scale have measured evidence | Go / adjust / pivot |
| **M1** | End of Phase 1 | Real skeleton: contracts, auth, CI/CD, staging, fake AI/voice, content schemas, asset pipeline, ADRs | Foundation demo |
| **M2** | End of Phase 2 | Test station block playable at target frame rate on WebGPU and fallback; reference hardware fixed; budgets set | Internal tech demo + performance gate |
| **M3** | End of Phase 3 | Railway Station is visually cohesive, streamed, navigable, and performant | Internal visual/vertical-slice demo |
| **M4** | End of Phase 4 | One station NPC holds a voice conversation end to end in the browser with fallback and measured latency/cost | Conversation demo + AI gate |
| **M5** | End of Phase 5 | "Find Your Platform" completes reliably from speech evidence and world actions in four languages | Gameplay demo + quest gate |
| **M6** | End of Phase 6 | Multiple browsers share the station, sync, reconnect, and travel within measured room capacity | Multiplayer playtest + capacity gate |
| **M7** | End of Phase 7 | Opt-in positional human voice works, is moderated/reportable, and is kill-switchable | Voice/safety gate |
| **M8** | End of Phase 8 | Two or more additional zones and all four launch languages content-complete; content freeze candidate | Content-complete gate |
| **M9** | End of Phase 9 | Closed alpha live on production web infrastructure with observability, cost controls, security, and legal sign-off | Alpha launch gate |
| **M10** | Post-alpha | Secondary AI provider, public capacity/pricing, legal/security close-out, public launch | Public launch gate |

### 5.2 Dependency diagram

```mermaid
flowchart LR
    G0["Gate G0<br/>Spikes S1–S3"] --> P1["Phase 1<br/>Foundation"]
    P1 --> P2["Phase 2<br/>Test block + movement"]
    P2 --> P3["Phase 3<br/>Railway station"]
    P3 --> P4["Phase 4<br/>NPC conversation + Sarvam"]
    P4 --> P5["Phase 5<br/>Quest engine + Find Your Platform"]
    P3 --> P6["Phase 6<br/>Multiplayer + sync"]
    P6 --> P7["Phase 7<br/>Human voice"]
    P5 --> P8["Phase 8<br/>Zones + languages"]
    P6 --> P8
    P7 --> P9["Phase 9<br/>Hardening + alpha"]
    P8 --> P9
    P5 --> P9
    P9 --> M10["Public launch readiness<br/>secondary AI provider, pricing, legal"]
```

Content production (art, NPC scripts, localization, quest authoring) is a **continuous parallel track** that starts during Phase 0–1 and feeds Phases 2–8; see Section 7.

### 5.3 Illustrative schedule (not a commitment)

The Gantt below is illustrative sequencing for a team of 6–12. Dates are placeholders from a hypothetical Phase 0 kickoff; replace them with actual dates after Gate G0. Bars overlap only where tracks are genuinely parallel.

```mermaid
gantt
    title BhashaVerse delivery sequencing (illustrative; durations are hypotheses)
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    excludes weekends

    section Phase 0
    Spikes S1 visual/asset, S2 Sarvam, S3 LiveKit :p0, 2027-01-04, 21d
    Gate G0 review                                :milestone, g0, after p0, 0d

    section Phase 1
    Foundation, contracts, CI/CD                  :p1, after g0, 30d

    section Phase 2
    Test block, renderer, movement, perf          :p2, after p1, 30d

    section Phase 3
    Railway station environment                   :p3, after p2, 45d

    section Phase 4
    AI backend track (parallel from Phase 2)      :aib, after p2, 55d
    NPC conversation + Sarvam integration         :p4, after p3, 40d

    section Phase 5
    Quest engine + quest content                  :p5, after p4, 30d

    section Phase 6
    Multiplayer, tickets, seats, sync             :p6, after p3, 40d

    section Phase 7
    Human voice + moderation                      :p7, after p6, 30d

    section Phase 8
    Additional zones + language completion       :p8, after p5, 55d

    section Phase 9
    Hardening, QA, security, alpha launch         :p9, after p8, 45d
```

**Reading the schedule:** roughly 12–14 months from Phase 0 kickoff to closed alpha with parallel AI, multiplayer, and content tracks; without parallelism the same scope is 16–18+ months. Both are hypotheses. The safe planning statement is "first closed alpha in roughly 9–15 months with a 6–12 person team, depending on asset buy-versus-build and how early content authoring starts."

### 5.4 Parallelizable tracks

| Track | Can start | Can overlap with | Constraint |
|---|---|---|---|
| AI gateway, provider adapters, evaluator harness | Phase 2 | Phases 2–4 | Needs Phase 1 contracts; dialogue can be developed against a test scene before the station is final |
| Art production (station kit, materials, props) | Phase 0/1 | Phases 1–3 | Purchase only after S1 visual/asset spike; budgets fixed in Phase 2 |
| NPC scripts, persona cards, static lines, localization | Phase 3 | Phases 3–8 | Style guide and schema first; native reviewers engaged before mass authoring |
| Quest definitions, evidence rubrics, golden evaluator sets | Phase 4 | Phases 4–5 | Quest schema from Phase 1; playtests only after the engine exists |
| Realtime rooms, tickets, load simulator | Phase 2/3 | Phases 4–6 | Needs station colliders/triggers from the Phase 3 blockout |
| Additional zone production | Phase 4 (blockout) | Phases 5–8 | Reuse kits and pipeline; do not delay station quality gates |
| LiveKit integration prototype | Phase 0 S3 | Phases 6–7 | Final integration needs room positions and moderation APIs |
| QA automation, CI gates, perf harness | Phase 1 | All phases | Blocking from Phase 1 onward |
| Legal/privacy, vendor DPAs, pen test booking | Phase 8 | Phases 8–9 | Start before data collection exceeds alpha scope; book the pen test early |

---

## 6. Testing and QA Strategy

**Test pyramid and ownership.** Unit tests live beside code (client, realtime, platform). Contract tests validate OpenAPI schemas, JSON Schemas for content and WebSocket messages, provider interfaces, and internal event schemas, and run on every change. Integration tests run against real Postgres/Redis plus fake AI/voice services in CI. Browser E2E runs Playwright against a local stack. Load and security suites run on schedule and before gates. QA owns the strategy and device lab; each workstream owns its tests.

### 6.1 Test types

| Test type | Scope | Examples | Cadence |
|---|---|---|---|
| **Unit** | Functions, modules, rules | Quest transition rules, evidence validation, turn state machine, movement validation math, localization formatters, rate/token calculations | Every commit |
| **Contract** | Interfaces between components and vendors | OpenAPI diff; WS message schemas; provider adapters (fake + live sandbox); room↔platform events; content schemas; ticket claims; LiveKit token claims | Every PR; live sandbox nightly |
| **Integration** | Real services together | Auth → session → seat reservation → ticket → room auth; evidence → quest engine → XP ledger; voice token → sanction check; outbox dispatch | Every PR / nightly |
| **Browser E2E** | Real browser flows | Guest sign-in, browser compatibility check, load station, move, talk to NPC (fake audio fixture), complete quest, reconnect, travel, voice join, report | Every PR smoke; nightly full matrix |
| **Performance / perf regression** | Frame time, load, memory, bundle, room tick | Fixed walkthrough benchmark; station cold-load; room tick/patch at 24/40/60 players; asset-size diff; bundle-size diff | Nightly and before content lock |
| **Load / soak** | Capacity and stability | Synthetic players + NPC conversations; reconnect storms; seat/travel contention; 2–4 hour soak | Phase 6 onward, before gates |
| **Chaos / failure injection** | Recovery behavior | Kill room process, drop Redis, delay Postgres, Sarvam timeout/429/5xx, LiveKit outage, CDN miss, expired token | Phase 9; key runs in Phase 6–7 |
| **Security** | Abuse resistance | Auth bypass, IDOR, ticket replay, seat overbooking, forged evidence, prompt injection, privilege escalation, rate-limit bypass, WS state violations, report-context forgery, CSP/header checks | Every PR for authz tests; full suite before gates; pen test in Phase 9 |
| **Accessibility** | Keyboard, screen reader, captions, contrast, motion | Keyboard-only menus/HUD, focus order, captions, reduced motion, photosensitivity warning, remappable keys, axe-core checks | Every PR for static checks; manual audit per phase and before alpha |
| **Localization QA** | Text fit, script rendering, translation quality, audio pronunciation | Pseudo-localization; longest strings; Devanagari/Kannada fonts; in-context review; TTS pronunciation spot checks; missing-key CI failure | Every content change; formal sign-off per phase |
| **Content validation** | Schemas, references, licenses, completeness | Quest JSON Schema, NPC cards, localization keys, asset budgets, provenance register, no references to missing assets | Every PR and content build |

### 6.2 Continuous quality gates (CI)

| Gate | What runs | Blocking? |
|---|---|---|
| Lint/format | ESLint/Prettier (web, realtime, shared); Ruff/format (platform) | Yes |
| Typecheck | TypeScript strict; Python type checking on changed modules | Yes |
| Unit + contract tests | All unit suites; contract schemas and provider contract tests with fakes | Yes |
| Content validation | Schema validation, missing localization keys, quest references, license register completeness | Yes |
| Browser E2E smoke | Playwright Chromium (WebGL2 fallback in headless CI), key critical paths with fake AI/voice | Yes |
| Build size budget | App-shell JS/CSS gzip budget; on-demand chunks tracked; fail on regression beyond agreed threshold | Yes (thresholds set after Phase 2) |
| Performance budget | Frame-time/load benchmark on fixed GPU runner or device-lab job; room tick/patch benchmark | Nightly blocking for gate; PR advisory |
| Accessibility | axe-core critical/serious = 0 on menu/HUD/captions/quest UI; keyboard smoke; contrast checks | Yes |
| Security | Secret scan, dependency audit/SBOM, SAST, header/CSP check, authz unit tests, no vendor keys in client artifacts | Yes |
| Contract diff | OpenAPI/WS/content schema diff; breaking change requires version bump and approval | Yes |
| License/provenance | Every asset in build has a register entry with allowed commercial/web license | Yes |

### 6.3 Browser, GPU, and device matrix

Reference hardware is **fixed at the end of Phase 2**; the table below is the initial planning matrix. Supported means tested; "best effort" needs a clear unsupported/fallback message.

| Tier | Platform / browser | Renderer path | Target | Notes |
|---|---|---|---|---|
| **Reference** | Windows 11 desktop, Chrome or Edge stable, discrete GPU (model fixed in Phase 2), 1080p | WebGPU | 60 fps target at 1080p, high quality tier | Primary review and perf gate machine |
| **Mainstream desktop** | Windows 11, Chrome/Edge stable, recent integrated GPU, 1080p | WebGPU | 60 fps target at medium tier; ≥ 40 acceptable; never below 30 | Most likely learner hardware |
| **Low-end laptop** | 4–5 year old laptop, integrated GPU, 8–16 GB RAM, 1080p or 720p | WebGPU or WebGL2 fallback | ≥ 30 fps at low tier; clear quality messaging | Buy/hold a physical unit in the device lab |
| **Firefox** | Windows/macOS Firefox stable | WebGPU where enabled/available; otherwise WebGL2 | Parity with the fallback tier; smoke-tested per release | Feature-detect, never assume |
| **Safari** | macOS Safari | WebGPU where available; otherwise WebGL2 | Coherent fallback; verify Indic fonts and audio | Test audio unlock and device selection specifically |
| **Linux desktop** | Chrome/Edge on Linux | WebGPU or WebGL2 | Best effort; community-supported | Secondary for alpha |
| **WebGL2 fallback** | Any supported browser without WebGPU | WebGL2 | ≥ 30 fps at 1080p on reference hardware, reduced quality tier | Must remain playable; no broken materials |
| **Out of scope at launch** | Mobile browsers, tablets, VR | — | Not supported | Show clear messaging; revisit after desktop retention is proven |

**Device lab (minimum):** the reference desktop, one mainstream integrated-GPU laptop, one older low-end laptop, one Mac (Safari/Chrome), one Linux or Firefox test machine, wired headset, Bluetooth headset, USB mic, laptop speakers, and a phone hotspot for degraded-network testing. Recruit 5–10 alpha testers on their own hardware to cover India consumer device variety. Cloud browser farms can cover browser-version matrix but not real GPU frame-rate conclusions.

### 6.4 Per-phase QA focus

| Phase | Primary QA focus | Gate evidence |
|---|---|---|
| 0 | Spike harness validity, measurement methodology, asset import budget test, latency/cost measurement script, LiveKit demo | Spike reports with raw measurements and caveats |
| 1 | Unit/contract/CI foundation, content schema validation, secret scan, build-size baseline, fake providers | Green CI, contract test report, staging smoke, rollback drill |
| 2 | Browser E2E movement smoke, WebGPU/WebGL2 parity, frame-time benchmark, Rapier controller tests, input/accessibility basics | Perf baseline report, cross-browser smoke results, reference hardware spec |
| 3 | Asset validation (budget, format, colliders), visual regressions, cold-load tests, localization fit, culture review, license audit | Zone QA checklist, perf/load report, walkthrough review |
| 4 | Provider contract tests, turn-state machine tests, latency p50/p95 smoke, fallback/circuit tests, prompt-injection red team, mic/device tests, native-language review | Latency/cost report, safety test results, native review sign-off |
| 5 | Quest rule unit/property tests, evidence forgery and idempotency tests, evaluator golden sets, observed playtests in four languages | Playtest report, evaluator precision/recall, audit/replay proof |
| 6 | Room load tests (24/40/60), reconnect/travel chaos, ticket replay/overbooking tests, tick/patch budgets, soak | Load report, capacity model, security/admission test report |
| 7 | Two-browser voice E2E, positional audio checks, mute/block/report tests, token security, device/echo matrix, cost measurement | Voice QA report, moderation drill, cost model, safety sign-off |
| 8 | Content validation across zones/languages, in-context localization QA, per-zone perf, provenance audit, matrix E2E | Content-complete report, launch matrix, localization sign-off |
| 9 | Full regression, device matrix, load at 1×/2× peak, chaos/DR restores, external pen test, accessibility audit, privacy/legal review, moderation tabletop | Alpha launch checklist, pen test remediation log, signed gates |

| 9 | Full regression, device matrix, load at 1×/2× peak, chaos/DR restores, external pen test, accessibility audit, privacy/legal review, moderation tabletop | Alpha launch checklist, pen test remediation log, signed gates |

---

## 7. Content Production and Localization Timeline

Content is a **continuous production track**, not a task that starts after engineering. It begins in Phase 0 with reference gathering and station kits, and it feeds every phase from blockout through alpha. The schemas and validation rules are defined in Phase 1 so writers and artists are not blocked on an unstable format.

### 7.1 Station and environment content

| Step | When | Owner | Output | Gate |
|---|---|---|---|---|
| Reference and style pack | Phase 0–1 | Tech art + product | Photo/reference board, material palette, signage style guide, fictional station identity, dimensional blockout rules | Art direction sign-off; no copyrighted real-brand/train-operator assets |
| Kit evaluation and license purchases | Phase 0 S1 → Phase 2 | Tech art + legal | Shortlist, license register entries, budget request, import tests | Visual/asset spike evidence and provenance review before bulk purchase |
| Station blockout and gameplay greybox | Phase 2 | Tech art + client + realtime | Walkable collider/test block, interaction spots, NPC zones, chunk boundaries, portal placement | Movement, camera, and interaction feel accepted by client/realtime |
| Station art pass 1 | Phase 3 | Tech art | Dressed forecourt, ticket hall, concourse, platforms; baked lighting; bilingual signage; ambient audio | Zone QA checklist; screenshot/motion review; budget report |
| Station art lock candidate | Phase 3 exit | Tech art + product | Final station chunks, LODs, colliders, lightmaps, audio mixes, manifest | Hostile review on reference + fallback hardware; localization fit review |
| Later-zone production | Phase 4 blockouts → Phase 8 | Tech art + content | Reused station kits, per-zone additions, NPC spots, quest anchors, signage | Each zone passes the same zone QA checklist and provenance audit |

Asset production follows the pipeline and licensing rules in [ASSET_STRATEGY.md](ASSET_STRATEGY.md). The station is fictional, localized for each world language, and must read as a plausible contemporary Indian railway station without using protected railway logos or real passenger data.

### 7.2 NPCs, quests, and native-language content

| Content | Authoring start | Review cycle | Phase complete |
|---|---|---|---|
| NPC roles/persona cards for station | Phase 2 (draft), Phase 3 (locked for station) | Native-language writer + content lead + safety review | Phase 4 |
| Static lines, greetings, repair/refusal lines | Phase 3 | Native reviewer + audio/TTS fit check | Phase 4 |
| First quest chain: "Find Your Platform" + supporting scenarios | Phase 4 | Content lead, native reviewers, quest/evaluator test review | Phase 5 |
| Quest chains for all zones/languages | Phase 5 onward, per zone | Native review + observed playtest + evaluator golden sets | Phase 8 |
| UI strings, hints, debriefs, safety/error copy | Phase 1 onward, frozen before alpha | Localization QA + accessibility review | Phase 9 |
| Daily challenge/variation templates | Phase 8 | Content lead + native reviewers | Phase 9 |

**Language launch rules:** English, Hindi, Kannada, and Marathi each require (a) native-speaker writing and review of NPC cards, quest text, hints, safety copy, and UI strings; (b) TTS persona auditions and pronunciation spot checks; (c) evaluator golden-set accuracy review; and (d) observed playtest evidence that at least the first quest is understandable and completable. A language that fails native review does not launch, even if the code is ready; the reason and revisit trigger are recorded in the launch decision log.

**Pipeline and tooling:** content lives in `content/` and is validated in CI for schema, references, missing localization keys, required provenance metadata, and banned content. A content preview tool renders NPC cards, quest cards, and static lines outside the game. Writers do not edit live database rows; releases go through content versions and staged activation.

### 7.3 Observed playtests

Playtests begin as soon as the Phase 2 blockout is navigable and continue through alpha:

- **Phase 2–3:** movement comfort, camera, wayfinding, visual first impression, browser compatibility (5–10 testers on varied hardware).
- **Phase 4–5:** first spoken turn, NPC comprehension, repair behaviour, quest comprehension, hint quality, time-to-completion (at least 5–8 testers per launch language, including low-confidence speakers).
- **Phase 6–7:** social comfort, presence, voice clarity, report/mute usability, echo/device issues.
- **Phase 8–9:** full new-user journey, retention-style repeat sessions, accessibility sessions, and device-lab coverage.

Playtest notes are stored with consent and never include raw audio unless separately agreed and time-boxed.

### 7.4 Content freeze and change control

- **Feature/content freeze for alpha:** all player-visible station, quest, NPC, UI, and safety content frozen at the start of Phase 9; only bug fixes and localization corrections after freeze.
- **Change classes:** text-only typo fixes may ship with a content patch; new objectives, new NPC behaviours, new evaluator rules, or new assets require the normal review cycle and a version bump.
- **Review sign-off:** content lead, native reviewer, accessibility reviewer, and safety reviewer record approval with the content version. The release checklist links to those approvals.
- **Post-launch:** content patches are versioned and CDN-cached like code; quest definitions remain pinned for in-progress instances until migration/completion policy allows an update.

---

## 8. Risk Register

Likelihood and impact are assessed for the alpha window. Each risk has a named owner and a trigger that causes a decision, not just a dashboard.

| ID | Risk | Likelihood | Impact | Mitigation | Trigger / decision | Owner |
|---|---|---|---|---|---|---|
| R1 | **Web visual quality or frame rate misses the bar** on realistic station assets | High | High | Spike S1 before bulk art purchase; chunking/LODs/baked lighting; quality tiers; WebGL2 fallback; budget gates | G0 or Phase 2 gate fails after reasonable optimization → reduce density/tier, evaluate alternative renderer, or re-scope visual promise; do not proceed to art lock | Client lead + tech art |
| R2 | **WebGPU/browser fragmentation or GPU crashes** on learner hardware | Medium-High | High | Feature detection; WebGL2 fallback; browser/device matrix from Phase 2; automated smoke; safe-mode low-quality tier; telemetry; no mobile promise | Failure rate/blank-screen or crash rate exceeds agreed gate → restrict supported browsers/devices and show a clear compatibility page; fix highest-volume GPU/driver cases | Client lead |
| R3 | **3D asset quality/cost/cohesion** takes longer or looks generic/non-Indian | High | High | Buy web-ready kits plus custom station hero assets; style pack; technical artist hire early; art reviews each chunk; cap kit backlog | Asset spend exceeds approved envelope or art fails review at station gate → cut non-essential zones/props, reuse kits more aggressively, contract additional tech art; never ship placeholder hero areas | Product + tech art |
| R4 | **Asset licensing/IP problem** (editorial/engine/AI-training restrictions, missing provenance) | Medium | High | Provenance register; licensed commercial/web use; legal review; no scraped or unclear assets; invoices/terms archived | Any asset lacks a valid register entry → block it from build; replace asset; re-run provenance audit before alpha | Legal + tech art |
| R5 | **Sarvam quality, latency, or rate-limit failures** for Indian languages/code-mixing | Medium-High | High | Spike S2; provider interfaces; secondary provider mandatory before public launch; shorter replies; prewarm; static fallback lines; concurrency bulkheads; native-speaker evals | First-audio p95 exceeds target or native quality review fails in a language after tuning → narrow that language's launch scope, simplify turn complexity, activate secondary/static fallback, or delay language; do not fake understanding | AI/audio lead |
| R6 | **AI cost per turn/session exceeds envelope** | Medium | High | Per-user quotas; 15–20 s turn cap; 30–40 turn/15 min conversation cap; reply/token caps; pre-synthesized lines/TTS cache; evaluator only when relevant; spend velocity alerts | Cost per completed quest/session above envelope for two consecutive measurement windows → tighten caps, shorten replies, reduce evaluator calls, route cheaper models, or change free/beta access | Product + AI lead |
| R7 | **AI prompt injection, unsafe output, or NPC contradiction** | Medium | High | Treat all player speech as untrusted; no tools/data for dialogue model; hidden facts not in prompts; output sanitizer; evaluator schema; safety/native review; red-team suite; kill switch | Red-team or live incident shows prompt leak/hidden-answer disclosure/unsafe output → disable affected NPC/model/feature via flag, fix prompt/provider, re-run safety gate before re-enable | AI lead + safety/content |
| R8 | **Realtime sync/reconnect/admission bugs** at room scale | Medium | High | Colyseus authority; ticket/seat tests; load simulation from Phase 2; reconnect/travel chaos tests; idempotency keys; room drain; fail-closed admissions | Room tick/patch budget or reconnect success gate fails at 24–40 players → reduce room cap, optimize interest management/rate, add room processes; don't open alpha with known admission/replay bugs | Realtime lead |
| R9 | **Voice moderation/safety incident** or poor human-voice experience | Medium | High | Opt-in voice; push-to-talk default; mute/block/report; prompt mute/kick/ban tooling; no recordings by default; small opt-in alpha cohort; device/echo QA; iterate before public | Harassment report volume, moderation response time, or echo/latency QA fails alpha threshold → keep human voice opt-in/invite-only for alpha, narrow hours/channels, or ship v1 without broad voice while preserving text/NPC loop | Product + moderation |
| R10 | **Privacy/legal non-compliance** for voice, minors, or data export/deletion | Medium | High | DPDP-informed data map/retention/consent; no raw mic retention; vendor DPAs; age policy; deletion/export drills; legal review before alpha/public | Legal review finds a launch-blocking gap → restrict data collection/features, update consent/retention, or delay public launch until remediated | Legal + backend lead |
| R11 | **Team capability/hiring gap**, especially technical art or realtime | Medium-High | Medium | Start technical-artist and realtime searches in Phase 0; contract-to-hire; pair with external specialists; narrow initial scope if roles unfilled | Key role unfilled 6 weeks before its first hard dependency → contract support, reduce concurrent scope (fewer zones/languages), or re-sequence phases | Product lead |
| R12 | **Scope creep** (too many zones/languages/social features) before station loop is fun | High | High | 9-phase gate plan; one station vertical slice first; feature flags; "not now" list; Gate G0 and Phase 5 playtest evidence | Any new zone/language/social feature proposed before Phase 5 exit must replace existing scope or wait; product lead records the trade-off | Product lead |
| R13 | **Human voice or secondary AI vendor economics/DPA fail** at launch | Medium | Medium-High | Spike S3 and secondary-provider contract tests early; keep `HumanVoiceProvider`/AI adapters; pilot LiveKit Cloud vs self-host inputs; fallback scope | Vendor terms/cost/latency fail acceptable envelope → self-host, switch provider behind adapter, limit voice to private/party channels, or delay broad voice to v1 | Product + AI/voice lead |
| R14 | **CDN/load-time/bundle bloat or bandwidth cost** on consumer connections | Medium | Medium | Chunk streaming; KTX2/Meshopt; cache headers; load budgets; real-user load telemetry; quality tiers; no full-city download | Cold station load or bundle/asset bytes exceed budget on target connection for two builds → cut textures/variants, increase chunking, lower default tier, or defer nonessential props | Client lead + tech art |
| R15 | **Crunch/burnout or key-person dependency** during parallel tracks | Medium | Medium | Milestone realism; one accountable owner with documented designs; no chronic overtime; phase gates can cut scope; cross-review contracts; timeboxed spikes | Two consecutive milestone slips on same track or single-person bus factor on critical subsystem → re-plan release scope/dates, contract help, or descope human voice/secondary zones | Product lead |

---

## 9. Budget, Effort Envelope, and Decision Gates

### 9.1 Effort framing (planning ranges only)

The dominant cost is team time. Ranges below are **person-weeks per phase**, intended to test feasibility rather than estimate a quote. They include engineering, technical art, content/review, QA, and part-time support proportional to the phase; they are not additive to the calendar (tracks overlap). Re-estimate after Gate G0 and at each phase exit.

| Phase | Indicative person-weeks | Calendar hypothesis | Largest uncertainty |
|---|---|---|---|
| 0 — Spikes | 9–15 | 3–5 weeks | Hardware access and Sarvam/LiveKit measurement quality |
| 1 — Foundation | 18–30 | 4–6 weeks | Auth/identity choice and contract scope |
| 2 — Basic 3D/movement | 16–28 | 4–6 weeks | Browser renderer performance and asset import quality |
| 3 — Railway station | 28–48 | 7–10 weeks | Custom station art/kit availability and visual approval |
| 4 — NPC conversation/Sarvam | 24–40 | 6–9 weeks | Latency/quality across four languages; audio device variety |
| 5 — Quest engine/scenario | 18–32 | 4–6 weeks | Native-language evaluator accuracy and quest fun |
| 6 — Multiplayer/sync | 24–40 | 6–9 weeks | Room capacity/reconnect at real network conditions |
| 7 — Human voice | 16–28 | 4–6 weeks | LiveKit economics, moderation tooling, echo/device issues |
| 8 — More zones/languages | 40–72 | 9–14 weeks | Parallel content capacity and asset reuse efficiency |
| 9 — Hardening/deployment/alpha | 36–60 | 8–11 weeks | Security/pen-test remediation, DR, device matrix coverage |
| **Total** | **~229–393 person-weeks (~53–90 person-months)** | **Roughly 9–15 months to closed alpha with a 6–12 person team and parallel tracks** | Team composition, asset buy-vs-build, and gate outcomes can move this substantially |

**Reading the total:** these ranges are consistent with the illustrative Gantt in Section 5 and should be treated as a capacity check, not a schedule commitment. A smaller 6-person team cannot run every parallel track; it should expect the slower end or reduce alpha scope (for example, English + Kannada + Hindi first, two zones, human voice in invite-only beta). Cross-check actual staffing allocations per phase before approving the next phase.

### 9.2 Cash-cost categories

Do not fix a cash budget before S1–S3 report. Track these categories with owners and gates:

| Category | What drives it | Planning approach | Gate / control |
|---|---|---|---|
| **Team compensation/contractors** | Number of FTE/months, tech-art and localization contractors | Dominant expense; derive from person-week table × blended rate | Phase gate budgets; reforecast monthly |
| **Asset licensing** | Environment kits, characters, animations, audio, custom station art | **Illustrative envelope (not a quote):** prototype/station-first purchases in the low tens of thousands of USD; full alpha content potentially US$25k–150k depending on custom art vs kits. Start with a small S1 allowance and purchase only after visual spike. | Tech-art budget request per batch; legal/provenance sign-off; no bulk buy before G0 |
| **AI/voice variable costs** | Spoken minutes, turns, TTS characters, evaluator calls, LiveKit participant-minutes | Derive from measured cost per turn/session (S2 and S3) × expected alpha usage; add 2–3× headroom for retries and testing. At 20–50 peak concurrent alpha users this should be small relative to team cost, but quotas and alerts are mandatory. | Monthly cost dashboard; spend velocity alert; kill switch/secondary provider |
| **Cloud/infrastructure/CDN** | API/room compute hours, Postgres/Redis, object storage, egress, observability | Managed services at pilot; request committed-use/reserved discounts only after usage is measured (not at Phase 1). CDN egress grows with assets/players. | Monthly provider review; right-size after alpha telemetry |
| **Security/legal** | Pen test, privacy counsel, DPAs, age/voice policy, accessibility audit | Budget before public launch; can be partially deferred to Phase 9 for alpha, but privacy/DPA groundwork starts in Phase 8. Illustrative one-time envelope: low-to-mid tens of thousands of USD, varying widely by firm/scope. | Book pen test at Phase 8; no public launch without privacy/legal sign-off |
| **Device lab/QA** | Reference desktop/GPU, low-end laptop, Mac, headsets, test devices | Buy/borrow during Phase 0–2; a small capital expense that prevents expensive perf surprises | Asset list approved at G0; devices fixed by Phase 2 exit |
| **Contingency** | Hiring slippage, asset rework, vendor issues | Hold a management reserve; release only at gate reviews with scope trade-offs | Product lead approval |

All cash ranges above are **planning boxes for discussion**, not vendor quotes or approved budgets. Replace them with actual quotes after the spikes and staffing plan. The team should set a maximum acceptable cost per completed quest and per monthly active user before alpha; if measured costs exceed it, use the controls in Sections 6 and 8 rather than hoping usage grows out of it.

### 9.3 Unit-economics inputs to measure before launch

- Cost per spoken NPC turn (STT seconds + dialogue tokens + TTS characters + evaluator tokens + retries/fallbacks).
- Cost per completed quest and per 10-minute active session, by language and band.
- LiveKit cost per human-voice participant-minute and per connected user-hour; share of sessions with voice enabled.
- CDN GB per new user (cold load) and per returning user; average session asset egress.
- Room-hour compute cost and cost per peak concurrent player-hour.
- Moderation cost per 1,000 voice hours/reports and response-time staffing.

### 9.4 Decision gates

| Gate | When | Pass condition | If not passing |
|---|---|---|---|
| **G0 — spike decision** | End of Phase 0 | Reference hardware fixed; frame/asset budget credible; Sarvam latency/quality/cost within a path to targets for at least Kannada + English; LiveKit demo works; team roles/gaps known | Narrow visual/zone scope, evaluate alternative renderer/secondary provider, delay language, or stop before large asset spend |
| **G2 — playable foundation** | End of Phase 2 | Browser client moves smoothly on test block at target frame rate on reference device; fallback works; asset pipeline proven; contracts/CI in place | Reduce visual tier/complexity or change renderer before station art production; do not start Phase 3 lock |
| **G3 — station quality** | End of Phase 3 | Station passes visual, performance, load, accessibility, and provenance gates on reference + fallback hardware | Cut nonessential props/density, more chunking/LODs, additional art time or contract support; postpone Phase 8 if needed |
| **G4 — conversation viability** | End of Phase 4 | First-audio p50/p95 and native-quality targets met or credible improvement plan; fallback/degradation works; no provider keys exposed; red-team basics pass | Shorten/simplify turns, change model/provider, narrow languages; do not build multi-zone content until conversation is usable |
| **G5 — game loop proof** | End of Phase 5 | New users complete "Find Your Platform" without help at target rate; evaluator precision/recall meets threshold; evidence cannot be forged; retry/abandon/reconnect work | Fix quest clarity/evaluator/NPC repair before adding zones; consider pausing investment and re-scoping loop |
| **G6 — multiplayer capacity** | End of Phase 6 | 24–40 players in a room hit tick/patch budgets; reconnect/travel/admission chaos tests pass; no ticket replay/overbooking | Lower room cap, optimize replication/room processes, add orchestration capacity; alpha can start smaller but must be honest about cap |
| **G7 — voice readiness** | End of Phase 7 | Opt-in two-browser voice works with usable positional audio/moderation/token security; cost per voice hour known; safety drills pass | Human voice invite-only for alpha or deferred to v1; core loop proceeds without it |
| **G8 — content breadth** | End of Phase 8 | At least two more zones and four launch languages are content-complete and reviewed; all have playtest evidence | Launch alpha with fewer languages/zones; publish what is ready; do not ship unreviewed language content |
| **G9 — alpha release** | End of Phase 9 | Release checklist signed; 1×/2× load, DR restore, pen-test remediation, accessibility, privacy/legal, moderation tabletop all pass | Delay alpha/public launch; run a closed friends-and-family soak or restricted feature set until blockers clear |

---

## 10. Definition of Done and Release Checklist

### 10.1 Definition of Done (for any feature/phase)

A feature is done only when:

- **Behaviour** matches its requirement in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) and the relevant architecture/API contracts; edge/error/empty/loading/reconnect states are implemented, not just the happy path.
- **Tests** exist at the right level: unit tests for rules, contract tests for schemas/provider interfaces, integration tests for service interactions, browser E2E for critical user paths, and performance/security tests where the phase requires them. CI is green and no required gate is waived without a recorded exception.
- **Browser/device evidence** exists for the supported matrix, including WebGPU and WebGL2 fallback where relevant; frame/load/memory budgets are measured before/after.
- **Accessibility and localization**: keyboard/focus/captions/contrast/reduced-motion checks pass; new strings have keys, translations, and native review; fonts render correctly for Kannada and Devanagari.
- **Security/privacy**: authz tests pass; no secrets in client code/logs; new data fields appear in the data inventory/retention policy; consent gates are enforced; untrusted text rendered safely.
- **Observability**: logs/traces/metrics exist for new failure modes; dashboards/alerts updated when needed; no sensitive content in telemetry attributes.
- **Docs/contracts** are updated (OpenAPI, JSON Schemas, ADR if a decision changed); feature flags/kill switches exist for risky/vendor-dependent behaviour; rollback path is documented.
- **Content/licensing**: every asset has a provenance register entry; every quest/NPC card passes schema validation and required review; no placeholders are player-visible.
- **Support/moderation**: known limitations, error states, and user-facing reporting/mute paths are documented for operators and support.

### 10.2 Closed-alpha release checklist

**Build and deploy**

- [ ] Production build is cut from a tagged commit; SBOM, secret scan, dependency audit, and container image scan are clean.
- [ ] Web bundle is deployed to CDN with cache-busting, integrity hashes, strict security headers/CSP, and a tested rollback to the previous atomic build.
- [ ] API, room, AI, and LiveKit configuration are encrypted/managed; signing keys and vendor keys have rotation and break-glass procedures.
- [ ] Room deployment drain/rollback drill completed; API rolling deploy and rollback drill completed; database migration expand/contract plan verified with a backup restore.
- [ ] Feature flags set for alpha cohort: enabled languages/zones/quests, human voice mode (invite/opt-in), AI provider(s), moderation kill switches, quality tiers.

**Quality and performance**

- [ ] Browser matrix smoke passed on reference, mainstream, low-end, Firefox, Safari, and WebGL2 fallback; known unsupported browsers show a clear message.
- [ ] Station cold-load, returning-load, frame time, memory, and bundle budgets pass; no known game-breaking perf regression.
- [ ] Room load at 1× and 2× alpha peak passes; reconnect/travel/seat/ticket replay tests pass; failure injection for AI, LiveKit, Redis, Postgres, and CDN passes or has accepted mitigations.
- [ ] Playwright critical-path suite passes: guest sign-in → enter station → speak to NPC (fixture) → complete quest → reconnect → travel → enable voice/report.
- [ ] Accessibility audit passes (keyboard, screen reader basics, captions, contrast, photosensitivity/reduced motion); localization QA passes for all launch languages.

**Safety, privacy, and legal**

- [ ] Privacy notice, terms, consent flows, age policy, and community rules are published and linked from onboarding/settings.
- [ ] DPAs/terms reviewed for Sarvam, LiveKit, cloud/CDN, observability, and any other processor handling voice/PII; raw mic/LiveKit recording is off by default; retention schedules configured.
- [ ] Account deletion and export workflows tested end-to-end within policy timelines; support contact and incident escalation path are live.
- [ ] Moderation queue and tools tested; report → evidence → sanction/appeal path drilled; voice kill switch and user mute/block/report controls verified.
- [ ] Security review/pen-test critical/high findings resolved or explicitly accepted with compensating controls; authz/ticket/token/prompt-injection regression suite passes.
- [ ] Backup restore/DR drill completed; RPO/RTO targets recorded; monitoring/on-call rota and runbooks live.

**Content and operations**

- [ ] Station, quests, NPCs, UI, safety text, and audio are content-frozen, versioned, and native-speaker reviewed for every enabled language.
- [ ] Every asset in the build has a valid provenance/license entry; no unlicensed/editorial-only/attribution-incomplete asset ships.
- [ ] Alpha cohort onboarding/support plan, feedback form, consent for playtest notes, and known-issues page/support macros are ready.
- [ ] Cost dashboards for AI/voice/CDN/room-hours are live with alert thresholds; spend-cap and provider-fallback playbooks tested.
- [ ] Go/no-go meeting minutes and release sign-off (product, engineering, QA, content, moderation, legal/privacy, security) are recorded with named owners.

---

## 11. Immediate Next Actions

### Next 2 weeks (before Phase 1 kickoff)

1. **Approve ADR baseline** in [ARCHITECTURE_DECISIONS.md](ARCHITECTURE_DECISIONS.md), confirming the browser-only Three.js/WebGPU decision, Colyseus room servers, LiveKit voice, Sarvam-first adapters, and no native client.
2. **Name owners** for the three spikes and schedule them; buy/borrow the reference desktop, one integrated-GPU laptop, one low-end laptop, a Mac, and audio devices.
3. **Start technical-artist and realtime-engineer sourcing**; write short art/realtime test briefs.
4. **Create vendor accounts/sandbox access** for Sarvam and LiveKit; confirm DPAs/pricing/rate limits with sales or official docs; log contacts and assumptions.
5. **Gather station references and style pack**, including signage typography, materials, typical layouts, and a fictional station identity. Do not buy assets in bulk yet.
6. **Set the first content pilot** for Kannada + English station, with native-writer availability confirmed.

### Next 30–60 days (Phase 0 → Phase 1)

7. Run S1 (web visual/asset/frame budget), S2 (Sarvam latency/quality/cost), and S3 (LiveKit browser voice); publish raw measurement reports and a Gate G0 decision memo.
8. Freeze the repository skeleton, CI/CD, content schemas, OpenAPI/WS contract intent, auth spike, and local fake providers so Phase 2+ work can proceed without waiting for vendors.
9. Convert G0 findings into updated phase durations, budgets, asset shortlist, language confidence, and ADR revisit notes; secure approvals and begin Phase 1 work on the approved scope.
10. Start recurring weekly risk/gate review; keep the risk register and decision log current as evidence replaces assumptions.
