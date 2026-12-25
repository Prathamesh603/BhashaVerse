# Quest Engine

> Status: Design baseline · Research snapshot: 2026-12-25
> Related: [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) · [DATABASE_DESIGN.md](DATABASE_DESIGN.md) · [API_DESIGN.md](API_DESIGN.md) · [GAME_WORLD_DESIGN.md](GAME_WORLD_DESIGN.md)

## 1. Purpose

The quest engine turns real-world-style conversations and world actions into clear goals, progress, feedback, and rewards. It is the **authority** for whether a quest objective is complete. It answers three questions deterministically:

1. What is this player trying to accomplish in this quest, language, and level band?
2. What evidence is acceptable proof that a step happened?
3. When is the quest complete, what reward is granted, and can the answer be reproduced from the audit trail?

It is not an LLM-driven story generator. Quests are authored, validated, versioned content; AI only provides dialogue and candidate semantic evidence. This keeps progression fair, testable, safe, and cheap to run.

## 2. Design Principles

| Principle | Consequence |
|---|---|
| **Server-authoritative** | Only the quest engine mutates objective state. Clients, zone servers, and AI models send events/evidence, never completion decisions. |
| **Represent intent, not exact sentences** | Objectives match semantic facts (e.g., "asked where the ticket counter is") with multiple valid phrasings in each language, not a single scripted line. |
| **Allow-list evidence** | Evaluators may submit only facts defined for the active objective. Unknown facts, wrong types, and low confidence are rejected. |
| **Deterministic where possible** | Positions, triggers, ownership, items, payments, and counts are world events. Speech evidence is explicit, confidence-gated, and never trusted blindly. |
| **Replayable and audit-friendly** | Every transition has an immutable event/evidence record, quest version, rule version, and idempotency key. |
| **Reusable across languages and cities** | The same scenario template can be localized and instantiated in any city/zone using bindings and parameters. |
| **No dead ends** | Players can retry, abandon, accept again, and get progressive hints. Failure never removes earned rewards. |
| **Safe randomness** | Randomization picks from validated parameter domains that preserve solvability and evaluator facts. |

## 3. Domain Model

```mermaid
flowchart TB
    Def["Quest definition<br/>versioned, localized template"] --> Instance["Quest instance<br/>player + language + band + seed + version"]
    Instance --> Objectives["Objective instances<br/>state, progress, parameters"]
    Objectives --> Evidence["Evidence records<br/>fact, source, turn/event, confidence, status"]
    Objectives --> Rewards["Reward events<br/>XP, badge, unlock"]
    Instance --> Events["Quest event log<br/>immutable transitions"]
    Evidence --> Engine["Quest engine<br/>validate + transition"]
    Events --> Engine
    Engine --> Progression["Progression ledger"]
```

| Concept | Definition |
|---|---|
| **Quest definition** | Authored template in `content/quests`, versioned. Contains metadata, objectives, completion conditions, reward rules, NPC bindings, hints, and localization keys. |
| **Quest instance** | A player's run of a quest in one language/world. Stores quest version, band at start, seed, status, timestamps, and objective states. |
| **Objective** | A single required or optional step within a quest. Has an objective ID, type, evaluation rules, progress requirements, and completion conditions. |
| **Objective instance** | Runtime state for an objective: status, progress counters, chosen randomized parameters, evidence set, timestamps. |
| **Fact** | An allow-listed, typed unit of evidence for an objective (e.g., `destination_stated=platform 3`, `asked_for_ticket_counter=true`, `arrived_at_platform=3`). |
| **Evidence** | A submitted instance of a fact, with source (`asr_turn`, `zone_event`, `dialogue_action`), source ID, confidence, payload, and accepted/rejected status. |
| **Reward event** | An idempotent request to grant XP/badge/unlock, written to the progression ledger. |
| **Hint** | An authored, progressively more specific nudge shown after failed attempts or inactivity. |
| **Band** | Player proficiency band (L0–L4). It affects NPC language and hint specificity; it does not change what counts as success unless the quest version explicitly defines band-specific variants. |

### 3.1 Quest lifecycle

