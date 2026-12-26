# Product Requirements

> **Implementation status (2026-12-26):** Built: a browser demo with a city, a railway station, free roaming, a map and mock dialogue. Not built: voice, AI NPCs, quests, progression, accounts, multiplayer. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25
> Platform: browser-only web game (Three.js + WebGPU, WebGL2 fallback).

## 1. Product Definition

**BhashaVerse** is a realistic 3D multiplayer language-immersion game that runs entirely in the browser. A learner selects a target language and proficiency band, opens a language-specific city shard, and completes everyday goals by speaking with AI-driven NPCs and other learners. The product succeeds when a learner feels capable of handling a real situation, not when they finish a quiz.

### Problem

Traditional language apps teach vocabulary and grammar in isolation. Learners often cannot transfer that knowledge to noisy, fast, socially risky real-world conversations. Existing practice is either expensive tutoring, scripted chatbots with low immersion, or game-like drills with low realism. There is no widely available, affordable, culturally grounded 3D web space where Indian-language learners can rehearse everyday situations with voice and real people.

### Product Bets

1. **Situational immersion increases speaking confidence and transfer** more than lesson-first interfaces.
2. **Voice-first NPCs that tolerate imperfect grammar** lower the fear of speaking.
3. **A small number of highly detailed, believable places** beats a large empty open world.
4. **Real learners in the same language world** create social motivation and spontaneous practice.
5. **A railway station is the right first scenario**: universally understood, full of role-based conversations, and naturally goal-driven.
6. **A web-first experience reduces friction** and makes updates/content iteration immediate.

### Non-Goals for Version 1

- Formal certification, school curriculum replacement, or guaranteed CEFR outcomes.
- A giant seamless open-world city; no seamless large-scale travel.
- Native desktop or mobile apps; mobile/VR browsers are out of MVP scope.
- Photoreal AAA fidelity at any cost; the bar is a convincing, cohesive contemporary Indian place that runs in a browser.
- AI-generated 3D environments, NPCs, or unrestricted dynamic quest worlds.
- Routing human-to-human voice through an LLM or using AI to monitor every human conversation in real time.
- Supporting every Indian language at launch; four languages and a data-driven expansion path are enough.

## 2. Target Users, Jobs, and Needs

| Persona | Situation | Job to be done | Key needs | Current alternative |
|---|---|---|---|---|
| **Rohan, 24, relocating to Bengaluru** | Software engineer from Pune; understands some Kannada but freezes when spoken to | "Help me handle daily errands in Kannada without switching to English" | Realistic service encounters, patient NPCs, repetition, progress feedback | Friends, YouTube, phrasebooks, tutoring apps |
| **Aisha, 29, heritage learner** | Grew up hearing Hindi/Marathi but is not confident speaking | "Let me practise without embarrassment and build fluency" | Private room, low-pressure NPCs, voice controls, no judgment | Family, language exchange apps |
| **Vikram, 35, student tutor** | Wants conversational practice with other learners | "Give me a place to use the language socially" | Other learners at similar level, private groups, safe voice chat | Language exchange Discords, meetups |
| **Meera, 21, college student** | Learning beginner Hindi for travel/work | "Make practice feel like doing things, not studying" | Clear goals, forgiving speech recognition, low cost, short sessions, no install | Mobile games, flashcards, short videos |
| **Priya, 32, community operator** | Runs events and monitors safety | "Keep worlds healthy and measure whether people actually speak" | Reporting tools, moderation queue, quest analytics, cost dashboards | Spreadsheets and Discord tools |

### Core User Needs

- **Psychological safety:** speaking imperfectly must not feel punished.
- **Transfer:** language used should be what people actually say in the situation.
- **Clarity:** the player always knows what to do next and why an attempt did or did not work.
- **Agency:** the player can phrase requests in their own words, not only pick dialogue options.
- **Believability:** the world must not look like a cartoon educational game.
- **Connection:** seeing and talking to other learners in the same language world is motivating.
- **Transparency:** users know when they talk to an AI, what audio is processed, and how to report abuse.
- **Low friction:** open a URL, sign in (or guest), and enter without installing a client.

## 3. Product Model

### 3.1 Language and Level Selection

Before entering a world, the player selects:

- **Target language:** English, Hindi, Kannada, or Marathi at launch. Architecture supports adding Indian languages via language packs.
- **Proficiency band:** five in-product bands mapped to language-complexity policy.

