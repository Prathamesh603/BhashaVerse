# Product Requirements

> Status: Planning baseline · Research snapshot: 2026-12-25

## 1. Product Definition

**BhashaVerse** is a realistic 3D multiplayer language-immersion platform. A learner selects a target language and proficiency level, enters a persistent-feeling city where that language is spoken, and completes everyday goals by speaking with AI-driven NPCs and other learners. The product succeeds when a learner feels capable of handling a real situation, not when they finish a quiz.

### Problem

Traditional language apps teach vocabulary and grammar in isolation. Learners often cannot transfer that knowledge to noisy, fast, socially risky real-world conversations. Existing conversation practice is either one-to-one tutoring (expensive), scripted chatbots (low immersion), or game-like drills (low realism). There is no widely available, affordable, culturally grounded 3D space where Indian-language learners can rehearse everyday situations with voice and real people.

### Product Bets

1. **Situational immersion increases speaking confidence and transfer** more than lesson-first interfaces.
2. **Voice-first NPCs that tolerate imperfect grammar** lower the fear of speaking.
3. **A small number of highly detailed, believable places** is preferable to a large empty open world.
4. **Real learners in the same language world** create social motivation and spontaneous practice.
5. **A railway station is the right first scenario**: universally understood, full of role-based conversations, and naturally goal-driven.

### Non-Goals for Version 1

- Formal certification, school curriculum replacement, or guaranteed CEFR outcomes.
- A giant seamless open-world city; seamless large-scale travel is not required.
- Browser or mobile clients with full visual fidelity.
- AI-generated 3D environments, NPCs, or unrestricted dynamic quest worlds.
- Routing human-to-human voice through an LLM or using AI to monitor every conversation in real time.
- Supporting every Indian language at launch; four languages and a data-driven expansion path are enough.

## 2. Target Users, Jobs, and Needs

| Persona | Situation | Job to be done | Key needs | Current alternative |
|---|---|---|---|---|
| **Rohan, 24, relocating to Bengaluru** | Software engineer moving from Pune; understands some Kannada but freezes when spoken to | "Help me handle daily errands in Kannada without switching to English" | Realistic service encounters, patient NPCs, repetition, progress feedback | Friends, YouTube, phrasebooks, tutoring apps |
| **Aisha, 29, heritage learner** | Grew up hearing Hindi/Marathi but is not confident speaking | "Let me practise without embarrassment and build fluency" | Private room, low-pressure NPCs, voice controls, no judgment | Family, language exchange apps |
| **Vikram, 35, student tutor** | Wants conversational practice with other learners | "Give me a place to use the language socially" | Other learners at similar level, private groups, safe voice chat | Language exchange Discords, meetups |
| **Meera, 21, college student** | Learning beginner-level Hindi for travel and work | "Make practice feel like doing things, not studying" | Clear goals, forgiving speech recognition, low cost, short sessions | Mobile games, flashcards, short videos |
| **Priya, 32, product/community operator (internal)** | Runs events and monitors safety | "Keep worlds healthy and measure whether people actually speak" | Reporting tools, moderation queue, quest analytics, cost dashboards | Manual spreadsheets and Discord tools |

### Core User Needs

- **Psychological safety:** speaking imperfectly must not feel punished.
- **Transfer:** language used should be what people actually say in the situation.
- **Clarity:** the player must always know what to do next and why an attempt did or did not work.
- **Agency:** the player can phrase requests in their own words, not only pick dialogue options.
- **Believability:** the world must not look like a cartoon educational game.
- **Connection:** seeing and talking to other learners in the same language world is motivating.
- **Transparency:** users know when they are talking to an AI, what audio is processed, and how to report abuse.

## 3. Product Model

### 3.1 Language and Level Selection

Before entering a world, the player selects:

- **Target language:** English, Hindi, Kannada, or Marathi at launch. The UI also shows script and a short description.
- **Proficiency band:** one of five in-product bands, mapped internally to language-complexity policy.

