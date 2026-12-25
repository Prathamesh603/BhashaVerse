# Asset Strategy

> Status: Sourcing and production baseline · Research snapshot: 2026-12-25
> Related: [GAME_WORLD_DESIGN.md](GAME_WORLD_DESIGN.md) · [TECH_STACK.md](TECH_STACK.md) · [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md)
>
> **Licenses and catalog listings change.** Every asset must be re-verified at purchase time. Nothing in this document is legal advice.

## 1. Strategy in One Sentence

**Buy the broad, ordinary, expensive-to-model content; commission only the specific Indian anchors and hero assets that make a place feel real; adapt everything into one coherent art direction.**

Building a realistic Indian transit station, hospital, market, and cast of urban characters from scratch would take years. Buying only generic packs would produce a place that looks like a Western template with Indian props dropped in. The viable path is a **hybrid**:

1. **Licensed kits** for base architecture, furniture, fixtures, foliage, vehicles, and utility props.
2. **Targeted custom/commissioned content** for Indian signage, railway/station identity, clothing, vehicles, food stalls, and culturally specific details.
3. **A strong internal dressing and lighting pass** that unifies everything into one photographic, local look.

## 2. What to Buy vs. Build

| Category | Buy | Commission / Build in-house | Why |
|---|---|---|---|
| **Architecture shells** (station shed, walls, ceilings, floors, stairs) | Modular interior/industrial/transit kits where they fit | Station facade, overbridge, ticket hall shell if kits do not fit | Shells are expensive; modular kits are reusable across zones |
| **Interior fixtures** (counters, benches, doors, railings, lights, fans, shelves, bins) | General PBR prop packs; kits | Signage-bearing counters and hero help desk | High reuse, low cultural specificity |
| **Station hero props** (departure board, ticket machines, barriers, platform signs, benches with name boards) | Base meshes where possible | Mostly custom + local detail | Identity props carry the Indian railway feel; must be plausible, fictional, and readable |
| **Vehicles** (auto rickshaw, taxi, city bus, train coach) | Any well-made licensed model that can hold up close | Train exterior/coach if licensed kit is unavailable or poor | Autos and buses are immediately recognizable India; generic foreign vehicles break realism |
| **Characters** | MetaHuman / licensed realistic character bases; scan clothing if needed | Regional faces, body variation, hair, Indian clothing set, staff uniforms, voice personas | Generic characters read as tourists in a local station |
| **Character animation** | Licensed mocap/locomotion/idle/talk packs; MetaHuman animation tools | Specific interaction animations (handing ticket, checking phone, carrying bag, platform wait) | Basic locomotion is commodity; context-specific motion sells the place |
| **Food, goods, signage** (tea stall, snacks, books, forms, tickets, price boards) | Food prop packs, generic goods | Indian snack/tea stall sets, local product labels, bilingual signage | Small local detail does heavy lifting for authenticity |
| **VFX** (steam, dust, rain, light shafts, fans, pigeons) | Engine/particle marketplace packs | A few station-specific effects | Commodity |
| **Ambient audio** | Licensed Indian city/station/crowd recordings where authentic | Field record or commission custom ambience; announcement scripts and voices | Generic crowd loops sound wrong; recording in India has legal/logistical needs |
| **Music** | Licensed or commissioned short themes | Small original theme suite | Not gameplay-critical; avoid distracting from speech |
| **Voice** | — | Native voice actors for announcements/static lines; TTS for dynamic NPC lines | Human voice for fixed station announcements; TTS for conversational variety |
| **UI/icons/fonts** | Licensed icon set, open fonts with proper licenses | HUD and game UI system | Ensure Devanagari and Kannada coverage |

## 3. Marketplace and Source Evaluation

Capabilities and entitlements below were checked at the snapshot; always re-open the license page for the specific listing.

### 3.1 Primary Sources