| Band | Label | Typical player | NPC speech policy (target language) | Support allowed |
|---|---|---|---|---|
| L0 | Newcomer | Few words; needs heavy scaffolding | Short, slow, high-frequency phrases; one idea per turn | Visual cues, English gloss on request, repetition |
| L1 | Beginner | Can handle simple transactions with help | Simple present/past, common vocabulary, predictable turn structure | Rephrase, slow down, optional English words |
| L2 | Lower intermediate | Can ask and answer familiar questions | Normal pace, connected sentences, occasional idiom | Clarification in target language, occasional gloss |
| L3 | Intermediate | Can handle most everyday situations | Natural pace, wider vocabulary, some regional variation | Clarify in target language by default |
| L4 | Advanced | Wants nuance, slang, negotiation, register practice | Natural/faster pace, idioms, indirect requests, social nuance | Native-like response, no simplification |

These bands are **practice settings, not certifications**. A player can change bands at any time; NPCs adapt output. Band is suggested from onboarding self-assessment and recent speaking evidence but is never silently lowered.

### 3.2 World, Shard, and Room Selection

- **World** = a city plus target language, e.g. `Bengaluru · ಕನ್ನಡ` (`bengaluru-kn`) or `Bengaluru · हिंदी`.
- **Shard** = one logical copy of that world, with one live zone room per enabled zone at pilot.
- **Zone room** = one authoritative Colyseus room for a zone in a shard. Holds 24–40 players by hypothesis.
- UI shows language, city, region, population, an approximate latency hint, and friend/party presence. Joining is a browser WebSocket connection after a short ticket handshake.
- **Quick Play** selects a healthy shard/room in the nearest region with space, preferring shards with friends/party.
- **Browse** lets the player choose region/shard or join a private room with a code.
- **Private room** is a host-owned room/shard with a capacity, invite code, and moderation controls.
- **Matchmaking is population management, not skill-based competition.** Group by language/city/region and optional party; do not lock learners into separate worlds by level.
- **Reconnect:** if the browser WebSocket drops, the client offers Reconnect and restores the same room/seat for a grace period. If the room is full/gone, offer a nearby alternative without losing progression.

### 3.3 World Structure

Zones are independently loadable places, loaded as web asset chunks and joined as separate realtime rooms:

1. Railway Station — first playable zone: forecourt, concourse, ticket hall, platforms.
2. Hospital — reception, waiting area, consultation rooms, pharmacy counter.
3. Office Complex — lobby, reception, interview room, open office, cafeteria.
4. Café and Restaurant — counter, seating, kitchen pass-through, payment counter.
5. Shopping Market — shops, stalls, bargaining lane, payment area.
6. Bus Station — ticket counters, bays, information desk, waiting area.
7. Residential Area — apartment entrance, lane, neighbour conversations.
8. Government Office — help desk, forms counter, waiting hall, officer cabins.

Each zone is a **place**, not a set: believable props, signage, ambient audio, lighting, NPC routines, and reasons to talk. Major zone changes use a loading screen and a new room connection; within a zone, chunks load and unload by player area.

### 3.4 Progression

Progression rewards **communication acts** and **completed real-world goals**:

- **XP** for quest completion, first-time successful intents, helping another learner, daily speaking goals.
- **Levels** per language track, cosmetic/status-only at launch.
- **Quest chains** that unlock new scenarios and harder variants.
- **Badges** for behaviours (e.g., asked directions three ways, negotiated politely, helped a newcomer).
- **Streaks** for days with at least one meaningful spoken interaction, with freeze/rescue rules.
- **City exploration** for visiting zones/completing first quests.
- **Leaderboards** opt-in, using non-sensitive measures (XP, weekly speaking minutes, quests completed), never public proficiency labels.
- **No penalty for mistakes.** Failed attempts can be retried; grammar is not graded in the player-facing flow. Feedback describes what worked and one thing to try next.

## 4. Core User Journeys

### 4.1 First Session: Kannada Railway Station

**Goal:** open the game, understand what to do, speak to an NPC, and finish one meaningful objective quickly.

