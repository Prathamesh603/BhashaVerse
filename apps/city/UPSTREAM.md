# Upstream source

`apps/city` is adapted from https://github.com/imsarah/HongKongThreejs at commit `972a474`.
License: MIT, "Copyright (c) 2026 Prasenjit (StarKnightt)" (see [LICENSE](LICENSE)). Keep that file.

## Assets
| Asset | Source | License |
| --- | --- | --- |
| `public/textures/city` | Poly Haven (listed in `sources.json`) | CC0 |
| `public/environments/*.hdr` | Poly Haven (listed in `source.json`) | CC0 |
| `public/models/convertible.glb`, `parked.glb`, `public/textures/cars` | upstream author's Blender builds | covered by upstream MIT |

Not copied: the Mixamo people (`public/models/people`, `assets/`), `media/`, `blender/`, and the 4K HDRI.

## BhashaVerse changes
- Procedural crowd only; the Mixamo loader is never called.
- Signs, shop names, road names and loading screen changed to a fictional Bengaluru district (Kannada, Hindi, English).
- Yellow taxis. Spawn moved to the central plaza.
- `src/bhasha/`: location registry, trilingual location boards, station portal (`F`).
