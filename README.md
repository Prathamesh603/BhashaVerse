# BhashaVerse — Speak Your Way Through the World

> **Status:** Architecture and planning baseline. No game code, scenes, or assets are included in this repository yet.
> **Research snapshot:** 2026-12-25. Vendor capabilities, prices, and licenses must be re-verified before purchase or production use.

BhashaVerse is a realistic 3D multiplayer language-immersion platform. Instead of teaching a language through lessons, it places learners in a believable city where they must speak the target language to get things done: buy a ticket, find a platform, order food, ask for a doctor, attend an interview, or bargain in a market. AI-powered NPCs respond in natural speech, and real players practicing the same language share the same world.

## Product Principles

1. **Communication is the game loop.** Progress comes from successful real-world-style interactions, not vocabulary drills.
2. **One polished place beats an empty city.** The first release target is a small, dense, convincing railway-station experience in Kannada and English, followed by Hindi and Marathi.
3. **Realism is a product requirement.** The target look is grounded contemporary urban India: correct scale, PBR materials, realistic lighting, dressed interiors, bilingual signage, ambient sound, and believable NPC behaviour.
4. **Buy and adapt assets before building from scratch.** Ready-made licensed environment kits, characters, animations, and audio are the default. Custom work fills gaps and unifies style.
5. **AI is a supplier, not the product core.** Quest state, progression, permissions, and world truth stay in deterministic game/platform code. AI providers are replaceable adapters.
6. **Human voice is not an LLM feature.** Real-player voice is a separate real-time communication pipeline from AI NPC conversation.
7. **Desktop first.** Realistic UE5 visuals and WebRTC/voice integration make a high-fidelity browser or mobile launch a separate product bet, not an MVP shortcut.

## Initial Scope

- **Languages:** English (`en-IN`), Hindi (`hi-IN`), Kannada (`kn-IN`), Marathi (`mr-IN`). Architecture supports adding Indian languages through data packs.
- **First world:** Bengaluru, with the Railway Station as the first playable zone.
- **Later city zones:** Hospital, Office Complex, Café and Restaurant, Shopping Market, Bus Station, Residential Area, Government Office.
- **Platform:** Windows PC first (Epic Games Store / Steam or direct installer); Linux dedicated servers. Browser and mobile are explicitly out of MVP scope.
- **Core loop:** Select language and level → enter language-specific city shard → explore → talk to NPCs by voice → complete communication quests → earn progression → meet and talk with real players → move to another zone.

## What Is Being Built

```mermaid
flowchart LR
    subgraph Client["UE5 Windows Client"]
        UI["Menus / HUD"]
        World["3D City + Avatar"]
        Mic["Mic capture / playback"]
    end

    subgraph Realtime["Real-time layer"]
        Zone["UE5 Dedicated Zone Servers"]
        HumanVoice["Managed positional voice"]
    end

    subgraph Platform["Platform + AI (FastAPI)"]
        API["Identity, Worlds, Sessions, Quests, Progression"]
        AI["AI Orchestrator: STT → Dialogue → TTS"]
        Data["PostgreSQL · Redis · Object Storage"]
    end

    subgraph Vendors["External providers"]
        Sarvam["Sarvam AI: Saaras · Sarvam 105B · Bulbul"]
        Voice["Voice vendor / WebRTC"]
    end

    UI --> API
    World <-->|"replication"| Zone
    Mic <-->|"WebSocket audio"| AI
    Mic <-->|"voice channel"| HumanVoice
    API --> Data
    Zone --> API
    AI --> Sarvam
    HumanVoice --> Voice
    API --> HumanVoice
```

See [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) for the complete architecture and all Mermaid diagrams.

## Recommended Stack

| Layer | Recommendation | Why |
|---|---|---|
| Game client | **Unreal Engine 5**, Windows PC, C++ with Blueprints for content wiring | Best fit for realistic Lumen/Nanite environments, World Partition streaming, and a large realistic asset ecosystem. |
| Dedicated game servers | **UE5 dedicated servers** in Linux containers | Authoritative movement and NPC state using UE replication; avoids duplicating real-time gameplay in a second framework. |
| Platform API | **Python 3.12 + FastAPI**, modular monolith | Fast delivery, strong AI/audio ecosystem, async WebSockets, typed schemas. |
| AI orchestration | Same codebase as platform at first, separate deployable when load requires it | Keeps AI latency, scaling, and failure isolation independent without premature microservices. |
| AI providers | **Sarvam-first adapters**: `saaras:v4`, `sarvam-105b-conversations`, `bulbul:v4-flash` | Strong Indian-language STT/LLM/TTS stack; provider interfaces allow alternatives. |
| Human voice | **Vivox Unreal SDK** for v1 positional channels, behind a `HumanVoiceProvider` boundary | Native Unreal plugin, managed 3D positional channels, access tokens, moderation hooks. LiveKit is the evaluated open alternative. |
| Durable data | **PostgreSQL** | Transactional consistency for identities, quests, progression, purchases, moderation. |
| Ephemeral data | **Redis** | Session reservations, presence, rate limits, matchmaking queues, leaderboards, idempotency. |
| Assets and media | **S3-compatible object storage + CDN** | Large game builds, optional audio clips, content patches, signing and regional delivery. |
| Infrastructure | **Docker**; managed container hosting in India region for pilot; Kubernetes/Agones only at measured scale triggers | Low operational overhead at pilot scale; clear path to game-server orchestration later. |
| Observability | **OpenTelemetry** instrumented services + metrics/logs/traces backend | One trace across API, AI providers, voice, and zone servers. |