1. Player opens the game URL in a WebGPU-capable desktop browser. App shell/loading screen appears; no install.
2. Player signs in/continues as guest, grants microphone permission (or chooses mute/text-only exploration).
3. Player selects **Kannada**, sees five level choices, picks **Beginner**, confirms listening/speaking preferences.
4. Client shows **Bengaluru · Kannada** shards/rooms with population and estimated latency; player chooses **Quick Play**.
5. Loading screen: "Entering Bengaluru — Railway Station." Client loads zone manifest, boot chunks, and shared assets from CDN; platform has reserved a seat; client joins the Colyseus room with a ticket.
6. Player spawns at the station forecourt with a contextual objective: "You need a ticket to Platform 3. Ask someone where the ticket counter is." Minimal HUD shows mic state, objective, and hint key.
7. Player approaches an NPC, sees a clear interaction prompt, presses push-to-talk, and speaks. If speech is not recognized, the UI says so plainly and offers retry; the NPC does not pretend to understand.
8. NPC replies in Kannada with level-appropriate complexity, spatialized audio, captions, and facial/gesture animation. Captions in Kannada; optional English gloss for L0/L1.
9. Player can ask any NPC in any wording. The NPC answers in character. The quest engine records evidence when the player asks a relevant question, but does not block alternate exploration.
10. Player finds the ticket counter, states a destination, requests a ticket, asks for Platform 3, and walks to the platform trigger. The quest completes with a short debrief: what the player accomplished, phrases they used successfully, and one suggested next phrase.
11. Player sees another learner, opts into voice, and can talk using proximity or a private channel.

**Success condition:** from opening the game to first spoken NPC turn in under 5 minutes on a warm app/CDN cache; first quest completion in 10–15 minutes for a new user (targets to validate in playtests).

### 4.2 Returning Player: Daily Practice

1. Player opens the game; daily challenge appears (e.g., "Ask two people for directions", "Order a modification to a menu item").
2. Enters a shard with friends or Quick Play, asset chunks already mostly cached.
3. NPC dialogue and quest variants vary safe parameters (platform number, price, menu item, NPC shift) while preserving scenario grammar.
4. Player earns streak credit after one meaningful interaction and sees progress toward badge/next level.

### 4.3 Private Group Session

1. Host creates a private room for Kannada, L1–L2, capacity 8, and shares an invite code/link.
2. Group joins; host can mute/kick, lock the room, start a quest.
3. Members can split into proximity conversations or a private voice channel while NPCs remain available.
4. Host ends the room; progress is saved per player.

### 4.4 Human-to-Human Practice

1. Player enables human voice in settings; sees **AI** badge on NPCs and **Player** badge/name tag on real people.
2. When another player is within speaking distance, their voice becomes audible with distance attenuation (Web Audio positional).
3. Player can mute an individual, block them, or report them from nameplate/scoreboard.
4. Player can start a private conversation with another player; both must accept.

## 5. Functional Requirements

Priority: **M** = must for closed alpha; **S** = should for v1; **C** = could/later.

### 5.1 Identity and Onboarding

| ID | Requirement | Priority |
|---|---|---|
| FR-ID-01 | Sign in with a supported identity provider; guest play is allowed and upgradeable to a permanent account. | M |
| FR-ID-02 | Store display name, target languages, proficiency band, preferences in the account/profile. | M |
| FR-ID-03 | Show microphone permission rationale (browser permission) and allow text/mute-only exploration. | M |
| FR-ID-04 | Allow account deletion, data export request, consent withdrawal. | S |
| FR-ID-05 | Age gate/age declaration and minor handling per launch-market policy before public launch. | S |
| FR-ID-06 | Browser compatibility check and clear unsupported-browser/WebGPU-fallback messaging. | M |

### 5.2 World Entry and Rooms

| ID | Requirement | Priority |
|---|---|---|
| FR-WORLD-01 | List available worlds by target language and city, with live population and region/latency hint. | M |
| FR-WORLD-02 | Quick Play places the player in a healthy shard/room with a free seat. | M |
| FR-WORLD-03 | Player can create or join a private room with a code; host controls capacity and access. | S |
| FR-WORLD-04 | Party members enter the same shard and, where capacity allows, the same zone room. | S |
| FR-WORLD-05 | Reconnect restores the player to the same room/seat within a grace window when possible. | M |
| FR-WORLD-06 | Server capacity is enforced; a clear "world full" message offers another shard. | M |
| FR-WORLD-07 | Zone travel shows a loading screen and connects the player to the destination zone room. | M |
| FR-WORLD-08 | Adding a new language requires content/configuration only, not a schema migration. | S |

### 5.3 Movement and World Interaction

