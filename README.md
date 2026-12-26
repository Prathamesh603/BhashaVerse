# BhashaVerse — Speak Your Way Through the World

> **Status:** Playable browser demo (city and railway station). Voice, AI NPCs, quests and multiplayer are not built yet.
> **Built by:** Satyam Tiwari
> **Research snapshot:** 2026-12-25. Vendor capabilities, prices, and licenses must be re-verified before purchase or production use.
> **Platform:** Browser-only web game built with **Three.js + WebGPU**, served from the web.

BhashaVerse is a realistic 3D multiplayer language-immersion game that runs in the browser. Instead of teaching through lessons, it places learners in a believable city where they must speak the target language to get things done: buy a ticket, find a platform, order food, ask for a doctor, attend an interview, or bargain in a market. AI-powered NPCs respond in natural speech, and real players practicing the same language share the same world.

## Install

Requirements:

- Node.js 22 or newer (includes npm)
- Git
- Google Chrome (used to run the game, convert station characters during setup, and run the browser test)
- Internet connection for the first setup (station assets are downloaded, not stored in Git)

```bash
git clone https://github.com/Prathamesh603/BhashaVerse.git
cd BhashaVerse
git switch feat/city-station
npm run setup
```

`npm run setup` installs both apps and builds the station assets. It takes a few minutes.

## Run

```bash
npm run dev
```

Open http://localhost:5173/. Ports 5173, 5175 and 5176 must be free. The first load of the city can take up to a minute.

For a production build:

```bash
npm run build
npm run preview
```

## Test

```bash
npm test            # unit tests, a few seconds, no browser
npm run test:e2e    # build, then full walkthrough in headless Chrome
```

Stop `npm run dev` before `npm run test:e2e`, because both use port 5173. Screenshots are written to `apps/web/results/`.
All cases, including manual checks, are listed in [docs/TEST_CASES.md](docs/TEST_CASES.md).

## Test the Game Yourself

Run `npm run dev`, open http://localhost:5173/ and wait for the city to load. Then follow the steps in order.

### City controls

| Key | Action |
| --- | --- |
| Click | Capture the mouse. Do this first |
| Mouse | Look around |
| `W` `A` `S` `D` | Walk |
| `Shift` or `Caps Lock` | Run |
| `Space` | Jump (handbrake in a vehicle) |
| `E` | Get on or off a bike or car |
| `C` | Change camera while driving |
| `H` | Horn |
| `Q` | Car radio |
| `R` | Put the vehicle back on the road |
| `M` | Open or close the map |
| `N`, `Shift`+`N` | Hide the small map; keep north at the top |
| `1`-`9` | Jump to a location |
| `F` | Enter the railway station (at its door) |
| `U` | Mute or unmute |
| `Esc` | Release the mouse, close the map |

### Station controls

| Key | Action |
| --- | --- |
| Click | Capture the mouse |
| `W` `A` `S` `D`, mouse | Walk and look |
| `Shift` / `Space` / `C` | Run / jump / crouch |
| `E` | Talk to a person |
| `M` | Station map |
| `V` | First or third person |
| `R` | Go back to the start point |
| `F` | Exit to the city (back of the concourse) |
| `Esc` | Pause menu: graphics, mouse sensitivity, volume, exit to city |

### Step-by-step check

| # | Do this | You should see |
| --- | --- | --- |
| 1 | Open the game | You stand on a footpath in Mallige Circle; signs in Kannada, Hindi and English |
| 2 | Click, move the mouse, walk with `WASD` | View turns and you move |
| 3 | Run with `Shift`, jump with `Space` | Faster movement; a jump |
| 4 | Walk into a wall or railing | You stop; you do not pass through |
| 5 | Press `M`, click "Railway Station", press `M` | A yellow route on the map, then an arrow and distance at the top |
| 6 | Walk forward about 20 m to the red station board | "Press F to enter the Railway Station" |
| 7 | Press `F` | Loading screen, then the station; click "Enter the concourse" |
| 8 | Walk around: ticket counter, information desk, platforms | A train and people; the area name changes at the top |
| 9 | Stand near a person and press `E` | Dialogue in three languages, marked as mock |
| 10 | Press `M`, `V`, `C`, `Esc` | Station map, third person, crouch, pause menu |
| 11 | Walk back to the station name board and press `F` | You return to the city beside the station door |
| 12 | Repeat steps 7 and 11 | Same result every time |
| 13 | Press `1` to `9` one at a time | You jump to each location |
| 14 | Stand beside a vehicle, press `E`, drive, press `E` again | You drive on the left side of the road |
| 15 | Reload the page | You start at the plaza again |

