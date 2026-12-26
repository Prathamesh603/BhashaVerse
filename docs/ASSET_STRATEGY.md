# Asset Strategy

> **Implementation status (2026-12-26):** Assets in use and their licences are listed in `apps/city/UPSTREAM.md`, `apps/web/asset-register.json` and `apps/web/asset-register.characters.json`. City base: HongKongThreejs (MIT). Asset approvals A-01 and A-02 are still pending. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
> Related: [GAME_WORLD_DESIGN.md](GAME_WORLD_DESIGN.md) · [TECH_STACK.md](TECH_STACK.md) · [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md)
>
> **Licenses and catalog listings change.** Every asset must be re-verified at purchase time, and the purchased terms must be snapshotted into the asset register. Nothing in this document is legal advice.

## 1. Principles and Operating Model

**Buy the broad, ordinary, expensive-to-model content; commission only the specific Indian anchors and hero assets that make a place feel real; adapt everything into one web-optimized, coherent art direction.**

Building a realistic Indian transit station, hospital, market, and cast of urban characters from scratch would take years. Buying only generic packs would produce a place that looks like a Western template with Indian props dropped in. The viable path is a hybrid:

1. **Licensed kits** for base architecture, interiors, furniture, fixtures, foliage, vehicles, and utility props.
2. **Targeted custom or commissioned content** for Indian signage, station identity, clothing, vehicles, food stalls, and culturally specific details.
3. **A strong internal dressing, lighting-bake, and optimization pass** that unifies everything into one photographic, local look and into web budgets.
4. **A provenance gate** that prevents unclear-license or incompatible assets from entering a browser build.

### 1.1 Non-Negotiable Principles

| Principle | What it means in practice |
|---|---|
| **Buy or adapt before build** | Search licensed sources first for commodity assets. Build only when the asset is hero, culturally specific (and no credible licensed option exists), or cannot be made to fit web budgets and cohesion. |
| **Web-optimized by default** | Target is a Three.js + WebGPU browser client with a WebGL2 fallback: standard glTF/GLB, KTX2/Basis textures, Meshopt or Draco geometry compression, bounded draw calls/triangles/memory, chunked loading from a CDN. Source files may be heavy; **runtime files may not**. |
| **License and provenance first** | No asset enters a build without a register entry, license terms snapshot, receipt, and clear commercial web-game-use rights. A marketplace logo is not a license; the specific listing terms govern. |
| **One art direction** | Master materials, palette, wear language, scale grid, texel density, signage system, and lighting look are enforced across every source. Imported packs are adapted, not pasted. |
| **Fictional, plausible identity** | Real railway/bank/telecom/FMCG logos, copyrighted posters, real people's faces/voices, and real station announcements are avoided. A fictional station identity and brand system avoid trademark and approval friction. |
| **Reuse is designed** | Shared kits, modular props, character bases, animation sets, and audio layers are built once and reused across zones. Duplicate raw marketplace folders are not copied into every zone. |
| **Every asset is replaceable** | The register links every published file hash to its source and license, so a take-down or license issue can be traced and remediated quickly. |
| **Performance numbers are hypotheses** | Budget tables in this document are planning envelopes to measure during the Phase 2 visual/performance spike, not measured benchmarks. |

## 2. Asset Categories and Sourcing Options

### 2.1 Category Plan

| Category | What we need | Representative sources | License caveats | Default decision |
|---|---|---|---|---|
| **Environment kits** | Station shed, concourse, ticket-hall shell, platforms, stairs, railings, modular interior and urban kits | Fab (marketplace content, including Quixel/Megascans material and prop libraries where offered), CGTrader, TurboSquid, ArtStation Marketplace, BlenderKit, Poly Haven / ambientCG for materials and HDRIs | Per-listing license tiers; Fab has Standard and higher tiers and not every asset is under the same terms; Quixel content terms depend on the current Fab license for that asset. Engine and seat terms vary. | **Buy/adapt** modular kits; **commission** the Indian station facade and identity pieces where kits are generic. |
| **Props and set dressing** | Benches, bins, queue rails, fans, tube lights, counters, shelves, crates, luggage, tiffin, bottles, brooms, cables, plastic chairs | Fab, Sketchfab, CGTrader, TurboSquid, BlenderKit, Poly Haven (some models) | Sketchfab licenses include CC variants and editorial-only; **editorial-only cannot be used in a commercial game**. Check each listing; avoid unclear or AI-provenance listings. | **Buy/adapt** commodities; **buy or commission** Indian-specific props such as tiffin carriers, pressure cookers, steel tumblers, snack displays, hand-painted boards. |
| **Hero and identity props** | Ticket machines, departure boards, fare charts, platform number boards, station name boards, ticket stock, stamps, forms | Mostly custom/commissioned; some base meshes from marketplaces | Real-world Indian railway logos, real ticket designs, and real brand marks are not used without permission. Base meshes from marketplaces must allow modification and game use. | **Commission/build** with native-speaker review; base geometry purchased where helpful. |
| **Vehicles** | Auto rickshaw, Indian taxi/hatchback, city bus, train coach, parked two-wheelers | CGTrader, TurboSquid, Fab, ArtStation Marketplace, Sketchfab (license check required) | Game-use/redistribution terms vary; some "royalty-free" models limit redistribution to an end product. Check triangle count, LODs, interiors, and real-world proportions. | **Buy/adapt** hero vehicles and coaches; **buy** background vehicles; **commission** the station-specific coach or canopy if needed. |
| **Characters and NPCs** | Realistic South Asian adults across age, gender, body type, region, and role; staff uniforms and everyday clothing | Character Creator/Reallusion and its content ecosystem, Blender Studio, Fab, ArtStation Marketplace, CGTrader; custom sculpt/garment work | Character-generator export licenses may restrict downstream redistribution or require certain tiers. Mixing faces/clothing from multiple sources needs a clean-license check. Garment topology and rigging must survive web optimization. | **Buy base generators/bases + adapt** into a modular character kit; **commission** hero faces/wardrobe where base options miss. |
| **Characters' clothing** | Saree, salwar kameez, kurta, dupatta, office shirts/trousers, jeans/T-shirt, school uniforms, porter uniforms, aprons, security uniforms | Reallusion/Character Creator outfits, marketplace clothing packs, direct commissions from garment artists | Check rig compatibility, garment physics/baked folds, and whether outfit files can be exported to glTF/FBX for the web. | **Buy/adapt**; **commission** a small modular wardrobe for regional accuracy and reusable role costumes. |
| **Animation** | Locomotion, idles, conversation gestures, listening, phone use, queue shuffle, carry bag, sit, hand over item | Mixamo, Fab, ArtStation Marketplace, CGTrader, Blender Studio, custom Blender animation | Mixamo is governed by Adobe's current terms; verify game use and attribution requirements. Marketplace packs vary in rig compatibility and root-motion licensing. | **Buy/adapt** locomotion and idles; **commission/retarget** interaction clips (ticket handoff, ticket checking, carrying luggage). |
| **Textures and materials** | Concrete, plaster, paint, steel, tile, wood, plastic, glass, fabric, paper, rubber, grime, decals, tiling surfaces | Poly Haven, ambientCG (many CC0 assets), Fab/Megascans, BlenderKit, custom scan/bake | CC0 is simplest to clear; still keep a record. CC-BY requires attribution. Never use NC assets. Photogrammetry may carry baked lighting, which must be cleaned for a baked-lightmap pipeline. | **Buy/free-adapt** tiling materials; **build** a master material library; **bake** hero unique textures. |
| **Sky and environment lighting** | Afternoon Bengaluru sky, soft overcast variant, reflection environment map | Poly Haven HDRIs (CC0), custom procedural sky, internally rendered PMREM | If an HDRI is used, check its license and location; generic sky HDRIs are acceptable, but a foreign city skyline in a reflection should not sell the setting. | **Use CC0/HDRI or generate**; bake zone lighting in Blender and ship lower-resolution PMREM/KTX2. |
| **VFX and particles** | Steam, dust, rain entrance (out of scope for v1 dynamic weather), sparks, pigeons, fan motion, light dust motes | Custom Three.js particles; some marketplace texture sprites/atlases | Strange Marketplace licensing is not worth the risk for simple effects; verify sprite/atlas rights. | **Build in-house** with TSL/standard particles and cheap textures. |
| **Ambient audio and SFX** | Indian station/city/crowd beds, ceiling fans, tea stall, ticket printer, turnstile/scanner, train idle/horn, footsteps, utensils, vendor calls, handles/doors | Field recording/commissions; A Sound Effect, Boom Library, Soundly, Freesound, AudioJungle | Freesound is per-sound (CC0, CC-BY, CC-BY-NC). **Never use NC in a commercial game.** CC-BY needs credits. Commercial libraries may prohibit redistribution or public delivery as separate files; verify the game-use/streaming terms. | **Buy** commodity SFX; **record or commission** Indian city/station/crowd ambience and vendor calls; build announcement sets with native voices. |
| **Music** | Menu, short quest-complete stinger, subtle transitions | Commissioned composer, AudioJungle, Musicbed, Artlist-type libraries (verify current) | Per-track license, term, territory, allowed platforms, monetization, and whether the track can be used in a game/streaming service. Avoid popular film songs and unlicensed music. | **Commission or license** a small original suite; keep it out of the speech band and mostly non-diegetic. |
| **Fonts and signage** | Kannada, Devanagari, Latin UI and world-signage fonts | Google Fonts / Noto (SIL Open Font License), licensed UI type foundries, custom lettering | Check license for embedding, subsetting/modification, and commercial use. Some "free" fonts are personal-use only. Reserved font name rules may apply to modified/subset files. | **Use OFL fonts** (Noto families) for UI and sign textures after legal verification; **license** a display typeface only if the identity needs it. |
| **Voice** | Fixed announcements, station calls, static NPC lines, dynamic NPC TTS | Native-speaker voice actors under commission; Sarvam Bulbul v4 Flash via server-side AI flow | Voice actor release must cover game use and any synthetic processing/cloning. TTS provider terms govern output use, voice IDs, retention, and prohibited impersonation. No cloning of real people without written consent. | **Commission** announcements/static lines; **use provider voices** for dynamic NPC speech; **generate announcements via reviewed TTS or human recording** per cost/quality test. |
| **UI icons and HUD art** | Accessible icons, objective/journal art, badges, maps | Open icon sets (verify license), in-house design | Icon licenses vary; avoid copied game UI. Icons must work with text labels, not replace them. | **Build in-house** using licensed/open icon sets; HUD is DOM/React, not baked textures. |