| Band | Label | Typical player | NPC speech policy (target language) | Support allowed |
|---|---|---|---|---|
| L0 | Newcomer | Few words; needs heavy scaffolding | Short, slow, high-frequency phrases; one idea per turn | Visual cues, English gloss on request, repetition |
| L1 | Beginner | Can handle simple transactions with help | Simple present/past, common vocabulary, predictable turn structure | Rephrase, slow down, optional English words |
| L2 | Lower intermediate | Can ask and answer familiar questions | Normal pace, connected sentences, occasional idiom | Clarification in target language, occasional gloss |
| L3 | Intermediate | Can handle most everyday situations | Natural pace, wider vocabulary, some regional variation | Clarify in target language only by default |
| L4 | Advanced | Wants nuance, slang, negotiation, register practice | Natural or faster pace, idioms, indirect requests, social nuance | Native-like response; no simplification |

These bands are **practice settings, not certifications**. A player can change bands at any time; NPCs adapt their output. The player's band may be suggested from onboarding self-assessment and recent speaking evidence, but is never silently lowered.

### 3.2 City and Server Selection

- **World** = a city plus target language, for example `Bengaluru · ಕನ್ನಡ` or `Bengaluru · हिंदी`.
- **Server shard** = one running instance of that world. The UI shows language, city, region, population, approximate latency, and friend/party presence.
- **Quick Play** selects a healthy shard in the nearest region with space, preferring shards where the player has friends or party members.
- **Browse** lets the player pick a region/shard or join a private room with a code.
- **Private room** is a private shard owned by a host, with a capacity selected by the host and an invite code. It can be created for a study group or event.
- **Friends/party** can enter together when capacity allows.
- **Matchmaking is population management, not skill-based competition.** The matchmaker groups by language, city, region, and optionally a preferred learning band, but does not lock learners into separate worlds by level.
- **Reconnect behavior:** if a player loses connection, the client offers "Reconnect" and restores them to the same zone/seat for a grace period. If the shard is full or gone, the player is offered the nearest alternative without losing progression.

### 3.3 World Structure

The world is divided into independently loadable **zones**:

1. Railway Station — first playable zone; forecourt, concourse, ticket hall, platforms.
2. Hospital — reception, waiting area, consultation rooms, pharmacy counter.
3. Office Complex — lobby, reception, interview room, open office, cafeteria.
4. Café and Restaurant — counter, seating, kitchen pass-through, payment counter.
5. Shopping Market — shops, stalls, bargaining lane, payment area.
6. Bus Station — ticket counters, bays, information desk, waiting area.
7. Residential Area — apartment entrance, lane, neighbour conversations.
8. Government Office — help desk, forms counter, waiting hall, officer cabins.

Each zone must feel like a **place**, not a set: believable props, signage, ambient audio, lighting, NPC routines, and reasons to talk. Major zone changes use a loading screen while the next zone's server and client map load. Within a zone, sub-areas stream in and out based on player position.

### 3.4 Progression

Progression rewards **communication acts** and **completed real-world goals**:

- **XP** for quest completion, first-time successful intents, helping another learner, and daily speaking goals.
- **Levels** per language track, cosmetic and status-only at launch.
- **Quest chains** that unlock new scenarios and harder variants.
- **Badges** for specific demonstrated behaviours (e.g., "Asked for directions three ways", "Negotiated politely", "Helped a newcomer").
- **Streaks** based on days with at least one meaningful spoken interaction, with freeze/rescue rules.
- **City exploration** for visiting zones and completing a first quest in each.
- **Leaderboards** are opt-in and use non-sensitive measures (XP, weekly speaking minutes, quests completed), never public proficiency labels.
- **No penalty for mistakes.** Failed attempts can be retried; grammar is not graded in the player-facing flow. Feedback describes what worked and one thing to try next.

## 4. Core User Journeys

### 4.1 First Session: Kannada Railway Station

**Goal:** Enter quickly, understand what to do, speak to an NPC, and finish one meaningful objective.

