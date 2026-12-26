# Part 03 status (2026-12-26): Mallige Circle city + railway station

Authorised by Satyam Tiwari: stabilisation, city/station integration and local commits. Not pushed.
This authorisation does not approve a permanent WebGL2-only architecture.

## Run
- Once: `npm run setup` (downloads the station assets).
- Play: `npm run dev`, open http://localhost:5173/ (city at `/`, station at `/station/`).
- Production: `npm run build`, then `npm run preview`.
- Walkthrough test (after build): `node apps/e2e-game.mjs`. Benchmark: `cd apps/city && node tools/bench.mjs medium low`.

## Done
- City adapted from HongKongThreejs (`apps/city/UPSTREAM.md`): Kannada/Hindi/English signs and roads, yellow taxis.
- Nine locations with a doorway (plaza: square marker), Marathi names, stable IDs in `apps/city/src/bhasha/locations.json`.
- Station entrance: `F` to enter, concourse spawn, `F` at the back of the concourse to exit beside the city door.
- `M`: city map with waypoint, walking route and distance; station map with player position. `U` mutes.
- Keys 1-9 jump to registry locations (the upstream fast travel was not wired in).
- Shared session (`apps/shared/session.js`): quality, sensitivity, volume, camera mode, return position.

## Walkthrough
17/17 checks passed (rerun after the second pass) in headless Chrome: spawn, map, walk to station, two round trips, station map, fast travel, refresh, no console errors.

## Performance (headless, Intel Iris Xe hardware via D3D11, 1920x1080, average FPS)
| Spot | medium before | medium after | low before | low after |
| --- | --- | --- | --- | --- |
| plaza | 17.8 | 18.9 | 20.5 | 25.9 |
| street | 20.2 | 27.0 | 21.5 | 29.0 |
| intersection | 30.5 | 39.9 | 34.1 | 42.7 |
| station door | 19.0 | 22.7 | 23.4 | 23.9 |
| walking | 17.1 | 25.8 | 22.0 | 23.3 |
| rotating | 19.7 | 28.5 | 36.4 | 34.5 |

**The 30 FPS target is not met.** Draw calls are about the same as before.

Cause: fragment shading. With drawing disabled or flat materials a frame takes about 17-19 ms, against about 50 ms
with the real materials; shadows and post-processing made little difference. Changes: canopy area lights cut
(high 2, medium and low none) and a smaller pixel budget on medium and low. Low previously rendered the same
resolution as medium. Next step: cheaper facade and hotel shaders, then measure again.

### Second pass (depth prepass on facades, sky drawn last, idle wheel-wake hidden)
Alternating A/B runs at medium, two rounds, average FPS (`EXTRA='&noopt'` turns the three changes off):

| Spot | off | on |
| --- | --- | --- |
| plaza | 26.8 | 26.9 |
| street | 24.2 | 32.7 |
| station door | 25.3 | 29.6 |
| walking | 25.0 | 31.8 |

Single runs vary by about 6 FPS on this laptop, so treat these as approximate. Median frame time is mostly 33 ms.
Plaza is still below 30 FPS.

## Known limits
- Two renderers: city WebGL2 (custom shaders), station WebGPU with WebGL2 fallback. Each zone is its own page, so
  only one is ever loaded. There is no shared HUD or settings screen; the city has no settings UI.
- Language and difficulty are stored keys only.
- Location buildings are doorways added to existing frontages; interiors except the station are not built.
- Some shop interior labels are still English; number plates and vehicles are largely upstream.
- No auto-rickshaws or buses. People are procedural placeholders (deferred at the owner's request).
- Headed browser, high quality and memory over many transitions were not measured for this version.
- Kannada, Hindi and Marathi text awaits native review.

## Approvals
- A-03: permanent WebGL2 city renderer. **Pending approval** — Satyam Tiwari.
- Multiple cities (Courier City, Worldhood): requested, not started. Next after this foundation; licences to verify.

## Next task
Simplify the facade shader on medium and low until the plaza holds 30 FPS.