### 2.2 Marketplace and Source Evaluation

Capabilities and entitlements were checked at the snapshot; re-open the actual listing and license page before purchase. The table records what to ask, not a promise of what every asset allows.

| Source | Best for | What to verify | Role |
|---|---|---|---|
| **Fab** | Environment kits, modular interiors, props, characters, materials and Megascans/Quixel content where listed | Standard vs Professional or other tier, game and engine/platform allowances, seat limits, source redistribution, AI-training terms. Fab is not limited to a single engine for our purposes; we export or convert assets to glTF/GLB. | **Primary** environment/prop/character source |
| **Sketchfab** | Specific Indian props, vehicles, buildings, scan models | License class: CC0, CC-BY, CC-BY-SA, CC-BY-NC, CC-BY-ND, editorial, or store license. Exclude NC/ND and editorial-only for the commercial game. Download format (glTF/FBX). | Targeted props and references after legal check |
| **CGTrader / TurboSquid** | Vehicles, trains, niche Indian models | Royalty-free vs extended license; end-product redistribution; game-use allowance; number of seats/products; whether source files may be edited. | Vehicles and niche props |
| **ArtStation Marketplace** | High-quality props, vehicles, kits, characters | Per-asset license; editorial vs commercial; whether source files and game use are included. | Hero props and Indian-specific kits |
| **BlenderKit** | Blender-native props, materials, HDRIs | Free vs paid plan terms; per-asset license; whether assets can be redistributed inside a game. | Blender authoring shortcuts |
| **Poly Haven / ambientCG** | CC0/royalty-free textures, HDRIs, some models | Confirm each asset's listed license; CC0 is simplest. | Tiling materials, HDRIs, background assets |
| **Mixamo** | Humanoid animations and rig-ready characters | Adobe terms for game use, attribution, export formats; whether mixing Mixamo clips with non-Adobe rigs is allowed by the current terms. | Locomotion and gesture base clips |
| **Character Creator / Reallusion** | Realistic character bases, faces, clothing, generator pipelines | Export rights, license tier for generated characters, downstream distribution/redistribution of character assets, compatibility with Blender and glTF pipeline. | Character base and wardrobe source |
| **Blender Studio** | Open movie assets, rigs, materials, training | Per-film asset licenses (often CC-BY or CC0—verify each download); attribution. | Animations, rigs, references, sample content |
| **Freesound** | Specific field recordings and foley | Per-sound license and attribution; exclude NC for commercial use. | Supplemental recordings with license tracking |
| **A Sound Effect / Boom Library / Soundly** | Ambience, foley, crowd, transport, market sounds | Library EULA: game use, delivery over a CDN, redistribution and streaming terms, number of projects/seat limits. | Commercial SFX and ambience libraries |
| **AudioJungle / Musicbed / similar** | Music and some SFX/stingers | Per-license platform, monetization, term, and game-use terms. | Small licensed music suite, sparingly |
| **Indian creators, field recordists, native-speaker artists** | Culturally specific props, clothing, signage, vehicles, ambience, voice | Written commission or work-for-hire agreement with delivery specs and originality warranty. | Custom hero and cultural anchors |

### 2.3 License Classes and Caveats

**Licenses vary per asset, not just per marketplace.** The same marketplace can host CC0, CC-BY, editorial, and restricted assets.

| License class (examples) | Typical commercial game use | Modification | Attribution | Key caution |
|---|---|---|---|---|
| **CC0 / public domain dedication** | Usually allowed | Usually allowed | Usually none | Keep a source record anyway; verify the uploader actually owned rights. |
| **CC-BY** | Usually allowed | Usually allowed | **Required** | Track credit string and any "indicate changes" requirement; CC-BY-SA may require share-alike on adapted asset—legal review before using in a game. |
| **CC-BY-NC** | **Not allowed** for a commercial game | — | — | Excluded from our pipeline, even if no revenue exists today. |
| **CC-BY-ND** | Restricted: unmodified redistribution only in many readings | **Not allowed** | As specified | Unsuitable for a game that optimizes and adapts assets. Excluded. |
| **Editorial / editorial-use / personal-use** | **Not allowed** | — | — | Common on Sketchfab; reject at intake. |
| **Marketplace standard royalty-free license (e.g. Fab Standard, CGTrader/TurboSquid standard tiers)** | Usually allowed within stated scope | Usually allowed within stated scope | Usually none | Check tier-specific limits: seats, engine/platform, product count, redistribution as standalone, and AI training. |
| **Extended / team / professional tier** | Broader | Broader | Per terms | Buy only when team size, distribution, or platform actually triggers the higher tier. Do not assume "royalty-free" means unrestricted. |
| **Engine-restricted asset licenses** | Often grant rights only inside a named proprietary engine/ecosystem | Per license | Per license | Do not import engine-restricted assets into a Three.js/web pipeline unless the listing separately permits distribution outside that engine or a waiver is obtained. |
| **Work-for-hire / commissioned assignment** | Defined by contract | Defined by contract | Defined by contract | Contract must include source files, assignment, originality warranty, third-party disclosure, AI-use policy, and acceptance tests. |
| **Free-download / unclear / scraped assets** | **Not allowed** | — | — | No verifiable license, possible copyright infringement, malware risk, and no audit trail. |

Additional caveats to apply at intake:

- **Editorial and non-commercial restrictions:** an editorial license covers use in news/commentary contexts, not a commercial game. CC-BY-NC is excluded. "Free for personal use" is excluded.
- **Engine, seat, and platform restrictions:** some licenses restrict the engine/runtime or the number of seats, products, or projects. A browser game is its own platform; confirm that the license covers web deployment and that all team members accessing source files are within seat limits.
- **AI-training and AI-generation restrictions:** many commercial licenses now restrict using purchased assets as training data for generative models or creating AI derivatives. Our pipeline must not feed licensed assets into an image/mesh/voice generator, or use AI tools trained on unclear data, without explicit permission. Likewise, AI-generated assets are accepted only from vendors with clear commercial rights and recorded prompts/model provenance; no "generate and hope" intake.
- **Redistribution and CDN reality:** a web game served from a CDN makes its runtime files publicly retrievable. Ensure the license permits public performance/transmission of the asset as part of the game; do not expose raw source samples, texture packs, or unencrypted project files as standalone downloads. Licensing does not come from hiding URLs.
- **Attribution obligations:** collect the exact credit string at purchase and display it in credits/legal notices where required. Do not rely on memory or the asset title.
- **Territory, term, and expiry:** record worldwide coverage and whether the license is perpetual. Note any renewal dates, subscription dependencies, or vendor termination rights; if the license ends, remove the asset.
- **Model/trademark/likeness rights:** copyright license does not grant rights to real trademarks, logos, people's faces, voices, or private property. Replace real brands with fictional ones; get releases for voices and identifiable people; verify the model release for photogrammetry/face scans.
- **Legal review:** route editorial, CC-BY-SA, custom commission, voice cloning, and high-value hero assets through legal/counsel review before use. The register records the reviewer and date.

