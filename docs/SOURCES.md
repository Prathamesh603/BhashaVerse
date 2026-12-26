# Sources

> **Implementation status (2026-12-26):** Added during implementation: HongKongThreejs (https://github.com/imsarah/HongKongThreejs, MIT, commit 972a474), Poly Haven (CC0), Microsoft Rocketbox (MIT), Vinish Locations railway station (CC BY 4.0, https://locations.vinish.dev). See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Research register · Snapshot date: 2026-12-25 · Browser-only Three.js + WebGPU
>
> **Verification note:** This register compiles primary documentation, official license pages, and vendor references used while designing BhashaVerse. Some pages were read during research; others are cited as the canonical starting point for a topic and must be checked before purchase, integration, or launch. Vendor capabilities, prices, rate limits, terms, and license rules change frequently. Do not treat a URL's presence here as a measured benchmark, legal advice, or a current quote. Re-verify the specific page, plan, region, and account terms before committing.
>
> **Audience:** engineers, technical artists, producers, and legal/privacy reviewers. Each section states what the source is used for. For the architecture rationale built on these sources, see [TECH_STACK.md](TECH_STACK.md), [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md), [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md), [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md), [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md), and [ASSET_STRATEGY.md](ASSET_STRATEGY.md).

## 1. Client Rendering and Browser Platform

| Source | URL | Used for | Notes / verification |
|---|---|---|---|
| Three.js documentation | https://threejs.org/docs/ | Renderer, scene graph, loaders, materials, audio, animation APIs | Primary API reference; check the version pinned by the project |
| Three.js WebGPURenderer | https://threejs.org/docs/#api/en/renderers/WebGPURenderer | WebGPU backend selection and renderer behavior | API availability/behavior can change across Three.js releases; pin and test |
| Three.js TSL (Three Shading Language) | https://threejs.org/docs/#api/en/nodes/TSL | Node-based materials/shaders for WebGPURenderer | Verify API and WebGL2 fallback behavior for the pinned release |
| Three.js manual and examples | https://threejs.org/manual/ · https://threejs.org/examples/ | WebGPU examples, glTF/compression/lighting patterns, learning references | Examples are illustrative, not production architecture |
| Vite | https://vite.dev/ | Browser app bundling/dev server/build output | Build/budget behavior checked in project CI |
| MDN WebGPU API | https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API | Browser WebGPU availability, adapters/devices, compatibility context | Browser support varies by OS/browser/hardware; feature-detect at runtime |
| MDN Web Audio API | https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API | AudioContext, audio graph, user-gesture unlock, playback constraints | Verify autoplay and device behavior in target browsers |
| MDN AudioWorkletNode | https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletNode | Low-latency microphone capture processing | Capture/resampling patterns must be tested in Chrome/Edge/Firefox/Safari |
| MDN PannerNode | https://developer.mozilla.org/en-US/docs/Web/API/PannerNode | Positional attenuation of LiveKit participant audio | Client-side spatialization approach; tune with real positions/headsets |
| MDN WebRTC API | https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API | Underlying browser real-time media model | LiveKit SDK wraps signaling/media; verify browser/device behavior |
| MDN WebSockets API | https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API | Browser WebSocket client constraints (headers/subprotocols/message framing) | Browser WebSocket API cannot set arbitrary headers; token goes in protocol message/join option |

## 2. Assets, glTF, Compression, and Fonts

| Source | URL | Used for | Notes / verification |
|---|---|---|---|
| Khronos glTF 2.0 specification | https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html | Runtime asset format, extensions, PBR material model | Verify extensions used by Three.js loader and pipeline |
| Khronos KTX-Software / KTX2 | https://github.com/KhronosGroup/KTX-Software | KTX2/Basis texture creation/tooling | Prefer official releases; test GPU/browser decode path |
| Basis Universal | https://github.com/BinomialLLC/basis_universal | Basis/KTX2 compression pipeline | Version/license review before adoption |
| meshoptimizer | https://github.com/zeux/meshoptimizer | Meshopt geometry compression and simplification tooling | Confirm Three.js loader support/version for chosen extension |
| Draco | https://github.com/google/draco | Alternative geometry compression option | Compare decode time/size vs Meshopt; don't blindly combine compressions |
| glTF-Transform | https://gltf-transform.dev/ | glTF processing/optimization/validation CLI tooling | Validate output against Khronos validator and Three.js loader |
| glTF Validator | https://github.com/KhronosGroup/glTF-Validator | Automated asset validation | Add to asset/CI pipeline |
| Blender Studio | https://studio.blender.org/ | Open-source Blender training/assets and production references | Check individual asset licenses/attribution before reuse |
| Google Noto fonts | https://fonts.google.com/noto | Kannada, Devanagari, and Latin script coverage | Verify font file/feature coverage and app embedding approach |
| SIL Open Font License | https://openfontlicense.org/ | Font licensing terms | Read per-font OFL/Reserved Font Name terms before redistribution/subsetting |
| Poly Haven | https://polyhaven.com/ | CC0 HDRIs/textures/models where stylistically appropriate | Verify each asset's stated license and file size/web suitability |
| ambientCG | https://ambientcg.com/ | CC0 PBR materials/textures | Verify each asset license and convert/resize for web budgets |
| Fab | https://www.fab.com/ | Commercial environment/character/prop marketplace | License is per asset/tier; confirm web/redistribution terms |
| Fab EULA | https://www.fab.com/eula | Fab license terms | Read current EULA and asset-specific terms; not all assets have the same rights |
| Sketchfab licenses | https://sketchfab.com/licenses | Marketplace/download license classes | Free/downloadable assets vary: CC, editorial, attribution, non-commercial, etc.; check each asset |
| CGTrader license | https://www.cgtrader.com/license | Marketplace license terms | Verify web use, seats, redistribution, editorial restrictions per asset |
| TurboSquid license | https://www.turbosquid.com/License | Marketplace license terms | Verify license tier and any editorial/seat restrictions per asset |
| Mixamo FAQ | https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html | Animation/character use terms and account requirements | Terms can change; verify permitted game/web distribution before relying on Mixamo output |
| Reallusion | https://www.reallusion.com/ | Character Creator/actor ecosystem (pipeline consideration) | Character export/license tiers affect allowed use; verify before purchase |
| BlenderKit | https://www.blenderkit.com/ | Blender asset library (commercial/CC0 mix) | Check per-asset license and web export suitability |
| Freesound FAQ | https://freesound.org/help/faq/ | Sound-effect licensing and attribution | Licenses vary per sound (CC0, attribution, non-commercial); verify each file |
| A Sound Effect | https://www.asoundeffect.com/ | Commercial sound packs | Verify license, web/game use, attribution requirements |
| Soundly | https://getsoundly.com/ | Sound library/search tooling | Verify plan/license for game use |
| Boom Library | https://www.boomlibrary.com/ | Commercial sound effects/music | Verify license tier and distribution rights |

**Asset verification rule:** none of the sources above grant blanket rights to "all assets on the site." BhashaVerse must record the exact asset URL, author/vendor, license name/version, invoice/order ID, allowed commercial/web distribution, attribution obligations, modification rights, and evidence of purchase for every shipped asset. Assets with unclear provenance, scraped origin, personal/non-commercial terms, or AI-training/data-use uncertainty are blocked until legal review. See [ASSET_STRATEGY.md](ASSET_STRATEGY.md) for the register and review workflow.

## 3. Realtime Gameplay, Physics, and Audio

| Source | URL | Used for | Notes / verification |
|---|---|---|---|
| Colyseus documentation | https://docs.colyseus.io/ | Room lifecycle, state schemas, matchmaking, client/server SDKs, deployment model | Pin compatible Colyseus/schema versions across client/room server; verify API for chosen release |
| Rapier documentation | https://rapier.rs/docs/ | 3D physics, character controller, raycasts, WASM usage in browser and Node | Confirm JS/WASM build/version and license before adoption; test server/client parity |
| MDN Web Audio API / PannerNode | https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API · https://developer.mozilla.org/en-US/docs/Web/API/PannerNode | Human-voice spatialization and playback | Panner behavior depends on listener/position updates; benchmark audio path |
| LiveKit documentation | https://docs.livekit.io/ | Rooms, tokens, participants, admin APIs, self-hosting, webhooks, client SDKs | Primary source for LiveKit integration decisions; verify current API/pricing/terms |
| LiveKit JavaScript client SDK | https://docs.livekit.io/client-sdk-js/ | Browser join/publish/subscribe and participant APIs | Use current SDK docs; test browser/device compatibility |
| LiveKit pricing | https://livekit.io/pricing | Cost input for LiveKit Cloud planning | Public pricing is an input, not a quote; re-verify before budgeting |
| LiveKit self-hosting docs | https://docs.livekit.io/home/self-hosting/ | Self-host evaluation and operational requirements | Verify deployment/region/DPA/cost before selecting self-host |
| Sarvam AI documentation | https://docs.sarvam.ai/ | STT/LLM/TTS provider APIs, models, limits | Primary vendor reference; record model names/versions used |
| Sarvam realtime STT WebSocket | https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws | Saaras v4 realtime streaming STT endpoint/parameters | Verify auth, endpoint path, audio format, VAD/endpointing, limits for current API |
| Sarvam chat completions | https://docs.sarvam.ai/api/token-factory/chat-completions | `sarvam-105b-conversations` dialogue requests (OpenAI-compatible `/v2/chat/completions`) | Confirm base URL/path, streaming fields, limits, model IDs |
| Sarvam-105B model page | https://docs.sarvam.ai/api/token-factory/models/sarvam-105b | Model capability/context reference for dialogue/evaluator | Verify context limits, pricing, structured output support and terms |
| Sarvam Bulbul model guide | https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul | `bulbul:v4-flash` TTS voices/languages/limits/streaming options | Verify available speakers, output formats, language coverage, limits |
| Sarvam pricing | https://docs.sarvam.ai/api/getting-started/pricing | Cost-rate input for STT/LLM/TTS planning | Re-verify; public list price may differ from commercial agreement |
| Sarvam rate limits | https://docs.sarvam.ai/api/getting-started/rate-limits | Concurrency/throughput planning and quota design | Re-verify plan-specific limits before launch |
| OpenTelemetry documentation | https://opentelemetry.io/docs/ | Traces, metrics, logs across browser/platform/rooms/providers | Instrumentation choices should be tested for overhead and PII redaction |

**Realtime verification rules:** exact Colyseus room/schema/RPC behavior, Rapier version parity, WebKit/Safari/WebGPU support, LiveKit participant-minute pricing, and Sarvam latency/concurrency/quality are assumptions until spikes S1–S3 and G6/G7 provide measured evidence.

## 4. Backend, Data, and API Standards

| Source | URL | Used for | Notes / verification |
|---|---|---|---|
| FastAPI documentation | https://fastapi.tiangolo.com/ | API framework, Pydantic schemas, async endpoints, WebSocket support | Confirm pinned version, deployment server, and WebSocket behavior |
| Python 3.12 documentation | https://docs.python.org/3.12/ | Runtime baseline and asyncio/typing features | Align container/runtime version; dependency compatibility review |
| PostgreSQL documentation | https://www.postgresql.org/docs/ | Transactions, indexes, constraints, JSONB, PITR/backup operational concepts | Version/features depend on managed provider; verify current plan features |
| Redis documentation | https://redis.io/docs/latest/ | Atomic counters/TTLs, data structures, persistence/eviction behavior | Managed Redis may differ in available commands/persistence; test Lua/atomic patterns |
| Alembic documentation | https://alembic.sqlalchemy.org/ | SQL schema migrations | Ensure migrations are tested on production-like snapshots |
| JSON Schema | https://json-schema.org/ | Content contract validation (quests, NPC cards, localization, WS schemas) | Pick a draft version and pin validator implementation |
| OpenAPI Specification | https://spec.openapis.org/oas/latest.html | REST contract source for generated schemas/examples | Freeze contract version in Phase 1; CI checks changes |
| RFC 9457 (Problem Details for HTTP APIs) | https://www.rfc-editor.org/rfc/rfc9457 | Error response shape | Add stable application codes and request IDs on top of the standard fields |
| OWASP API Security Top 10 | https://owasp.org/www-project-api-security/ | API threat model/checklist (authz, object ownership, rate limits) | Use alongside ASVS/WSTG; not a substitute for service-specific threat modeling |
| Docker documentation | https://docs.docker.com/ | Container build/runtime conventions | Pin base images/digests and scan images in CI |
| Terraform documentation | https://developer.hashicorp.com/terraform/docs | Infrastructure-as-code approach for environments | Exact cloud provider docs are added when provider/region is chosen in Phase 1 |

**Deployment/cloud provider docs:** BhashaVerse has not selected a cloud provider, managed container service, or India region at the time of this snapshot. Add the chosen provider's official region, container, managed PostgreSQL/Redis, object storage, CDN, WAF, and PITR docs to this register at Phase 1 before writing Terraform. Do not assume service availability or pricing from memory.

## 5. Security, Privacy, and Legal

| Source | URL | Used for | Notes / verification |
|---|---|---|---|
| OWASP ASVS | https://owasp.org/www-project-application-security-verification-standard/ | Application security verification baseline/controls | Map relevant L2-style controls into Phase 1/9 checklists; verify ASVS version |
| OWASP WSTG | https://owasp.org/www-project-web-security-testing-guide/ | Web security test cases (auth, session, input, access control) | Use for test planning and pen-test scoping |
| OWASP Top 10 | https://owasp.org/www-project-top-ten/ | Common web application risks | Baseline awareness; pair with ASVS/API Top 10 |
| OWASP Top 10 for LLM Applications | https://owasp.org/www-project-top-10-for-large-language-model-applications/ | Prompt injection, data leakage, model abuse risk categories | Use to derive AI red-team/golden tests; not a complete safety program |
| OWASP Cheat Sheet Series | https://cheatsheetseries.owasp.org/ | CSP, XSS, CSRF, session management, token storage guidance | Read specific cheat sheets during implementation; verify current recommendations |
| MDN Web Security | https://developer.mozilla.org/en-US/docs/Web/Security | Browser security headers, CSP, CORS, CSRF, mixed content basics | Browser behavior varies; test in target browsers |
| MDN Content Security Policy | https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP | Strict CSP design for the static app/API | CSP must fit Three.js/WASM/worker/audio needs; no unsafe-inline for user content |
| MDN Trusted Types API | https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API | DOM XSS hardening where supported | Browser support varies; apply as defense-in-depth with React escaping |
| India Code (official statutes portal) | https://www.indiacode.nic.in/ | Locating the Digital Personal Data Protection Act, 2023 and related statutes | Use official text; legal counsel interprets obligations |
| Ministry of Electronics and Information Technology (MeitY) | https://www.meity.gov.in/ | Official notifications/rules and DPDP implementation materials | Verify current rules/notifications; do not rely on summaries |
| India DPDP Act 2023 | Search official India Code/MeitY pages for "Digital Personal Data Protection Act, 2023" | Consent, purpose limitation, data-principal rights, breach/retention obligations | Legal review required; this is a source pointer, not a legal opinion |
| CERT-In | https://www.cert-in.org.in/ | Incident reporting/cyber-security directions where applicable | Confirm current directions/obligations with legal/security counsel |

**Privacy/legal note:** child/minor consent, age gating, voice data processing, vendor DPAs, international subprocessors, retention, and incident reporting require India-qualified legal review before public launch. The DPDP Act and rules may change; the launch checklist must record the exact policy/version reviewed and the date.

## 6. Product and Market References

Product decisions in this repository are based on user personas and assumptions to validate through playtests, not on a single market report. Where external market context is needed later, use current primary sources from:

| Source | URL | Use |
|---|---|---|
| India Code / MeitY | https://www.indiacode.nic.in/ · https://www.meity.gov.in/ | Official policy/language/education/digital governance context if needed for launch |
| Ministry of Education (India) | https://www.education.gov.in/ | Official language/education policy context if cited in product reports |
| Sarvam AI | https://docs.sarvam.ai/ | Vendor-stated Indian-language model capabilities/limits |
| LiveKit | https://livekit.io/ | Vendor product/pricing/reference architectures |
| Colyseus | https://docs.colyseus.io/ | Realtime framework capabilities and examples |

**Avoid:** citing unattributed blog summaries for language-learning efficacy, market size, or competitor claims. If product research needs those claims, record the original report/source, publication date, methodology, and whether it applies to Indian-language learners.

## 7. Source-to-Decision Map

| Architecture decision | Primary sources | Validation needed |
|---|---|---|
| Browser-only + Three.js/WebGPU (ADR-001/002/003) | Three.js docs, MDN WebGPU/Web Audio, Vite; asset/glTF tooling | S1/G2: visual bar, frame rate, load/memory on real browsers; WebGL2 parity |
| GLB/KTX2/chunked assets (ADR-011) | glTF spec, KTX-Software, meshoptimizer, glTF-Transform/Validator, asset marketplaces/licenses | Asset budgets, import pipeline tests, provenance audit; no unlicensed content |
| Rapier physics (ADR-004) | Rapier docs; Three.js | Client/server controller parity, CPU per room, stair/collision quality |
| Colyseus rooms + tickets (ADR-005/013) | Colyseus docs; WebSocket API; PostgreSQL/Redis docs | Join/reconnect/travel chaos, room tick/patch at 24–40 players, Redis fail-closed behavior |
| FastAPI + Postgres/Redis/outbox (ADR-006/007/017) | FastAPI, Python, PostgreSQL, Redis, Alembic, RFC 9457, OpenAPI | Migration/rollback, ledger reconciliation, outbox retry, API contract tests |
| Sarvam-first + secondary provider (ADR-008/010) | Sarvam docs/pricing/rate limits; OWASP LLM Top 10 | S2/G4: latency, native quality, cost, prompt-injection red team, secondary contract tests |
| LiveKit human voice (ADR-009) | LiveKit docs/pricing/self-hosting, MDN WebRTC/PannerNode | S3/G7: India latency/audio quality, positional panner, moderation, cost/DPA |
| Server-authoritative quests (ADR-010/014) | JSON Schema, PostgreSQL; product/quest docs | Evidence forgery tests, evaluator golden sets, version pinning |
| Privacy/moderation (ADR-015/016) | OWASP, MDN Web Security, DPDP/MeitY/India Code; vendor DPAs | Legal review, deletion/export drills, report/moderation tabletop, pen test |
| Deployment/observability (ADR-012) | OpenTelemetry, Docker, Terraform; provider docs TBD | 1×/2× load, DR restore, cost dashboards, room drain/rollback |

## 8. Research Verification Checklist

Use this checklist when a doc, vendor, or asset source is added or changed:

- [ ] **Snapshot date and versions recorded:** page URL, access date, model/API/SDK version, pricing/plan, and account/region context.
- [ ] **Capability vs assumption separated:** mark "verified in docs" vs "must test in spike/gate"; do not turn docs into benchmarks.
- [ ] **Pricing/rate limits re-verified:** public list pages are planning inputs; get written quotes/terms for commercial commitments.
- [ ] **Terms/DPA reviewed:** data use/training, retention, residency, subprocessors, deletion, security, incident notice, and AI output/voice rights are checked by legal/privacy.
- [ ] **License/provenance captured per asset:** source URL, author, license version, invoice/order, allowed web/commercial distribution, attribution, modification rights, and any editorial/seat/engine restrictions.
- [ ] **Security tested:** auth/token/ticket/prompt-injection/CSP findings have test evidence and owners; official docs are starting points, not proof of our implementation.
- [ ] **Accessibility/localization tested:** Indic-script rendering, captions, keyboard, contrast, and screen-reader behavior are validated, not assumed from language support lists.
- [ ] **Measurements replace hypotheses:** update the relevant doc and ADR revisit note after S1–S3 or any gate; keep historical assumptions visibly superseded instead of silently overwriting evidence.
- [ ] **Unsupported/unknown items flagged:** if a URL is unreachable, a region/feature is unconfirmed, or a license is unclear, write that in the doc/decision log and block the dependent action.

## 9. Sources That Are Deliberately Not Used as Authority

- Random SEO listicles, unsourced "best language app" comparisons, and vendor marketing claims without methodology.
- Scraped asset repositories, game-rip sites, or files with no author/license/provenance.
- Blog posts that claim current pricing, browser support, or vendor limits; use official vendor pages and test results instead.
- Generic AI-generated legal summaries; use official statutes/rules and qualified counsel.
- Undated benchmark charts or performance claims from another game/stack; measure BhashaVerse's own scenes on its fixed reference hardware.

## 10. Open Research Items

1. Exact Sarvam API contract details (auth headers, streaming event schemas, TTS output encoding, per-plan concurrency/rate limits, model deprecation policy) and current S2 quality/cost/latency evidence.
2. Exact LiveKit Cloud India region latency, plan pricing/participant-minute tiers, DPA/subprocessor terms, webhook schemas, and self-host resource requirements.
3. Current browser support and performance for Three.js WebGPURenderer/TSL on target Chrome/Edge/Firefox/Safari versions; fix the reference hardware and matrix after S1/G2.
4. Chosen cloud provider, India region, managed container/Postgres/Redis/CDN services, WAF/observability plan; add official docs to this register at Phase 1.
5. Legal review of DPDP Act/rules, child/minor policy, voice consent, vendor DPAs, and incident-reporting duties.
6. Per-asset license review for every purchased/downloaded kit, character, animation, texture, sound, font, and TTS voice; record in the provenance register before shipping.
7. Final identity provider/auth topology and threat model (ADR-018) with current OWASP guidance and browser cookie/CORS behavior tests.