Full comparison and rejected alternatives: [docs/TECH_STACK.md](docs/TECH_STACK.md).

## Repository Structure

```text
bhashaverse/
├── README.md
├── docs/                        # Architecture, product, operations, and decisions
├── apps/
│   └── game/                    # Unreal Engine 5 project (client + dedicated server targets)
├── services/
│   └── platform/                # FastAPI modular monolith (platform + AI orchestration)
├── contracts/                   # OpenAPI, JSON Schemas, event schemas, generated DTOs
├── content/                     # Data-driven NPC, quest, world, localization definitions
├── infra/                       # Docker, compose, Terraform, game-server images, deployment
├── tools/                       # Content validators, load simulators, asset pipeline scripts
└── tests/                       # Cross-service integration, end-to-end, load, security tests
```

Details and directory responsibilities: [docs/SYSTEM_ARCHITECTURE.md#repository-architecture](docs/SYSTEM_ARCHITECTURE.md#repository-architecture).

## Documentation Map

| Document | What it covers |
|---|---|
| [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) | Personas, journeys, functional and non-functional requirements, success measures |
| [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) | Components, communication patterns, repository structure, all architecture diagrams |
| [docs/TECH_STACK.md](docs/TECH_STACK.md) | Engine, backend, realtime, data, infrastructure comparisons and recommendations |
| [docs/GAME_WORLD_DESIGN.md](docs/GAME_WORLD_DESIGN.md) | City composition, zones, streaming, scene management, visual rules |
| [docs/ASSET_STRATEGY.md](docs/ASSET_STRATEGY.md) | Marketplaces, candidate packs, licenses, formats, cohesion and optimization |
| [docs/AI_CONVERSATION_ARCHITECTURE.md](docs/AI_CONVERSATION_ARCHITECTURE.md) | Sarvam integration, speech pipeline, context, state, latency, cost, fallback |
| [docs/MULTIPLAYER_ARCHITECTURE.md](docs/MULTIPLAYER_ARCHITECTURE.md) | Shards, matchmaking, movement sync, reconnection, human voice |
| [docs/QUEST_ENGINE.md](docs/QUEST_ENGINE.md) | Quest definitions, evidence, evaluation, progression, language reuse |
| [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) | Entities, relationships, schemas, retention, consistency |
| [docs/API_DESIGN.md](docs/API_DESIGN.md) | REST endpoints, WebSocket protocols, tickets, error model |
| [docs/SECURITY_AND_PRIVACY.md](docs/SECURITY_AND_PRIVACY.md) | Auth, trust boundaries, prompt injection, moderation, voice privacy |
| [docs/DEPLOYMENT_ARCHITECTURE.md](docs/DEPLOYMENT_ARCHITECTURE.md) | Environments, hosting, scaling triggers, observability, cost ranges |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | Phases, deliverables, dependencies, risks, completion criteria |
| [docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md) | Key decisions, alternatives, trade-offs, revisit triggers |
| [docs/SOURCES.md](docs/SOURCES.md) | Primary documentation and license references checked during research |

## Delivery Roadmap at a Glance

| Phase | Focus | Exit condition |
|---|---|---|
| 1 | Architecture and technical foundation | Monorepo skeleton, contracts, auth, CI, content schemas, ADRs approved |
| 2 | Basic 3D world and player movement | One player explores a test station block with acceptable frame rate and feel |
| 3 | Railway station environment | Station zone is visually cohesive, streamed, dressed, and navigable |
| 4 | NPC conversation and Sarvam integration | A player can hold a voice conversation with one station NPC end-to-end |
| 5 | Quest engine and scenario progression | "Find Your Platform" completes reliably from speech evidence and world actions |
| 6 | Multiplayer players and synchronization | Multiple players share the station, see each other, and reconnect cleanly |
| 7 | Human voice communication | Opt-in positional player voice works and is moderated/reportable |
| 8 | Additional locations and languages | At least two more zones and all four launch languages content-complete |
| 9 | Optimization, testing, deployment | Closed alpha runs on production infrastructure with observability and cost controls |

Detailed gates, risks, and dependencies: [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md).

## Current Assumptions

- Small multidisciplinary team (roughly 6–12 people) with Unreal, backend, technical art, and AI/ML capability; part-time moderation and legal review.
- No existing infrastructure, accounts, or content exist in this repository.
- Budget is not fixed in this plan. Cost ranges in the deployment document are planning envelopes, not quotes.
- Vendor pricing and rate limits in this document are public list values at the research snapshot; enterprise terms must be negotiated.
- The product is not a replacement for formal language certification. It is an immersion and speaking-confidence product.

## Next Steps Before Implementation

1. Approve the architecture decisions in [docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md), especially desktop-first, zone-server travel, Vivox-first human voice, and no Kubernetes at pilot.
2. Run three time-boxed spikes described in the roadmap: asset/visual quality test, Sarvam speech latency and cost test, and UE voice integration test.
3. Freeze version 1 contracts for auth, session tickets, conversation WebSocket messages, and quest evidence.
4. Recruit or contract a technical artist with Indian urban environment experience, and a backend/AI engineer comfortable with voice pipelines.