### 2.4 What Not to Use

- Editorial-only, non-commercial, personal-use, or "for learning only" assets.
- Assets with no verifiable license, ripped/scraped game content, or marketplace uploads whose rights are unclear.
- AI-generated models/textures/voices with unknown training data or terms that do not clearly allow commercial use.
- Real brand logos, railway emblems, bank/telecom/FMCG packaging, film posters, or copyrighted artwork/text on in-world surfaces without written permission.
- Real people's faces, voices, or private locations without releases and consent. Real station announcement recordings or popular film songs are not used.
- Unlicensed fonts in textures, UI, or source files.

### 2.5 Candidate Sourcing Board (to Complete in Phase 1/2)

Do not commit to a specific pack without a visual and license review. During the asset spike, build a shortlist with thumbnails, triangle/material stats, format, web readiness, license tier, license snapshot, price, and "does it need an Indian dressing pass?" columns.

| Need | Search terms / classes | Evaluation criteria |
|---|---|---|
| Station architecture | "train station", "railway station", "transit hub", "industrial interior", "modular station", "waiting hall" | Modularity, scale, roof/truss quality, real-world proportions, conversion cost to glTF/KTX2, how easily the identity can be localized. |
| Ticket hall and concourse | "public building interior", "ticket office", "waiting room", "government office", "cafe counter" | Ceiling height, counters, benches, queue rails, light fixture placement for baked lighting, shareable kit parts. |
| Exterior / forecourt | "urban street", "Indian street", "bus stop", "parking", "auto rickshaw", "city building facade" | Contemporary Indian references, not generic European/US streets; facade scale; collision-friendly layout. |
| Vehicles | "auto rickshaw", "Indian taxi", "city bus India", "Indian train coach", "railway coach" | Proportion, material quality, LODs, interior if the player can approach/board; conversion cost. |
| Characters | "Indian clothing", "kurta", "saree", "salwar", "uniform", "backpack", "luggage" | Realistic South Asian diversity, rig exportability, bone count, material count, animation readiness, garment license. |
| Animation | "locomotion pack", "idle pack", "conversation gestures", "carry bag", "queue shuffle", "phone idle" | Rig compatibility, in-place root motion, retarget cost, clip length, bloat. |
| Food and market dressing | "tea stall", "chai", "Indian sweets", "snack stall", "fruit stall", "market goods", "steel tiffin" | Close-up quality, authentic objects, not stereotyped decoration, tri/texture cost. |
| Signage and print | Custom. Use real-world reference for formats: platform boards, fare charts, timetable boards, ticket stock, notice boards, price lists. | Legibility at player distance, fit for Kannada/Devanagari/Latin, adaptable to a single source of truth per string. |
| Audio | "Indian railway station ambience", "Indian city traffic", "crowd murmur", "chai stall", "train horn", "ceiling fan", "ticket printer" | Recorded in India, clean loop points, no identifiable copyrighted PA/music, delivery terms allow game use and CDN transmission. |

## 3. Web Format and Optimization Pipeline

### 3.1 Pipeline

```mermaid
flowchart LR
    Brief["Brief + references + closest camera distance"] --> Source["Source + license check<br/>snapshot terms, create register candidate"]
    Source --> Stage["Stage source files<br/>Blender: import, cleanup, remove hidden data"]
    Stage --> Scale["Naming, pivots, real-world scale<br/>fix normals/winding, decimate where appropriate"]
    Scale --> UV["UVs + lightmap UV2<br/>trim sheets and atlases"]
    UV --> Bake["Texture bake + atlas<br/>base color, normal, ORM, emissive"]
    Bake --> Ex["Export GLB/glTF<br/>apply modifiers, drop unused data"]
    Ex --> Comp["Web compression<br/>KTX2/Basis textures, Meshopt or Draco geometry"]
    Comp --> LOD["LODs + collider proxies<br/>separate collider JSON"]
    LOD --> Valid["Validate<br/>glTF validator, budgets, manifest checks"]
    Valid --> Man["Zone manifest entry<br/>hashed URLs + provenance ID"]
    Man --> CDN["CDN publish<br/>immutable cache"]
    CDN --> RT["Browser stream<br/>GLTFLoader + KTX2Loader + Meshopt/Draco decoder"]
```

### 3.2 Stages

| Stage | Input | Actions | Exit check |
|---|---|---|---|
| **Brief** | Zone brief, art direction, interaction use | State real-world dimensions, closest camera distance, needed material slots, animation/LOD/collision expectations, cultural constraints, and target chunk. | Brief includes target budget class and acceptance use. |
| **Source and license** | Candidate listings | Compare quality, scale, budget fit, license class, format; snapshot terms and receipt; reject editorial/NC/unclear assets before any conversion time is spent. | Resolvable register candidate and license clearance. |
| **Stage in Blender** | Source FBX/OBJ/Blend/glTF | Import into a staging collection; remove cameras/lights/rigs/hidden geometry, unneeded shape keys, animation and unused materials; apply object transforms; fix normals, winding, and non-manifold where visible. | Clean scene at true scale, nothing from the vendor's staging world left in it. |
| **Naming, pivots, scale** | Clean scene | Rename to project convention; pivot at logical base center, door hinge, vehicle ground midpoint, or attach point; convert to meters; set front axis consistently. | Asset snaps correctly and origin matches interaction logic. |
| **Decimate and LOD** | Game-res mesh | Reduce to class budget; preserve silhouette and UV seams; build LOD1/LOD2 (and impostor where useful); decimate before UV baking for any new LOD textures or reuse lower mip-resolved materials where visually valid. | Triangle counts in budget; silhouette holds at target distances. |
| **UV and lightmap UV2** | Game-res meshes | Author non-overlapping UV0 for unique textures/atlases; create a non-overlapping lightmap UV set for any static surface included in baked lighting; avoid extreme texel stretch. | Lightmap UVs pass packing check; bake has no visible seam overlaps. |
| **Bake and materials** | UVs, materials | Bake unique base color/normal/roughness/emissive to atlases; compose ORM packing; remap to the master material library; add trim sheets or shared materials where possible; bake or vertex-paint AO/grime. | Consistent PBR response, texture max sizes respected, material slots at budget. |
| **Export GLB/glTF** | Clean scene | Export only render-visible meshes with normals/tangents (where needed), UVs, vertex colors, skin weights, animations and morph targets that the game uses; keep custom attributes and unused images out. | glTF validator passes; no unexpected cameras/lights/animations; file size within class target pre-compression. |
| **Web compression** | GLB/glTF + PNGs | Convert textures to KTX2/Basis; apply Meshopt (typically) or Draco geometry compression after measuring decode cost; quantize normals/positions/UVs only if decoder and renderer support it; keep external manifest URLs hashed. | Browser loader test on both WebGPU and WebGL2 paths, metrics recorded. |
| **Colliders and manifest** | Final mesh, level placement | Author simple collider proxies (boxes/convex hulls) or generate from approved rules; store separately as a lightweight collider JSON/GLB for Rapier and the room server; add the asset entry to the zone manifest with hashes and provenance ID. | Collision parity test, collider count budget, room-server collision dataset loads independently of visual chunks. |
| **Validate and publish** | Manifest + files | Run glTF validator, budget validator, license-register check, texture/KTX2 checks, and a render smoke test; publish content-hashed files to object storage/CDN; never mutate published hashes in place. | CI passes; manifest references only existing hashed files; cache headers verified. |
| **Runtime stream** | Browser | `GLTFLoader` with `KTX2Loader` (Basis transcoder), `MeshoptDecoder` or `DRACOLoader`, range/fetch caching; decode outside critical paths where possible; assign lightmaps from the manifest and instantiate LOD/quality variants. | Chunk load within budget; no main-thread stall in the frame log; memory returns after unload. |

### 3.3 Format and Compression Notes

