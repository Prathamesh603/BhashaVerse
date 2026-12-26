# Game World Design

> **Implementation status (2026-12-26):** Built: the fictional district "Mallige Circle, Bengaluru" with nine registered locations. Only the railway station has an interior; the others are doorways on existing frontages (the plaza is a square marker). See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
> Related: [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) · [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [TECH_STACK.md](TECH_STACK.md) · [ASSET_STRATEGY.md](ASSET_STRATEGY.md)

## 1. World Vision and Design Pillars

BhashaVerse is a **collection of dense, believable contemporary Indian places**, rendered entirely in the browser and not one empty open world. The player should recognize the place from the first frame: the light, the materials, the signs, the sounds, the way people stand in a queue. Language practice is embedded in the place's normal business: buy a ticket, ask for a platform, order a meal, find a doctor, negotiate a price.

The design target is **grounded contemporary urban India** — not a stylized village, not a futuristic megacity, and not a generic Western city with Hindi signs pasted on top. Every zone is a real social setting with:

- Clear functional areas and natural navigation.
- Role-based NPCs who belong in that place.
- Ambient life: workers, travellers, announcements, vehicles, products, queues, and small rituals.
- A reason to speak: an information gap, a request, a problem, a transaction, or a social obligation.
- Visual and cultural specificity reviewed by native speakers and regional consultants.

### 1.1 Design Pillars

| Pillar | Design consequence |
|---|---|
| **One place done properly** | The railway station is a complete, visually cohesive, streamed production zone before a second zone is art-complete. |
| **Conversation has a place in the world** | NPCs stand at counters, doors, platforms, and queues where their role makes sense. |
| **The city is a set of connected places** | Zones are entered through portals and loading screens. No seamless mega-map is required; each zone is a browser-friendly, independently loaded GLB/KTX2 scene. |
| **The world is alive but affordable** | A small number of server-authoritative role NPCs plus deterministic, client-side ambient crowd and layered audio. |
| **Every surface supports the fantasy** | Signage, tickets, price boards, menus, forms, and props use plausible, readable content in the world's languages. |
| **Failure is never a dead end** | A confused player can look, listen, ask, read a sign, or retry without breaking immersion. |
| **The browser is the platform** | Every zone, chunk, texture, animation, and audio asset is budgeted for CDN delivery, decode time, GPU memory, and a 60 fps WebGPU target with a WebGL2 fallback. No native client or proprietary-format content is assumed. |

### 1.2 World Model

```mermaid
flowchart TB
    subgraph World["Language world — example: bengaluru-kn"]
        Shard["Shard — one logical copy of the city"]
        Room["Zone room — Colyseus<br/>Railway Station instance<br/>24–40 players (hypothesis)"]
        Zone2["Other zones — later<br/>Hospital, Cafe, Market, ..."]
        Geo["Zone geometry + manifest<br/>shared by bengaluru-kn / -hi / -en / -mr"]
        C1["Chunk — forecourt"]
        C2["Chunk — entrance + ticket hall"]
        C3["Chunk — concourse"]
        C4["Chunk — overbridge + platforms"]
        A1["Area — ticket_hall<br/>audio bed, interaction hooks, NPC spots"]
        Shard --> Room
        Shard --> Zone2
        Room --> Geo
        Geo --> C1
        Geo --> C2
        Geo --> C3
        Geo --> C4
        C2 --> A1
    end
    Pack["Language pack<br/>strings, TTS voices, sign textures, quest localizations"] --> World
```

| Concept | Definition | Owned by |
|---|---|---|
| **Language world** | A city plus target language, e.g. `bengaluru-kn`, `bengaluru-hi`, `bengaluru-en`, `bengaluru-mr`. Selects language content, NPC dialogue, TTS personas, dominant signage, announcement language, and quest localization. | `content/worlds`, platform `worlds` module |
| **Shard** | One logical copy of a language world, usually one active zone room per enabled zone. A new shard opens when a zone nears its soft cap. | Platform session service |
| **Zone** | An independently loaded place, e.g. `railway-station`. Has one browser scene definition, a CDN manifest, chunks, collider data, audio beds, areas, and gameplay hooks. | `content/worlds/zones`, web client `world` module |
| **Zone room** | One running Colyseus room for a zone in a shard. Authoritative for player movement, interactions, triggers, and role NPC presence. Holds 24–40 players by hypothesis. | Realtime service (Node + TypeScript) |
| **Area / sub-zone** | A named region inside a zone, e.g. ticket hall or platform 3. Used for interaction constraints, audio beds, lighting, NPC scheduling, analytics, and streaming hints. | Zone definition / manifest |
| **Chunk** | A loadable group of GLB meshes, textures, lightmaps, and audio for a spatial region. Loaded and unloaded by player position without a loading screen. | Web client streaming manager |
| **Portal** | A physical transition point to another zone or private instance. Triggers a seat reservation, loading screen, new zone scene, and destination room connection. | Zone room + platform session service |
| **Seat** | A reserved player slot in a zone room with TTL. | Redis reservation + Postgres audit |
| **Room actor** | A role NPC instance bound to an NPC definition and a spawn point in the zone. | Zone room; placed in the zone manifest |

**Key rule:** the geometry and lightmaps of a zone are shared across languages; language-specific text, signage textures, voices, announcements, dialogue, and quests are loaded from the language content bundle. A player never changes world language by flipping a client setting inside a live room: they choose a language world/shard when entering and visit a separate room for a different language.

### 1.3 Language Worlds and Shared Geometry

- `bengaluru-kn`, `bengaluru-hi`, `bengaluru-en`, and `bengaluru-mr` reuse the same station chunks, lighting, colliders, and props where the sign is language-neutral.
- Static sign faces are separate quads or material slots with language-specific KTX2 textures. Do not bake four languages into one atlas unless the texture memory cost is measured and acceptable.
- Dynamic text (departure board rows, queue numbers, live fare panels) is generated from localization/data keys. The string, language, and font have one source of truth. Rendering may be DOM (UI), canvas-generated textures, or pre-baked texture variants; never duplicate literal content in geometry.
- NPC definitions are keyed by role and language world. The same ticket-clerk template can have distinct prompt packs, voice personas, and localized line sets.
- Language packs live under `content/languages` and `content/localizations`; the zone definition declares supported world languages.

### 1.4 What a Zone Is Not

A zone is not a themed lobby or a set of unconnected shops. It must read as one place with a plausible purpose, a working flow, an ambient identity, and reasons to speak. A zone is not a seamless map extension either: major changes are explicit portals with a loading screen and a new authoritative room. Within a zone, chunks stream quietly and are not player-facing content.

## 2. First Zone: Bengaluru Railway Station

### 2.1 Why the Railway Station First

- **Universally legible:** everyone understands tickets, platforms, queues, and trains.
- **Rich role set:** ticket clerk, security, porters, vendors, station announcer, auto driver, police help desk, ticket checker, fellow passengers.
- **Natural language functions:** asking for information, buying, clarifying numbers, requesting help, bargaining, complaining, thanking.
- **Strong sensory identity:** announcements, footfall, train horn, vendor calls, ceiling fans, fluorescent light, monsoon light at entrances.
- **Reusable kit:** platforms, counters, signage, queues, benches, and transport props seed the later Bus Station, Office Complex, Hospital, and Government Office zones.

### 2.2 Player Journey Through the Station

```mermaid
flowchart LR
    Spawn["Spawn — forecourt"] --> Info["Information board + help desk"]
    Spawn --> Auto["Auto / taxi stand (optional)"]
    Info --> Entrance["Entrance + security check"]
    Entrance --> Hall["Ticket hall + ticket counters"]
    Hall --> Concourse["Concourse — stalls, waiting, help desk"]
    Concourse --> Bridge["Overbridge / stairs"]
    Bridge --> PF["Platforms 1–4"]
    PF --> Train["Train arrival / departure"]
    Concourse --> Wait["Waiting rooms + toilets"]
    Concourse -.-> Info
```

The first quest, **Find Your Platform**, uses the main route: spawn in the forecourt, find out where the ticket counter is, state a destination and buy a ticket, ask which platform the train leaves from, then walk to the platform trigger and wait or board. Side interactions (asking a porter, checking a departure board, buying tea) are optional and never required.

### 2.3 Zone Layout and Areas

Dimensions are planning hypotheses; the greybox and scale kit fix final values.

| Area | What the player sees and does | Key NPCs | Interaction hooks | Audio identity |
|---|---|---|---|---|
| **Forecourt and approach** (~35 × 25 m) | Drop-off lane, autos, taxis, signboards, station name board, security barriers, rain shelter, porters. First view of the facade. | Auto driver, porter, police constable, tea seller | Ask for the entrance, ask for a porter, ask how much to a destination, buy tea | Traffic, auto engines, distant announcements, street murmur |
| **Entrance and security** (~15 × 12 m) | Doorway, baggage scanner, queue rails, security staff, notice boards. | Security guard, ticket checker | Ask where the ticket counter is, ask what to do with luggage, show ticket | Crowd, scanner beep, fan hum, hall spill |
| **Ticket hall** (~25 × 18 m) | Counter windows with queues, fare chart, UTS machine, timetables, queue ropes. | Ticket clerk, passengers in queue | State destination, ask price, request a ticket, ask for change, clarify train type | Queue murmur, printer, chai calls, ceiling fans |
| **Concourse** (~40 × 20 m) | Shops and kiosks, tea/coffee stall, book stall, snack counter, waiting benches, departure displays, help desk. | Vendor, help desk attendant, cleaner, passenger | Ask about a platform, check a departure, buy food or water, ask for directions | Layered crowd, vendors, announcements, fans |
| **Overbridge / stairs** (~20 × 8 m footprint) | Foot-overbridge, stairs, platform signs, moving passengers, railings. | Porter, fellow passenger | Ask which way to a platform, ask for help with luggage, apologise/pass through | Footsteps on metal, platform ambience rising and falling |
| **Platforms 1–4** (four playable segments, ~80 m each) | Platform surface, tracks, coaches, benches, platform number boards, name boards, signal light, vending, train arrival/departure. | Ticket checker, vendor, passenger, train attendant (later) | Confirm the platform, ask which coach, ask about a delay, ask about the destination board | Train idle, platform announcements, vendor calls, fans |
| **Waiting rooms and toilets** (~15 × 10 m) | Family waiting room, women's waiting room, benches, fans, drinking water, toilet sign. | Attendant, passenger | Ask for directions, ask about facilities, request help | Quieter room tone, fan, muted concourse |
| **Help desk / police outpost** (~8 × 5 m) | Enquiry window, lost-and-found, complaint book, first aid notice. | Help desk attendant, police constable | Report a lost item, ask for help, ask for the station master | Muffled hall, phone, paper, printer |

**Non-empty area rule:** every room the player can enter has a purpose, a dressing pass, at least one credible audio source, and at least one interaction or readable information point. Service corridors either have a believable blocker or are omitted. No long blank hallways and no doors without a visual cue.

### 2.4 Spatial and Flow Rules

- **Real scale, compressed length.** Use believable real-world dimensions: door heights, counter heights, railings, ceiling heights, vehicle widths, and platform edge gaps. Long platforms are compressed to a playable segment around relevant coaches; distant ends are suggested by haze, repetition, parked trains, or a crowd barrier. Document every compression in the zone sheet.
- **Readable landmark hierarchy.** From most positions the player can see at least one of: station name board, departure display, platform number board, ticket counter sign, or the overbridge. Light, color contrast, and signage guide the player; objective markers do not carry all the work.
- **Physical ordering.** Queue ropes, counters, railings, and staff create natural corridors without invisible walls. Use visible blockers. Avoid arbitrary invisible walls in walkable space.
- **Interaction bands.** An NPC becomes noticeable around 4–5 m and interactive around 2.5–3 m with line of sight; the room server re-checks distance, line of sight, and NPC availability before issuing a conversation token. Counters keep players at a natural distance. Players cannot start a conversation through a wall, shutter, or railway line.
- **Noise-aware conversation spots.** Place high-value NPCs away from the loudest emitter and the busiest crowd path. NPC speech must stay intelligible at normal system volume without headphones. The audio intelligibility test, not a guess, approves the spot.
- **Natural onboarding.** The first frame shows the entrance and an information board. The nearest friendly NPC can explain the station without sounding like a tutorial. UI hints supplement the world; they do not replace it.
- **Queues and waiting.** Ambient passengers stand in queues, sit on benches, and occupy platforms. Role NPCs are never hidden behind ambient crowd; spawn points keep a clear approach lane.
- **Language-rich world.** Signage, fare charts, and departure text read naturally in the target language. In Bengaluru, Kannada plus English is realistic; the target-language line must remain the dominant, clearly readable line, not decoration. For Hindi and Marathi worlds, the same physical sign slots carry the appropriate dominant language and a secondary line where the real setting would use it.
- **Connected rooms, not a maze.** Ticket hall, concourse, overbridge, and platforms form one legible route. Optional areas (waiting rooms, help desk, stalls) sit immediately off that route so a first-time player can find the critical path by asking anyone.

### 2.5 Artificial but Honest Boundaries

| Boundary | Diegetic solution |
|---|---|
| Platform length | Playable segment bounded by a parked train, crowding, or a security barrier; the platform visibly continues into haze or beyond a non-playable gap. |
| Trains leaving | A parked coach is set dressing; a scripted departure closes doors and moves a simple train assembly on a timer. No train simulation outside the playable segment. |
| Tracks and safety | Platform edge is physically protected by a low barrier and a visible yellow line, announcement logic, and collision. No falling onto tracks in v1. |
| Service rooms | Locked door with a "Staff Only" sign; no mock interior unless it is dressed. |
| City continuation | The overbridge and facade frame implied continuation; a portal at the station exit shows a destination board or a closed gate with a believable "not available" reason. No unbounded walk into an empty city shell. |
| Ambient crowd | Dense near the entrance and platforms only up to the measured budget, and ambient people are visually distinct from nameplated, interactive NPCs. |
| Zone travel | Explicit portal interaction with a loading screen; no seamless transition between separately authorized rooms. |

## 3. Visual Direction for the Browser

### 3.1 Look and Mood

- **Time:** late afternoon, warm low sun outside, cool fluorescent and warm practical light inside. A separate night/monsoon lighting set is a later art task, not a first-release requirement; any time variant is a new baked lightmap set, not a dynamic global illumination system.
- **Weather:** Bengaluru dry/overcast by default; light haze and occasional wet patches read as local. Heavy rain, dynamic weather particles, and puddles are out of scope for the first zone.
- **Palette:** grounded concrete, terracotta and ochre facade details, weathered cream/off-white painted walls, blue/steel railings, dark stone flooring, warm wood stalls, and saffron/green/white accents from local retail. Avoid orange-teal cinematic grading and oversaturated game colors.
- **Wear and imperfection:** grime near handrails, scuffs on floors, damp stains near entrances, faded paint, patched concrete, dust on ledges, cable bundles, taped notices. Wear must look local (water staining, foot traffic, damp), not generic post-apocalyptic rust.
- **Life:** ceiling fans, tube lights, notice boards, ticket queues, plastic chairs, luggage, water bottles, tiffin boxes, flowers, brooms, mops, cartons, vending crates. Props are drawn from real Indian transit/retail life and cleared for use.
- **No-trademark rule:** fictional station identity, shop names, and product labels. Real railway logos, bank/telecom/FMCG marks, film posters, and copyrighted brand art are not used without written permission.

### 3.2 Lighting Strategy for a Browser Renderer

WebGL2 and WebGPU can support real-time punctual lights and shadow maps, but the first zone cannot afford a large dynamic GI or many shadow-casting lights. The baseline is **baked indirect lighting for static geometry plus a small, deliberate real-time layer**. All numbers are hypotheses to benchmark in the Phase 2 performance spike.

| Lighting element | Approach | Why it fits the browser |
|---|---|---|
| **Static indirect diffuse / sun** | Baked lightmaps per chunk (UV2) atlased for the chunk; a single global sun direction is common across the chunk set. | Removes expensive real-time GI; gives soft, stable interior illumination and sun pools at 60 fps. |
| **Static ambient occlusion** | Baked AO in the lightmaps; optional screen-space AO in the high tier only. | Grounds props and corners without costly ray tracing. |
| **Exterior sky** | Procedural or HDRI sky dome; prefiltered environment map (PMREM) for PBR reflections and ambient fill. | Cheap, coherent reflections on glass, steel, and wet surfaces. |
| **Sun / key light** | One directional light; shadows limited to a short focus area around the player and role NPCs, or baked for static architecture. | Most surfaces are already lit by lightmaps; real-time shadows are reserved for characters near the camera. |
| **Local practical lights** | Emissive tube lights, sign boxes, stall lamps, and baked light pools. A budget of roughly 2–6 near-player real-time point/spot lights only where gameplay needs them; most practicals are baked or fake. | Keeps light count and shader cost bounded. |
| **Character lighting** | Sampled environment light and nearest baked probe; blob/contact shadows plus one real shadow map for role NPCs at close range. | Avoids dark or floating characters as they move between baked areas. |
| **Reflections** | Environment map plus a few baked cubemap probes at hero spots (ticket hall floor, concourse). | Planar reflections and dynamic probes are too costly for the baseline. |
| **Post-processing** | Tone mapping (e.g. ACES/AgX or a team-selected filmic curve), subtle bloom on emissive practicals, a baked LUT grade, and low-cost antialiasing (SMAA/FXAA or renderer-specific option). High tier may add TAA-like or screen-space effects only if measured. | Keeps the look cinematic without a heavy post stack; quality tiers can drop effects. |

**Rules:** no reliance on dynamic global illumination, ray tracing, or proprietary geometry virtualization. Lightmaps are authored per chunk and named in the manifest. Emissive signage stays below bloom threshold so text remains legible. Exterior brightness is exposure-matched so interiors remain readable. Every light in a room must have a visible physical source (tube, skylight, door, stall lamp). A time-of-day variant is a second baked set and a content decision, not a runtime toggle that breaks streaming.

### 3.3 Materials and Texture Discipline

- Use PBR glTF materials with meaningful roughness variation and dirt; avoid flat untextured shaders on player-visible surfaces.
- Use tiling master materials for large walls, floors, and structural metal; use unique textures for hero surfaces: counters, boards, ticket machines, notices, and fare charts.
- Respect texture density in the browser: a hero surface within arm's reach may use 2K, ordinary props 1K, background and distant pieces 512 or less. A texture that covers a few pixels on screen at the closest interaction distance is reduced or atlased.
- Prefer KTX2/Basis compressed textures with mipmaps, embedded in or referenced by GLB, and trim alpha from opaque textures. Details are in [ASSET_STRATEGY.md](ASSET_STRATEGY.md).
- Combine small props' textures into a shared atlas or trim sheet per construction material; keep material slots per chunk low.
- Text-bearing surfaces use a data-driven texture or material indirection. A sign should not have the string hard-coded in four separate materials with no source key.
- Use vertex colors for subtle grime, AO, or tint variation on tiling geometry instead of unique large textures where visually sufficient.

### 3.4 Scale and Sense of Place

Use real-world scale references: door ~2.1 m, counter ~0.9–1.1 m, seat ~0.45 m, railing ~1.0–1.1 m, train floor ~0.6 m above platform, public-hall ceiling ~3.5–5 m. The player is 1.7–1.85 m tall. Vehicles (auto rickshaw, hatchback, sedan, city bus) use realistic proportions.

Maintain a **scale kit**: measured 1 m and 2 m reference blocks, a 1.8 m mannequin, template door/counter/bench/railing, and a standard stair step. Every imported prop, vehicle, and kit module is checked against it before dressing. A mismatched scale breaks realism faster than low texture resolution.

### 3.5 Signage and Localization

- Author sign surfaces in four language variants: Kannada, Devanagari (Hindi and Marathi, which may share a font but not necessarily the same copy), and Latin/English.
- Kannada and Devanagari need more vertical room than Latin. Design layouts with variable text height and test every variant; clipped matras or cramped ascenders are a visible defect.
- Keep one string source per sign in the localization/content system. Static sign art is generated from that source with the licensed fonts and stored as a language-specific texture.
- Departure boards, platform numbers, and fares can be dynamic: combine fixed board art with a data-driven text layer (canvas texture, SDF text, or DOM overlay for close-up readable panels). Choose one approach per surface type and document it.
- Limit in-world text to what is plausibly printed at that spot: station name, platform number, counter label, fare chart, rules, stall menu, directional sign. Do not wallpaper every surface with language text.

### 3.6 Ambient Life

The world should feel active without simulating a city. Use scheduled, seeded, or looped events: fans rotating, train arrival/departure, departure-board row refreshes, vendor calls, announcements, pigeons, a cleaning cart, tea steam, and light flicker. Events run client-side unless they change gameplay state; any event that affects NPC availability or quests is synchronized by the room server. Ambient life is budgeted in the performance plan, not added after art lock.

## 4. Browser Scene Management and Streaming

### 4.1 Zone Manifest

Each zone is described by a manifest fetched from the CDN. The manifest is the contract between the platform, content pipeline, and web client: it names chunks, bounds, lightmaps, audio beds, collision data, NPC spawn points, portals, and versions. File URLs are content-hashed and immutable in production; the manifest itself is small and versioned with a short cache TTL. A sketch of the manifest and the authoring definition is in Section 10.

### 4.2 Chunk Plan

A **chunk** is the unit of loading, caching, and rendering. Chunks follow the zone's functional areas rather than a uniform grid; a dense interior can use smaller chunks and an exterior a larger one. Each chunk contains geometry GLBs, its lightmap and hero textures, optional audio, and a local LOD set. Collision data is kept separately in a lightweight collider map so that gameplay collision and interaction checks never depend on render-mesh precision or on a chunk being visually loaded.

| Chunk (station example) | Contents | Typical load trigger | Notes |
|---|---|---|---|
| `shared` / boot | Forecourt shell, facade, sky, shared tiling textures, common props, collider map, base audio | Zone entry, before the player spawns | Must be enough to show a coherent first frame. |
| `entrance_ticket_hall` | Entrance, security, ticket hall, counters, ticket hall lightmap, NPC anchor props | Player approaches entrance or boots at the ticket-hall spawn | Counter and ticket machines are hero surfaces; keep texture density high only here. |
| `concourse` | Concourse shell, stalls, help desk, waiting area, concourse lightmap, ambient vendors | Player enters the concourse or the entrance/ticket hall chunk | Vendor stall props can be instanced or reused by the market/cafe zones later. |
| `overbridge_platforms_12` | Overbridge, stairs, platforms 1–2, parked coaches, platform signs, lightmap | Player climbs the overbridge or nears platforms 1–2 | Prefetch before the stairs threshold; pin while a conversation is active. |
| `platforms_34` | Platforms 3–4, parked coaches, platform signs, lightmap | Player is on platforms 3–4 or approaches them | Can unload while the player is on the other platform pair. |
| `waiting_help` | Waiting rooms, toilets, help desk outpost, quiet interiors, lightmap | Player enters a waiting room or approaches the help desk | Low-traffic, optional; unloads quickly when the player returns to the concourse. |

Chunk boundaries should be hidden behind geometry, doorways, level changes, or natural sightline breaks. Chunk load/unload must not pop in the player's view; prefetch radius and a small "keep loaded" hysteresis handle this.

### 4.3 Streaming Flow

```mermaid
flowchart TD
    A["Enter zone or travel portal"] --> B["Fetch zone manifest from CDN"]
    B --> C["Show DOM loading screen + progress"]
    C --> D["Load boot/shared chunk, collider map, shared atlases, base audio"]
    D --> E["Build scene graph + Rapier static colliders"]
    E --> F["Join zone room; receive spawn point and room state"]
    F --> G["First frame; start render loop; dismiss loading screen"]
    G --> H{"Player near a chunk boundary?"}
    H -- "yes" --> I["Queue prefetch for next chunk"]
    I --> J["Download GLB + KTX2 with progress; decode off critical path where possible"]
    J --> K["Add chunk to scene; enable lightmap/audio; drop placeholder"]
    K --> L{"Any loaded chunk outside keep radius?"}
    L -- "yes" --> M["Dispose geometries, textures, audio; keep shared collider data"]
    M --> G
    L -- "no" --> G
    H -- "no" --> G
    G --> N{"Conversation or quest event active?"}
    N -- "yes" --> O["Pin the active chunk and its NPC/audio sources"]
    O --> G
    N -- "no" --> G
```

### 4.4 Distance, LOD, Instancing, and Culling

Three.js gives explicit control of the scene graph; the team must implement and measure the following rather than assume engine-level virtualization.

| Technique | Web implementation | Use in the station |
|---|---|---|
| **Frustum culling** | Per-object or per-merged-mesh `frustumCulled`; avoid one giant merged mesh spanning the zone. Keep chunk-sized meshes so the frustum and streaming can actually reject them. | Chunk meshes, stalls, parked coaches, background blocks. |
| **Distance + LOD** | `THREE.LOD` groups or a custom per-chunk LOD selector; switch by camera distance and screen-space size. For skinned characters, swap skinned mesh/bone sets or use a simplified rig. | Props beyond interaction range, distant platform dressing, ambient crowd tiers. |
| **Instancing** | `InstancedMesh` for repeated props with one material; `BatchedMesh` (Three.js recent releases; verify pinned version) for many different geometries that share a material. Keep per-instance data small. | Chairs, benches, bottles, crates, bollards, queue posts, ceiling fans, lamps, foliage, distant crowd. |
| **Occlusion and visibility sets** | No reliable hardware occlusion queries across WebGL2/WebGPU paths. Use authored portal/area visibility sets (e.g. ticket hall occludes concourse), large bake-approved occluder proxies, and chunk-level visibility flags. Use raycasting/BVH for gameplay line-of-sight, not as a per-frame renderer. | Hide concourse detail from the ticket hall, platform pairs from each other, service areas from public areas. |
| **Impostors / billboards** | Baked impostor planes for far platform ends, distant city backdrop, and far crowd; switch to a low-detail mesh at a documented distance. | Background crowd, skyline, distant platform continuation. |
| **CPU and animation throttling** | Throttle animation mixer updates for off-screen/distant ambient characters; reduce crowd update rate during heavy frames; avoid per-frame allocations in the loop. | Ambient crowd and far NPC idles. |
| **Pinning** | While an NPC conversation is active, keep the NPC's chunk, its sample/audio, and required animation data loaded; do not dispose the active conversation chunk. | Ticket clerk, help desk, vendor, platform conversations near boundaries. |

**Renderer specifics:** use `WebGPURenderer` where available with the documented WebGL2 fallback path; pin and test the Three.js release. TSL node materials are used for custom effects that standard glTF materials cannot express (e.g. a subtle glass or sign treatment), but glTF assets must remain standard PBR so the fallback and asset pipeline stay simple. LOD selection, streaming decisions, and culling are game code, independent of the backend; test both backends because shader compilation, texture limits, and performance differ.

### 4.5 Loading Screens and Progress

- Loading is a **DOM overlay** (React/HTML), not an in-canvas panel, so it stays accessible and can show real progress and language-localized text.
- Progress is honest: manifest fetched, boot bytes downloaded, GLBs decoded, KTX2 transcoded, colliders built, room joined. If a stage stalls, show a retry and a diagnostic code rather than an endless spinner.
- Each async stage has a timeout and a recoverable error state. A failed chunk load shows a placeholder and retries in the background without dropping the player from the room.
- The loading screen can show a zone name, language world, and a short in-world caption; it should not display an empty black canvas.
- First frame needs only the boot chunk, collider map, and local player; other chunks stream after entry. Room join can proceed while non-critical chunks load, but the player must not walk before collision is present.

### 4.6 CDN and Cache Discipline

- Production assets are content-hashed (`station.<hash>.glb`, `chunk.<hash>.ktx2`), served with long-lived immutable cache headers; manifests and app shell use short/revalidating cache.
- Brotli/gzip applies to JSON, JS, and text; GLB/KTX2/audio are already compressed, so verify transfer sizes rather than double-compressing blindly.
- Keep one origin/edge path for app, manifests, GLB, KTX2, and audio so the browser connection and cache are shared. Version files by content hash, not by mutable path names.
- The service worker, if used, caches the app shell and selected manifests only; it must not pin stale zone content forever. Provide a clear update/refresh path and cache versioning.
- Prefetch is limited: only the next likely chunk(s) and the zone the player is traveling to; do not download the entire city.

### 4.7 Quality Tiers and WebGL2 Fallback

Quality is chosen from backend capability and a measured reference tier, not from user-agent alone. Users can override with a visible setting.

| Tier | Backend | Rendering choices (starting hypothesis) | Content behavior |
|---|---|---|---|
| **High** | WebGPU on reference desktop | Native device pixel ratio capped at 1 or 1.25 for 1080p target; baked lightmaps at full chunk resolution; limited real-time shadows and near-player practicals; full ambient crowd and post effects. | Full LOD0 hero assets, full ambient crowd, all audio layers. |
| **Medium** | WebGPU on weaker GPUs or WebGL2 fallback on capable hardware | Render scale 0.8–1.0; lower shadow resolution or shadows disabled beyond characters; lighter post; reduced crowd density; fewer real-time practicals. | Standard LOD selection; reduced ambient variants; shared textures stay full quality. |
| **Low** | WebGL2 fallback on low-end/integrated GPUs | Render scale 0.6–0.75; no screen-space AO/bloom or minimal post; fewer shadow casters; reduced far crowd; lower audio concurrency. | Lower texture mip bias, reduced LOD distances, aggressive crowd impostors; never remove role NPCs, quest props, or essential signage. |

Switching tiers must not change gameplay truth. If a device cannot hold the minimum frame rate, reduce cosmetic density and effects before reducing world scale, NPC availability, or interaction ranges. A visible unsupported-browser message is preferable to a broken black canvas.

### 4.8 Zone Travel

Major zone changes are portal interactions and are never seamless:

1. Player interacts with a portal or destination interaction; client asks the platform to reserve a seat in the destination zone room.
2. If the destination is unavailable or full, the player stays in the source room and sees a clear retry/alternate option.
3. On success, the client shows a loading screen, stops input, leaves voice if it is tied to the old room, and leaves the source room.
4. The client fetches the destination manifest and boot chunk, builds the scene and colliders, and joins the destination Colyseus room with a new ticket.
5. The player spawns at the destination arrival point. Progress lives in Postgres, not in the room, so a room change or reconnect never loses quests or XP.

## 5. Performance Budgets as Testable Hypotheses

These are **planning starting points** to benchmark in the Phase 2 visual/performance spike. They are not measured results and must be replaced with numbers from fixed reference hardware, representative scenes, and both backends. The frame target is 60 fps at 1080p on a reference desktop with WebGPU, with 30 fps as the minimum on the WebGL2 fallback path.

| Budget | WebGPU 60 fps target (hypothesis) | WebGL2 30 fps fallback (hypothesis) | How to measure |
|---|---|---|---|
| Frame rate | 60 fps at 1080p on reference hardware | 30 fps minimum | Browser performance overlay; in-game telemetry histogram; reference scene walkthrough. |
| GPU frame time | ≤ 16.6 ms typical, ≤ 20 ms p95 at busy scenes | ≤ 33 ms typical | GPU timer queries where available; browser tracing; frame-time percentiles. |
| JavaScript main-thread frame | ≤ 8 ms typical, ≤ 12 ms p95 | ≤ 16 ms typical | Chrome/Firefox performance traces; in-loop instrumentation with minimal overhead. |
| Draw calls | ≤ 600–1,200 typical; hard alert threshold to be tuned | ≤ 400–800 | Renderer info counters; batch/instance analysis per chunk. |
| Rendered triangles | ≤ 0.75M–2.0M typical per frame | ≤ 0.5M–1.0M | Scene triangle counters; per-chunk reports. |
| Texture memory | ≤ 512 MB–1 GB GPU-resident for a zone working set | ≤ 256–512 MB | Renderer memory info where available; manifest accounting for decoded KTX2. |
| JS heap | ≤ 512 MB–1 GB steady state | ≤ 512 MB | Browser heap snapshots; leak checks after repeated chunk load/unload. |
| Chunk load time | Typical chunk downloaded + decoded + added within ~1–3 s on broadband, warm CDN; prefetch hides it | ~2–4 s | Client timing marks per stage (fetch/decode/add). |
| Zone entry | 10–20 s cold zone load from broadband; faster warm/CDN-cached | 15–25 s cold | Loading-screen stage timings; cold-cache network throttling tests. |
| Per-chunk transfer | Target ≤ 2–6 MB compressed for a normal chunk; boot chunk may be larger | Same files; less decoded texture residency | CDN byte counters by chunk. |
| Total zone transfer (first visit) | Target roughly 40–120 MB compressed for the station, depending on licensed kit weight | Same content, lower texture tiers where available | Network waterfall and manifest sum. |
| Network burst | Cap concurrent asset requests; avoid starting all chunks at once; steady preload after entry | Fewer concurrent requests | Request queue instrumentation. |
| Ambient crowd update | ≤ 3–5 ms typical CPU for crowd animation at peak visible count | ≤ 2–3 ms | CPU profiling at peak station scenes. |
| Simultaneous audio voices | ≤ 24–32 active Web Audio sources; voice and announcements prioritized | ≤ 16–24 | Audio node/voice counts; speech intelligibility test. |

**How budgets are enforced:** add instrumentation before content lock; capture a standard set of reference viewpoints and a timed walkthrough for every zone; fail the zone performance gate if p95 frame time or memory exceeds the agreed threshold; and make budgets visible to artists in the asset pipeline. If a scene misses target, first reduce effect tiers, shadow casters, crowd, and decorative animate objects, then re-measure. Do not hide performance problems behind a fixed 30 fps cap.

## 6. NPC Placement and Crowd Design

### 6.1 Role NPCs

Role NPCs are server-authoritative actors with a stable definition, a physical home position or short schedule, a conversation radius, and an assigned quest role. They are placed in the zone manifest via **NPC spawn points** referencing an NPC definition ID. The room server validates distance, line of sight, NPC availability, and conversation slot capacity; the client renders the actor and starts the conversation flow once authorized.

| Role | Placement | Primary conversation purpose | Secondary topics |
|---|---|---|---|
| **Ticket clerk** | Ticket counter, behind glass or at the window | Sell ticket, explain fare and train class | Destination questions, change, platform directions |
| **Security guard** | Entrance scanner / platform gate | Check ticket, direct to counter or platform | Luggage rules, station layout |
| **Station help desk attendant** | Concourse help desk | Directions, lost and found, train information | Complaints, first aid, station master contact |
| **Tea / snack vendor** | Concourse stall | Sell tea/snacks; short friendly chat | Local advice, platform small talk |
| **Porter** | Forecourt / overbridge | Offer to carry luggage, negotiate a price | Directions, platform shortcuts, local area knowledge |
| **Auto driver** | Forecourt auto stand | Quote fare, ask destination, negotiate politely | Local landmarks, travel time, city small talk |
| **Ticket checker** | Platform entrance / platform | Verify ticket, tell platform/coach | Delay information, boarding guidance |
| **Police constable** | Help post / concourse | Safety help, report a lost item, directions | Station rules, emergency contacts |
| **Waiting-room attendant** | Waiting room | Facilities help, rules, directions | Quiet-room small talk, toilet directions |
| **Platform vendor** | Platform | Water/snacks, platform information | Train chatter, delay complaints |
| **Fellow passenger** | Benches / platform | Role-play conversation partner, directions | Delay chat, destination stories, travel tips |

Each role has **one primary conversational purpose** and **two to four secondary topics** so conversations feel natural without turning every NPC into an encyclopedia. Knowledge is scoped: an auto driver does not know train schedules or a hospital's consulting hours; a ticket clerk does not give medical advice. When asked out of scope, the NPC redirects in character ("I only handle tickets — ask the help desk") and the response never fabricates an authoritative fact the quest engine needs.

### 6.2 Ambient Crowd Approach

Ambient passengers are visual life, not conversation partners. They are spawned and animated client-side from a deterministic seed shared per zone/area so all clients in a room see a similar crowd without replicating each body. They have no nameplates, are not push-to-talk targets, and never own quest or world state. If the player attempts to speak to an ambient person, the UI explains that highlighted, named characters are the ones who can be spoken to.

| Approach | How it works | Cost profile | Best use | Trade-offs |
|---|---|---|---|---|
| **Baked / impostor crowd** | 2D billboard cards or low-poly frozen grouped figures rendered into the background; animation by texture flipbook or near-static bobbing. | Very low CPU; one or few draw calls; textures only. | Distant platform ends, behind barriers, deep concourse background, skyline fills. | No reaction to the player; looks flat up close; must not be placed in the walkable foreground. |
| **Static instanced models** | Repeated posed characters using `InstancedMesh` with shared material; occasionally shift pose or swap an instance. | Low draw calls and CPU; geometry duplicated per instance but shared GPU data. | Queue lines, seated passengers, long-shot benches. | Limited variety; confusing if visibly frozen near the player's path. |
| **Looping skinned crowd** | A small set of rigged characters with shared skeleton/clips and varied wardrobe via vertex-color or atlas regions; played with staggered phases and reduced update rate. | Moderate CPU for mixers and skinning; higher memory for rigs and textures. | Foreground and mid-ground walkers, queue shuffles, seated phone checking. | Requires careful bone/LOD budgets; too many unique skinned meshes kills frame time. |
| **Full simulation / AI per person** | Each ambient person has an LLM or full navigation behavior. | Unacceptable at crowd density; high server/network/provider cost. | Not used for ambient crowd. | Uncanny, expensive, and unnecessary; reserved for a few role NPCs. |

The baseline combines **looping skinned crowd near the player**, **instanced or posed groups in queues**, and **impostors at distance**. Use at least 3–5 looping behaviours per area (waiting, queue shuffle, walking a path, sitting/phone check, carrying a bag, walking toward a train) with staggered start phases so the crowd never moves in sync. Update far crowd at a reduced rate, skip off-screen animation updates, and swap to impostors early.

- Density changes by area: entrance and platforms are busiest; help desk and waiting rooms are quieter. Do not rely on a single crowd density setting for the whole zone.
- Ambient crowd is placed with navigation and sightline intent: never block a doorway, a counter window, an NPC approach lane, or the critical route. Crowd that blocks the player is a QA bug.
- Ambient crowd is excluded from the audio conversation bubble; if an NPC conversation starts, nearby ambient characters should shift away or pause rather than walk through the player and NPC.
- The performance budget controls visible crowd count per area. When a device drops tier, reduce ambient crowd first; never remove role NPCs.

### 6.3 Conversation and Rendering Priority

1. **Active conversation NPC**: full animation, lipsync, spatial voice, pinned chunk, high shadow/light priority, look-at target.
2. **Nearby role NPCs**: full model and idle/talking animation; reduced update when not in view.
3. **Nearby ambient crowd**: looping skinned animation, lower update rate with distance.
4. **Far crowd, platforms, and background**: instanced/posed figures, impostors, baked motion.

Place role NPCs with a clear approach lane and verify them from every camera angle at eye height. A crowded scene must never hide the ticket clerk, help desk, or other quest-critical role behind ambient figures. A conversation bubble should pause or reroute nearby ambient crowd using a simple avoidance radius or behaviour phase change; this is client-side and must not affect room authority.

## 7. Audio Design

Audio carries as much realism as visuals. The soundscape is layered by area, mixed in Web Audio, and stress-tested for speech intelligibility on ordinary speakers and laptop audio.

| Layer | Examples | Implementation |
|---|---|---|
| **Ambience bed** | Station hall room tone, crowd murmur, distant trains, ceiling fans, exterior traffic | Looping stereo beds per area, scheduled from the manifest; crossfade on area change; subtle randomized layers. |
| **Point emitters** | Tea-stall kettle, vendor call, ticket printer, turnstile or scanner beep, fan hum, auto engine | `PositionalAudio` / `PannerNode` with distance attenuation; mono sources; limited concurrency near the player. |
| **Announcements** | Departure/arrival announcements in the world language, with English where realistic | Pre-recorded or pre-rendered localized clips scheduled by area/state; duck ambience; never depend on live TTS at runtime. |
| **NPC voice** | Streamed TTS for role-NPC replies | Audio chunks from the AI gateway, decoded and played through Web Audio, spatialized at the NPC position; lipsync/gestures follow playback. |
| **Human voice** | Opt-in player-to-player voice | LiveKit WebRTC audio tracks, separate from AI NPC audio, spatialized client-side with Web Audio panners using participant positions. |
| **Interaction foley** | Footsteps, bag pickup, ticket handoff, door, train door | Triggered by animation/gameplay events; short samples; not every footstep needs a unique audio node at distance. |
| **Music** | Menu, quest-complete, brief transitions | Non-diegetic stereo; never competes with speech; a small licensed/commissioned set. |
| **UI audio** | Mic start/stop, objective progress, quest complete | Subtle; always paired with visible/localized text, never the sole feedback. |

### 7.1 Mix, Ducking, and Spatialization

- Set the Web Audio listener on the camera (or player head) and update its position/orientation per frame. Use distance attenuation with a short rolloff so nearby conversation wins and distant emitters fade naturally.
- Use convolution reverb only where it improves place: a large-hall impulse for the concourse, a shorter one for the ticket hall, and a small stairwell response. Avoid reverb on the NPC voice bus; keep speech direct and dry-ish for clarity. Reverb sends are limited to emitters, not global processing on voice.
- Implement a small bus structure: `ambience`, `practical`, `announcements`, `npcVoice`, `humanVoice`, `foley`, `music`, `ui`. Announcements and NPC speech apply ducking to ambience and music; human voice is not routed through the AI pipeline or its processing chain.
- NPC speech is prioritised over practical emitters at the same distance; when many emitters compete, lower their volume or stop the farthest. The conversation spot must pass an intelligibility test against the actual ambience bed with the real voice sample.
- For human voice, test echo cancellation, Bluetooth headset quality, and browser AEC behavior. If a player is muted/blocked, their audio must not be subscribed or mixed.

### 7.2 Speaker Clarity and Browser Constraints

- Optimize for typical laptop and mobile-like speakers: NPC voice should remain clear in the 200 Hz–4 kHz speech range; avoid heavy low-end rumble in voice, over-compressed music beds, or ambience that masks consonants.
- Speech clips are mono for spatial sources; ambience beds are stereo. Normalize consistently across vendors and custom recordings.
- **Autoplay:** browsers suspend `AudioContext` until a user gesture. Onboarding (entering a world, enabling voice, clicking "Enter") should unlock the context; the app must resume it on the first gesture and show a visible "tap to enable audio" state if it is still suspended. Never fail silently; audio state is a visible setting.
- Audio decoding and node creation are asynchronous; the loading screen or chunk add stage preloads area beds and critical announcement clips so the first conversation does not wait on decoding.
- Page visibility changes must pause or lower ambience, and must not let a hidden tab continue an NPC conversation or re-enter the audio chain unexpectedly.

## 8. Interaction Design

### 8.1 Starting and Ending a Conversation

1. The player approaches a role NPC within notice range. A DOM/HUD prompt appears near the nameplate: role, name, and **Hold [V] to speak** (or a platform-appropriate key, remappable). Ambient people do not show this prompt.
2. On press, the client calls `BeginInteraction(npcActorId)` on the zone room. The room server verifies distance, line of sight, NPC availability, cooldowns, and player sanction/rate-limit state.
3. On success, the room asks the AI gateway to open a conversation and returns a short-lived conversation token and WebSocket endpoint to the client. The token is bound to the player, zone instance, and NPC.
4. The client connects over WSS and captures microphone audio while push-to-talk is held, or continuously if the player enables toggle mode. The NPC reply streams back as text captions and audio chunks.
5. A conversation ends when the player walks beyond the end radius, presses Esc/leaves, the NPC idle timeout expires, or the room server ends it. Re-entering within policy can resume a short-term session; otherwise a fresh conversation starts. The client never opens an AI connection without a room-issued token.

### 8.2 UI, Captions, and Turn-Taking

- The HUD is minimal and DOM/React-based: NPC name/role chip, **Listening / Not caught / Thinking / Speaking** state, live target-language captions, optional gloss/translation, and a hold or toggle mic prompt.
- A visible **AI** badge marks NPCs; a **Player** badge marks real people. NPCs are never presented as humans; human voice is explicitly opt-in.
- Captions are shown in the target language by default; optional English gloss or translation is enabled per band/setting. Captions remain readable in Kannada and Devanagari fonts and in narrow HUD widths.
- If speech recognition fails, times out, or is unclear, the UI says plainly that the speech was not caught and invites a retry. The NPC must never pretend to understand. The player can cancel and listen again.
- **Turn-taking:** while the NPC is speaking, the player normally waits; once barge-in is enabled, the player can interrupt and the client cancels NPC TTS playback and signals the gateway. In MVP push-to-talk, the mic is not open while the NPC is speaking unless the player explicitly presses talk. The UI always shows whose turn it is.
- Hints never give the exact required sentence. Use an intent hint ("Ask where the ticket counter is"), a vocabulary nudge, or a rephrase suggestion after repeated failure.

### 8.3 Interaction Affordances

| Affordance | Player sees | Server or client verifies |
|---|---|---|
| **Role NPC** | Nameplate, role icon, prompt ring/glow, AI badge, approach lane | Room validates distance, line of sight, cooldown, NPC enabled, conversation slot. |
| **Counter / stall** | Counter sign, vendor, queue, ordering prompt | Same as NPC unless an automated interaction is explicitly designed. |
| **Ticket / quest object** | Highlight on proximity, "Pick up" / "Inspect" prompt | Room validates distance, ownership, quest state; client predicts only presentation. |
| **Door / portal** | Sign, prompt, loading transition | Room validates access, destination availability/capacity, quest state; platform reserves seat. |
| **Seat / bench** | "Sit" prompt in waiting areas | Room validates distance/occupancy; client plays sit animation. |
| **Departure board / printed sign** | "Read" prompt opens a readable close-up panel | Client-side or proximity-only; content is world state from the manifest/room. |
| **Ambient person** | No prompt; optional brief non-verbal glance at most | None; not conversational, no token, no AI request. |

## 9. Later Zones

The same zone pipeline, chunk manifest, NPC template, audio scheme, and quest model apply to each new zone. Detailed layouts are authored immediately before that zone's production phase; the table is the planning baseline. Each later zone must have a distinct visual identity, at least one zone-defining quest chain in all four launch languages, 6–12 role NPCs, 20–40 ambient crowd capacity, and an audio identity. Do not duplicate the railway station layout with different props.

| Zone | Purpose and layout concept | Core roles | Typical language scenarios | Asset reuse and new content |
|---|---|---|---|---|
| **Hospital** | Reception and registration, waiting area, consultation room, pharmacy counter, billing counter. Calmer, quieter, cooler palette; clear queue and privacy zones. | Receptionist, nurse, doctor (scripted consultation, no diagnosis or prescriptions), pharmacist, patient | Explain symptoms simply, book an appointment, ask directions, ask dosage timing, ask about costs | Civic counter kit, queue rails, benches, signage system, quiet audio bed. New: clinical props, privacy curtains, pharmacy shelves, medical signage. |
| **Office Complex** | Lobby and security desk, reception, interview room, open office, cafeteria, lift corridor. Modern glass/stone/suspended ceiling palette. | Security guard, receptionist, interviewer, colleague, canteen worker | Introduce yourself, ask for a person, answer interview questions, ask about job details, arrange a meeting | Lobby/desk kit, chairs, lifts-as-doors, interior shell, formal-register dialogue template. New: workstation props, glass partitions, office signage. |
| **Café and Restaurant** | Entrance, service counter, seating, kitchen pass-through, payment counter, washbasin. Warm wood, menu boards, tiled floor, small-table social layout. | Server, barista, cashier, cook, other customers | Order food, ask for modifications, ask about ingredients, ask for the bill, pay | Retail stall kit, counters, seating, downlight practicals, food props. New: menu boards, kitchen pass-through, table layouts, food display. |
| **Shopping Market** | Lane of shopfronts, stalls, bargaining lane, payment counter, storage at rear. Bright, layered, busy with goods and vendor calls. | Shopkeeper, street vendor, cashier, delivery worker, customer | Ask price, compare items, bargain politely, ask for size/colour, pay | Stall, awning, shelf, crate, and street-kit reuse; price-board system. New: bargains, clothing/goods sets, market lane shell, busier ambient crowd. |
| **Bus Station** | Forecourt, ticket counters, bays, information desk, waiting area, kiosks. Open-sided canopy, road edge, bay numbers, bus livery. | Bus conductor, booking clerk, porter, vendor, passenger | Ask which bus, buy a ticket, ask travel time, find a bay, ask about a delay | Strong reuse of station transit kit: counters, benches, signs, platform-style bays, transport props. New: buses, bay canopy, bus-stand layout. |
| **Residential Area** | Apartment entrance, lane, car park, neighbour doorstep, utility area. Evening residential light, trees, parked two-wheelers, quiet street bed. | Security guard, neighbour, delivery worker, domestic helper, local shopkeeper | Greet, ask directions, receive a delivery, small talk, ask for help | Street kit, entrance signage, doors, parked vehicles, foliage. New: residential facade modules, lane, doorstep social layout, shorter ambient loops. |
| **Government Office** | Help desk, form counter, waiting hall, officer cabins, payment window. Institutional palette, form racks, token display, queue lines. | Help desk clerk, officer, peon, cashier, citizen | Ask which form, explain purpose, ask for documents, ask about status, follow up | Civic counter kit, benches, signage, form/paperwork props. New: form racks, token display, cabin modules, formal-register dialogue template. |

## 10. Content Authoring Pipeline

```mermaid
flowchart LR
    Brief["Zone brief<br/>purpose, flows, quests, language functions"] --> Grey["Greybox + scale kit<br/>Blender blockout and web greybox scene"]
    Grey --> Walk["Design + language walkthrough<br/>flow, sightlines, quest route"]
    Walk --> Art["Art pass<br/>kitbash, dressing, materials, lightmaps"]
    Art --> Perf["Web optimization<br/>LODs, instancing, KTX2, chunk split"]
    Perf --> NPC["NPC + crowd placement<br/>spawn points, schedules, avoidance"]
    NPC --> Text["World text + localization<br/>signage, products, UI"]
    Text --> Manifest["Zone manifest build<br/>hashes, colliders, audio, chunks"]
    Manifest --> QA["QA<br/>visual, interaction, audio, language, perf, accessibility"]
    QA --> Freeze["Zone content freeze<br/>versioned definition + manifest"]
```

### 10.1 Zone Production Checklist

- [ ] Zone definition validates against the content schema in CI.
- [ ] Greybox walkthrough signed off by design and the language lead.
- [ ] Scale kit check passed for doors, counters, vehicles, stairs, and railings.
- [ ] Every player-visible surface uses a production material; no missing textures or placeholder white.
- [ ] Every enterable room has dressing, purpose, and at least one audio source.
- [ ] Chunk layout and manifest validated; chunk prefetch/load/unload tested on both WebGPU and WebGL2 paths.
- [ ] Collider map covers all walkable space, railings, counters, doors, and platform edges; collision is independent of chunk render load state.
- [ ] Navigation and spawn points verified; role NPCs can reach interaction spots and are not spawned in geometry.
- [ ] Role NPC definitions, knowledge scope, and quest bindings validated; every role has a clear approach lane.
- [ ] Ambient crowd density and behaviour tested at peak; no critical path or NPC is blocked or hidden.
- [ ] All in-world text uses localization keys and fits in Kannada, Devanagari, and Latin; fonts licensed and packaged.
- [ ] Audio mix passes a speech intelligibility test at every conversation spot; Web Audio autoplay and unlock flow tested.
- [ ] Critical quest path and at least three alternate phrasings tested in every language.
- [ ] Reconnect, travel, and portal failure cases tested.
- [ ] Performance budgets met on reference hardware and fallback tier; memory leak check after repeated chunk travel.
- [ ] Accessibility review of signs, prompts, captions, keyboard reachability, and motion/photosensitivity.
- [ ] Cultural review by a native speaker or regional consultant completed; license register entries present for every asset.

### 10.2 Zone Definition (Illustrative Shape)

The final JSON Schema in `contracts/content` is authoritative. This YAML shows the browser-oriented authoring shape; the build step compiles it into the CDN manifest.

```yaml
schema_version: 1
id: bengaluru.station
world: bengaluru
display_name_key: world.bengaluru.zone.station.name
language_support: [en-IN, hi-IN, kn-IN, mr-IN]
capacity_hypothesis: 40
scene_manifest: /content/zones/bengaluru-station/manifest.json
sky:
  env_map_key: env.bengaluru.afternoon
  sun_direction: [0.45, 0.62, 0.3]   # authoring hint; baked into lightmaps
spawn_points:
  - id: station.forecourt.arrival
    area: forecourt
    position: [2.0, 0.0, 18.0]
    yaw_deg: 180
  - id: station.platform3.arrival
    area: platform_3
    position: [-8.0, 0.9, -42.0]
    yaw_deg: 90
areas:
  - id: forecourt
    display_name_key: world.station.area.forecourt
    ambient_audio_key: amb.station.forecourt
    bounds: {min: [-22, 0, 8], max: [22, 14, 34]}
  - id: ticket_hall
    display_name_key: world.station.area.ticket_hall
    ambient_audio_key: amb.station.ticket_hall
    bounds: {min: [-18, 0, -8], max: [18, 8, 8]}
  - id: concourse
    display_name_key: world.station.area.concourse
    ambient_audio_key: amb.station.concourse
chunks:
  - id: shared
    url: /content/zones/bengaluru-station/chunks/shared.<hash>.glb
    lightmap: null
    bounds: {min: [-30, -1, -70], max: [30, 20, 40]}
    always_loaded: true
    prefetch_radius_m: 0
  - id: entrance_ticket_hall
    url: /content/zones/bengaluru-station/chunks/entrance_ticket_hall.<hash>.glb
    lightmap: /content/zones/bengaluru-station/lightmaps/entrance_ticket_hall.<hash>.ktx2
    bounds: {min: [-20, 0, -10], max: [20, 9, 10]}
    always_loaded: false
    prefetch_radius_m: 25
    unload_radius_m: 60
  - id: concourse
    url: /content/zones/bengaluru-station/chunks/concourse.<hash>.glb
    lightmap: /content/zones/bengaluru-station/lightmaps/concourse.<hash>.ktx2
    bounds: {min: [-25, 0, -30], max: [25, 12, -8]}
    prefetch_radius_m: 25
    unload_radius_m: 65
collider_map: /content/zones/bengaluru-station/colliders.<hash>.json
portals:
  - id: station.exit.to_city
    enabled: false
    target_zone: null
    reason_key: world.portal.construction
npc_spawns:
  - npc_id: station.ticket_clerk_01
    area: ticket_hall
    spawn: station.ticket_hall.counter_2
    enabled: true
  - npc_id: station.help_desk_01
    area: concourse
    spawn: station.concourse.help_desk
    enabled: true
audio:
  ambience_bed: amb.station.station_hall
  zones:
    - area: ticket_hall
      bed_key: amb.station.ticket_hall
    - area: concourse
      bed_key: amb.station.concourse
  announcements_key: announce.station.departures
ambient_crowd:
  seed: 20261225
  areas:
    - area: forecourt
      max_visible: 10
      behaviours: [queue, walk_path, phone_idle]
    - area: concourse
      max_visible: 18
      behaviours: [queue, sit, walk_path, phone_idle]
```

**Notes on the shape:** bounds are approximate authoring hints; the compiled manifest holds exact world transforms and per-mesh bounds used by the streaming manager. Lightmaps and chunk URLs are content-hashed at build time and never edited by hand. Language-specific sign textures are resolved through the language content bundle, not duplicated here.

## 11. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| The station looks like a generic Western asset pack with Indian signs | Gather Indian references; use a locally sourced/commissioned dressing pass, Indian kitbash props, native-speaker and regional review, and hero props where needed. Do not rely on sign text alone. |
| Empty or theme-park feeling | Apply the non-empty area rule; layer ambience, crowd, and small scheduled events; dress every functional room; avoid dead-end service spaces. |
| Browser performance collapse under lights, crowd, and many materials | Set budgets before art lock; baked lightmaps; chunked scenes; instanced props; LOD/impostors; remote-crowd animation throttling; quality tiers; performance gate each zone. |
| WebGPU/WebGL2 divergence in visuals or features | Pin Three.js and test both backends; keep glTF assets standard PBR; limit TSL custom effects; run automated browser smoke tests and screenshot comparisons; use a documented fallback. |
| Scale mistakes on characters, counters, trains, and vehicles | Scale kit and measured reference blocks; formal check in art review; check imported assets against the 1.8 m mannequin on the first import. |
| World text clips or breaks in Kannada and Devanagari | Localization pass during greybox; font coverage tests; variable text-height sign layouts; overflow checks where possible; visual review of every sign in the largest script. |
| Player cannot find an NPC or objective | Landmark and sign hierarchy; multiple physical cues; readable HUD objective; ask-any-role flexibility; first-session playtests. |
| Static, frozen station | Announcements, schedule changes, train arrivals, vendor calls, crowd loops, fans, steam, and light changes; small scheduled events; seeded variation per session. |
| Chunk pop-in, memory growth, or loading stalls | Prefetch and keep radii; hide boundaries behind geometry; dispose geometries, textures, and audio; cap concurrent requests; leak test repeated travel; pin chunks during conversation. |
| Legal or trademark issues from real brands, logos, or character likenesses | Fictional brands and station identity; license register; legal review before content lock; no real people's voices or likenesses without releases. |
| Audio masks speech or fails on laptop speakers | Run the intelligibility test at every conversation spot on ordinary speakers; duck ambience under speech; keep voice dry and mid-range clear. |
| Browser autoplay or microphone policy blocks audio | Unlock audio on user gesture; visible audio/mic state; retry/mute-only path; test Safari/Firefox/Chrome quirk paths. |
| AI cost or latency grows with crowd or NPC count | Only role NPCs are conversational and server-authorized; ambient crowd is client-side and never calls AI; per-player quotas; static lines and cached replies for non-quest chatter. |