| Source | Best for | Commercial license notes | Role |
|---|---|---|---|
| **Fab** (Epic's marketplace) | UE-native environment kits, characters, props, VFX, audio; Quixel Megascans migrated here | Fab Standard License allows commercial use and modification; some assets have Professional or other tiers. Check the asset's license tier before use. | **Primary** for UE environment kits and props |
| **Unreal Engine Marketplace content already migrated to Fab** | Legacy UE packs | Follow the listing's current Fab license | Primary |
| **Quixel Megascans on Fab** | Scan-based surfaces, decals, props, foliage | Check Fab license terms per asset; many are usable under standard terms, some restrictions apply | Surfaces and set dressing |
| **Sketchfab** | Specific Indian props/vehicles/buildings | Licenses vary per asset; **editorial-only** assets cannot be used in a commercial game. Prefer CC/standard commercial licenses with clear terms. | Targeted props, after legal check |
| **CGTrader / TurboSquid** | Vehicles, trains, specific Indian models | Per-asset royalty-free/extended licenses; check redistribution and game-use terms | Vehicles and niche assets |
| **ArtStation Marketplace** | High-quality props, vehicles, scene kits | Per-asset license; confirm commercial game use | Hero props and Indian-specific kits |
| **Unity Asset Store** | Some useful characters, audio, textures | Unity EULA: usable in Unity; **not automatically licensed for Unreal**. Do not import unless the listing explicitly permits other engines or a separate license is obtained. | Avoid unless license explicitly covers Unreal |
| **BlenderKit / Poly Haven / ambientCG** | CC0/royalty-free materials, HDRIs, some models | Check each asset's license; CC0 is safest | Materials, HDRIs, background assets |
| **Mixamo** | Humanoid animations | Adobe license permits use in games; verify current terms and attribution restrictions | Locomotion and gesture animations |
| **A Sound Effect / Boom Library / Soundly / ASoundEffect** | Ambience, foley, crowd, train, market, traffic | Per-license; check whether use in a commercial game and streaming/redistribution terms are allowed | SFX and ambience |
| **Freesound** | Specific field recordings | Per-sound: CC0, CC-BY, CC-BY-NC. **Never use NC in a commercial game.** CC-BY requires attribution. | Supplemental recordings, with license tracking |
| **AudioJungle / Musicbed** | Music and some SFX | Per-license; check game use and monetization terms | Music, sparingly |
| **Indian creators / local artists / field recordists** | Culturally specific props, vehicles, clothing, signage, ambience | Direct commission with written assignment and delivery spec | Custom work and authenticity |

### 3.2 What Not to Use

- Editorial-only, non-commercial, or "personal use" assets in the game.
- Assets with unclear provenance, ripped game content, AI-scraped models with unknown rights, or "free download" sites with no license.
- Real brand logos (Indian Railways, banks, telecoms, food brands, film posters) on in-world surfaces without written permission. Use fictional brands and a fictional station identity.
- Real people's likenesses, voices, or identifiable private locations without releases.
- Unlicensed music or popular film songs, even as ambient background.

### 3.3 Candidate Sourcing Board (to evaluate during Phase 1/2)

Do not commit to a specific pack without a visual and license review. In the first two weeks of the asset spike, build a shortlist with screenshots, triangle/material quality, UE version, license tier, price, and "does it need an Indian dressing pass?" columns.

| Need | Search terms / classes on Fab & other sources | Evaluation criteria |
|---|---|---|
| Station architecture | "train station", "railway station", "transit hub", "industrial interior", "modular station" | Scale, modularity, UE5 compatibility, roof/truss quality, whether it can be localized |
| Ticket hall and concourse | "public building interior", "ticket office", "waiting room", "airport terminal", "government office" | High ceilings, counters, benches, ceiling lights, queue rails |
| Exterior / forecourt | "urban street", "Indian street", "parking", "bus stop", "auto rickshaw", "city building facade" | Modern Indian references, not generic European/US streets |
| Vehicles | "auto rickshaw", "Indian taxi", "city bus India", "Indian train coach" | Proportions, materials, LODs, interior if player boards |
| Characters | MetaHuman + "Indian clothing", "kurta", "saree", "salwar", "uniform", "backpack", "luggage" | Realistic proportions, script-compatible naming, animation readiness |
| Animation | "locomotion pack", "idle pack", "conversation gestures", "carry bag", "phone", "standing queue" | Foot IK, root motion compatibility, talking/listening poses |
| Food and market dressing | "tea stall", "chai", "Indian sweets", "snack stall", "fruit stall", "market goods", "steel tiffin" | Close-up quality, authentic objects, not stereotyped decoration |
| Signage and print | Custom. Use real-world reference for formats: platform boards, fare charts, timetable boards, ticket stock, notice boards. | Legibility at player distance, localization fit, fictional brand system |
| Audio | "Indian railway station ambience", "Indian city traffic", "crowd murmur", "chai stall", "train horn", "announcement chime" | Recorded in India, clean loops, no identifiable copyrighted PA announcements |

### 3.4 Asset Retail Budget Envelopes (Planning Hypotheses)

Actual cost depends on quality, licenses, and how much is commissioned. These are **planning envelopes**, not quotes.

| Category | Pilot/Station scope | Notes |
|---|---|---|
| Environment kits and modular architecture | $5,000–$20,000 | May include reusable interiors for later zones |
| Individually licensed hero props and vehicles | $1,000–$8,000 | Auto rickshaw, train coach, ticket machines, boards; verify game-use license |
| Characters and clothing | $2,000–$10,000 | MetaHumans reduce base cost; clothing and hair still need purchase/authoring |
| Animation packs | $1,000–$5,000 | Locomotion, idles, conversation gestures |
| Audio/SFX/music | $1,000–$5,000 | Includes stock; customs recording/commission extra |
| Custom asset commissions (10–20 assets) | $5,000–$25,000 | Depends on contractor rates and complexity |
| **Total external asset purchases (station + reusable kits)** | **$15,000–$70,000** | Excludes internal labor, tech art, and later zones |

Keep a monthly asset spend log and reconcile against the license register. Never buy an "extended" or "team" license unless the team size and distribution terms require it.

## 4. Currency, Culture, and Style

### 4.1 The Cohesion Problem

A station built from five packs will show five material languages: different concrete tones, metal roughness, grime scale, texel density, and prop proportions. The art director must enforce:

- A **master material library** with shared concrete, plaster, painted metal, steel, wood, plastic, glass, fabric, paper, and rubber families. Imported assets are remapped or adjusted to these masters where practical.
- A **shared decal and grunge library**: water streaks, shoe scuffs, dust, oil, floor wear, wall patches, paan/tea stains (used tastefully), paint peeling, taped notices.
- A **shared color and lighting script** for the station: wall paints, signage colors, plastic chair colors, uniforms, and shop awnings.
- A **final dressing pass** by the environment artist for every area, regardless of how good the source kit is.
- A **screenshot review** at player eye height from 8–12 representative viewpoints. If a frame looks like a kit showcase, it needs more local specificity.

### 4.2 What Makes an Indian Urban Place Read as Real

- **Layering and improvisation:** cables, signs, notices, hand-painted boards, extension cords, temporary stalls, plastic chairs, water bottles, brooms, dustbins, crates, ceiling fans, tube lights, damp patches, patched floors.
- **Bilingual/multilingual text:** Kannada and English in Bengaluru, with Hindi/English in many central spaces. Language-specific worlds change the dominant language.
- **People and clothing:** diversity of skin tones, ages, body types, and clothing (saree, salwar kameez, kurta, shirt/trousers, jeans/T-shirt, uniforms, school bags, luggage). Avoid a uniform "foreign tourist" or "festival costume" look.
- **Transit rituals:** queueing, checking phones, chai cups, tiffin boxes, luggage piles, ticket checking, porters in red uniforms, auto drivers waiting, vendors calling, families on platform benches.
- **Material honesty:** Indian stations are often worn, repaired, overlaid, and improvised rather than pristine. Clean but not sterile; detailed but not cluttered into unreadable noise.
- **Avoid caricature:** no cows wandering through the ticket hall, no "turban = all Sikh characters", no poverty porn, no Bollywood dance loops, no every-surface marigold. Realism includes middle-class normalcy, modernity, and dignity.

### 4.3 Character Art Direction

- **Faces and skin tones:** South Asian diversity across regions, ages, and genders. Do not clone one face across the crowd. Use MetaHuman or high-quality character bases with varied head/body builds; clothing must fit the body.
- **Wardrobe categories:** station staff (ticket clerk, security, porter, cleaning, ticket checker), commuters (office workers, students, families, elderly, labourers, shoppers, travellers with luggage), vendors (tea, snacks, books, water), transport workers (auto driver, bus driver/conductor).
- **Clothing quality:** garments need believable fabric, folds, and fit. Saree drape, kurta, salwar, dupatta, and uniform details should be reviewed by a cultural consultant, not guessed from low-poly references.
- **Readability for gameplay:** role NPCs have a silhouette/color cue (uniform, stall, counter position) so players can identify them at a distance. Do not rely on tiny nameplates alone.
- **Animation:** idle weight shifts, phone checking, talking gestures, listening nods, handing items, counting change, carrying bags, queue shuffle. TTS audio drives lip sync; a generic "talking" gesture layer covers body language. Avoid every NPC using the exact same idle loop.
- **Performance:** LODs and reduced bone counts for ambient crowd; full characters for role NPCs. Limit cloth simulation to hero characters; baked/skinned cloth for crowd.

## 5. Asset Technical Standards

### 5.1 Engine and File Conventions

- Project is UE5 with a pinned engine version. Import using the project's Interchange/FBX/glTF pipeline. Do not mix import paths without a reason.
- Units: meters in source when possible; centimeters in UE. 1 unit = 1 cm. Real-world scale.
- Pivot at logical base center; doors pivot at hinge; props pivot at contact point; vehicles at ground midpoint.
- Naming: `SM_` static mesh, `SK_` skeletal mesh, `T_` texture, `M_` material, `MI_` material instance, `A_` animation, `S_` sound wave, `NS_` Niagara system, `BP_` Blueprint, `ABP_` animation blueprint, `DT_` data table, `WBP_` widget. Group by zone and kit, not by marketplace source.
- Folder layout: `/Game/Worlds/Bengaluru/Station/{Architecture,Props,Signage,Lighting,Audio,VFX}` and `/Game/Shared/Kits/{Name}` for reusable kits. Imported packs live under `/Game/Imported/{Source}/{Pack}` until adapted, then move to shared/zone folders.
- Source files, receipts, license PDFs, and marketplace order IDs are stored in the asset register outside the runtime Content folder.

### 5.2 Mesh and Material Budgets (Hypotheses)

| Asset class | Triangles | LODs | Material slots | Texture max |
|---|---|---|---|---|
| Hero prop (ticket machine, board, counter) | 15k–80k | 3 LODs if not Nanite; Nanite eligible | 2–4 | 2K–4K |
| Standard prop | 2k–15k | 2–3 | 1–2 | 1K–2K |
| Modular architecture piece | 2k–25k | 2–3 | 1–3 (shared materials) | 2K; tiling 1K–2K |
| Vehicle (hero, player close) | 40k–150k | 3 | 3–6 | 2K–4K |
| Vehicle (background only) | 5k–25k | 2 | 1–2 | 1K |
| Role NPC character | 60k–150k (LOD0) | 3–4 | 2–4 (skin, eyes, clothing, hair) | 2K–4K skin/cloth |
| Ambient crowd character | 15k–40k (LOD0, reduced bones) | 3 | 1–2 | 1K–2K |
| Food/prop clutter | 100–2k | 1–2 or instanced | 1 (shared atlas) | 512–1K |

Use Nanite for dense static geometry where it reduces draw calls and LOD work without blowing memory; keep fallback LODs for non-Nanite/low-spec paths. Skeletal meshes are not Nanite in current common workflows, so LOD and bone budgets matter for characters.

### 5.3 Texture and Material Rules

- ORM/packed masks where the pipeline supports them (AO/Roughness/Metallic), consistent across imported and custom assets.
- sRGB for base color/emissive; linear for normal/roughness/metal/AO.
- Trim unused alpha; avoid 4K textures on props that occupy 10 pixels on screen.
- Use material instances and shared master materials. Do not create a unique material per imported prop unless justified.
- Text-bearing textures: at least 2x the on-screen pixel density needed at closest interaction range, with mipmaps that keep text legible. Use texture groups or virtual textures if it helps.
- Check energy conservation and roughness response with Lumen. Imported roughness maps often need adjustment.

### 5.4 Collision and Navigation

- Static environment: simple convex collision authored in source or generated with Reviewed settings; never use complex-as-simple on large meshes. Test character capsule on stairs, ramps, doors, counters, and railings.
- Props that block movement have simple collision; small clutter does not block players unless necessary.
- Navmesh: generate on the server map; verify pedestrian paths around counters, queues, benches, and doorways. Dynamic obstacles from NPCs use avoidance or temporary nav modifiers.
- Doors: define pivot, collision, interaction volume, and server-side open/close state. Automatic doors can be server-triggered with client prediction only if they cannot trap players.

### 5.5 Audio Standards

| Class | Format / spec | Notes |
|---|---|---|
| Ambience beds | 48 kHz stereo, loopable, 30–120 s | Normalize consistently; separate layers for crowd, room tone, exterior, traffic |
| Point SFX | 48 kHz mono/stereo, short | Mono for 3D emitters; avoid clipping |
| Foley | 48 kHz mono, variations | Footsteps by surface, interaction sounds |
| Music | 48 kHz stereo | Subtle menu/quest moments; never compete with speech |
| Announcements/static NPC lines | 48 kHz or 24 kHz mono | Native speaker recordings; normalized; localized sets |
| Dynamic NPC TTS | 16–24 kHz streamed from provider | Client resamples as needed; never stored permanently |

Keep source `.wav` files out of Git LFS if large; store masters in asset storage and commit only selected source assets or import metadata per the project's art version-control policy.

## 6. Asset Pipeline

```mermaid
flowchart LR
    Need["Content need<br/>from zone/quest brief"] --> Search["Source search<br/>marketplaces + commissions"]
    Search --> Trial["License check + trial purchase<br/>low-res or watermarked preview if available"]
    Trial --> Import["Import to staging folder<br/>UE Interchange/FBX/glTF"]
    Import --> Validate["Technical validation<br/>scale, pivot, tris, materials, collision, LODs"]
    Validate --> Adapt["Adapt<br/>remap masters, localize signs, add wear, reduce cost"]
    Adapt --> Review["Art + cultural + gameplay review"]
    Review --> Register["License register + receipt<br/>asset ID, source, terms, use"]
    Register --> Integrate["Integrate into shared kit / zone map"]
    Integrate --> Perf["Performance + memory check"]
    Perf --> Ship["Freeze in versioned content build"]
```

### 6.1 Stages

1. **Request:** zone brief, art director, or quest designer identifies a need. Include reference images, dimensions, interaction use, and closest camera distance.
2. **Source:** look for an existing licensed asset first. Record candidate links, price, license, and quality. Do not purchase without confirming commercial game use and UE compatibility.
3. **Trial/import:** import into a staging map; test at real scale next to the 1.8 m character and with Lumen lighting.
4. **Technical validation:** triangle count, LODs, collision, pivot, materials, texture budget, rig naming, animation compatibility.
5. **Adaptation:** assign shared masters, fix scale/materials, adjust wear, replace text with localization keys, add collision/LODs, convert to Nanite where appropriate.
6. **Review:** art director for visual cohesion, language lead for text/culture, design for readability and interaction, audio for speech masking if relevant.
7. **Register:** every asset gets an entry with license proof and constraints. Assets without a register entry cannot enter a content build.
8. **Integrate:** move into `Shared/Kits` or zone folders; document reuse.
9. **Verify:** run asset validation plus zone perf capture. Large texture/mesh additions need a review of the zone budget.

### 6.2 Custom Commission Brief Requirements

For commissioned assets (models, textures, audio, voices, writing), the brief includes:

- Deliverable list, poly/texture budgets, format, rig/animation expectations, engine version.
- References and cultural notes; explicit "avoid" list.
- Delivery milestones: blockout/whitebox, high-res, game-res, textures/materials, collision/LODs, final files.
- License: work-for-hire assignment or broad exclusive commercial license; source files delivered; no third-party unlicensed content; warranty of originality.
- Provenance: creator must list any stock textures/brushes/fonts used and their licenses.
- Acceptance tests: import into UE, scale, perf, in-engine lighting check.
- Payment milestones tied to acceptance, with a final license/register handoff.

For voice actors: script, language/region, tone, pronunciation notes, usage scope (game, marketing, AI training?), session terms, consent/ release, and whether synthetic voice cloning is allowed. Do not clone a voice without explicit written permission.

## 7. Asset Register and Version Control

### 7.1 License Register Fields

Store in `content/provenance/asset-register.csv` (or a small database/CSV pair) and link each imported asset via a `Provenance` field or folder README.

| Field | Example |
|---|---|
| `asset_id` | `env.station.ticket_counter_001` |
| `source` | Fab / CGTrader / Commission / In-house |
| `listing_url_or_contract_id` | Order/receipt reference |
| `creator` | Creator name |
| `license_name` | Fab Standard / Commission assignment / CC0 |
| `license_url` | Link or stored PDF path |
| `purchase_date` | ISO date |
| `price_usd` | Number |
| `commercial_use` | yes/no |
| `modification_allowed` | yes/no |
| `redistribution_terms` | What is allowed outside the game |
| `attribution_required` | yes/no + credit string |
| `used_in` | Zone/asset paths |
| `restrictions` | Territory, platform, term, engine restrictions |
| `reviewed_by` | Name/date |
| `notes` | e.g., "clothing geometry edited; original textures replaced" |

### 7.2 Source Control

- **Git** for code, configs, docs, content YAML, contracts, and small text assets.
- **Git LFS** for selected binary UE assets if the team accepts lock/merge discipline for `.uasset`/`.umap`; set patterns in `.gitattributes`.
- **Art version control** (Perforce Helix Core, Diversion, or an equivalent) is recommended once more than 1–2 artists work concurrently. Unreal binary assets do not merge; exclusive checkouts and file locking prevent lost work.
- **Large source packs and purchased raw downloads** live in artifact storage or a shared drive, not in Git. The repository holds imported/adapted UE assets and the register.
- **Do not commit** marketplace ZIPs, personal license PDFs with private data, API keys, or large uncompressed audio/video masters.

If the team stays on Git LFS for simplicity during the pilot, adopt strict file ownership, exclusive locks, and small commit scopes. Revisit when concurrent art edits cause conflicts more than once a week.

### 7.3 Content Build Manifest

Every content release records: asset register version, content definition versions, UE project commit, engine version, build ID, and a hash of the generated content bundle. This makes license audits and rollback possible.

## 8. Reuse Plan Across Zones

| Shared kit | Contents | Zones |
|---|---|---|
| **Civic counter kit** | Counters, queue rails, service windows, help desks, waiting benches, signs, notice boards | Railway station, hospital, bus station, government office, office lobby |
| **Retail stall kit** | Modular stalls, awnings, shelves, crates, food display, cash box, price boards, plastic chairs | Railway station, café, market, bus station |
| **Transit kit** | Platform furniture, railings, departure boards, ticket machines, bins, wayfinding, acoustic signage | Railway station, bus station |
| **Interior shell kit** | Wall/ceiling/floor modules, doors, windows, lights, fans, cable trunks, ducts | All interior zones |
| **Street kit** | Sidewalk, curb, shopfront, road markings, street furniture, utility poles, drainage | Forecourts, market, residential, bus station |
| **Character kit** | Body/face bases, wardrobe sets, uniforms, hair, animation sets | All zones |
| **Audio kit** | Room tones, crowd layers, street layers, foley, UI sounds | All zones |
| **Signage system** | Materials, frames, fonts, localization pipeline for physical signs | All zones |

A kit is "shared" only after its assets are adapted to the master material library and naming conventions. Do not copy/paste raw marketplace folders into every zone; that explodes memory and license-tracking work.

## 9. Quality Gates

| Gate | Check | Blocker if failed |
|---|---|---|
| **License gate** | Commercial game use, engine/format compatibility, no editorial/NC terms, register entry exists | Yes |
| **Scale gate** | Real-world dimensions against scale kit; character/vehicle/door/counter sanity | Yes |
| **Visual gate** | Master material, PBR, no missing textures, no obvious imported-pack seams, Lumen look | Yes |
| **Culture gate** | Text, clothing, signage, objects reviewed by native speaker/regional consultant | Yes for player-visible hero content |
| **Gameplay gate** | Collision, nav, interaction volumes, readable affordance, no blocking of quest paths | Yes |
| **Performance gate** | Zone budget met; texture/mesh/audio memory within allocation | Yes |
| **Localization gate** | Text fits in all four languages, fonts licensed and packaged, no missing glyphs | Yes for text-bearing assets |
| **Provenance gate** | Source files, receipt, contract, releases stored; no unknown-license assets | Yes |

## 10. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Marketplace packs do not look Indian enough | Budget for local dressing and hero commissions; use references; hold an early visual spike before buying many kits |
| Mixing packs looks like a patchwork | Master materials, shared decals, art direction reviews, final unified lighting/dressing pass |
| License violation discovered late | License gate at import; register required for content build; prefer Fab Standard/permissive licenses; legal review of high-risk sources |
| Scope explodes into buying too much | Start with a small station kit list; buy for one zones' needs; reuse before new purchase |
| Real brand/trademark exposure | Fictional brands and station identity; no real logos/posters without permission |
| Performance cost of high-res assets | Budgets at import; LODs/Nanite; texture limits; validation tool; perf gate |
| Character/cultural authenticity misses | Early cultural review, native-speaker casting for voices, diverse body/face/clothing set, avoid stereotypes |
| Binary asset merge conflicts | Art version control or strict LFS locking; file ownership; small commits |
| Art team blocked on source files | Commission brief requires source files and licenses; register stores contract links |

## 11. Sources

- Fab licensing and FAQ: https://www.fab.com/ · https://www.fab.com/eula
- Quixel Megascans on Fab: https://www.fab.com/ (verify each asset's current license)
- Sketchfab licenses: https://sketchfab.com/licenses
- CGTrader licenses: https://www.cgtrader.com/license
- TurboSquid licenses: https://www.turbosquid.com/License
- ArtStation Marketplace license: check the listing/license page at purchase
- Unity Asset Store EULA: https://unity.com/legal/as-terms (engine restriction)
- Mixamo FAQ/license: https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html
- Creative Commons licenses: https://creativecommons.org/licenses/
- Freesound licenses: https://freesound.org/help/faq/
- MetaHuman: https://www.unrealengine.com/en-US/metahuman
- Unreal Engine asset import and LOD/Nanite docs: https://dev.epicgames.com/documentation/en-us/unreal-engine/
- Full research register: [SOURCES.md](SOURCES.md)