- **Geometry:** glTF 2.0 binary (`.glb`) is the runtime default. Keep catalog source files in their original formats in staging storage, not in the web build.
- **Textures:** KTX2 with Basis Universal. Use ETC1S for most compact color/roughness/ORM maps and UASTC for normal maps and hero color where quality matters; verify quality-per-byte and transcoding cost in the spike. Enable mipmaps. Keep sRGB vs linear tagging correct (base color/emissive sRGB; normal/ORM linear).
- **Geometry compression:** Meshopt (`EXT_meshopt_compression`) is typically a good default for fast browser decode; Draco can produce smaller meshes but adds decode CPU. Choose one per asset class after measuring startup and frame impact; the pipeline supports both decoders. Do not double-compress (for example Draco inside Meshopt).
- **Quantization:** `KHR_mesh_quantization` can shrink attributes; verify Three.js/GLTFLoader and the selected decoder support it in the pinned release, and that normals/tangents/skinning stay correct.
- **Channel packing:** pack occlusion, roughness, and metallic into one ORM image (R=AO, G=roughness, B=metallic). glTF's `occlusionTexture` and `metallicRoughnessTexture` can reference the same image regions; verify the loader/material mapping. Do not pack unrelated random masks without a schema.
- **Vertex colors:** use for subtle tint, palette variation, grime, or AO on instanced/tiling geometry. Confirm the material multiplies vertex color (glTF `COLOR_0`) and color space is handled correctly.
- **Instancing and batching:** mark repeated props for client-side `InstancedMesh` or `BatchedMesh` in the manifest; prefer shared material and small vertex footprints. Do not author every chair as a unique skinned/unique-material mesh.
- **Lightmaps:** Baked lightmaps are not a standard glTF feature. Author a dedicated non-overlapping UV channel (UV2 / `uv1` in Three.js terminology), bake per chunk in Blender, keep the atlas as KTX2, and assign it from the manifest to materials that need static indirect light. Verify UV channel selection and that base color is not double-darkened. Lightmap resolution per chunk is a budget item, not a per-asset afterthought. AO maps can use the same UV channel where the renderer requires it; keep a consistent convention.
- **LODs:** glTF has no broadly supported standard LOD extension in Three.js' loader. Ship LODs as named nodes/separate GLBs per asset and select them in client code with `THREE.LOD` or the chunk streaming manager. Bake LOD metadata (distance thresholds, triangle counts) into the manifest.
- **glTF extension support nuance:** Three.js supports common glTF extensions through `GLTFLoader` and add-ons (`KHR_materials_*` subset, `KHR_texture_transform`, `KHR_lights_punctual`, `KHR_mesh_quantization`, `EXT_meshopt_compression`, `KHR_texture_basisu`, morph targets, skinning), but support depends on the pinned Three.js release and the active WebGPU/WebGL2 path. Custom TSL node materials are **not** authored in glTF; keep glTF PBR standard and apply any custom effects as documented client-side material overrides. Validate every extension experimentally before standardizing on it.
- **Animation:** export in-place clips with clean names; avoid baking root motion into environment NPCs except scripted paths. Sampling rate, clip length, and bone count have direct CPU/memory impact; bake interpolation at a rate appropriate to social movement (e.g. 15–30 Hz source, interpolated by the mixer) and test.
- **Skeletons/skinning:** target four bone influences per vertex (the common WebGL2 limit; verify the pinned renderer path), keep bind pose stable, avoid helper/driver bones in export unless required for animation, and strip unused bones per LOD.
- **Colliders:** runtime collision does not come from render meshes. Export simplified collider proxies alongside assets, or author per-chunk collision inside the level and compile a lightweight collider dataset for Rapier and the room server.
- **Custom TSL effects:** if a hero material needs a custom node graph, document it as a client override and ensure the WebGL2 fallback has a standard material equivalent. Do not make the whole scene dependent on WebGPU-only nodes.

### 3.4 Asset Budget Hypotheses

These are **starting points to validate in the Phase 2 visual/performance spike**, not measured limits. Budgets apply to runtime assets; source files may be heavier. The zone frame and memory budgets are in [GAME_WORLD_DESIGN.md](GAME_WORLD_DESIGN.md).

| Asset class | Triangles LOD0 (hypothesis) | LODs | Material slots | Texture max | Compressed footprint target (hypothesis) |
|---|---|---|---|---|---|
| Hero prop (ticket machine, departure board, fare board, hero counter) | 5k–30k | 2–3 + optional impostor | 1–3 | 2K (hero unique text may be 2K–4K) | ≤ 4–8 MB including textures |
| Standard prop (bench, bin, fan, light fitting, crate) | 300–3k | 1–2 | 1–2 | 1K (shared trim/atlas) | ≤ 0.5–2 MB |
| Modular architecture piece (wall, column, roof truss, platform edge) | 500–8k | 2 | 1–3 shared masters | 1K–2K tiling/trim | ≤ 2–4 MB for a module set |
| Vehicle, hero (auto, taxi, bus, train coach near player) | 15k–50k | 3 | 2–4 | 2K | ≤ 8–15 MB |
| Vehicle, background | 1k–5k | 1–2 | 1–2 | 512–1K | ≤ 1–3 MB |
| Role NPC (full) | 20k–60k | 3 | 2–4 (skin, eyes, hair, clothing) | 2K skin/cloth atlas | Shared character kit textures; per-role add-ons kept small |
| Ambient crowd | 5k–15k | 2–3 | 1–2 | 1K shared atlas | Shared geometry/textures across many instances |
| Food/table clutter | 50–800 | 1 (instanced) | 1 (shared atlas) | 512–1K | ≤ 0.1–0.5 MB per unique piece, instanced heavily |
| Sign face/board | 10–300 (plane/trim) | 1–2 | 1 | 1K–2K (script-legible) | ≤ 0.3–1.5 MB per language texture set |
| Tiling material | — | — | shared master | 1K–2K | Add only when memory headroom is proven |

### 3.5 Texture Discipline

- Prefer opaque textures; trim alpha to the pixels that need it. Do not ship 4K textures for objects that occupy a few pixels at the closest interaction distance.
- Keep texture density consistent within a surface class (reference texel density in pixels per metre at the target resolution); mix texture sizes only where distance or importance justifies it.
- Use trim sheets and shared atlases for props; use unique textures for hero text, signage, and close-up interaction surfaces.
- Do not duplicate language variants inside every atlas. Ship language-specific sign textures as separate referenced files/content packs; the manifest for a language world resolves the correct set.
- Enable mipmaps and filters; watch shimmering on thin railings and text. Use sharpening/negative mip bias only where measured.
- For text-bearing textures, render at least twice the needed on-screen pixel density at the closest interaction range, with kerning/shaping handled by a proper text engine, then bake with clean mips. Test Kannada and Devanagari rendering at every mip level used for reading distance.

## 4. Character and NPC Pipeline

### 4.1 Character Kit and Indian Diversity

- Start from realistic South Asian character bases generated or licensed through Character Creator/Reallusion, Fab/ArtStation/CGTrader character bases, or Blender Studio assets. Confirm the license for game use and for modifying/regenerating characters.
- Build a **modular character kit**: body/face bases and blendshape/morph sets, hair variants, and wardrobe sets. Do not clone a single face or body across the crowd.
- Represent South Asian diversity without caricature: varied skin tones, ages, gender presentation, body types, facial features, hair, and clothing across regions and roles. Mix everyday modern clothing (shirts, jeans, kurtas, salwar kameez, sarees, school bags, office wear) with role uniforms. Avoid "festival costume" dressing for every character and avoid stereotyping a turban or specific garment to every member of a community.
- Wardrobe categories for the station: station staff (ticket clerk, security, porter, cleaning, ticket checker), commuters (office workers, students, families, elderly, labourers, shoppers, travellers with luggage), vendors (tea, snacks, books, water), transport workers (auto driver, bus driver/conductor). Role NPCs need a readable silhouette or color cue (uniform, apron, stall position) so players can identify them at a distance without tiny nameplates.
- Have a cultural/regional consultant and native speakers review hero characters, uniforms, garment drape, signage, and object use. Record their review in the register.

### 4.2 Rig Portability and Animation