1. Player installs/launches the client, signs in, grants microphone permission.
2. Player selects **Kannada**, sees five level choices, picks **Beginner**, and confirms listening/speaking preferences.
3. Client shows **Bengaluru · Kannada** shards, population, and latency; player chooses **Quick Play**.
4. Loading screen: "Entering Bengaluru — Railway Station." The client loads the station exterior and receives a signed zone-server ticket.
5. Player spawns at the station forecourt with a short contextual objective: "You need a ticket to Platform 3. Ask someone where the ticket counter is." A minimal HUD shows mic state, objective, and hint key.
6. Player approaches an NPC, sees a clear interaction prompt, presses push-to-talk, and speaks. If speech is not recognized, the UI says so plainly and offers retry; the NPC does not pretend to understand.
7. NPC replies in Kannada with level-appropriate complexity, spatialized audio, and facial/gesture animation. Captions in Kannada (and optional English gloss for L0/L1) can be enabled.
8. Player can ask any NPC, in any wording. The NPC answers in character. The quest engine records evidence when the player asks a relevant question, but does not block alternate explorations.
9. Player finds the ticket counter, states a destination, receives a ticket, asks for Platform 3, and walks to the platform trigger. The quest completes with a short debrief: what the player accomplished, phrases they used successfully, and one suggested next phrase.
10. Player sees another learner, opts into voice, and can talk to them using proximity voice or a private channel.

**Success condition:** From launch to first spoken NPC turn in under 5 minutes on a warmed client; first quest completion in 10–15 minutes for a new user (targets to validate in playtests).

### 4.2 Returning Player: Daily Practice

1. Player opens the game, sees daily challenge (e.g., "Ask two people for directions", "Order a modification to a menu item").
2. Enters a shard with friends or Quick Play.
3. NPC dialogue and quest variants vary parameters (platform number, price, menu item, NPC shifts) while preserving the same scenario grammar.
4. Player earns streak credit after one meaningful interaction and sees progress toward badge or next level.

### 4.3 Private Group Session

1. Host creates a private room for Kannada, L1–L2, capacity 8, and shares an invite code.
2. Group joins; host can mute/kick, lock the room, and start a quest.
3. Members can split into proximity conversations or a private voice channel while NPCs remain available.
4. Host ends the room; progress is saved per player.

### 4.4 Human-to-Human Practice

1. Player enables human voice in settings; sees an "AI" badge on NPCs and a "Player" badge/name tag on real people.
2. When another player is within speaking distance, their voice becomes audible with distance attenuation.
3. Player can mute an individual, block them, or report them from the nameplate/scoreboard.
4. Player can start a private conversation with another player; both must accept.

## 5. Functional Requirements

Priority: **M** = must for closed alpha; **S** = should for v1; **C** = could/later.

### 5.1 Identity and Onboarding

| ID | Requirement | Priority |
|---|---|---|
| FR-ID-01 | Sign in with a supported identity provider; guest play is allowed and upgradeable to a permanent account. | M |
| FR-ID-02 | Store display name, target languages, proficiency band, and preferences. | M |
| FR-ID-03 | Show microphone permission rationale and allow the player to remain text/mute-only for exploration. | M |
| FR-ID-04 | Allow account deletion, data export request, and consent withdrawal. | S |
| FR-ID-05 | Parental/age gate or age declaration per launch market; under-age handling policy defined before public launch. | S |

### 5.2 World Entry and Servers

| ID | Requirement | Priority |
|---|---|---|
| FR-WORLD-01 | List available worlds by target language and city, with live population and region/latency estimate. | M |
| FR-WORLD-02 | Quick Play places the player in a healthy shard with a free seat. | M |
| FR-WORLD-03 | Player can create or join a private room with a code; host controls capacity and access. | S |
| FR-WORLD-04 | Party members enter the same shard and, where capacity allows, the same zone instance. | S |
| FR-WORLD-05 | Reconnect restores the player to the same zone/seat within a grace window when possible. | M |
| FR-WORLD-06 | Server capacity is enforced; a clear "world full" message offers another shard. | M |
| FR-WORLD-07 | Zone travel shows a loading screen and reconnects the player to the destination zone instance. | M |
| FR-WORLD-08 | Adding a new language requires content/configuration only, not a client rebuild or schema migration. | S |

### 5.3 Movement and World Interaction

