# Game World Design

> Status: Design baseline · Research snapshot: 2026-12-25
> Related: [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) · [ASSET_STRATEGY.md](ASSET_STRATEGY.md) · [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md)

## 1. World Vision

BhashaVerse is a **collection of dense, believable Indian places**, not one empty open world. The player should recognize the place from the first frame: the light, the materials, the signs, the sounds, the way people stand in a queue. Language practice is embedded in the place's normal business: buy a ticket, ask for a platform, order a meal, find a doctor, negotiate a price.

The design target is **grounded contemporary India** — not a stylized village, not a futuristic megacity, not a generic Western city with Hindi signs pasted on top. Every zone is a real social setting with:

- Clear functional areas and natural navigation.
- Role-based NPCs who belong in that place.
- Ambient life: workers, travellers, announcements, vehicles, products, queues, small rituals.
- A reason to speak: an information gap, a request, a problem, a transaction, a social obligation.
- Visual and cultural specificity reviewed by native speakers and regional consultants.

### Design Pillars

| Pillar | Design consequence |
|---|---|
| **One place done properly** | The railway station is a full production zone before a second zone is art-complete. |
| **Conversation has a place in the world** | NPCs stand at counters, doors, platforms, and queues where their role makes sense. |
| **The city is a set of connected places** | Zones are entered through explicit travel portals and loading screens; no seamless mega-map is required. |
| **The world is alive but affordable** | A small number of server-authoritative role NPCs plus seeded client-side ambient crowd and audio. |
| **Every surface supports the fantasy** | Signage, tickets, price boards, menus, forms, and props use plausible, readable content in the world's languages. |
| **Failure is never a dead end** | A confused player can look, listen, ask, read a sign, or retry without breaking immersion. |

## 2. World Model

```mermaid
flowchart TB
    World["World<br/>Bengaluru"] --> Shard["Shard<br/>one logical copy of the city"]
    Shard --> ZoneA["Zone instance<br/>Railway Station"]
    Shard --> ZoneB["Zone instance<br/>Hospital"]
    Shard --> ZoneC["Zone instance<br/>Cafe"]
    ZoneA --> AreaA1["Forecourt + auto stand"]
    ZoneA --> AreaA2["Entrance + ticket hall"]
    ZoneA --> AreaA3["Concourse + stalls"]
    ZoneA --> AreaA4["Platforms 1-4 + overbridge"]
    ZoneA --> AreaA5["Waiting rooms + toilets + police help desk"]
    AreaA4 --> CellA41["Streaming cell: platform 1-2"]
    AreaA4 --> CellA42["Streaming cell: platform 3-4"]
```

| Concept | Definition | Owned by |
|---|---|---|
| **World** | A city with a target-language instance, e.g. `bengaluru-kn`. Holds zones, travel graph, regional styling, and language pack references. | `content/worlds`, platform `worlds` module |
| **Shard** | One logical copy of a world, usually one instance of each zone, with shared capacity and travel. New shard created when a zone nears its soft cap. | Platform session service |
| **Zone** | An independently loaded place, e.g. `railway-station`. Has one UE map pair: visual map + `_Server` map. | `content/worlds/zones`, UE project |
| **Zone instance** | One running UE dedicated server process for a zone in a shard. Holds 24–40 players by hypothesis. | Zone orchestrator / session service |
| **Area / sub-zone** | A named region inside a zone, e.g. ticket hall. Used for interaction, audio, lighting, NPC scheduling, and analytics. | Zone definition / map |
| **Streaming cell** | A World Partition region or level-streaming sublevel loaded around the player. Invisible to gameplay. | UE World Partition / level streaming |
| **Portal** | A physical transition point to another zone or to a private instance. Triggers a reservation and loading screen. | Zone server + platform |
| **Seat** | A reserved player slot in a zone instance with TTL. | Redis reservation + Postgres audit |

### Language worlds