- Standardize on **one humanoid rig convention** for the project: bone names, rest pose (A or T, pick one), axis/forward direction, meter scale, root/hips naming, and in-place animation. Document the convention in the asset pipeline README and enforce it in validation.
- Use a small set of rig tiers: **role NPC** rig for close conversation and gestures; **crowd** rig with fewer deform bones. Both share the same animation hierarchy so clips retarget down cleanly.
- Retarget Mixamo/marketplace/library clips in Blender to the project rig; bake to the target skeleton at a tested sample rate; remove constraint rigs and drivers. Keep a mapping file per source so retargeting is reproducible.
- Validate bone counts, influences per vertex, and skeleton compatibility in the browser. Three.js supports skinned meshes and `AnimationMixer`; very high bone counts, many skinned meshes, and per-character unique materials are the main crowd costs.
- Build animation sets by class:
  - Locomotion: idle, walk, run/jog (if used), turn, stair climb, sit/stand.
  - Conversation: talk neutral, talk emphasize, listen nod, listen idle, think, hand-gesture variants, laugh/chuckle (sparing).
  - Activity: phone check, queue shuffle, carry bag, look at board, hand ticket/money, pick up luggage, point, board/train wait.
  - Crowd: reduced idle/walk/phone set, fewer clips, lower update rate.
- Avoid using the same idle loop for every NPC: assign at least two or three idle/talk variants per role and stagger phase and gesture selection. The room server says who is talking; the client drives lipsync and gestures.
- Cloth simulation is reserved for a hero character, if at all. For crowd, use skinned/baked folds, not runtime cloth physics, unless a measured budget proves otherwise.

### 4.3 Facial Visemes, Blendshapes, and Lipsync in the Web Client

- Do not assume a full 52-blendshape Apple/ARKit face rig for every character. Morph targets multiply vertex memory and shader attributes; evaluate the real cost in the chosen Three.js release.
- Use a **compact conversation set** for role NPCs: roughly 10–18 facial morphs covering jaw open, mouth funnel/pucker/wide, mouth smile/frown, lip close, blink, brow raise, and one or two cheek/eye squints. Ambient crowd needs none (no conversation lipsync).
- Drive lipsync from the TTS audio and, where available, timing/viseme metadata: amplitude/envelope-driven jaw/mouth motion is the safe baseline. Phoneme-accurate visemes are an enhancement only if the TTS provider supplies reliable timing; otherwise do not fake precision that reads as wrong.
- Test at conversational distance: subtle, readable mouth/face motion with eye blinking and small head movement beats exaggerated phoneme animation. Avoid uncanny jaw-only puppetry; pair with idle/talk body layers.
- Validate morph target count, names, and per-NPC overrides (e.g. blink) in the asset validator. Keep blendshape sets shared across characters where possible; avoid unique face morph data per crowd variant.

### 4.4 Material Variation Without Variant Explosion

| Technique | How | Best for | Limits |
|---|---|---|---|
| **Shared atlases + UV regions** | One skin/cloth atlas per character class; wardrobe pieces map into different UV regions. | Crowd body/wardrobe variety. | Atlas size and bleed control; requires careful UV packing. |
| **Vertex-color tint and palette** | Multiply a neutral garment texture by per-instance or per-variant vertex color for saree/kurta/duplicate cloth colors. | Cheap color variation on crowd; stalls, uniforms. | Limited to tinting; patterns need texture or decals. |
| **Per-instance material parameters** | A small uniform/parameter set (tint, roughness offset) via supported instance attributes or material variants, batched by the client. | Uniforms, staff vests, shared clothing. | Needs verified Three.js support; do not create a new material per character. |
| **Texture decals/patches** | Small decal atlas for badges, apron text, dhoti borders, school emblems (fictional). | Role identity details. | Adds draw calls if overused; bake into atlas when static per role. |
| **Geometry swapping** | Swap hair/headwear/accessory meshes on one shared rig; no new skeleton. | Role silhouettes (porter cap, security cap, apron). | Bone weighting must be clean; keep count of skinned meshes bounded. |

- Each crowd character should resolve to a small, predictable set: body base + face/head variant + hair + one wardrobe set + palette/tint, all referencing shared textures where possible.
- Plan a variant matrix (e.g. number of body bases × wardrobe sets × color palettes) and record it in the character kit README. Never create a unique full texture set per NPC instance.
- Role NPCs may have small unique add-ons (apron, ID badge, uniform shirt) but should still share the base rig, skin shader, and texture library.

### 4.5 Crowd Reuse

- Instantiate crowd variants with shared geometry, skeleton, and textures; avoid cloning deep unique assets per character.
- Share an animation mixer/clip set and stagger clip time; skip updates for off-screen or far characters; swap to lower-LOD or impostors.
- Store the seeded distribution and density per area in the zone manifest, not as hand-placed unique characters everywhere.
- Test the full crowd + role NPC + conversation scene at peak density on both WebGPU and WebGL2 tiers before adding more variants.

## 5. Environment Kit Cohesion

### 5.1 The Cohesion Problem

A station built from five packs will show five material languages: different concrete tones, metal roughness, grime scale, texel density, and prop proportions. Imported kits are raw material, not the final look. The art director enforces one visual system after purchase.

| Control | Rule |
|---|---|
| **Master material library** | Shared concrete, plaster, painted metal, steel, wood, plastic, glass, fabric, paper, and rubber families. Imported assets are remapped or adjusted to these masters where practical. |
| **Shared decal and grunge library** | Water streaks, shoe scuffs, dust, oil, floor wear, wall patches, tea stains (tasteful), peeling paint, taped notices, cable shadows. Decals are applied on top of source materials in the dressing pass. |
| **Color and lighting script** | Fixed palette for wall paints, signage colors, uniform colors, stall awnings, and lighting temperature. Baked lightmaps use the same script per zone. |
| **Scale grid** | Kit modules snap to a common grid (e.g. 0.25/0.5/1.0 m; exact grid after greybox), with a 1.8 m mannequin, door/counter/bench templates, and a standard stair step. Vehicles and characters checked against the same kit. |
| **Texel density** | Define reference texel densities per surface class (hero interaction surfaces, mid-ground architecture, background), and validate unusual outlier textures at import. |
| **Modular kit constraints** | Modules share material slots, trim sheets, and dimensions; avoid tiny gaps/z-fighting at seams; provide matching collision proxies for kit pieces; design for kitbashing and repeated reuse. |
| **Final dressing pass** | Every area gets an artist dressing pass with local props, cabling, notices, wear, and lighting, regardless of source quality. |
| **Screenshot review** | Review at player eye height from 8–12 representative viewpoints. If a frame looks like a kit showcase, it needs more local specificity. |

### 5.2 Source-Country and Setting Appropriateness

- Source kits should be checked for regional mismatch, not just quality. A generic European rail shed, US street, or Western interior must be re-dressed with Indian facades, signage, stalls, cable runs, ceiling fans, and local clutter, or replaced.
- **Station identity:** design a fictional station identity (name, board typography, logo-free emblem, color coding) rather than using real railway emblems, real station names on official boards, or government property marks. Use plausible standard-format station furniture and signage, but check that implied trademarks are not copied.
- **Signage system:** build sign surfaces as separate meshes/decals or board props with a data-driven text render. Provide variants for the dominant language and secondary line (e.g. Kannada plus English). Format fare charts, timetable boards, platform boards, ticket stock, and notice boards from real-world reference formats but with fictional brands, routes, and data.
- **Custom modifications plan:** budget time to change base pack props that read as non-Indian: replace doors, add grille shutters, remove foreign signs and fixtures, add Indian electrical fittings, ceiling fans, steel trunks, tiffin boxes, plastic stools, water dispensers, brooms, and stall equipment.

### 5.3 Photogrammetry and Scans

- Scanned assets often include baked lighting, very high triangle counts, and a single UV/texture set. Use them selectively.
- **Good fit:** small hero food items, tiling surface textures, cultural objects, and background dressing after bend/cleanup.
- **Poor fit:** large architecture and structures that must be re-lightmapped for the browser, hero signage that must carry data-driven text, and anything that will be instanced heavily.
- If a scan has baked lighting, remove or neutralize it before using the asset under baked zone lightmaps; otherwise the object looks double-lit or creates dark artifacts in the wrong area. Retopologize and rebake where needed. Validate scan scale against the scale kit.

## 6. Provenance and Licensing Workflow

### 6.1 Asset Register

Every asset that can enter a build has one register record, stored under `content/provenance/` (CSV or a small database linked to the build). Published manifest entries reference the register ID and content hash.