| ID | Requirement | Priority |
|---|---|---|
| FR-MOVE-01 | Third-person or first-person exploration with walk, run, look, crouch, interact, jump via keyboard/mouse. | M |
| FR-MOVE-02 | Movement is validated by the room server; normal clients cannot teleport, fly, or pass through blocked paths. | M |
| FR-MOVE-03 | Interaction prompts appear for nearby NPCs, doors, counters, and quest objects. | M |
| FR-MOVE-04 | The player cannot start an NPC conversation from across the map or through a wall. | M |
| FR-MOVE-05 | Natural-feeling character movement, camera, and collision in interiors and on stairs. | M |
| FR-MOVE-06 | Accessibility: captions/subtitles, text size, hold/toggle push-to-talk, sensitivity, photosensitivity warnings, remappable keys. | M |
| FR-MOVE-07 | Graceful pause/visibility handling when the browser tab is backgrounded; no unfair state changes while hidden. | M |

### 5.4 AI NPC Conversation

| ID | Requirement | Priority |
|---|---|---|
| FR-NPC-01 | NPCs have fixed role, persona, knowledge scope, and language configuration. | M |
| FR-NPC-02 | Player speaks naturally through push-to-talk in browser; audio is captured and sent to the server for STT. | M |
| FR-NPC-03 | NPC replies in target language with complexity adapted to learner band and NPC role. | M |
| FR-NPC-04 | NPC accepts natural variation, imperfect grammar, and code-mixed speech; asks for clarification when unclear. | M |
| FR-NPC-05 | Conversation state persists across turns within a session and resets appropriately on leave/idle timeout. | M |
| FR-NPC-06 | NPC audio plays spatially and starts as soon as first audio chunk is available; animation/lipsync follows audio. | M |
| FR-NPC-07 | Player can interrupt NPC speech (barge-in) after hands-free mode is enabled; MVP may be push-to-talk only. | S |
| FR-NPC-08 | Target-language captions shown; optional gloss/translation based on band/settings. | M |
| FR-NPC-09 | If STT fails/times out/provider unavailable, NPC gracefully signals it did not catch that and offers retry; no fabricated understanding. | M |
| FR-NPC-10 | AI vendor keys, prompts, and model routing are never exposed to the browser. | M |
| FR-NPC-11 | At least two STT/LLM/TTS provider implementations pass the same contract tests before public launch. | S |
| FR-NPC-12 | NPC dialogue never directly mutates quest state, XP, inventory, or currency; changes go through validated server actions. | M |

### 5.5 Quests

| ID | Requirement | Priority |
|---|---|---|
| FR-QUEST-01 | Quests are data-defined, versioned, localized, reusable across languages/cities. | M |
| FR-QUEST-02 | Quests define objectives, required/optional evidence, NPC bindings, completion conditions, rewards, failure/retry rules. | M |
| FR-QUEST-03 | Quest progress is platform-authoritative and persists across reconnects and zone travel. | M |
| FR-QUEST-04 | Semantic evaluation may use an LLM, but only allow-listed facts with thresholds and deterministic world events can satisfy objectives. | M |
| FR-QUEST-05 | Players can accept, decline, track, retry, abandon; clear next-step hints without giving the exact required sentence. | M |
| FR-QUEST-06 | Quest templates randomize safe parameters (platform number, price, item) for replayability without breaking evaluation. | S |
| FR-QUEST-07 | At least one full quest chain is playable in four launch languages at alpha. | S |

### 5.6 Multiplayer

| ID | Requirement | Priority |
|---|---|---|
| FR-MP-01 | Multiple browser clients see each other move, look, crouch, and interact in the same zone room. | M |
| FR-MP-02 | Name tags distinguish real players from NPCs and show speaking/muted state. | M |
| FR-MP-03 | Position/rotation replicates at a rate appropriate for social movement; distant players are relevant only within a configured radius. | M |
| FR-MP-04 | Disconnects/reconnects don't crash other clients; disconnected characters are cleaned up after a grace period. | M |
| FR-MP-05 | Human voice is opt-in, positional, distance-attenuated, and can be muted per player or fully disabled. | S |
| FR-MP-06 | Human voice uses a separate WebRTC pipeline from NPC AI voice. | S |
| FR-MP-07 | Players can send friend requests, block, mute, report; reports capture minimal contextual evidence. | S |
| FR-MP-08 | Private two-person conversations require both parties' acceptance. | C |