Language is a property of the **world**, not a client setting changed mid-session. `Bengaluru · ಕನ್ನಡ`, `Bengaluru · हिंदी`, `Bengaluru · English`, and `Bengaluru · मराठी` are separate world variants that can share the same UE maps and zone geometry. NPC definitions, voice personas, station announcements, signage variants, quest localizations, and player matching are selected by world language. Language packs live under `content/languages` and `content/localizations`.

**Shared geometry, per-language content:** a Kannada world and a Hindi world use the same station map. Dynamic signage and UI text come from the localization table bound to the world language. Static baked signs are produced as language-specific texture or material variants and included in the language content bundle; avoid baking four languages into every map if the texture memory cost is significant.

## 3. First Zone: Bengaluru Railway Station

### 3.1 Why This Place First

- Universally legible: everyone understands tickets, platforms, queues, and trains.
- Rich role set: ticket clerk, security, porters, vendors, station announcer, auto driver, police help desk, passengers.
- Natural language functions: asking for information, buying, clarifying numbers, requesting help, bargaining, complaining, thanking.
- Strong sensory identity: announcements, footfall, train horn, vendors, ceiling fans, fluorescent light, monsoon light at entrances.
- Reusable kit: platforms, counters, signage, queues, and transport props seed later Bus Station and other public zones.

### 3.2 Player Journey Through the Station

```mermaid
flowchart LR
    Spawn["Spawn<br/>forecourt"] --> Info["Information board<br/>and help desk"]
    Spawn --> Auto["Auto / taxi stand<br/>optional chat"]
    Info --> Entrance["Entrance<br/>security check"]
    Entrance --> TicketHall["Ticket hall<br/>ticket counters + UTS"]
    TicketHall --> Concourse["Concourse<br/>stalls + waiting area"]
    Concourse --> Overbridge["Overbridge / stairs"]
    Overbridge --> PF["Platforms 1-4"]
    PF --> Train["Train arrival / departure"]
    Concourse --> Waiting["Waiting room<br/>toilets / help desk"]
```

The first quest, **Find Your Platform**, uses this route: spawn in the forecourt, find out where the ticket counter is, state a destination and buy a ticket, ask which platform the train leaves from, then walk to the platform and wait/board. Side interactions (asking a porter, checking a departure board, buying tea) are optional and never required.

### 3.3 Zone Layout and Areas

| Area | What the player sees and does | Key NPCs | Interaction hooks |
|---|---|---|---|
| **Forecourt and approach** | Drop-off lane, autos, taxis, signboards, station name board, security barriers, rain shelter, porters. First view of the station facade. | Auto driver, porter, police constable, tea seller | Ask for the entrance, ask for a porter, ask how much to a destination, buy tea |
| **Entrance and security** | Doorway, baggage scanner, queue rails, security staff, notice boards. | Security guard, ticket checker | Ask where the ticket counter is, ask what to do with luggage, show ticket |
| **Ticket hall** | Counter windows with queues, fare chart, UTS machine, timetables, queue ropes. | Ticket clerk, passengers in queue | State destination, ask price, request a ticket, ask for change, clarify train type |
| **Concourse** | Shops and kiosks, tea/coffee stall, book stall, snack counter, waiting benches, departure displays, station help desk. | Vendor, help desk attendant, cleaner, passenger | Ask about a platform, check a departure, buy food or water, ask for directions |
| **Overbridge / stairs** | Foot-overbridge, stairs, platform signs, passengers moving, announcement speakers, railings. | Porter, fellow passenger | Ask which way to a platform, ask for help with luggage, apologise/pass through |
| **Platforms 1–4** | Platform surface, tracks, coaches, benches, platform number boards, name boards, signal light, vending, train arrival/departure. | Ticket checker, vendor, passenger, train attendant (later) | Confirm the platform, ask which coach, ask about delay, ask about the destination board |
| **Waiting rooms and toilets** | Family waiting room, women's waiting room, benches, fans, drinking water, toilet sign. | Attendant, passenger | Ask for directions, ask about facilities, request help |
| **Help desk / police outpost** | Enquiry window, lost-and-found, complaint book, first aid notice. | Help desk attendant, police constable | Report a lost item, ask for help, ask for the station master |