```mermaid
stateDiagram-v2
    [*] --> Available
    Available --> Active: accept
    Active --> Completed: completion conditions met
    Active --> Abandoned: player abandons
    Active --> Failed: hard failure rule
    Abandoned --> Available: accept again
    Failed --> Available: retry
    Completed --> [*]
```

For version 1, **there is no punitive failure**. A quest can be abandoned and retried; wrong attempts simply do not advance objectives. A "failed" state exists in the model only for future explicit rules (e.g., time-limited events) and must be avoidable in normal play. Completion is permanent for that quest instance; replaying a completed template creates a new instance (if allowed) with separate rewards or practice-only status.

## 4. Quest Definition Format

Definitions use YAML/JSON validated by a JSON Schema in `contracts/content` and loaded by the platform content registry. Content is versioned by a semver-like string; quest instances store the definition version they started under. Editing a released quest definition requires a new version; do not silently change evaluation rules for active instances.

### 4.1 Example: Find Your Platform (illustrative shape)

```yaml
id: station.find_your_platform
version: 1.0.0
title_key: quest.station.find_platform.title
summary_key: quest.station.find_platform.summary
city: bengaluru
zone: bengaluru.station
languages: [en-IN, hi-IN, kn-IN, mr-IN]
levels: [L0, L1, L2, L3, L4]
prerequisites:
  quest_ids: []
  min_levels: {}
max_attempts: null
replayable: true
estimated_minutes: 8
seed_domains:
  destination_id: [majestic, whitefield, yesvantpur, cantonment]
  platform_number: [1, 2, 3, 4]
  coach_hint: [front, middle, rear]
npcs:
  - role: ticket_clerk
    npc_ids: [station.ticket_clerk_01, station.ticket_clerk_02]
  - role: help_desk
    npc_ids: [station.help_desk_01]
  - role: ticket_checker
    npc_ids: [station.ticket_checker_01]
objectives:
  - id: obj.ask_for_direction
    type: spoken
    title_key: quest.station.find_platform.obj.ask_direction
    optional: true
    facts:
      - id: asked_ticket_counter_location
        type: boolean
        locale_key: fact.asked_ticket_counter_location
        threshold: 0.75
    completion:
      all: [asked_ticket_counter_location]
    npc_roles: [ticket_clerk, help_desk, security, vendor, porter]
    hints:
      - hint.ask_someone
      - hint.ticket_counter
  - id: obj.get_ticket
    type: composite
    title_key: quest.station.find_platform.obj.get_ticket
    optional: false
    facts:
      - id: stated_destination
        type: enum
        domain: destination_id
        threshold: 0.75
      - id: ticket_issued
        type: boolean
        threshold: 1.0
        source: dialogue_action_or_zone_event
    completion:
      all: [stated_destination, ticket_issued]
    npc_roles: [ticket_clerk]
    hints:
      - hint.tell_destination
      - hint.ticket_issued
  - id: obj.ask_platform
    type: spoken
    title_key: quest.station.find_platform.obj.ask_platform
    optional: false
    facts:
      - id: asked_platform_for_destination
        type: enum
        domain: destination_id
        threshold: 0.75
    completion:
      all: [asked_platform_for_destination]
    npc_roles: [ticket_clerk, help_desk, ticket_checker, vendor]
    hints:
      - hint.ask_platform
  - id: obj.go_to_platform
    type: world
    title_key: quest.station.find_platform.obj.go_to_platform
    optional: false
    world_events:
      - event: player.entered_platform_trigger
        required_params: [platform_number]
    completion:
      all: [arrived_at_correct_platform]
    hints:
      - hint.find_platform
      - hint.platform_sign
completion:
  all:
    - obj.get_ticket
    - obj.ask_platform
    - obj.go_to_platform
rewards:
  - type: xp
    amount: 60
    rule_version: xp_rules.v1
  - type: badge
    badge_id: station.first_commute
debrief_key: quest.station.find_platform.debrief
```

**Illustrative only.** Final schemas, keys, fact IDs, and rules are defined in `contracts/content` and validated in CI. The example shows the intended shape, not frozen content.

### 4.2 Definition sections