If graphics are slow, add `?quality=low` to the address.
To report a problem, note the step number, what happened, your browser and your graphics card.

Known: third person (`V`) does nothing in the city, and only the station can be entered.

## What Works Today

- City with Kannada, Hindi and English signs, traffic on the left, vehicles you can drive, and nine registered locations.
- Railway station with concourse, ticket hall, platforms, footbridge, people and mock dialogue.
- City and station run from one launch and share settings and return position.

## Known Limits

- About 27-33 FPS in the city on Intel Iris Xe at 1080p medium; some spots are below 30.
- The city renders with WebGL2 only (pending decision A-03). The station uses WebGPU with WebGL2 fallback.
- Only the station has an interior. People are placeholders. Indian-language text needs native review.

Details: [docs/PART_03_STATUS.md](docs/PART_03_STATUS.md). The sections below describe the **planned** product.

## Credits and Licences

- City base: [HongKongThreejs](https://github.com/imsarah/HongKongThreejs), MIT, Copyright (c) 2026 Prasenjit (StarKnightt). See [apps/city/UPSTREAM.md](apps/city/UPSTREAM.md).
- Station base model: [Vinish Locations](https://locations.vinish.dev), CC BY 4.0.
- Textures and props: [Poly Haven](https://polyhaven.com), CC0. Station characters: Microsoft Rocketbox, MIT.

## Product Principles

1. **Communication is the game loop.** Progress comes from successful real-world-style interactions, not vocabulary drills.
2. **One polished place beats an empty city.** The first release target is a small, dense, convincing railway-station experience in Kannada and English, followed by Hindi and Marathi.
3. **Realism is a product requirement.** The target look is grounded contemporary urban India: correct scale, PBR materials, baked and real-time lighting, bilingual signage, ambient sound, and believable NPC behaviour.
4. **Buy and adapt assets before building from scratch.** Web-ready licensed environment kits, characters, animations, and audio are the default. Custom work fills gaps and unifies style.
5. **AI is a supplier, not the product core.** Quest state, progression, permissions, and world truth stay in deterministic game/platform code. AI providers are replaceable adapters.
6. **Human voice is not an LLM feature.** Real-player voice uses a separate WebRTC voice pipeline from AI NPC conversation.
7. **No install, no native client.** The entire game is a website. Rendering runs client-side in the browser; servers own truth, audio orchestration, and persistence.

## Initial Scope

- **Languages:** English (`en-IN`), Hindi (`hi-IN`), Kannada (`kn-IN`), Marathi (`mr-IN`). Architecture supports adding Indian languages through data packs.
- **First world:** Bengaluru, with the Railway Station as the first playable zone.
- **Later city zones:** Hospital, Office Complex, Café and Restaurant, Shopping Market, Bus Station, Residential Area, Government Office.
- **Client platform:** Desktop browsers with WebGPU (Chrome/Edge first, then Firefox/Safari where supported), with a WebGL2 fallback path. Mobile and VR are out of MVP scope.
- **Core loop:** Select language and level → enter language-specific city shard → explore → talk to NPCs by voice → complete communication quests → earn progression → meet and talk with real players → move to another zone.

## What Is Being Built

```mermaid
flowchart LR
    subgraph Browser["Browser client — Three.js + WebGPU"]
        UI["DOM UI / HUD / captions"]
        Scene["Three.js scene + PBR world"]
        Audio["Web Audio + mic capture"]
    end

    subgraph Realtime["Realtime services"]
        Rooms["Colyseus zone rooms<br/>Node.js + TypeScript"]
        Voice["LiveKit WebRTC<br/>human positional voice"]
    end

    subgraph Platform["FastAPI platform + AI"]
        API["Identity, worlds, sessions, quests, progression"]
        AI["AI gateway: STT → Dialogue → TTS"]
        Data["PostgreSQL · Redis · Object storage"]
    end

    subgraph Vendors["External providers"]
        Sarvam["Sarvam AI: Saaras v4 · Sarvam 105B · Bulbul v4 Flash"]
        LiveKit["LiveKit Cloud or self-hosted SFU"]
    end

    UI --> API
    Scene <-->|"WebSocket state sync"| Rooms
    Audio <-->|"WebSocket audio"| AI
    Audio <-->|"WebRTC voice"| Voice
    API --> Data
    Rooms --> API
    AI --> Sarvam
    Voice --> LiveKit
    API --> LiveKit
```

See [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) for the complete architecture and diagrams.

## Recommended Stack

| Layer | Recommendation | Why |
|---|---|---|
| Game client | **Three.js + WebGPU** (`WebGPURenderer` + TSL), TypeScript, Vite; WebGL2 fallback | Browser-native realistic 3D; no install; active PBR/GPU ecosystem; full control over the render loop. |
| UI/HUD | **DOM + React/TypeScript** | Accessible menus, captions, localization, and forms are easier and more reliable in DOM than in-canvas UI. |
| Physics | **Rapier 3D (WASM)** on client and Node server | Fast, deterministic-friendly rigid bodies/raycasts/character controller; usable in browser and headless Node. |
| Realtime gameplay | **Node.js + TypeScript + Colyseus**, authoritative zone rooms over WebSocket | Fits a social world with room-based state sync, schemas, matchmaking, and browser-native transport. |
| Platform API | **Python 3.12 + FastAPI**, modular monolith | Strong AI/audio ecosystem, async APIs, typed schemas; owns durable game truth. |
| AI orchestration | Same FastAPI deployable at pilot; AI gateway split when measured | Keeps latency, scaling, and failures independent without premature services. |
| AI providers | **Sarvam-first adapters**: `saaras:v4`, `sarvam-105b-conversations`, `bulbul:v4-flash` | Strong Indian-language STT/LLM/TTS stack; provider interfaces allow alternatives. |
| Human voice | **LiveKit** WebRTC behind a `HumanVoiceProvider` boundary | Browser-native WebRTC, managed or self-hosted SFU, token auth, room admin APIs; client-side positional audio via Web Audio. |
| Durable data | **PostgreSQL** | Transactional consistency for identities, quests, progression, purchases, moderation. |
| Ephemeral data | **Redis** | Seat reservations, presence, rate limits, queues, leaderboards, idempotency. |
| Assets and media | **Static CDN + S3-compatible object storage** | GLB chunks, KTX2 textures, audio, app bundles, content patches, exports, optional evidence. |
| Infrastructure | **Docker**; CDN + managed containers/VMs in India region; no Kubernetes at pilot | Low operational overhead; realtime rooms are lightweight Node processes that can scale horizontally. |
| Observability | **OpenTelemetry** instrumented services + metrics/logs/traces backend | One trace across API, AI providers, room servers, and client telemetry. |

Full comparison and rejected alternatives: [docs/TECH_STACK.md](docs/TECH_STACK.md).

## Repository Structure

```text
apps/
  city/      # city zone (JavaScript, Three.js WebGL2)
  web/       # station zone (TypeScript, Three.js WebGPU, React HUD, Rapier)
  shared/    # session state and zone transitions
  game.mjs   # one launch for dev, build and preview
tests/       # unit tests
docs/        # product, architecture and status documents
```

The planned full layout (services, contracts, content, infra) is in [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md#6-repository-architecture).

## Documentation Map

| Document | What it covers |
|---|---|
| [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) | Personas, journeys, functional and non-functional requirements, success measures |
| [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) | Components, communication patterns, repository structure, all architecture diagrams |
| [docs/TECH_STACK.md](docs/TECH_STACK.md) | Three.js/WebGPU, realtime, backend, data, voice, infrastructure comparisons |
| [docs/GAME_WORLD_DESIGN.md](docs/GAME_WORLD_DESIGN.md) | City composition, zones, web streaming, scene budgets, visual rules |
| [docs/ASSET_STRATEGY.md](docs/ASSET_STRATEGY.md) | Web-ready asset sources, licenses, formats, optimization, cohesion |
| [docs/AI_CONVERSATION_ARCHITECTURE.md](docs/AI_CONVERSATION_ARCHITECTURE.md) | Sarvam integration, streaming speech pipeline, context, state, latency, cost, fallback |
| [docs/MULTIPLAYER_ARCHITECTURE.md](docs/MULTIPLAYER_ARCHITECTURE.md) | Colyseus zone rooms, shards, seats, sync, reconnection, LiveKit human voice |
| [docs/QUEST_ENGINE.md](docs/QUEST_ENGINE.md) | Quest definitions, evidence, evaluation, progression, language reuse |
| [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) | Entities, relationships, schemas, retention, consistency |
| [docs/API_DESIGN.md](docs/API_DESIGN.md) | REST endpoints, WebSocket protocols, tickets, error model |
| [docs/SECURITY_AND_PRIVACY.md](docs/SECURITY_AND_PRIVACY.md) | Browser threat model, auth, prompt injection, moderation, voice privacy |
| [docs/DEPLOYMENT_ARCHITECTURE.md](docs/DEPLOYMENT_ARCHITECTURE.md) | Static hosting, environments, scaling, observability, cost envelopes |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | Phases, deliverables, dependencies, risks, completion criteria |
| [docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md) | Key decisions, alternatives, trade-offs, revisit triggers |
| [docs/PART_01_STATUS.md](docs/PART_01_STATUS.md) | Station demo: what was built and measured |
| [docs/PART_03_STATUS.md](docs/PART_03_STATUS.md) | City and integration: current state and next task |
| [docs/TEST_CASES.md](docs/TEST_CASES.md) | Unit, browser and manual test cases |
| [docs/SOURCES.md](docs/SOURCES.md) | Primary documentation and license references checked during research |

## Delivery Roadmap at a Glance

| Phase | Focus | Exit condition |
|---|---|---|
| 1 | Architecture and technical foundation | Monorepo skeleton, contracts, auth, CI, CDN pipeline, content schemas, ADRs approved |
| 2 | Basic 3D world and player movement | One player explores a test station block in the browser with acceptable frame rate and feel |
| 3 | Railway station environment | Station zone is visually cohesive, streamed, dressed, and navigable on WebGPU |
| 4 | NPC conversation and Sarvam integration | A player can hold a voice conversation with one station NPC end-to-end in the browser |
| 5 | Quest engine and scenario progression | "Find Your Platform" completes reliably from speech evidence and world actions |
| 6 | Multiplayer players and synchronization | Multiple browsers share the station, see each other, and reconnect cleanly |
| 7 | Human voice communication | Opt-in positional LiveKit voice works and is moderated/reportable |
| 8 | Additional locations and languages | At least two more zones and all four launch languages content-complete |
| 9 | Optimization, testing, deployment | Closed alpha runs on production web infrastructure with observability and cost controls |

Detailed gates, risks, and dependencies: [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md).

## Current Assumptions

- Small multidisciplinary team (roughly 6–12 people) with Three.js/TypeScript, backend, technical art/Blender, and AI engineering capability; part-time moderation and legal review.
- Desktop players have WebGPU-capable browsers and broadband. WebGL2 fallback is supported but lower visual quality.
- No backend infrastructure or accounts exist yet; the repository holds the client demo and documents.
- Budget is not fixed. Cost ranges are planning envelopes, not quotes.
- Vendor pricing and rate limits in these docs are public list values at the research snapshot; enterprise terms must be negotiated.
- The product is not a replacement for formal language certification. It is an immersion and speaking-confidence product.

## Next Steps Toward the Planned Product

1. Approve the architecture decisions in [docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md), especially browser-only Three.js/WebGPU, Colyseus room servers, LiveKit voice, and no native client.
2. Run three time-boxed spikes: web visual/asset quality and frame budget, Sarvam speech latency/cost, and LiveKit browser voice integration.
3. Freeze version 1 contracts for auth, session tickets, Colyseus room messages, and the conversation WebSocket.
4. Recruit or contract a technical artist with Indian urban environment and web 3D asset experience, and a backend/AI engineer comfortable with streaming voice pipelines.