| ID | Requirement | Priority |
|---|---|---|
| FR-MOVE-01 | Third-person or first-person exploration with walk, run, look, crouch, interact, and jump. | M |
| FR-MOVE-02 | Movement is validated by the zone server; clients cannot teleport, fly, or pass through blocked paths in normal play. | M |
| FR-MOVE-03 | Interaction prompts appear for nearby NPCs, doors, counters, and quest objects. | M |
| FR-MOVE-04 | The player cannot start an NPC conversation from across the map or through a wall. | M |
| FR-MOVE-05 | Natural-feeling character movement, camera, and collision in interiors and stairs. | M |
| FR-MOVE-06 | Accessibility options: subtitles/captions, text size, hold/toggle push-to-talk, sensitivity, photosensitivity warnings. | M |

### 5.4 AI NPC Conversation

| ID | Requirement | Priority |
|---|---|---|
| FR-NPC-01 | NPCs have a fixed role, persona, knowledge scope, and language configuration. | M |
| FR-NPC-02 | Player can speak naturally through push-to-talk; audio is captured and sent to the server for STT. | M |
| FR-NPC-03 | NPC replies in the target language, with output complexity adapted to the player's learning band and NPC role. | M |
| FR-NPC-04 | NPC accepts natural language variation, imperfect grammar, and code-mixed speech; it asks for clarification when meaning is unclear. | M |
| FR-NPC-05 | Conversation state persists across turns within a session and resets appropriately when the player leaves or after a defined idle timeout. | M |
| FR-NPC-06 | NPC audio plays spatially and starts as soon as the first audio chunk is available; animations/lipsync follow audio. | M |
| FR-NPC-07 | Player can interrupt NPC speech (barge-in) after hands-free mode is enabled; MVP may use push-to-talk only. | S |
| FR-NPC-08 | Transcript/captions are shown in the target language; optional gloss/translation is available based on band/settings. | M |
| FR-NPC-09 | If STT fails, times out, or the provider is unavailable, the NPC gracefully signals it did not catch that and offers retry; no fabricated "understanding". | M |
| FR-NPC-10 | AI vendor key, prompts, and model routing are never exposed to the client. | M |
| FR-NPC-11 | At least two STT/LLM/TTS provider implementations (including a secondary vendor adapter or self-hosted fallback) pass the same contract tests before public launch. | S |
| FR-NPC-12 | NPC dialogue never directly mutates quest state, XP, inventory, or currency; those changes go through validated server actions. | M |

### 5.5 Quests

| ID | Requirement | Priority |
|---|---|---|
| FR-QUEST-01 | Quests are data-defined, versioned, localized, and reusable across languages and cities. | M |
| FR-QUEST-02 | Quests define objectives, required and optional evidence, NPC bindings, completion conditions, rewards, and failure/retry rules. | M |
| FR-QUEST-03 | Quest progress is server-authoritative and persists across reconnects and zone travel. | M |
| FR-QUEST-04 | Semantic evaluation may use an LLM, but only allow-listed facts with confidence thresholds and deterministic world triggers can satisfy objectives. | M |
| FR-QUEST-05 | Players can accept, decline, track, retry, and abandon quests; they receive clear next-step hints without being given the exact required sentence. | M |
| FR-QUEST-06 | Quest templates randomize safe parameters (platform number, price, item) to provide replayability without breaking evaluation. | S |
| FR-QUEST-07 | At least one full quest chain is playable in four launch languages at alpha. | S |

### 5.6 Multiplayer

| ID | Requirement | Priority |
|---|---|---|
| FR-MP-01 | Multiple players see each other move, look, crouch, and interact in the same zone. | M |
| FR-MP-02 | Player nametags distinguish real players from NPCs and show speaking/muted state. | M |
| FR-MP-03 | Position/rotation is replicated at a rate appropriate for social movement; distant players are relevant only within a configured radius. | M |
| FR-MP-04 | Disconnects and reconnects are handled without crashing other clients; characters are cleaned up after a grace period. | M |
| FR-MP-05 | Human voice is opt-in, positional, distance-attenuated, and can be muted per player or disabled entirely. | S |
| FR-MP-06 | Human voice is delivered through a separate real-time pipeline from NPC AI voice. | S |
| FR-MP-07 | Players can send friend requests, block, mute, and report; reports capture minimal contextual evidence. | S |
| FR-MP-08 | Private two-person conversations require both parties' acceptance. | C |