**Unrealistic empty area rule:** every room the player can enter has a purpose, a dressing pass, and at least one audio source. Service corridors either have a believable blocker or are omitted. No long blank hallways or doors that lead nowhere without a visual cue.

### 3.4 Spatial Design Rules

- **Real scale, compressed length.** Use believable real-world dimensions: door heights, counter heights, railings, ceiling heights, vehicle widths, platform edge gap. Long platforms can be compressed to a playable segment around the relevant coaches, with distant ends faked by fog/train cars and a natural barrier (train, barrier, crowd, security). Document any compression in the zone sheet.
- **Readable landmark hierarchy.** The player can always see one of: station name board, departure display, platform number board, ticket counter sign, or a landmark like the overbridge. Use light, color, and signage to guide without objective markers carrying all the work.
- **Two-layer ordering.** Queue ropes, counters, railings, and railings with staff create natural corridors without invisible walls. Use physical blockers the player can see; avoid arbitrary invisible walls in walkable space.
- **Interaction bands.** NPC interaction range is roughly 2–3 m with line-of-sight; prompts appear at a closer "notice" range and the server re-checks. Counters keep players at a natural distance. Players cannot start a conversation through a wall, window shutter, or across a railway line.
- **Noise-aware conversation spots.** Place high-value NPCs slightly away from the loudest speakers and crowd emitters. The player should be able to hear the NPC without headphones at normal volume. Use that as an audio check, not a guess.
- **Natural onboarding.** The first view frames the entrance and an information board. The nearest friendly NPC can explain what the station offers without sounding like a tutorial. UI hints supplement the world; they do not replace it.
- **Queues and waiting.** A few ambient passengers stand in queues or wait on benches. Role NPCs are not hidden behind crowds. Collision around spent NPCs should not block access to counters.
- **Language-rich world.** Signage, counters, fare charts, and departure displays are data-textured in the world language; Hindi/Kannada dual signage is acceptable in realistic Bengaluru but must not make the target-language line feel like decoration. Each target language has a dominant readable line plus secondary English where the real station would have it.

### 3.5 Artificial but Honest Boundaries

| Boundary | Diegetic solution |
|---|---|
| Platform length | Playable platform segment bounded by a parked train, crowding, or security barrier; visible continuation beyond |
| Trains leaving | Train doors close and the train leaves on a timer; player can board as a scripted travel option or watch it depart. No train simulation outside the playable segment. |
| Tracks / safety | Platform edge is physically protected, with a visible yellow line, announcements, and collision; no falling onto tracks in v1 |
| Service rooms | Locked door with "Staff Only" / employees-only sign |
| Overbridge / city continuation | Stairs continue visibly behind a barrier or portal; city skyline is part of the backdrop |
| Crowd | Dense near the entrance and platforms, but not so dense that navigation or performance breaks; ambient that cannot be conversed with is visually identifiable as background within reason |

## 4. Visual Direction

### 4.1 Look and Mood

- **Time:** late afternoon, warm low sun outside, cool fluorescent and warm practical lights inside. A second night/monsoon variant is a later art task, not first release.
- **Weather:** Bengaluru dry/overcast by default; light haze and occasional wet patches on the floor are suitable. Heavy rain and dynamic weather are out of scope for the first zone.
- **Palette:** grounded concrete, terracotta and ochre facade details, weathered cream/off-white painted walls, blue/steel railings, dark stone flooring, warm wood stalls, saffron/green/white accents from local retail. Avoid orange-teal cinematic grading and oversaturated game colors.
- **Wear and imperfection:** grime near handrails, scuffs on floors, damp stains near entrances, faded paint, patched concrete, dust on ledges, patched signage, cable bundles. Wear must look local (water staining, foot traffic, damp), not generic "post-apocalypse rust."
- **Life:** cables, ceiling fans, tube lights, notice boards, ticket queues, plastic chairs, luggage, water bottles, tiffin boxes, flowers, brooms, mops, cartons, vending crates. Props are picked from actual Indian transit/retail life and cleared for use.

