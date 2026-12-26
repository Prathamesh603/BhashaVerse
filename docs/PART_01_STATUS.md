# Part 01: Railway station demo — status and handoff

Project: BhashaVerse. Project creator and development authority: Satyam Tiwari.
Last updated: 2026-12-26. Code: `apps/web/`. Nothing is committed yet.

## Run

```bash
cd apps/web
npm install
npm run assets     # downloads and optimizes third-party assets (not stored in Git)
npm run dev        # http://localhost:5173
npm run test:e2e   # walking route, screenshots and frame times (needs Chrome)
```

## Done

- Fictional "Hosuru Cross Junction": concourse, ticket hall, information desk, waiting hall, food stalls, forecourt, three platforms, footbridge.
- First- and third-person, walk, run, jump, crouch, collisions, reset, pause menu, graphics and audio settings, credits.
- Five NPCs with mock dialogue (no AI), ambient walkers, one animated train, synthesized ambient sound.

## Asset decisions

| Candidate | Result | Reason |
|---|---|---|
| vinish.dev Railway Station Platforms (CC BY 4.0) | Used as base | Real scale, separate parts, footbridge and trains |
| Poly Haven textures, props, sky (CC0) | Used | Realism at no cost |
| Quaternius mannequin and animations (CC0) | Used | Placeholder characters |
| 3dassets.dev rail network | Rejected | Publisher marks all 61 models AI-generated; the PRD excludes this |
| Mint Indian station | Rejected | Distorted geometry; published on an AI model generator site |
| Tevy station and platform (CC0) | Not used | British Victorian style |
| Train Station Three.js, Sakuragaoka Station | Not inspected | Not needed once the base was chosen |

The asset register, with sources and licenses, is generated at `apps/web/asset-register.json`.

## Measured

Laptop with Intel Iris Xe, Chrome, 1080p, 2026-12-26. Frame times are median per viewpoint, limited by display vsync.

| Renderer and quality | Median frame time |
|---|---|
| WebGPU, high | 17 to 33 ms (about 30 to 60 fps) |
| WebGL2, medium (default for WebGL2) | 17 to 33 ms |
| WebGL2, low | 17 ms (about 60 fps) |

Draw calls about 250 to 350, triangles about 0.68 to 0.8 million, transfer about 10 MB.
The walking test reached all ten required areas, including the footbridge climb.
No discrete-GPU desktop (the reference tier) was tested.

## Known limits

- Characters are untextured mannequins. Clothed South Asian characters are still needed.
- Architecture is simple and flat-lit: no baked lighting or ambient occlusion.
- Textures are WebP, not KTX2.
- Kannada, Hindi and Marathi text needs native review. Marathi appears only in the string data.
- Not checked by hand: sound by ear, mouse look, crouch, and the last station-sign position fix.
- No walkthrough video.

## Approvals

| ID | Proposed change | Status |
|---|---|---|
| A-01 | Use this asset combination as the Part 01 base | Pending approval — Satyam Tiwari |
| A-02 | Source or commission licensed Indian characters (may cost money) | Pending approval — Satyam Tiwari |

## Next

Review the demo by hand, then replace the mannequins and add baked lighting.

## Part 02 (paused 2026-12-26 at the owner's request)

Done: eight Microsoft Rocketbox characters (MIT) with a shared clip library, waypoint walkers, seated passengers, prop placements moved into `station.json`, rotating departure board, and a client-side mock "Find Your Platform" rehearsal. The ticket clerk is now reachable from the counter. Build with `npm run assets`, which also runs `tools/build-characters.mjs`.

**Deferred: people optimization (do later).**
- Character frame cost: about 30 to 60 fps on Intel Iris Xe (WebGPU high, WebGL2 low). Consider LODs, merged materials and fewer shadow casters.
- Appearance is mostly Western. Indian faces and clothing (saree, kurta) are still needed.
- Not re-checked after the last texture fix: walking and seated poses at close range, third-person avatar, and unexplained curved shapes seen on the floor near spawn.
- The walking and rehearsal test last ran before the texture and culling changes.

Also still open from Part 02: further material and lighting realism, and footstep and ambience variety.
