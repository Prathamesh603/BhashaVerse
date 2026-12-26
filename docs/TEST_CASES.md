# Test cases

## Unit tests: `npm test`
| File | Covers |
| --- | --- |
| `tests/route.test.js` | Walking route: end points, staying on the footpath, single straight road crossing, length |
| `tests/locations.test.js` | Nine unique locations, names in four languages, one station portal, no doorway in a cross street |
| `tests/session.test.js` | Default state, partial saves, damaged storage, zone paths |

## Browser walkthrough: `npm run test:e2e`
Builds the game and drives it in headless Chrome. Takes a few minutes.

| ID | Step | Expected |
| --- | --- | --- |
| E01 | Open the game | Player spawns at the central plaza; no station prompt |
| E02 | Press `M` twice | Map opens, then closes |
| E03 | Select Railway Station on the map | Waypoint with distance is shown |
| E04 | Walk forward | Station entrance prompt appears |
| E05 | Press `F` | Station loads; player is in the concourse |
| E06 | Press `M` in the station | Station map is shown |
| E07 | Walk to the back of the concourse | Exit prompt appears |
| E08 | Press `F` | City loads; player is beside the station door |
| E09 | Repeat E05-E08 | Same results on the second trip |
| E10 | Press `5` | Player moves to the hospital |
| E11 | Reload the city | Player starts at the plaza |
| E12 | Whole run | No console errors |

## Manual checks (not automated)
| ID | Step | Expected |
| --- | --- | --- |
| M01 | Click the city and move the mouse | View turns; `Esc` releases the mouse |
| M02 | Run, jump, walk into walls and railings | No passing through, no falling out of the world |
| M03 | Press `E` beside a vehicle | Ride or drive; traffic stays on the left |
| M04 | Talk to station staff with `E` | Mock dialogue in Kannada, Hindi and English |
| M05 | Turn sound on in both zones; press `U` in the city | Audio plays and mutes |
| M06 | Native speakers read the signs | Kannada, Hindi and Marathi text is correct |

Record manual results with date, browser and GPU.