### 4.2 Lighting

- Use **Lumen** dynamic lighting and reflections as the baseline. Bake only where it reduces cost for static interior cells without conflicting with dynamic time-of-day (if any) or streaming.
- Set exposure for a predominantly interior scene with bright exterior views; players must see interior detail without the exterior clipping to white.
- Practical light sources should exist where the building would have them: ceiling tube lights, shop sign boxes, counter lamps, train headlights, exit signs. Do not light a realistic room with unmotivated key lights.
- Use a visible **sky/atmosphere** and exterior light direction that matches the time of day. Exterior should be readable through doors and windows, not a flat picture.
- Keep emissive signage below bloom threshold so text remains legible. Review every target-language script for exposure and aliasing.
- Llumen performance mode is a fallback if hardware or first-zone frame budgets require it; choose after the Phase 2 perf spike, not by default.

### 4.3 Materials and Textures

- Real PBR materials with roughness variation and meaningful dirt. No flat untextured shaders on player-visible surfaces.
- Use world-aligned/texel-consistent detail for large walls/floors; use unique hero textures for counters, board signs, ticket machines, and departure displays.
- Text-bearing surfaces use in-world data-driven textures or material parameters; keep a single source of truth for the string, language, and font.
- Fictional but plausible brands, station names, and shop names. Do not use real railway logos, real bank/telecom/FMCG brand marks, or copyrighted posters without permission. A fictional "Bengaluru Junction" identity avoids trademark and approval friction.
- Keep **four language variants** in mind during UV/layout design: Kannada and Devanagari scripts need more vertical room than Latin. Text must not clip or get cramped.

### 4.4 Scale and Sense of Place

Use real-world scale references: standard door ~2.1 m, counter ~0.9–1.1 m, seat ~0.45 m, railing ~1.0–1.1 m, train floor ~0.6 m above platform, ceiling ~3.5–5 m in public halls. The player is 1.7–1.85 m tall. Vehicles (auto rickshaw, hatchback, sedan, city bus) use realistic proportions.

A **scale kit** with measured reference blocks and a 1.8 m mannequin is maintained for all artists. Vehicles, doors, and stair risers are checked against it. Mismatched scale breaks realism faster than poor texture resolution.

## 5. Streaming and Scene Management

### 5.1 Two-Map Strategy

Each zone has:

1. **Visual map** — World Partition map with environment, lighting, audio, effects, role NPC placeholders, and streaming cells. Loaded by the client.
2. **Server map** — lightweight map containing collision proxies, navigation, interaction volumes, portals, NPC spawn points, triggers, and gameplay logic. Loaded by the dedicated server. No large visual meshes, textures, audio, or lighting.

This keeps server memory and load times low and prevents client-only content from accidentally becoming gameplay authority.

### 5.2 World Partition and Streaming Cells

- Use **World Partition** for the exterior area, large platforms, and any long sightlines. Use level streaming or data layers for tightly controlled interiors such as ticket hall, waiting rooms, and shops.
- Set a streaming cell size appropriate to the zone density. Start around 32–64 m for dense station areas; tune in the performance spike. Larger cells reduce streaming overhead but hold more content in memory.
- Register **HLOD** for exterior skyline, distant platform ends, and large building shells. HLOD is built during the zone build, not at runtime.
- Data layers separate **gameplay** (collision, triggers, NPC points) from **cosmetic** (set dressing, distant crowd, effects). Only cosmetic content can be unloaded without notifying the server.
- Server-only `_Server` map always includes collision and nav for all playable areas, even where the visual map streams cells in/out.
- Avoid runtime level streaming inside a moving train or during a conversation. If the player is talking to an NPC, keep the NPC's cell pinned until the conversation ends or the player leaves the interaction radius.

### 5.3 Zone Travel and Portals

Major zone changes are explicit portal interactions. They are **not** seamless: the client shows a loading screen, leaves the old zone server, loads the destination map and its initial cells, and connects to the destination zone server.