| Section | Required | Notes |
|---|---|---|
| Identity | Yes | `id`, `version`, localized title/summary/debrief keys, city/zone, languages, levels |
| Prerequisites | No | Quest IDs, minimum levels/other conditions; evaluated at accept time |
| Seed domains | If randomized | Closed lists of safe values; no free-form model-generated parameters |
| NPC bindings | Yes for NPC quests | Roles to allowed NPC definitions; gives design flexibility and role-based evaluation |
| Objectives | Yes | Ordered/unordered, required/optional, evidence rules, world events |
| Completion | Yes | Boolean expression of objective states; validated to reference existing objectives |
| Rewards | Yes | XP/badges/unlocks with rule version; idempotent |
| Hints | Recommended | Ordered, progressive; do not reveal the exact answer by default |
| Metadata | Yes | Estimated time, tags, author, content status (`draft`/`review`/`live`), version history |

### 4.3 Parameters and randomization

Randomization makes replays feel less like memorized scripts. At instance creation the engine chooses values from the quest's **seed domains** using a deterministic seed (stored on the instance) so the same instance can be reproduced during support/debugging. Parameters are available to:

- NPC context (e.g., ticket clerk knows the player's destination and the correct platform),
- quest evaluation (e.g., expected destination enum),
- world triggers (e.g., correct platform trigger),
- UI text/captions via parameter interpolation.

**Safety rules:**

- Parameter domains are authored, finite, and validated. The LLM never chooses hidden quest parameters.
- Every parameter combination must be solvable with available NPCs, props, signs, and zone navigation. The content validator checks reachability and reference integrity; a sample of combinations is playtested.
- Facts that depend on parameters include the parameter ID in their definition so the engine compares against the chosen value, not a hard-coded number.
- Randomization must not change the required language functions or make the quest much harder/easier across seeds. Keep one core intent per objective; vary surface details.

## 5. Objective Types and Evidence Rules

### 5.1 Objective types

| Type | Meaning | Typical evidence | Evaluation |
|---|---|---|---|
| **World** | Player performs a physical/in-world action | Zone event: entered trigger, used object, spoke to specific NPC actor, picked up item | Deterministic: event type, actor/zone/area, parameters, proximity/time rules |
| **Spoken** | Player communicates an intent to an NPC | ASR transcript turn evaluated into allow-listed facts | Semantic evaluator + confidence threshold + source constraints |
| **Composite** | Combines multiple facts and/or sources (e.g., state destination AND ticket issued) | Mixed | Facts from allowed sources must all be satisfied |
| **Counted** | Requires N occurrences (e.g., ask two people for directions) | Repeated world/spoken evidence | Counter increments only for distinct allowed sources/turns; dedupe rules |
| **Timed (optional)** | Must occur within a window or session | Timestamps on evidence | Used sparingly; server clock authoritative; avoid punishing latency or accessibility needs |
| **Social/help (optional)** | Positive community action | Zone/platform event (e.g., helped a newcomer quest) | Server event; never inferred from voice without explicit rule |

Start with **world**, **spoken**, and **composite**; add counted objectives only when the first quest set needs them.

### 5.2 Fact definitions

Each fact has:

- `id`: stable within objective/quest; used in evidence and tests. Do not reuse a fact ID with different semantics across versions.
- `type`: `boolean`, `enum`, `integer`, `string` (enum-backed), or `event` (world).
- `domain` or `required_params`: closed values.
- `threshold`: minimum evaluator confidence for speech facts (e.g., 0.75). World facts are binary/typed server events.
- `source`: allowed evidence source(s): `asr_turn`, `zone_event`, `dialogue_action`, `platform_event`; defaults are strict.
- `npc_roles`: roles whose conversations can supply the fact; a fact from the wrong role is rejected or ignored.
- `locale_key`: human description and examples for prompts/tests; localized.
- `examples`: positive/negative/ambiguous phrasings for evaluator tests, per language.

### 5.3 World events

Zone server events are typed, minimal, and signed/authenticated by the internal service channel. Examples:

```json
{
  "event_id": "evt_...",
  "type": "player.entered_zone_area",
  "occurred_at": "2026-12-25T10:20:31Z",
  "zone_instance_id": "inst_...",
  "session_id": "ses_...",
  "player_id": "ply_...",
  "payload": { "zone": "bengaluru.station", "area": "platform_3", "trigger_id": "trg_platform_3" }
}
```

The quest engine accepts a world event only if:

- The event's player/session/zone instance matches the active quest instance and current session (or an allowed recent session for offline-tolerant events — not for live proximity events).
- The event type and payload parameters are allow-listed for that objective.
- The player was eligible to trigger it (server-validated in the zone; the platform re-checks quest state and objective source).
- The event is not duplicated (idempotency by event ID).
- Timing/cooldown rules are satisfied (e.g., not from before the quest was accepted, unless the definition explicitly allows pre-existing state).

World events never carry XP, quest completion, item grants, or arbitrary script. They describe what happened; the quest engine decides what it means.

### 5.4 Speech evidence

Speech evidence comes only from the evaluator described in [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md). Flow:

1. Player turn gets a final transcript from STT and a `turn_id` bound to `conversation_id`, `player_id`, NPC definition/actor, and zone instance.
2. The gateway validates the turn belongs to an accepted conversation and was spoken to an eligible role in the active quest context.
3. The evaluator receives only the current objective's allow-listed facts and minimal context, then returns candidate facts with confidence and rationale.
4. The gateway submits a batch: `{conversation_id, turn_id, transcript_span?, facts: [...]}` to the quest engine with idempotency key `evidence:{turn_id}`.
5. The quest engine validates: player/conversation/zone active or recent, turn not already processed, fact exists in objective, type/domain matches chosen parameters, role allowed, source allowed, confidence ≥ threshold. Accepted facts are stored; rejected facts are stored for audit without advancing progress (with reason code).
6. Objective transitions are applied atomically; a progress event/reward result is returned. The client is notified via API polling/push (depending on implementation).

**Negative and mixed intents:** An evaluator must not treat "I don't want Platform 3" or "Where is Platform 3?" as satisfying any positive fact unless the fact is specifically "asked where platform X is". Each fact's `locale_key`/examples define the intended speech act (ask, state, request, confirm, refuse, understand). Test negatives explicitly.

**Clarification loops:** If the evaluator is unsure, it returns no accepted fact or low confidence. The NPC may ask a natural clarifying question in its reply (generated independently; the evaluator does not control the NPC). The player's next clarifying turn can then satisfy the fact.

### 5.5 Completion and validation rules

- Objective completion: a boolean expression over facts/counters/world events. All required facts must be satisfied within the allowed source set. Optional objectives do not block quest completion.
- Quest completion: boolean expression over objective instances. If ordering is required, use an `order` field/sequence rule; by default objectives may be completed in any order that is physically possible.
- When an event satisfies multiple facts/objectives, apply within one transaction; progress events list all changes.
- Duplicate evidence cannot advance a counted objective twice if it comes from the same `turn_id`, `event_id`, or atomic attempt.
- Once a quest instance is completed, further evidence is ignored for that instance. Replayed patterns can create a new instance if `replayable`.
- If a quest definition is updated while an instance is active, the instance keeps its starting version and rules. Migration of active instances is an explicit, tested operation or they finish on the old version; never silently reinterpret.

## 6. State Transitions and Atomicity

### 6.1 Accept

`POST /v1/quests/{quest_id}/instances` or accept endpoint (see API doc):

- Validate quest is live, language supported, band allowed, prerequisites met, no active instance for the same template (unless repeatable policy allows), zone/location requirement if any.
- Choose seed/parameters, create quest instance + objective instances in one transaction.
- Return a quest view with current objectives and first hint level.

Accepting a quest is **not** required to start exploring; players can talk to NPCs without a quest. Conversations outside active quests still work and can be counted later only if the definition explicitly permits pre-accept evidence (default: no). For the first-session onboarding, auto-accept the introductory quest or present a one-click accept in the HUD with clear text; no hidden auto-completion.

### 6.2 Evidence application

Implement as a single transaction per batch:

1. Begin transaction; lock the quest instance row (`FOR UPDATE` or equivalent optimistic version check).
2. Validate active status, source, allow-list, thresholds, role, and idempotency.
3. Insert accepted/rejected evidence rows (unique constraint on idempotency key + fact ID).
4. Recompute affected objective states; record progress events with before/after.
5. If quest completed, update instance status and insert reward events (unique on quest instance + reward type + rule version).
6. Commit; then emit domain events/outbox (`objective.completed`, `quest.completed`) for progression and UI notifications.
7. Progression consumes reward events transactionally or via idempotent handler; the ledger is authoritative for XP totals.

Retries of the same evidence submission return the previous result (idempotent) instead of applying again.

### 6.3 Abandon/retry

- Abandon sets status `abandoned`; objectives freeze. The player can accept again, creating a new instance (new seed or same seed per definition) while history remains. Rewards already earned are kept.
- A completed quest cannot be abandoned back to active. Practice replay creates a new instance with no first-time XP unless the definition allows repeat rewards (bounded).
- Partial progress does not expire unless the quest definition has an explicit expiry. If sessions are long-lived, idle quests may be cleaned up after a long retention period (e.g., 90 days) with UI notification; decide in database retention.

## 7. Hints and Feedback

Hints are authored content, not LLM-generated free text, so they are consistent, localized, and safe.

- **Progressive hint levels:** nudge → location/person → phrase pattern/vocabulary → explicit example. The first hint never gives the exact required sentence. After repeated failures, a worked example can be shown, especially at L0/L1.
- **Triggers:** inactivity timer (configurable, e.g., 60–90 s in an objective), repeated STT failures, wrong/out-of-scope attempts, or manual "Hint" key.
- **Feedback:** after each accepted objective, show a short positive confirmation and what changed ("Ticket in hand — now find out which platform"). After a completed quest, show a debrief: what the player accomplished, useful phrases they used, and one next phrase/idea to try.
- **No grammar grading in-flow:** do not mark a spoken attempt "wrong grammar". If the evaluator did not accept an intent, the NPC's natural reply and the UI hint guide the player. A separate optional "language coach" can be a later feature, not part of quest success.
- **Band-aware hints:** L0/L1 may include transliteration/English gloss and audio playback of example phrases; L3/L4 hints stay in target language and are more subtle.
- **No shaming:** never display a failure count publicly; retries are private to the player and support staff.

## 8. Rewards and Progression Integration

Rewards are requests, not direct writes from the quest engine to a mutable XP number.

| Reward type | Rule | Idempotency key | Notes |
|---|---|---|---|
| XP | XP rule table weighted by quest difficulty, band, first completion, daily cap | `quest_instance_id + xp + rule_version` | First-time XP can be larger; replays give reduced/no XP |
| Badge | Achievement rule (e.g., first ticket, polite bargain, helped newcomer) | `player_id + badge_id + source_key` | Badges are permanent, cosmetic/status |
| Streak credit | First meaningful interaction of the day per language | `player_id + language + date` | Rules for timezone/freeze/rescue defined separately |
| Unlock | Cosmetic, zone/quest pack access, title | `player_id + unlock_id + source_key` | Never pay-to-win; do not gate core fairness |

Progression service:

- Stores an append-only ledger with source, amount, rule version, timestamp, and unique source key.
- Maintains cached totals/materialized views for fast UI; rebuildable from the ledger.
- Applies daily caps and anti-abuse rules server-side. If a reward event is duplicated, the ledger insert is ignored and the existing result returned.
- Listens to `quest.completed`, `objective.completed`, and other domain events; in the monolith this can be an in-process handler within the same transaction/outbox, but the boundary is explicit for later extraction.

Version 1 uses XP and badges; leaderboards are opt-in and derived from ledger/aggregates. Never publish a player's language band or failing attempts.

## 9. Content Authoring Workflow

```mermaid
flowchart LR
    Idea["Scenario brief<br/>real-world task + language functions"] --> Draft["Author quest YAML<br/>+ NPC bindings + localization keys"]
    Draft --> Validate["Automated content validation<br/>schema, refs, solvability, locales"]
    Validate --> Playtest["Designer playtest<br/>greybox + mock evaluator"]
    Playtest --> Localize["Native-speaker localization<br/>title, hints, facts, examples"]
    Localize --> AIEval["Evaluator golden set<br/>positive/negative/ambiguous"]
    AIEval --> Live["Review + publish version<br/>feature flag / content release"]
    Live --> Telemetry["Monitor completion, retries, fallbacks"]
    Telemetry --> Revise["New version if needed"]
```

### 9.1 Authoring rules

- Start from a **real-world task** and a small set of **language functions** (ask location, state destination, request price, clarify, negotiate, thank). Do not start from a sentence to be recited.
- Design acceptance around **intent/facts**, not exact wording. Write 3+ alternate phrasings per fact per language during authoring and evaluate them in tests.
- Keep each spoken objective to **1–2 facts**. Composite objectives can combine world/dialogue facts, but do not create a single objective with many simultaneous speech requirements.
- Every spoken objective must have at least one valid non-quest path to discover the answer (sign, board, ask any eligible NPC), and at least one world clue; do not require reading the designer's mind.
- Hints must be true for the chosen seed and not leak the exact answer at the first levels.
- The quest must be completable in each launch language by a speaker with the target band, with no reliance on English UI text. Native-speaker playtests are required.
- Avoid culture-specific traps, idioms as required facts at lower bands, or ambiguous trick questions. Advanced quests may test nuance but must define clear fact thresholds.
- The quest's debrief should teach one useful next phrase/idea, not list every mistake.

### 9.2 Automated content validation

CI runs `tools/content-validator` on every content change:

- JSON Schema validation for quests, NPCs, worlds, localizations.
- Reference integrity: NPC IDs, roles, zones, areas, triggers, parameter domains, badge IDs, reward rules, localization keys.
- Every localized key exists in all required launch locales (or explicitly marked fallback); no missing plural/gender variants where used.
- Every spoken objective has fact definitions with types/domains/thresholds and examples; facts used in completion exist; no orphan facts.
- Randomized parameter combinations respect declared domains; solvability check that each domain value has matching NPC knowledge/world signs/triggers from the zone manifest.
- No cycles in prerequisites/quest chains; no dead-end quest states; no reward rule references missing rule versions.
- Banned patterns: direct answer in first hint key if marked `reveal_level`; real brand names; unreviewed placeholders; non-localized player-facing strings.
- Versioning: live quest versions immutable; changing live content requires a new version and change note.

### 9.3 Evaluator test generation

For each fact, the author writes positive, negative, partial, and ambiguous examples in each language, with expected accepted fact(s). The test harness runs them through the configured evaluator/prompt version. A launch-blocking criterion: no false positives on negative examples and high recall on positive examples for required facts; false negatives can be mitigated by NPC clarification and retries, but repeated patterns must be fixed in the fact description/prompt.

## 10. Security and Abuse

- The quest engine trusts only authenticated internal callers (AI gateway, zone server, platform modules). Public clients cannot submit world events or raw evidence directly. Clients request accepted facts via the API only; they never submit completion.
- Evidence submissions are validated against the player/session/conversation binding, not just a player ID in the payload. A stolen token cannot submit evidence for another player's quest.
- Allow-list/closed facts and confidence thresholds. No free-form model output enters quest state.
- Idempotency and rate limits: evidence batches per turn, world events per event ID, accepts/abandons per player. Spamming evidence or events does not accelerate completion.
- World events from zone servers are validated for plausible spatial/temporal constraints by the zone server; the platform also rejects events from a zone instance not assigned to that player's active session.
- No hidden parameters in client context beyond what the player can discover in-world. The client receives current objectives, hints, and expanded parameters only where they would be visible in-world (e.g., the ticket in their hand). Do not send the full answer key to the client, because modified clients could read it.
- Prompt injection cannot change quest state: the dialogue model has no tools; the evaluator only returns closed facts; the quest engine enforces everything.
- Audit trail is append-only/immutable for evidence, state transitions, rewards, and admin overrides. Admin actions require a role + reason + ticket and are themselves audited.
- Abuse/farming: daily XP caps, first-completion rewards, repeat-reward rules, detections for impossible completion rates, and manual review thresholds.

## 11. Testing Strategy

| Test level | What it verifies |
|---|---|
| **Schema/unit** | Definition validation, state machine transitions, completion expressions, seed parameterization, reward idempotency |
| **Content validation** | All launch quests pass schema/refs/locales/solvability in CI |
| **Quest engine integration** | Accept → evidence/world event → objective progress → completion → reward ledger; retries/duplicates; wrong player/session/turn; wrong NPC role; confidence below threshold; stale quest version |
| **Evaluator golden tests** | Positive/negative/ambiguous phrasings per fact per language; negatives never accepted; threshold behavior; prompt injection resistant |
| **End-to-end (mock AI + real client/server)** | New player can complete Find Your Platform in all four languages from spawn to platform trigger; abandon/retry works; reconnect mid-quest preserves progress |
| **Failure injection** | AI provider down (retry/fallback), zone event duplication/ordering, Postgres transaction retry, Redis unavailable for rate limiting, WSS drop mid-turn |
| **Exploit tests** | Forged evidence, replay of old event IDs, completing another player's quest, client-modified request to mark complete, reward replay, XP farming |
| **Localization** | Native-speaker review of hints, debrief, fact descriptions, evaluator examples; font/display checks for Kannada and Devanagari |

A quest cannot be marked live until its end-to-end test and evaluator golden set exist for every supported launch language.

## 12. Operational Tooling

- **Support view:** given a player/quest instance, show definition version, seed, objective states, accepted/rejected evidence with reasons, reward ledger entries, and linked conversation turn IDs. Respect PII minimization; support role has time-limited access and audit logging.
- **Content authoring preview:** validate/play a draft quest against a mock evaluator or staging AI with test transcripts, without publishing.
- **Feature flags:** enable a quest/zone/language for a cohort; kill switch for a faulty quest; new instances stop being created while active instances finish on their version.
- **Metrics:** quest starts, completion rate, time-to-complete, abandon rate, retries per objective, hint usage, evaluator acceptance/rejection reasons, reward failures, fallback rate, first-objective drop-off. Segment by language, band, zone, and quest version; avoid sensitive attributes.
- **Alerts:** reward ledger write failures, quest completion rate collapse after a content release, evaluator error spike, duplicate-event anomalies, etc.

## 13. First Quest Set (Planning Baseline)

| Quest | Zone | Core functions | Status |
|---|---|---|---|
| **Find Your Platform** | Railway Station | Ask location, state destination, request ticket, ask platform, follow directions | First implementation; required for alpha |
| **Ticket Counter Queue** (variant) | Railway Station | Ask fare/class, clarify change, confirm purchase | Reuse same NPC/setting; later variant |
| **Chai Break** | Station concourse / café | Order item, request modification, ask price, pay/thank | Second station quest / reuse café template |
| **Lost and Found** | Station help desk | Describe a lost item, answer clarifying questions, ask what to do next | Later station chain |
| **Where Is the Doctor?** | Hospital | Ask directions, state appointment need, answer basic questions | First non-station zone once built |
| **Order with a Change** | Café/Restaurant | Order food, request no spice/less sugar, ask for bill | Reuse ordering template |
| **Polite Bargain** | Market | Ask price, compare, make counter-offer, agree/decline, pay | Negotiation template |
| **First Day at Work** | Office Complex | Introduce self, ask for a person, answer interview questions, ask about role | Formal register template |

The first implementation is **Find Your Platform** in English/Hindi/Kannada/Marathi, followed by a second station quest that reuses the same station/NPC kit. Do not start a new zone to prove the engine; prove the full loop in the station first.

## 14. Open Decisions

1. Auto-accept intro quest vs explicit accept: design/UX test; data model supports both.
2. Hint timing and progressive levels per band: playtest with native speakers and new learners.
3. Whether pre-accept world actions count: default no; revisit if it causes confusing near-misses in onboarding.
4. Evaluator acceptance policy for ambiguous/low-confidence facts: requires clarification vs hard reject; define per objective with tests.
5. Repeat rewards for replay: likely zero/low XP with first-completion bonus; badges once; decide before retention work.
6. Premium/story quest packs and unlock rules are product decisions; the engine's reward/unlock model supports them but v1 should avoid gating core learning.
7. Content ownership and native-speaker review workflow per language; assign owners before Phase 5 content production.

## 15. Sources

- Internal architecture references: [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md), [DATABASE_DESIGN.md](DATABASE_DESIGN.md), [GAME_WORLD_DESIGN.md](GAME_WORLD_DESIGN.md)
- Sarvam structured output/model capabilities for evaluator: https://docs.sarvam.ai/api/token-factory/models/sarvam-105b
- JSON Schema: https://json-schema.org/
- Full source register: [SOURCES.md](SOURCES.md)