### 5.7 Progression

| ID | Requirement | Priority |
|---|---|---|
| FR-PROG-01 | Award XP for completed quests, first-time communication intents, streaks, and positive community actions. | M |
| FR-PROG-02 | XP rules are server-side, versioned, idempotent, and auditable. | M |
| FR-PROG-03 | Player can view per-language level, XP, badges, streak, and quest history. | M |
| FR-PROG-04 | Leaderboards are opt-in and exclude sensitive data; proficiency bands are not public without consent. | S |
| FR-PROG-05 | Daily challenge generation uses deterministic templates and respects the player's selected language/level. | S |

### 5.8 Safety and Operations

| ID | Requirement | Priority |
|---|---|---|
| FR-SAFE-01 | Players can report abusive voice/text behaviour from within the game; a report creates an immutable moderation record. | M |
| FR-SAFE-02 | Mute, block, kick-from-private-room, and temporary voice suspension are supported. | M |
| FR-SAFE-03 | AI NPCs refuse harmful or off-scope assistance, resist prompt injection, and stay in role without being abusive. | M |
| FR-SAFE-04 | Operators have a moderation queue, user sanction tools, and an audit log. | S |
| FR-SAFE-05 | Rate limits and quotas protect AI spend per account, per session, and per provider. | M |
| FR-SAFE-06 | Raw microphone audio is not retained by default; if retained for report review, the user is informed and retention is short and access-controlled. | M |

## 6. Non-Functional Requirements

These are **targets to validate**, not measured benchmarks. Each must be tested on representative hardware and networks.

### 6.1 Performance and Experience Targets (Hypotheses)

| Area | Target |
|---|---|
| Client frame rate | 60 fps at 1080p on the reference desktop; 30 fps minimum on low-end supported hardware. Reference hardware to be fixed after the Phase 2 perf spike. |
| Zone load | Major zone travel: client map and server join complete within 10–20 s on broadband and recommended SSD; warm re-entry shorter. |
| Player movement sync | 20–30 Hz server tick for movement replication, with interpolation; behavior under 80–150 ms RTT must remain playable. |
| NPC first audio | Median ≤ 2.5 s and 95th percentile ≤ 4.5 s from end of player speech to start of NPC audio on a healthy network, with the initial streaming pipeline. Test and tighten. |
| STT finalization | Median ≤ 0.5 s after end of turn on a prewarmed realtime STT connection; measure per provider/region. |
| Reconnect | Reconnect prompt appears within 5 s of disconnect detection; seat restored within 30 s when the shard is available. |
| AI availability | Conversation degradation (cached/static NPC lines, retry) rather than a hard game crash when an AI provider fails. |
| Data durability | No loss of completed quests/XP on crash or reconnect; RPO near zero for committed Postgres transactions. |
| Security | No client-held provider secrets; server validates every state-changing action; OWASP ASVS L2 equivalent controls for public APIs. |
| Privacy | Microphone capture is visibly indicated; voice is opt-in; deletion/export workflows meet applicable law and vendor DPAs. |

### 6.2 Capacity Planning Hypotheses

- A zone instance should hold roughly **24–40 concurrent players** with NPCs and voice, depending on visual density and server CPU. This is an assumption to measure, not a promise.
- A logical shard contains one active instance of each zone; a new shard is created when a zone approaches its soft cap.
- Closed alpha target: **100–300 registered users**, **20–50 peak concurrent players**, single region in India, 1–2 zones.
- Public v1 target: **hundreds to low thousands of concurrent users**, multi-region if data shows demand; scale-out by adding shards and zone instances, not by enlarging one server.

### 6.3 Reliability and Operations

- Health checks per service; readiness/liveness for zone servers.
- Graceful drain before zone server restart, with in-game warning and reconnect to a replacement instance.
- Structured logs with correlation IDs; metrics for provider latency, error rate, spend, queue depth, active conversations, per-zone players, tick rate, and disconnect reasons.
- Backups for PostgreSQL (point-in-time recovery) and infrastructure-as-code for reproducible environments.
- Feature flags for new languages, zones, quests, model versions, voice provider, and voice moderation.