| Field | Example / purpose |
|---|---|
| `asset_id` | `env.station.ticket_counter_001` (stable project ID) |
| `source` | Fab / Sketchfab / CGTrader / Commission / In-house |
| `listing_url` | Canonical listing URL at purchase time |
| `order_id` / `invoice_ref` | Receipt/order reference; receipt file stored in private asset storage |
| `license_name_and_version` | Exact license or tier name as shown at purchase; terms version |
| `license_snapshot_path` | Path to stored PDF/screenshot/HTML snapshot of the license and listing |
| `purchase_date`, `price`, `currency` | Purchase record |
| `creator` / `contributors` | Creator name, studio, contractor; contributor IP assignment reference |
| `commercial_game_use` | Yes/no, with scope (web only, worldwide, etc.) |
| `modification_allowed` | Yes/no; notes on adaptation rights |
| `redistribution_terms` | Whether runtime files can be served from a CDN/public web; no raw source redistribution |
| `attribution_required` / `credit_text` | Exact credit string if required |
| `territory` / `term_or_expiry` | Worldwide/perpetual or limited; renewal date |
| `engine_seat_platform_limits` | Seat count, product count, engine/platform restriction, if any |
| `ai_training_terms` | Whether asset may be used as training data or AI derivative; default no unless explicit |
| `voice_or_likeness_release_path` | For voices and scans of people; release/consent file reference |
| `used_in` / `zone` | Zone/chunk/asset path(s) where used |
| `version_or_hash` | Published runtime hash for traceability |
| `reviewed_by`, `review_date` | Legal/license reviewer and cultural reviewer where relevant |
| `notes` | Adaptation notes, third-party dependencies (fonts/textures/clips), restrictions summary |

### 6.2 Workflow

1. **Request:** the zone brief or art director defines the need with references, dimensions, closest camera distance, and intended interaction.
2. **Candidate and license check:** search licensed sources first; record candidate listings, price, license class, and format in the register candidate. Exclude editorial/NC/unclear assets before spending conversion time.
3. **License snapshot:** before or at purchase, save the listing page and license/terms text (PDF or screenshot with date/time and URL), order confirmation, and invoice to private storage. Links can change; the snapshot is the audit evidence.
4. **Purchase/intake:** download into staging storage, never directly into the game repo. Record receipt and license fields.
5. **Provenance metadata:** list third-party dependencies inside the asset (source textures, fonts, sample packs, clips) and their licenses. For commissions, attach the contract, IP assignment, source file list, and originality warranty.
6. **Adaptation:** convert, optimize, remap materials, localize text, add colliders, and create LODs in Blender; fill in the register with published hashes.
7. **Review gates:** license, technical/web, visual, cultural, gameplay, localization, and performance reviews sign off as applicable (see Section 10).
8. **Publish with linkage:** the build manifest includes the register ID and hash. A build with an asset missing a register entry, missing a license snapshot, or carrying a forbidden license class fails CI.
9. **Audit:** periodically sample the register against used files; confirm credits in the legal screen match `attribution_required`; check renewal/expiry and subscription dependencies.

### 6.3 Contributor and Commission Terms

For custom work (models, textures, animation, audio, voice, writing), the brief and contract include:

- Deliverable list, triangle/texture/bone/texture-max budgets, target formats, rig and animation expectations, interaction requirements, closest camera distance, and acceptance tests in the browser/engine-neutral pipeline.
- References, cultural notes, and an explicit "avoid" list.
- Milestones: blockout/whitebox, high-res, game-res, textures/materials, colliders/LODs, final source and export files.
- License: work-for-hire/assignment or broad commercial license as appropriate; source files delivered; no third-party unlicensed content; warranty of originality; list of any stock textures, fonts, brushes, or samples with their licenses.
- AI-use disclosure and terms: no use of unlicensed or unclear-provenance AI tools in commissioned work; if AI tools are permitted, list tools, model/version, prompts/workflow, and confirm rights to outputs.
- Voice actors: script, language/region, tone, pronunciation notes, usage scope (game, marketing, synthetic processing/cloning if any), session terms, consent/release, and whether TTS training on the voice is allowed. No voice cloning without explicit written permission. Store the release in private storage.
- Acceptance: the asset must pass the pipeline validator, look correct at scale under the zone lighting, and meet performance budgets; final payment and license/register handoff follow acceptance.

### 6.4 Obligations and Take-Down

| Obligation | Handling |
|---|---|
| **Attribution** | Store exact credit text and placement (in-game credits/legal screen). Include in the build's credits data; verify display in release checklist. |
| **Territory/term/expiry** | Register records coverage and expiry; a reminder before any renewal date; licenses without perpetual web-game rights are flagged for replacement. |
| **Seat/product/engine limits** | Track team members with source access and the number of products; upgrade tier or remove asset if limits are exceeded. |
| **No source redistribution** | Only runtime files are served from the CDN/bucket; raw marketplace zips, source files, and personal invoices stay in restricted storage. Public CDN files must still be allowed as part of the game. |
| **Third-party dependencies inside an asset** | Trace fonts, textures, clips, and samples; each must have its own register entry or documented sub-license. |
| **Take-down or license dispute** | Quarantine the asset ID in the register, disable it in the content build, replace it with an in-house/permissive placeholder or alternative, rebuild and republish; target a prompt turnaround (e.g. within 30 days or sooner per legal advice), preserve the audit record, and notify the vendor/legal as appropriate. |
| **Breach discovered** | Treat as incident: stop using the asset, document the exposure, notify legal, remediate the build, and improve intake checks so the class of error cannot recur. |

### 6.5 Prohibited Sources

- Scraped, ripped, or leaked game assets; asset packs with no license; "free download" sites with unknown ownership.
- Editorial, non-commercial, or personal-use assets in the game build.
- Assets whose AI training data or generation provenance cannot be explained or licensed; vendor AI outputs without clear commercial terms.
- Real brand logos, real railway emblems, film posters, copyrighted music, or real station announcements.
- Real people's faces/voices/private locations without releases; any voice cloning without consent.
- Fonts not licensed for embedding and commercial use.

## 7. Build vs Buy Criteria

| Situation | Decision | Reason |
|---|---|---|
| Generic architectural shell, modular walls/floors/ceilings, standard furniture, generic props, natural materials | **Buy, adapt** | Commodity; faster and cheaper to license than model; custom work should focus on Indian specificity. |
| Hero identity assets (station facade element, departure board, ticket machine, help desk), specific Indian objects dominant across zones | **Commission/build** with cultural review | Carries the place's identity; can't be generic; high reuse justifies cost. |
| Hero characters (key role NPCs, station master, recurring vendors) | **Commission or adapt base + custom wardrobe/face** | Player reads them close; diversity and cultural accuracy matter; needs controlled rig and lipsync. |
| Crowd characters | **Buy base/wardrobe modules and vary** | High quantity, lower close-up requirement; unique per-character art does not pay off and blows memory. |
| Locomotion, idles, common gestures | **Buy/adapt and retarget** | Commodity animation; retarget once into the project rig. |
| Interaction-specific animation (hand ticket, check ticket, carry luggage, stall gesture) | **Commission/author or adapt heavily** | Sells gameplay and local behavior; not reliably available off the shelf. |
| Tiling textures and HDRIs | **Buy CC0/permissive / generate** | Fast and low legal friction. |
| Signage, tickets, price boards, forms, localization text | **In-house content + custom surfaces** | Must be data-driven, fictional, bilingual, and consistent with quests; cannot be bought as a generic pack. |
| Commodity SFX (footsteps, doors, printer, fan, basic foley) | **Buy** | Cheapest reliable route with commercial library license. |
| Indian ambience, vendor calls, announcements, static voice | **Record or commission native speakers; generate TTS where terms allow** | Generic libraries do not sound local enough; announcements need script and voice clearance. |
| Dynamic NPC dialogue voice | **Use provider TTS via AI gateway** | Too many combinations to pre-record; license and moderator policies apply. |
| UI icons and HUD | **In-house design with licensed/open icons** | DOM-based UI needs a consistent accessible system, not textures. |
| VFX (steam, dust, spark, pigeons) | **Build in-engine/client-side** | Cheap, controllable, avoid odd marketplace licensing for simple sprites. |

### 7.1 Cost and Effort Envelopes (Planning Hypotheses, Not Quotes)

All figures are planning envelopes from the research snapshot to size conversations with vendors and artists. Actual quotes depend on scope, quality, territory, seats, and negotiation. Numbers exclude internal labor unless stated.