Inside a zone, sub-areas stream without a loading screen. A portal is placed at a physical threshold: station exit to city/other zone, bus bay transfer, or a "travel board" diegetic interface for destinations not physically connected. For MVP, only the railway station is live; portals can be present but disabled with a believable "service not available yet" state, or hidden until the destination zone exists.

### 5.4 Performance Budgets (Hypotheses to Validate)

These are **starting budgets** for the first zone on the reference desktop at 1080p. They are not measured results.

| Budget | Target (hypothesis) | Notes |
|---|---|---|
| Frame rate | 60 fps target; 30 fps minimum supported | Fix hardware after Phase 2 spike |
| GPU frame | ≤ 16.6 ms target; ≤ 33 ms minimum | Measure with Unreal Insights / stat commands in representative views |
| Rendered triangles | 3M–8M typical | Nanite-supported; keep fallback LODs for non-Nanite and low-spec mode |
| Draw calls | ≤ 2,500–3,500 typical | Merge static props, use instancing, avoid per-object unique materials |
| Texture memory | ≤ 4–6 GB VRAM at 1080p | Hero textures 4K max, standard 2K, background 1K or less |
| CPU game thread | ≤ 8–10 ms typical | Crowd and audio update cost included |
| Role NPCs | 8–16 per station | Server-authoritative, full conversation and animation |
| Ambient crowd | 20–50 visible near player peak | Client-side, seeded, no server replication |
| Server tick | 30 Hz target for movement/authority | Measure CPU at 24/40/60 players |
| Client zone load | 10–20 s cold from SSD; faster warm | After initial shader/PSO cache warm |
| Server zone load | ≤ 30 s cold start to ready | Prefer pre-warmed spare instances at pilot |

If the visual target cannot hold 60 fps on the chosen reference hardware, degrade effects/crowd density before reducing world scale or conversation NPC count. Do not hide performance problems behind a fixed 30 fps cap.

## 6. NPC Placement and Crowd Design

### 6.1 Role NPCs

Role NPCs are server-authoritative actors with a stable definition, a physical home position or short schedule, a conversation radius, and an assigned quest role. They are placed in the zone map via `NpcSpawnPoint` actors referencing an NPC definition ID.

| Role | Placement | Conversation role |
|---|---|---|
| Ticket clerk | Ticket counter, behind glass | Sell ticket, explain fare/class, answer destination questions |
| Security guard | Entrance scanner / platform gate | Check ticket, direct to counter/platform, enforce rules |
| Station help desk attendant | Concourse help desk | Directions, lost and found, train info, complaints |
| Tea/snack vendor | Concourse stall | Sell tea/snacks, short friendly chat, local advice |
| Porter | Forecourt / platform footbridge | Offer to carry luggage, negotiate price, give directions |
| Auto driver | Forecourt auto stand | Quote fare, ask destination, negotiate, local directions |
| Ticket checker | Platform entrance / platform | Verify ticket, tell which platform/coach, announce delay |
| Police constable | Help post / concourse | Safety help, lost item, directions |
| Waiting-room attendant | Waiting room | Facilities help, rules, directions |
| Platform vendor | Platform | Water/snacks, platform information, train chatter |
| Fellow passenger | Benches / platform | Role-play conversation partner, delay chat, directions |

Each role has **one primary conversational purpose** and **two to four secondary topics** so conversations feel natural without turning every NPC into an encyclopedia. NPC knowledge is scoped: the auto driver does not know train schedules; the ticket clerk does not give medical advice. When asked out of scope, the NPC redirects in character ("I only handle tickets — ask the help desk").

### 6.2 Ambient Crowd

Ambient passengers are visual life, not conversation partners. They are spawned and animated **client-side** using a deterministic seed shared per zone/area, a small set of character variants, and simple behaviour loops (wait, queue, walk path, sit, check phone, carry bag, board train). This keeps server CPU for role NPCs and replication.