### 6.4 Localization and Accessibility

- UI localized in English, Hindi, Kannada, and Marathi; fallback to English for missing strings.
- Fonts and rendering tested for Devanagari and Kannada scripts on all supported resolutions.
- Captions for NPC speech and optional captions for human voice are settings, not afterthoughts.
- No essential action is audio-only: text transcript, objective hints, and visual prompts support deaf/hard-of-hearing players. Voice speaking remains required for speaking quests, but a text-input accessibility fallback may be piloted for L0 onboarding.

## 7. Success Measures

These metrics are proposals for instrumentation and learning; targets will be set after alpha data.

### Product Metrics

- **First spoken turn rate:** share of new users who complete one spoken NPC turn in their first session.
- **Time to first spoken turn** and **time to first quest completion**.
- **Quest completion rate** and **retry rate** for the railway station quest.
- **Meaningful speaking minutes** per weekly active user (turns that pass a minimum speech/engagement threshold).
- **D1 / D7 / D28 retention** by language and learning band.
- **Human interaction rate:** share of sessions with voice enabled and at least one player-player voice exchange.
- **Progression health:** share of users reaching level 2 and completing a second zone.
- **Safety:** reports per 1,000 voice hours, moderation response time, repeat-offender rate.

### Technical Metrics

- First-audio latency p50/p95, STT latency, LLM time-to-first-token, TTS time-to-first-byte.
- Zone server tick rate and player-reported rubber-banding.
- Disconnect rate and successful reconnect rate.
- AI provider error rate, timeout rate, fallback rate, and cost per completed quest/session.
- Crash-free sessions; client memory; load times.
- Moderation coverage and time-to-action.

### Quality Bar for Closed Alpha

- The railway station is visually convincing in screenshots and in motion, with no obvious placeholder art in player-visible spaces.
- A new player can complete "Find Your Platform" without developer assistance in 4 out of 5 observed sessions.
- NPC conversations tolerate at least three different phrasings per required intent and recover from one misunderstanding.
- A dropped connection does not lose quest progress.
- Voice can be disabled fully; toggling it on never exposes provider credentials.

## 8. Constraints and Dependencies

- **Engine and art pipeline:** Unreal Engine 5; Windows client build; Linux dedicated servers. A technical artist and build engineer are required early.
- **Sarvam AI:** depends on commercial terms, rate limits, data-processing agreement, and actual latency from the hosting region. Verified capabilities are documented in `AI_CONVERSATION_ARCHITECTURE.md`.
- **Human voice vendor:** Vivox for v1; pricing, regional coverage, and moderation tooling must be validated in a spike.
- **Licensed assets:** most environment and character content will be purchased; license register and provenance are mandatory.
- **Bandwidth:** voice and 3D asset delivery dominate; hosting region in India and CDN placement matter.
- **Regulatory:** India's Digital Personal Data Protection Act and applicable consumer/child-safety rules require legal review before public launch. Recordings and biometric-like voice data need explicit consent and retention limits.
- **Platform distribution:** Steam/Epic listing, age ratings, and refund/consumer rules apply if distributed commercially.

## 9. Open Product Decisions

These decisions do not block architecture work but must be settled before public launch:

1. **Business model:** free-to-play with cosmetic/quest packs, subscription, or education licensing. Affects cost controls and content roadmap.
2. **Age policy:** minimum age and parental consent flow. Affects voice chat availability for minors.
3. **Reference hardware and minimum spec:** must be fixed after visual target is locked.
4. **Human voice at alpha vs v1:** recommended for v1; alpha can be invite-only.
5. **Progression depth:** cosmetic-only versus unlockable zones/quests; avoid pay-to-win in language learning.
6. **Text fallback for speaking quests:** accessibility/comfort decision; voice should remain primary.
7. **Content production ownership:** in-house writers versus contracted native-speaker writers per language; both require a review and cultural-consultation process.