| Category | Pilot/station envelope (USD, hypothesis) | Notes |
|---|---|---|
| Environment kits and modular architecture | $5,000–$20,000 | May include reusable interiors for later zones; check whether standard tier covers web use. |
| Hero props and vehicles (individually licensed) | $1,000–$8,000 | Auto rickshaw, train coach, ticket machines, boards; verify game/CDN-use license. |
| Characters and clothing | $2,000–$10,000 | Character bases, clothing, hair, uniforms; custom wardrobe may add commission cost. |
| Animation packs | $1,000–$5,000 | Locomotion, idles, conversation gestures, retargeting time included only if stated. |
| Audio/SFX/music | $1,000–$5,000 | Stock/library licenses; custom recording and voice commissions extra. |
| Custom asset commissions (10–20 assets) | $5,000–$25,000 | Depends on contractor rates and complexity; includes source files and license handoff. |
| **Total external asset purchases (station + reusable kits)** | **$15,000–$70,000** | Excludes internal labor, technical art, legal review, and later zones. |

Internal effort hypotheses (artist-days, not promises):

| Work item | Effort range (artist-days) | Notes |
|---|---|---|
| Standard prop adaptation (cleanup, budget, KTX2, collider, LOD, manifest) | 0.25–1.5 | Commodity pipeline should be scripted; time drops with reusable conventions. |
| Hero prop (ticket machine, board, counter) | 2–8 | Depends on source quality, text rendering, interaction detail. |
| Modular environment kit (a coherent set, not one mesh) | 10–30 | Includes remapping to masters, architecture modules, trim sheets, collision, LODs. |
| Hero character from base + custom wardrobe/face/lipsync setup | 8–20 | Excludes voice/audio; includes retarget/validation. |
| Crowd variant (body/wardrobe/palette from existing kit) | 0.5–2 | Marginal cost drops as kit grows. |
| Animation retarget + validation set | 1–4 per pack | Includes rig mapping and in-browser check. |
| Sign batch for a zone-language | 1–3 per batch | Layout, font shaping, texture bake, in-context review. |
| Ambience/SFX editing, loop and loudness pass | 1–5 per zone layer set | Recording sessions extra. |
| Zone dressing + lightmap bake + web optimization | 8–20 | Not counting layout/greybox or quest logic; performed once per zone. |

Keep a monthly asset spend log and reconcile it against the license register. Never buy an extended/team license unless the team size, distribution, or platform actually requires it.

## 8. Fonts, UI, and Localization Assets

### 8.1 Script Coverage and Rendering

- Launch languages require **Kannada** (Kannada script), **Hindi** (Devanagari), **Marathi** (Devanagari), and **English** (Latin, including Indian English usage). Select fonts with full coverage of each script's conjuncts, matras, numerals, and punctuation; Test with actual words, not just character sets.
- UI text is rendered in DOM with the browser's text shaper. Do not manually reorder or split Indic grapheme clusters; allow browser shaping and copy with correct Unicode sequences.
- In-world text baked into textures is rasterized with a shaping engine (HarfBuzz/Pango via Blender or a build script), not glyph-by-glyph placement. Font coverage tests must include conjunct-heavy strings and the longest in-game labels.
- Layout for Kannada and Devanagari needs more line height and width than Latin. Build flexible sign layouts with tested minimum sizes; avoid clipping matras, vowel signs, or ascenders/descenders. Use automated text-fit checks where the pipeline supports them plus visual review in all four languages.

### 8.2 Font Licensing and Packaging

- Recommended open families: Noto Sans Kannada, Noto Sans Devanagari, and Noto Sans (Latin) under the SIL Open Font License, with Noto Serif variants where a serif sign style is needed. Verify the exact family/version and license at use.
- OFL permits embedding and commercial use; conditions include keeping copyright/license notices and not selling the fonts by themselves. Subsetting and modification can trigger reserved-font-name rules—get legal review before renaming or heavily modifying a font, and keep the OFL text with the shipped fonts.
- UI fonts are shipped as WOFF2 with `@font-face` and unicode-range subsets per script. Test first-paint and font-loading behavior for Kannada/Devanagari; preload only the fonts needed for the initial screen, and show localized loading text without invisible FOIT.
- Display/identity fonts for signage need explicit commercial embedding/baking rights. Do not use an unlicensed "free font" in texture atlases or the app. Record font license snapshots in the asset register and include required notices in the credits/legal screen.
- Avoid fonts that imitate specific film titles, political/religious symbols, or government identities; choose a plausible, neutral, fictional station identity.

### 8.3 Localization Content

- Maintain one string source per sign surface, quest objective, NPC line, caption, and UI label. Do not bake language text into source models, textures, or code; the localizations table is the source of truth.
- Sign textures are generated per language world from the string table and licensed fonts, then hashed and included in the language content bundle. The zone manifest resolves language-specific texture sets through the world language, not through duplicated chunk files.
- Keep pseudo-localization and maximum-length test strings in CI; test Kannada and Devanagari expansion, line breaking, and text wrapping in HUD/captions.
- Captions for NPC speech are a UI/localization asset, not an AI-generated afterthought; review target-language accuracy and readability with native speakers.

## 9. Audio Asset Strategy

### 9.1 SFX, Ambience, and Music

- License each sound or library for **commercial game use on the web**, including delivery/streaming from a CDN as part of the game. Record the license snapshot and attribution string. Freesound CC-BY needs credit; CC0 preferred; **CC-BY-NC is never used**.
- Do not publish raw sample libraries or source WAVs on the public CDN. Ship only the encoded runtime files needed by the game; the CDN is still publicly retrievable, so the license must allow the game's public transmission.
- Keep raw ambience/recording masters and session files in private asset storage, not the public web build or main Git history. Commit only the metadata/manifests and generated runtime audio needed for the build.
- Prefer locally recorded/commissioned Indian ambience and calls over generic stock; library searches should target recorded-in-India material. Check for copyrighted background music or identifiable PA announcements in any recording and reject or clean them.
- Avoid real station announcements, film songs, and popular music. Commission a small original theme suite; music must not mask speech and must follow the zone's audio mix.
- Normalize loudness consistently (define one set of target loudness ranges for speech, ambience, foley, and music as hypotheses in the audio pipeline), and verify speech intelligibility over the actual ambience mix, not in isolation.
- Encode runtime audio for the browser (e.g. Opus/AAC/OGG as supported by the target matrix; verify Safari/Firefox/Chrome behavior). Stereo looping beds can be larger; 3D point sources are mono and short. Record loop points and format in the audio manifest.

### 9.2 TTS Voice Licensing and Consent

Dynamic NPC speech uses Sarvam Bulbul v4 Flash voices through the server-side AI gateway, not a client-held provider key. Before launch:

- Re-open and snapshot the current Sarvam service terms for Bulbul: whether generated audio may be used commercially in an interactive game, ownership/usage rights of output, content-policy restrictions, retention/data handling, model/voice deprecation, and any attribution or reporting duties. Do not rely on marketing pages alone; the contract/DPA and service terms govern.
- Use only voices the provider offers for the applicable use. Do not clone or imitate a real person's voice without written consent, and do not use a voice to impersonate a real individual or public figure. If a catalog voice is modeled on a real voice actor, confirm the provider's consent basis and the commercial-use terms for that voice.
- Record in the register the provider, model/voice IDs, terms snapshot date, allowed use, and known restrictions. Keep a mapping of which voice persona is used for which NPC role/language so a provider voice removal can be handled.
- Treat TTS output as dynamic and non-persistent unless policy says otherwise: stream to the browser for playback, don't commit generated audio to the repo or publicly expose it as a standalone asset. Logs/telemetry must not retain raw audio or transcripts by default, per architecture and privacy docs.
- Keep fallback static lines recorded or pre-rendered where quality/consent allows; if a provider voice is withdrawn or terms change, NPC roles can fall back to approved static audio or an alternative voice.

### 9.3 Human Voice and Field Recordings

- For announcements and static NPC lines, cast native speakers for each language, record under a written release covering use in the game and any synthetic processing/cloning if that is planned. Never clone a voice actor's voice without explicit permission in the release.
- For human voice chat (LiveKit), no voice asset is produced by the game; live player audio is user-generated content handled under separate consent/moderation rules—not part of the asset library.
- Field recordings in public or private places require care: avoid recording identifiable private conversations, obtain property/site permission where needed, get releases from identifiable speakers or crew, and label location/date/recordist. Public-station recording may require permission from the operator; plan legal review before sessions.
- Keep loudness, loop metadata, recording location, and license/release file references in the audio register.

### 9.4 Audio Register Fields (in addition to Section 6.1)