- Ambient crowd must never look like a frozen mannequin army. At least 3–5 looping behaviours per area and staggered phases.
- Ambient characters are not quest targets and are not selectable for push-to-talk. Their nameplates are absent. The HUD explains that highlighted/nameplate characters can be spoken to.
- Ambient crowd density changes by area and time; platform and entrance are busiest, help desk and waiting room quieter.
- If the crowd looks too sparse for realism, add layered 2D/3D background people at platform ends and behind barriers, not more server actors.

### 6.3 Crowd and Conversation Priority

- Role NPCs get animation and look-at priority; ambient crowd can reduce update rate when far from player or during heavy scenes.
- A conversation with an NPC pauses nearby ambient crowd from crossing the conversation bubble (navigation avoidance volume or behavior phase change) to prevent visual clipping and audio confusion.
- Do not hide role NPCs behind a crowd wall. Place spawn points with clear player approach lanes and check in every lighting/time slice.

## 7. Audio Design

Audio carries as much realism as visuals. The soundscape has layers mixed by area and camera position:

| Layer | Examples | Implementation |
|---|---|---|
| **Ambience bed** | Station hall reverb, crowd murmur, distant trains, ceiling fans, traffic outside | Looping zone/area emitters with 3D spatialization and reverb volumes |
| **Point emitters** | Tea stall kettle, vendor calling, ticket printer, turnstile beep, announcement speaker, ceiling fan hum, auto engines | Attenuated 3D sources with randomization and distance falloff |
| **Announcements** | Departure/arrival announcements in target language + English where realistic | Pre-recorded or TTS-generated, scheduled, ducking other layers |
| **Player/NPC voice** | NPC TTS playback, human voice if enabled | Spatialized, prioritized; duck ambient/crowd under nearby speech |
| **Interaction foley** | Footsteps, bag pickup, ticket handoff, door, train door | Triggered by animation/gameplay events |
| **UI audio** | Objective progress, quest complete, mic start/stop | Non-diegetic, subtle, localized text still required |

- Use reverb zones for large hall, platform canopy, small ticket hall, stairwell. Do not apply one reverb everywhere.
- Keep speech intelligibility as a hard requirement: run a listening test with target-language voices against ambience at default volume. Lower ambience/SFX or move the NPC if speech is masked.
- Announcements are diegetic and can reinforce language learning (numbers, platform names, destinations), but quest-critical information must also be visible on boards and captions.
- Do not use real station announcement recordings unless licensed and script-cleared. Produce custom recordings in each launch language with native speakers; synthetic announcement lines can be pre-rendered with TTS after quality review.
- Sound is delivered in a packaged bank; no runtime network audio dependency for ambience.

## 8. Interaction Design

### 8.1 Starting and Ending a Conversation

1. The player approaches a role NPC within notice range. HUD shows a small prompt: name/role and **Hold [V] to speak** (or platform-appropriate show prompt).
2. On key press, client calls `BeginInteraction(npcActorId)` on the zone server. The server checks distance, line of sight, NPC availability, zone state, and sanctions.
3. On success, the server asks the AI gateway to open a conversation and returns a short-lived conversation token and endpoint to the client.
4. The client connects over WSS and captures audio while the player holds push-to-talk (or toggles it). NPC replies stream back as text/audio.
5. A conversation ends when the player walks beyond an end radius, presses Esc to leave, the NPC idle timeout expires, or the zone server ends it. Re-entering starts a new conversation or resumes a short-term session if still valid within policy.

### 8.2 Conversation UI

- Minimal, non-obtrusive: NPC name/role chip, "Listening / Not caught / Thinking / Speaking" state, live captions, hold/toggle mic prompt.
- Captions are in target language by default, with optional gloss/translation for L0/L1 and any player who enables it.
- A visible "AI" badge on NPCs, and a "Player" badge on real people. NPCs are never presented as humans.
- When STT fails or audio is unclear, the UI explicitly says so and invites a retry. The NPC never fakes understanding.
- The player can cancel/listen again. During NPC speech, player can wait, or use barge-in when enabled (later); push-to-talk interrupt behavior is defined in the AI doc.
- Hints are never the exact required sentence. Use an intent hint ("Ask where the ticket counter is"), a vocabulary nudge, or a rephrase suggestion after repeated failures.