### 5.7 Progression

| ID | Requirement | Priority |
|---|---|---|
| FR-PROG-01 | Award XP for completed quests, first-time communication intents, streaks, positive community actions. | M |
| FR-PROG-02 | XP rules are server-side, versioned, idempotent, auditable. | M |
| FR-PROG-03 | Player can view per-language level, XP, badges, streak, quest history. | M |
| FR-PROG-04 | Leaderboards are opt-in and exclude sensitive data; bands are not public without consent. | S |
| FR-PROG-05 | Daily challenge generation uses deterministic templates and respects language/band. | S |

### 5.8 Safety and Operations

| ID | Requirement | Priority |
|---|---|---|
| FR-SAFE-01 | Players can report abusive voice/text behavior in-game; a report creates an immutable moderation record. | M |
| FR-SAFE-02 | Mute, block, kick-from-private-room, and temporary voice suspension are supported. | M |
| FR-SAFE-03 | AI NPCs refuse harmful/off-scope assistance, resist prompt injection, stay in role without being abusive. | M |
| FR-SAFE-04 | Operators have a moderation queue, user sanction tools, audit log. | S |
| FR-SAFE-05 | Rate limits and quotas protect AI spend per account, session, and provider. | M |
| FR-SAFE-06 | Raw microphone audio is not retained by default; if retained for report review, user is informed and retention is short/access-controlled. | M |

## 6. Non-Functional Requirements

These are **targets to validate**, not measured benchmarks.

### 6.1 Performance and Experience Targets (Hypotheses)

| Area | Target |
|---|---|
| Client frame rate | 60 fps at 1080p on reference desktop WebGPU browser; 30 fps minimum on low-end/WebGL2 fallback. Reference hardware fixed after Phase 2 perf spike. |
| Browser support | WebGPU path on primary desktop browsers; WebGL2 fallback where supported; mobile unsupported at launch. |
| Time to enter | App shell interactive fast from cache; zone load 10–20 s cold on broadband/SSD for station; subsequent zone loads shorter due to CDN cache. |
| Player movement sync | 20–30 Hz room tick; smooth interpolation; playable at 80–150 ms RTT; test 100–200 ms and packet loss. |
| NPC first audio | Median ≤ 2.5 s and p95 ≤ 4.5 s from end of player speech to NPC audio start on healthy network; test/tighten. |
| STT finalization | Median ≤ 0.5 s after end of turn on prewarmed realtime STT connection; measure by provider/region. |
| Reconnect | Reconnect prompt within 5 s of disconnect detection; seat restored within 30 s when room available. |
| AI availability | Conversation degradation (retry/static lines) rather than page crash/blank screen when an AI provider fails. |
| Data durability | No loss of completed quests/XP on room restart, refresh, or reconnect; RPO near zero for committed Postgres transactions. |
| Security | No provider secrets in browser; server validates every state-changing action; OWASP ASVS L2-equivalent controls for public APIs; CSP/browser hardening. |
| Privacy | Mic capture visibly indicated; voice opt-in; deletion/export workflows meet applicable law/vendor DPAs. |
| Accessibility | HTML UI usable by keyboard/screen readers; captions; no essential action audio-only (voice speaking quests still require speech unless text fallback piloted). |

### 6.2 Capacity Planning Hypotheses

- One zone room holds roughly **24–40 concurrent players** with NPCs and voice, depending on density and client/server performance. This is an assumption to measure, not a promise.
- A logical shard has one active room per enabled zone at pilot; a new shard opens when a zone approaches its soft cap.
- Closed alpha target: **100–300 registered users**, **20–50 peak concurrent players**, single region (India), 1–2 zones.
- Public v1 target: hundreds to low thousands of concurrent users; scale by adding shards and room processes, not by enlarging a room beyond tested capacity.

### 6.3 Reliability and Operations

- Health checks per service; readiness/liveness for platform, realtime, workers.
- Graceful drain before room process restart with in-game notice and reconnect to replacement room/shard.
- Structured logs with correlation IDs; metrics for provider latency, error rate, spend, queue depth, active conversations, room tick time, patch bytes/sec, player count, disconnect reasons, client FPS bands.
- PostgreSQL point-in-time recovery; Redis HA; asset/CDN availability checks; infrastructure as code.
- Feature flags for languages, zones, quests, model versions, voice provider, voice moderation, browser quality tiers.