Store per audio asset: format and sample rate, channel count, duration, loopability and loop points, integrated loudness, intended bus (ambience/practical/announcement/NPC voice/music/UI), language and locale, voice actor or TTS voice ID, provider/model version, release/consent document, and restrictions on editing or synthetic use.

## 10. Validation, Tooling, and Quality Gates

### 10.1 Tooling

- **`tools/asset-pipeline/`** wraps repeatable conversion: Blender headless cleaning/export scripts, glTF-Transform for optimization and compression, KTX2 creation (Basis Universal tooling such as `toktx` or encoder APIs), glTF Validator, Meshopt (`gltfpack`/meshoptimizer) or Draco, and hash/manifest generation. Pin tool versions so builds are reproducible.
- **`tools/content-validator/`** validates zone definitions, manifests, chunk references, NPC bindings, quart/asset IDs, audio keys, and provenance references against the JSON Schema in `contracts/`.
- **CI** runs the validators on content/asset changes and blocks merges on failures; raw source files are not required in CI, only runtime assets/manifests and the register.
- Browser smoke tests (Playwright on Chromium where WebGPU is available with appropriate flags, plus a WebGL2 path) load a test scene, verify key assets render, and capture screenshots/perf samples.

### 10.2 Automated Checks

| Check | What is verified | Failure action |
|---|---|---|
| **Manifest/schema validation** | Zone, chunk, lightmap, collider, audio, NPC spawn, and portal fields; versions; allowed worlds/languages. | Block build. |
| **File existence and hash** | Every referenced URL exists in object storage/CDN with expected content hash and byte size; no missing/orphan assets. | Block build. |
| **glTF validation** | glTF Validator passes; only approved extensions/features; no unexpected cameras/lights/animations/skins; sane node hierarchy. | Block asset. |
| **Compression and format** | Textures are KTX2/Basis with correct color space and mip presence; geometry compression decoder-supported; no uncompressed multi-megabyte textures sneaking in. | Block asset or require documented exception. |
| **Asset budget** | Triangle count, LOD presence, material slots, texture dimensions, bone count, skin influences, morph target count, animation clip count. | Warn at soft limit; block at hard limit per class. |
| **Collider parity** | Every walkable/collidable static asset has collision proxies or is covered by the chunk collider map; collider dataset loads independently of visual chunks. | Block zone. |
| **Licensing/provenance** | Every published asset references a register record with allowed license class, snapshot, commercial web-game use, and no forbidden flags; credits data matches attribution requirements. | Block build. |
| **Fonts and localization** | Licensed fonts present with notices; all required scripts present; sign textures/string keys exist for all launch languages; text-fit tests pass. | Block content or localize. |
| **Audio checks** | Formats supported by target browsers; loudness within target ranges; loop flags present; license/release present for voices; TTS voice terms snapshot exists. | Block audio. |
| **Broken-link and script checks** | No editorial/NC markers, placeholder URLs, or unlicensed source names in published manifests; reference integrity across content packs. | Block build; route to license reviewer. |
| **Budget CI** | Chunk/per-zone byte, triangle, material, texture-memory, and draw-call estimates against class budgets; alert on regression from the previous accepted baseline. | Fail budget gate; require performance review or optimization plan. |
| **Render smoke and performance capture** | Test scene compiles, renders on WebGPU and WebGL2 fallback, screenshots exist, and representative-scene FPS/memory pass the current gate. | Block release; file performance issue. |

### 10.3 Scene Review and Sign-off

- **Visual review:** eye-height screenshots from 8–12 representative viewpoints per zone, day preset, both quality tiers; compare against the art direction and source-pack seams.
- **Culture and language review:** native-speaker/regional consultant reviews signage, object use, clothing, naming, and quest language; findings recorded.
- **Gameplay review:** collision, navigation, interaction ranges, NPC placement, crowd blocking, quest path, and readable affordances.
- **Audio review:** speech intelligibility at every conversation spot on ordinary speakers, Web Audio autoplay/gesture flow, ducking, and loudness.
- **Performance review:** frame-time percentiles, memory after chunk load/unload cycles, network waterfall for zone entry and chunk transitions, and frame timings during peak crowd.
- **Accessibility review:** captions, keyboard operation of DOM UI, contrast, text size, reduced-motion/photosensitivity handling, and no critical information conveyed only through audio or color.

A zone does not freeze until all gates pass and the register, manifest version, and hashes are recorded in the content release notes.

## 11. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Marketplace kits do not look Indian enough | Allocate budget and time for local dressing and hero commissions; use real references; run an early visual spike before buying many kits. |
| Mixing packs creates a patchwork | Master materials, shared decals, palette/lighting script, scale grid, dressing pass, and art-direction review at eye height. |
| License violation discovered late | License gate at intake; register and snapshot required before build; CI blocks missing provenance; prefer permissive/standard commercial licenses; legal review for high-risk sources. |
| Scope explodes into buying too much | Start with a small station kit list; buy for one zone's needs; reuse kits before new purchases; review spend monthly. |
| Real brands, logos, or likenesses leak in | Fictional station/brand system; checklist review; replace photographed logos and real signage; releases for faces and voices. |
| Web performance collapses after importing heavy assets | Class budgets at import; decimation/LODs; KTX2 sizes; texture atlas discipline; chunked streaming; performance gate before zone freeze. |
| Character/cultural authenticity misses | Early cultural review; diverse body/face/wardrobe matrix; native-speaker casting for voices; avoid stereotypes; record review findings. |
| Crowd looks like a clone army | Multiple face/body/wardrobe variants, staggered behaviors/phases, seeded distribution per area, palette/atlas variation, mix of skinned and impostor crowds. |
| Text breaks in Kannada/Devanagari | Shaping-aware rasterization; script coverage tests; min size/line-height rules; overflow tests; visual review of every sign in every language. |
| TTS voice terms or availability change | Snapshot provider terms; map voices to roles; static-line fallbacks; server-side provider adapter so voices can be swapped without client release. |
| Take-down request arrives after launch | Register links IDs to hashes/manifests; quarantine and replacement process; content-hashed releases allow quick rebuilds. |
| Source masters lost or inaccessible after purchase | Store source files, license snapshots, and commission contracts in restricted asset storage; register links them; require source delivery in commission contracts. |
| Asset pipeline drifts across tools/versions | Pin pipeline versions; scripts in `tools/asset-pipeline`; generated manifest records tool versions; re-import test asset set on upgrades. |
| Public CDN exposes restricted source material | Public bucket contains only validated runtime files; raw sources and licenses remain private; CI/source-list checks catch stray source files. |

## 12. Sources

Industry capabilities and licensing pages will change; re-verify at purchase.

- Fab marketplace and license FAQ: https://www.fab.com/ · https://www.fab.com/eula
- Sketchfab licenses: https://sketchfab.com/licenses
- CGTrader licenses: https://www.cgtrader.com/license
- TurboSquid licenses: https://www.turbosquid.com/License
- ArtStation Marketplace listings/license pages (per asset at purchase)
- BlenderKit: https://www.blenderkit.com/
- Poly Haven: https://polyhaven.com/ · ambientCG: https://ambientcg.com/
- Mixamo FAQ/terms: https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html
- Character Creator / Reallusion licensing: https://www.reallusion.com/ (verify current EULA/export terms)
- Blender Studio: https://studio.blender.org/
- Freesound licenses/FAQ: https://freesound.org/help/faq/
- A Sound Effect: https://www.asoundeffect.com/ · Boom Library: https://www.boomlibrary.com/ · Soundly: https://getsoundly.com/
- Google Fonts / Noto: https://fonts.google.com/noto · SIL Open Font License: https://openfontlicense.org/
- glTF 2.0 specification: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
- glTF Validator: https://github.com/KhronosGroup/glTF-Validator
- glTF-Transform: https://gltf-transform.dev/
- KTX2 / Basis Universal: https://github.com/KhronosGroup/KTX-Software · https://github.com/BinomialLLC/basis_universal
- Meshoptimizer / gltfpack: https://github.com/zeux/meshoptimizer
- Draco: https://github.com/google/draco
- Three.js GLTFLoader, KTX2Loader, DRACOLoader, MeshoptDecoder docs: https://threejs.org/docs/
- Sarvam Bulbul: https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul
- Three.js WebGPURenderer: https://threejs.org/docs/#api/en/renderers/WebGPURenderer · TSL: https://threejs.org/docs/#api/en/nodes/TSL
- Full research register: [SOURCES.md](SOURCES.md)