### 8.3 Interaction Affordances

| Affordance | Player sees | Server verifies |
|---|---|---|
| NPC | Nameplate, role icon, prompt ring/glow, AI badge | Distance, line of sight, cooldown, NPC enabled, conversation slot available |
| Counter/stall | Counter sign, vendor, queue | Same as NPC unless automated |
| Ticket / object | Highlight on proximity, "Pick up"/"Inspect" prompt | Distance, ownership, quest state |
| Door / portal | Sign, prompt, loading transition | Access, destination capacity, quest state |
| Seat / bench | "Sit" prompt in waiting areas | Distance, occupancy, animation state |
| Departure board | "Read" prompt to show readable zoom panel | None or proximity only; content is world state |

## 9. Later Zones

The same zone pipeline, server map approach, NPC template, and quest model should apply to each new zone. Detailed room layouts are authored only immediately before that zone's production phase; the table below is the planning baseline.

| Zone | Anchors and flow | Core roles | Typical language functions | Reuse potential |
|---|---|---|---|---|
| **Bus Station** | Forecourt, ticket counters, bays, information desk, waiting area, kiosks | Bus conductor, booking clerk, porter, vendor, passenger | Ask which bus, buy ticket, ask travel time, find a bay, ask about a delay | Ticket hall, counters, signs, seating, transport prop kits |
| **Hospital** | Reception, registration desk, waiting area, consultation room, pharmacy counter, billing counter | Receptionist, nurse, doctor (scripted, no diagnosis), pharmacist, patient | Explain symptoms simply, book an appointment, ask directions, ask dosage timing, ask about costs | Queue, desk, sign, bench kits; quieter audio/lighting preset |
| **Office Complex** | Lobby, security desk, reception, interview room, open office, cafeteria, elevator corridor | Security guard, receptionist, interviewer, colleague, canteen worker | Introduce yourself, ask for a person, answer interview questions, ask about job details, arrange a meeting | Lobby/desk/office kit; language functions: formal register |
| **Café and Restaurant** | Entrance, service counter, seating area, kitchen pass-through, payment counter, washbasin | Server, barista, cashier, cook, other customers | Order food, ask for modifications, ask about ingredients, ask for the bill, pay | Seating, counter, food prop kits; ordering quest template |
| **Shopping Market** | Lane, shop fronts, stalls, bargaining area, payment counter, storage | Shopkeeper, street vendor, cashier, delivery worker, customer | Ask price, compare items, bargain politely, ask for a size/colour, pay | Stall and shop kits; reuses negotiation intent |
| **Residential Area** | Apartment entrance, lane, car park, neighbour doorstep, utility area | Security guard, neighbour, delivery worker, domestic helper, shopkeeper | Greet, ask for directions, receive a delivery, small talk, ask for help | Residential facade/kit; social conversation template |
| **Government Office** | Help desk, form counter, waiting hall, officer cabins, payment window | Help desk clerk, officer, peon, cashier, citizen | Ask which form, explain purpose, ask for documents, ask about status, follow up | Form/counter/sign kit; formal register and paperwork props |

Each later zone must have: a distinct visual identity, at least one zone-defining quest chain in all four launch languages, 6–12 role NPCs, 20–40 ambient crowd capacity, and an audio identity. Do not duplicate the railway station layout with different props.

## 10. Content and Authoring Pipeline

```mermaid
flowchart LR
    Brief["Zone brief<br/>story, flows, quests, language functions"] --> Grey["Greybox + scale kit<br/>collision, nav, interaction spots"]
    Grey --> Walk["Design walkthrough<br/>flow, sightlines, quest route"]
    Walk --> Art["Art pass<br/>kitbash, set dressing, materials, lighting"]
    Art --> Perf["Perf pass<br/>Lumen/Nanite, streaming, HLOD, audio"]
    Perf --> NPC["NPC + crowd placement<br/>spawn points, schedules, nav"]
    NPC --> Text["World text + localization<br/>signage, products, UI"]
    Text --> QA["QA<br/>visual, interaction, audio, language, perf"]
    QA --> Freeze["Zone content freeze<br/>versioned definition + manifest"]
```