### 6.4 Localization and Accessibility

- UI localized in English, Hindi, Kannada, Marathi; fallback to English for missing strings.
- Web fonts and layouts tested for Devanagari and Kannada on all supported browsers/resolutions; no clipped text in DOM or in-world signage.
- Captions for NPC speech and optional captions for human voice are settings, not afterthoughts.
- Keyboard navigation for menus/HUD; focus management; reduced-motion option; color contrast; photosensitivity warning; remappable controls.
- Web Audio/voice features have visible text states and retry paths.

## 7. Success Measures

Proposals for instrumentation; targets set after alpha data.

### Product Metrics

- **First spoken turn rate:** share of new users who complete one spoken NPC turn in first session.
- **Time to first spoken turn** and **time to first quest completion**.
- **Quest completion rate** and **retry rate** for the railway station quest.
- **Meaningful speaking minutes** per weekly active user.
- **D1 / D7 / D28 retention** by language and band.
- **Human interaction rate:** share of sessions with voice enabled and at least one player-player voice exchange.
- **Progression health:** share reaching level 2 and completing a second zone.
- **Safety:** reports per 1,000 voice hours, moderation response time, repeat-offender rate.
- **Web health:** browser compatibility failures, load failures, average FPS tier, session crash/refresh rate.

### Technical Metrics

- First-audio p50/p95, STT latency, LLM TTFT, TTS TTFB.
- Room tick p50/p95 and patch bandwidth; player-reported rubber-banding.
- Disconnect rate, reconnect success rate/time, travel failure rate.
- AI provider error/timeout/fallback rate, cost per completed quest/session.
- Client frame time/FPS by GPU/browser, load times, bundle/asset cache hit rates.
- Moderation coverage and time-to-action.

### Quality Bar for Closed Alpha

- The railway station is visually convincing in screenshots and motion on the reference browser, with no obvious placeholder art in player-visible spaces.
- A new player can complete "Find Your Platform" without developer assistance in 4 out of 5 observed sessions.
- NPC conversations tolerate at least three different phrasings per required intent and recover from one misunderstanding.
- A dropped WebSocket/refresh does not lose quest progress.
- Voice can be disabled fully; toggling it on never exposes provider credentials.
- The game works in the primary browser with WebGPU and degrades coherently where WebGL2 fallback is used.

## 8. Constraints and Dependencies

- **Browser platform:** WebGPU support and performance vary by browser/OS/GPU; must test and maintain a fallback. Heavy assets require CDN/streaming discipline and broadband.
- **Three.js/Rapier/Colyseus:** engine-level systems are assembled from libraries; team needs web 3D/TypeScript expertise. Performance and stability spikes are required before art lock.
- **Sarvam AI:** depends on commercial terms, rate limits, DPA, India-region latency. Verified capabilities are in `AI_CONVERSATION_ARCHITECTURE.md`.
- **LiveKit:** pricing, India latency, moderation APIs, and positional audio implementation via Web Audio must be validated.
- **Licensed assets:** most environment/character content purchased and converted to web glTF/KTX2 with license/provenance review.
- **Bandwidth:** initial app/assets may be tens of MBs and station chunks additional; CDN, compression, caching, and load screens are product-critical.
- **Regulatory:** India's Digital Personal Data Protection Act and consumer/child-safety rules require legal review before public launch. Voice recordings require consent and retention limits.
- **Web distribution:** no store install barrier, but browser compatibility, link sharing, account recovery, and abuse protection are essential.

## 9. Open Product Decisions

Must be settled before public launch (do not block architecture):

1. **Business model:** free-to-play with cosmetic/quest packs, subscription, education licensing. Affects cost controls/content roadmap.
2. **Age policy:** minimum age, parental consent, voice restrictions for minors.
3. **Reference hardware/browser matrix:** fix after Phase 2 performance spike. WebGPU-only vs WebGL2 fallback quality tiers.
4. **Human voice at alpha vs v1:** recommended for v1; alpha can be invite-only.
5. **Progression depth:** cosmetic-only vs unlockable zones/quests; avoid pay-to-win.
6. **Text fallback for speaking quests:** accessibility/comfort decision; voice remains primary.
7. **Content ownership:** in-house vs contracted native-speaker writers per language; review/cultural consultation required.
8. **Public URL/branding/account portal:** domain, privacy/terms pages, support/help center, child safety contact.