### 10.1 Zone Production Checklist

- [ ] Zone definition validated by content validator.
- [ ] Greybox walkthrough signed off by design and language lead.
- [ ] Scale kit check passed for doors, counters, vehicles, stairs.
- [ ] Every player-visible surface uses production material.
- [ ] Every enterable room has dressing and an audio source.
- [ ] World Partition cells, data layers, HLODs configured and tested on low/high spec paths.
- [ ] `_Server` map has collision, nav, portals, NPC spawns, triggers, and blocking volumes.
- [ ] Navigation builds; role NPCs can reach interaction spots; no NPC spawned inside geometry.
- [ ] Role NPC definitions and quest bindings validated.
- [ ] Ambient crowd density and behaviour tested at peak.
- [ ] All in-world text uses localization keys and fits in all four languages.
- [ ] Audio mix passes speech intelligibility test in every conversation spot.
- [ ] Quest critical path and three alternate phrasings tested in each language.
- [ ] Reconnect and travel tested from every portal/edge case.
- [ ] Performance budgets met on reference and minimum hardware.
- [ ] Accessibility review of signs, prompts, captions, photosensitivity.
- [ ] Cultural review by native speaker/regional consultant completed.

### 10.2 Zone Definition (Illustrative Shape)

```yaml
id: bengaluru.station
world: bengaluru
display_name_key: world.bengaluru.zone.station.name
language_support: [en-IN, hi-IN, kn-IN, mr-IN]
visual_map: /Game/Worlds/Bengaluru/Station/L_Station
server_map: /Game/Worlds/Bengaluru/Station/L_Station_Server
capacity_hypothesis: 40
spawn_points:
  - id: station.forecourt.arrival
    area: forecourt
  - id: station.platform3.arrival
    area: platform_3
portals:
  - id: station.exit.to_city
    enabled: false
    target_zone: null
    reason_key: world.portal.construction
npc_spawns:
  - npc_id: station.ticket_clerk_01
    actor_tag: npc_ticket_clerk_01
    area: ticket_hall
    spawn: station.ticket_hall.counter_2
    enabled: true
areas:
  - id: forecourt
    display_name_key: world.station.area.forecourt
    ambient_audio_key: amb.station.forecourt
  - id: ticket_hall
    display_name_key: world.station.area.ticket_hall
    ambient_audio_key: amb.station.ticket_hall
```

This definition is a planning sketch. The final JSON Schema in `contracts/content` is authoritative and validated in CI.

## 11. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| The station looks like a generic Western asset pack with Indian signs | Raycast art direction from real references, Indian kitbash/dressing, native-speaker and regional review, custom hero props where needed |
| Empty or theme-park feeling | Dense dressing rules, multi-layer audio, ambient crowd, functional rooms, no dead-end service spaces |
| Scale mistakes on characters, counters, trains | Scale kit and measured reference blocks; formal check in art review |
| Performance collapse from Lumen, Nanite, crowd, and audio | Budgets from day one, streaming cells, HLOD, client-side crowd, perf gate before content lock, fallback in settings |
| World text breaks in Kannada/Devanagari | Localization pass during greybox, font/texture layout in all four languages, automated overflow checks where possible |
| Player cannot find an NPC or objective | Landmark and sign hierarchy, multiple world cues, readable HUD objective, ask-any-role flexibility, playtest first-session comprehension |
| Static "frozen" station | Announcements, schedules, train arrival, vendor calls, crowd loops, fans, steam, light changes; schedule small events to make the place feel active |
| Legal/trademark issues from real brands or logos | Fictional brands and station identity; license register; legal review before content lock |
