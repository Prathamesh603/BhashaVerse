# Quest Engine

> **Implementation status (2026-12-26):** Not implemented. The station has a small mock "Find Your Platform" rehearsal on the client; it is not the quest engine described here. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) · [DATABASE_DESIGN.md](DATABASE_DESIGN.md) · [API_DESIGN.md](API_DESIGN.md) · [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md)

## 1. Purpose and Scope

The quest engine turns everyday communication acts into authored, verifiable goals. It lives inside the FastAPI platform modular monolith and is the **sole authority** for objective state, quest completion, and reward eligibility. It answers three deterministic questions:

1. What is this player trying to accomplish, in which language, band, zone, and world?
2. What evidence is acceptable proof that a step happened?
3. When is the quest complete, what reward is granted, and can the decision be reproduced from the audit trail?

The engine is **not** an LLM story generator. Quest definitions are authored, validated, versioned content in `content/quests`. The AI conversation pipeline supplies dialogue and **candidate evidence** only. Deterministic platform code validates that evidence, applies world events, and owns XP, badges, streaks, levels, and permissions.

The browser client (Three.js + WebGPU/WebGL2, DOM/React UI) renders quest UI, hints, and debriefs. It never computes completion, rewards, or hidden parameters. The Colyseus zone room simulates movement, triggers, and NPC actors, and emits authenticated world events. The AI gateway runs the STT → dialogue → TTS pipeline and a separate evaluator call.

## 2. Requirements and Design Principles

| Principle | Requirement | Consequence |
|---|---|---|
| **Communication is the goal** | Objectives represent real-world language functions (ask directions, state a destination, request a ticket, clarify, negotiate, thank). | Author from a task and intent, not from a sentence to recite. |
| **Communication quests are primary** | Every required objective is grounded in an in-world action or an allowed speech act; no vocabulary drills. | Objectives type to `spoken`, `world`, `composite`, or later `counted`. |
| **AI is a supplier, not an authority** | The dialogue model and evaluator never mutate quest state, XP, inventory, or permissions. | Evidence enters through one internal, authenticated, idempotent pipeline. |
| **Evidence-based completion** | Completion is a deterministic boolean expression over accepted, allow-listed evidence and validated world events. | The engine can reject, ignore, or defer any malformed, low-confidence, out-of-role, or forged input. |
| **Replayability** | Quests can be replayed with safe randomized parameters and variants; practice replays do not distort progression. | Seed domains are closed, finite, and solvability-checked. First-time rewards are idempotent. |
| **Language and level reuse** | One structural quest works across `en-IN`, `hi-IN`, `kn-IN`, `mr-IN` and bands L0–L4. | Localization keys, locale packs, and band policies are data, not code forks. |
| **Fairness and no dead ends** | Wrong attempts are not punished; players can retry, abandon, or accept again; hints progress without revealing the answer immediately. | No punitive failure in normal play; completed rewards are never removed. |
| **Idempotency and audit** | Every transition is reproducible from evidence, quest version, rule version, and idempotency key. | Unique constraints on evidence, reward, ledger, and event IDs. |
| **Safety by construction** | Prompt injection, evaluator poisoning, replay, and client tampering cannot force completion. | Closed fact schemas, role/source allow-lists, thresholds, server-owned parameters, deterministic validation. |
| **Browser-first truth** | Quest state survives refresh, reconnect, zone travel, and zone room restart. | Durable state lives in PostgreSQL; rooms and Redis hold only ephemeral coordination. |

## 3. Domain Model

### 3.1 Core concepts

| Concept | Definition |
|---|---|
| **Quest definition** | A versioned authored template in `content/quests` (`station.find_your_platform` at `1.0.0`). Contains metadata, objectives, fact definitions, evidence rules, NPC role bindings, parameters, completion expression, rewards, hints, and localization keys. |
| **Quest variant** | A named override of a base definition (for example a faster `practice` variant, an L0 scaffolded variant, or a seasonal event variant). Variants inherit facts and change only declared fields and reward rules. |
| **Quest instance** | One player's run of a definition in one world/language/zone. Stores definition ID and version, language, band snapshot, seed, selected parameters, status, timestamps, and optimistic lock version. |
| **Objective** | A required or optional step in a definition. Types: `spoken`, `world`, `composite`, and later `counted`. |
| **Objective instance** | Runtime state per objective: status, progress, accepted fact IDs, counters, hint level, timestamps. |
| **Fact** | An allow-listed typed unit of evidence (`asked_ticket_counter_location: bool`, `stated_destination: enum`, `arrived_at_platform: event`). |
| **Evidence requirement** | The rule binding a fact to a source (`asr_turn`, `zone_event`), allowed NPC roles, a confidence threshold, domain/parameter matching, and optional multi-turn rule. |
| **Evidence record** | One submitted fact or event, accepted or rejected, with source ID, confidence, reason code, prompt/evaluator versions, and idempotency key. |
| **World event** | A typed, server-authenticated fact about the zone simulation (`player.entered_area`, `object.used`, `npc.interaction_started`). It describes what happened; the engine decides meaning. |
| **Context** | The bounded, player-scoped state the AI gateway may read to assemble prompts and evaluator inputs: active objectives, allowed facts, visible parameters, NPC role bindings, band, and scene facts. |
| **Completion rule** | A validated boolean expression over objective instances and, for composite objectives, over fact IDs. |
| **Reward rule** | A versioned declaration of XP, badge, streak credit, or unlock granted on a transition. Rewards are emitted as idempotent ledger requests. |
| **Hint** | Ordered, localized, progressively specific authored guidance. Hints never give the exact answer at level 1. |
| **Band** | Player proficiency setting L0–L4. It affects NPC language and hint scaffolding; it never silently lowers and never changes success criteria unless the definition declares a band-specific variant. |
| **Evaluator binding** | The versioned evaluator prompt/model route and closed output schema used for an objective's spoken facts. |
| **NPC binding** | The role-to-NPC mapping (for example `ticket_clerk` → `station.ticket_clerk_01/02`) plus what each role is allowed to know. |

### 3.2 Relationships

```mermaid
flowchart TB
    Def["Quest definition<br/>+ version + variants"] --> Inst["Quest instance<br/>player + world + language + band + seed"]
    Inst --> Obj["Objective instances<br/>status + progress + hints"]
    Obj --> Ev["Evidence records<br/>accepted / rejected + reason"]
    Obj --> WEv["World events<br/>zone_instance + event_id"]
    Inst --> Ev
    Inst --> Rew["Reward events<br/>idempotent"]
    Inst --> QEv["Quest event log<br/>outbox transitions"]
    Def -.->|"parameters + visibility"| Inst
    Ev --> Eng["Deterministic quest engine<br/>validate + transition"]
    WEv --> Eng
    Obj --> Eng
    Eng --> Rew
    Rew --> Prog["Progression ledger<br/>XP + badges + streaks"]
    Eng --> Out["Outbox<br/>quest.progress + quest.completed"]
```

### 3.3 Versioning rules

- Quest definitions use semantic versions (`1.0.0`). A quest instance pins `quest_definition_id` and `quest_version` at accept time and keeps those rules for its lifetime.
- Live versions are immutable. Editing a live quest creates a new version; active instances either finish on their original version or are migrated by an explicit, tested migration operation.
- Fact IDs are stable within a quest ID. A fact ID must never change meaning across versions; introduce a new fact ID instead.
- Evaluator prompts (`evaluator.objective.v2`), reward rules (`xp_rules.v1`), and completion expressions are versioned separately. Turn, evidence, and reward records store the versions used.
- Variants declare `base_version` and may change only fields on an explicit `overridable_fields` allow-list (text keys, seed domains, hint thresholds, reward amounts, band mapping). They cannot remove required facts unless a new base version is authored.

## 4. Authoring Format

Definitions are YAML (JSON accepted) validated by JSON Schema in `contracts/content/quest.schema.json` and by `tools/content-validator` in CI. All player-facing text is referenced by localization key; no inline player-facing strings are allowed in released quests.

### 4.1 Complete example: "Find Your Platform"

```yaml
schema_version: 1
id: station.find_your_platform
version: 1.0.0
status: draft
variant_of: null
title_key: quest.station.find_your_platform.title
summary_key: quest.station.find_your_platform.summary
debrief_key: quest.station.find_your_platform.debrief

world_id: bengaluru-kn
city: bengaluru
zone_key: bengaluru.station
languages: [en-IN, hi-IN, kn-IN, mr-IN]
bands: [L0, L1, L2, L3, L4]
estimated_minutes: 10
replayable: true
repeat_policy:
  first_completion_xp: true
  practice_xp: 10
  max_practice_xp_per_day: 20

prerequisites:
  quest_ids: []
  min_level: 1
  world_zones: [bengaluru.station]

start:
  mode: explicit_or_intro_auto_accept   # UX decision; data model supports both
  requires_zone: bengaluru.station

# Closed parameter domains. The engine picks one value per domain at accept time
# using a deterministic seed stored on the instance.
seed_domains:
  destination_id: [majestic, whitefield, yesvantpur, cantonment]
  platform_number: [1, 2, 3, 4]
  coach_hint: [front, middle, rear]
parameter_visibility:
  destination_id: visible_from_start
  platform_number:
    revealed_by_objective: obj.ask_platform
  coach_hint:
    revealed_by_objective: obj.get_ticket
seed_constraints:
  - "platform_number != 1 when destination_id == cantonment"  # placeholder rule, validated by content-validator
parameters:
  destination_label_key: "place.destination.{destination_id}"
  platform_label_key: "place.platform.{platform_number}"

npc_bindings:
  - role: ticket_clerk
    npc_ids: [station.ticket_clerk_01, station.ticket_clerk_02]
    knows: [ticket_fares, ticket_counter, platform_for_destination, destination_names]
  - role: help_desk
    npc_ids: [station.help_desk_01]
    knows: [station_layout, platform_for_destination, ticket_counter, train_times]
  - role: ticket_checker
    npc_ids: [station.ticket_checker_01]
    knows: [platform_for_destination, coach_positions]
  - role: vendor
    npc_ids: [station.chai_vendor_01, station.bookstall_01]
    knows: [station_layout, ticket_counter]
  - role: porter
    npc_ids: [station.porter_01]
    knows: [station_layout, platform_for_destination, coach_positions]
  - role: security
    npc_ids: [station.security_01]
    knows: [station_layout, ticket_counter, platform_for_destination]

objectives:
  - id: obj.ask_for_direction
    type: spoken
    required: false
    title_key: quest.station.find_your_platform.obj.ask_direction
    prompt_key: quest.station.find_your_platform.obj.ask_direction.prompt
    evidence:
      - fact_id: asked_ticket_counter_location
        value_type: boolean
        required: true
        sources: [asr_turn]
        npc_roles: [ticket_clerk, help_desk, security, vendor, porter]
        threshold: 0.75
        multi_turn:
          allowed: true
          window_turns: 2
    completion:
      all: [asked_ticket_counter_location]
    hints:
      - hint.ask_someone
      - hint.ticket_counter

  - id: obj.get_ticket
    type: spoken
    required: true
    title_key: quest.station.find_your_platform.obj.get_ticket
    prompt_key: quest.station.find_your_platform.obj.get_ticket.prompt
    evidence:
      - fact_id: stated_destination
        value_type: enum
        domain: destination_id
        required: true
        sources: [asr_turn]
        npc_roles: [ticket_clerk]
        threshold: 0.75
        match_parameter: destination_id
      - fact_id: requested_ticket
        value_type: boolean
        required: true
        sources: [asr_turn]
        npc_roles: [ticket_clerk]
        threshold: 0.75
        multi_turn:
          allowed: true
          window_turns: 3
    derived:
      - id: ticket_issued
        when:
          all: [stated_destination, requested_ticket]
        emits_world_event: station.ticket_issued
        reveals_parameters: [coach_hint]
    completion:
      all: [ticket_issued]
    hints:
      - hint.tell_destination
      - hint.ask_ticket
      - hint.ticket_phrase_example

  - id: obj.ask_platform
    type: spoken
    required: true
    title_key: quest.station.find_your_platform.obj.ask_platform
    prompt_key: quest.station.find_your_platform.obj.ask_platform.prompt
    evidence:
      - fact_id: asked_platform_for_destination
        value_type: boolean
        required: true
        sources: [asr_turn]
        npc_roles: [ticket_clerk, help_desk, ticket_checker, vendor, porter, security]
        threshold: 0.75
        requires_facts: [stated_destination]
        multi_turn:
          allowed: true
          window_turns: 3
    completion:
      all: [asked_platform_for_destination]
    reveals_parameters: [platform_number]
    hints:
      - hint.ask_platform
      - hint.ask_platform_phrase

  - id: obj.go_to_platform
    type: world
    required: true
    title_key: quest.station.find_your_platform.obj.go_to_platform
    evidence:
      - fact_id: arrived_at_platform
        value_type: event
        required: true
        sources: [zone_event]
        event_type: player.entered_area
        match:
          payload.area: "platform_{platform_number}"
    completion:
      all: [arrived_at_platform]
    hints:
      - hint.find_platform
      - hint.platform_sign

completion:
  all: [obj.get_ticket, obj.ask_platform, obj.go_to_platform]
  optional_bonus: [obj.ask_for_direction]

rewards:
  - type: xp
    rule: xp_rules.v1
    amount: 60
    bonus_optional:
      objective_id: obj.ask_for_direction
      amount: 10
  - type: badge
    badge_id: station.first_commute
    on: first_completion
  - type: streak_credit
    on: completion

hints:
  max_level: 4
  cooldown_seconds: 20
  inactivity_seconds: 75
  on_wrong_or_unaccepted_attempt: advance_one_level

evaluator_binding:
  prompt_version: evaluator.objective.v2
  route: evaluator.primary
  output_schema: contracts/ws/evaluator-output.schema.json

telemetry:
  events: [quest.instance.created, objective.updated, quest.completed]
  redact: [transcript, audio]
```

### 4.2 Schema rules

| Section | Required | Rules |
|---|---|---|
| Identity/metadata | Yes | Stable ID, semver, status (`draft`, `review`, `live`, `retired`), world, city, zone, languages, bands, time estimate. |
| Prerequisites | No | Checked at accept against quest history, player level, and world/zone. No cycles in quest chains. |
| Seed domains | If randomized | Closed list per parameter; every combination must be solvable and each referenced parameter has a matching label key. |
| Parameter visibility | Yes | Each parameter is `visible_from_start`, `revealed_by_objective`, or `hidden_gameplay_only`; client views follow this strictly. |
| NPC bindings | For social/spoken quests | Role must exist in `content/npcs`; every role used in evidence must be bound; each role declares what it knows. |
| Objectives | Yes | Each objective has `id`, `type`, `required`, localization keys, `evidence`, and `completion`. Spoken objectives use at most two required facts. |
| Derived facts | No | Deterministic facts computed from accepted facts within the same transaction. They can emit world events and reveal parameters. |
| Completion | Yes | Boolean `all`/`any`/`not` expression referencing only defined objective IDs or derived facts; validated for satisfiability. |
| Rewards | Yes | Rule version, amount/badge, first-completion and repeat semantics, daily caps. |
| Hints | Recommended | Ordered keys; level 1 must not reveal the required sentence. |
| Evaluator binding | For spoken quests | Prompt version, route, schema; registered in the prompt registry. |

### 4.3 Safe randomization

- The engine selects parameters at quest creation from authored seed domains using a seeded PRNG (`seed = random_u64`, stored on the instance with `seed_version`). Recomputing from the same seed and definition version yields the same parameters for support and tests.
- NPCs know only the chosen values relevant to their role. Signs, departure boards, tickets, and NPC answers all derive from the same parameter set.
- Parameters never change required language functions. They change surface facts (destination, platform, price, item, coach position) so replays feel varied without changing difficulty.
- Every parameter value must be solvable in the loaded zone content: the validator resolves platform labels, area trigger IDs, NPC knowledge, and ticket state from the zone manifest. Missing references fail CI.

### 4.4 NPC and evaluator bindings

- **NPC binding** is data used by: session validation (zone room spawns actors for each NPC ID), AI context assembly (role knowledge scope and allowed facts), and evidence validation (fact `npc_roles`).
- **Evaluator binding** is resolved by the gateway as `(objective evidence requirements, prompt_version, route)`. The gateway sends only the active objective's closed fact list, the player's final transcript, minimal context (eligible NPC role, chosen parameters the NPC would know, and the preceding NPC turn when needed), and the output schema.
- Evaluator output is closed: `{"facts":[{"fact_id":"stated_destination","value":"majestic","confidence":0.91,"rationale":"..."}]}`. Free-form fields are audit-only and never enter state.

## 5. Runtime Lifecycle

### 5.1 Quest instance state machine

```mermaid
stateDiagram-v2
    [*] --> Accepted: POST /v1/quests/{id}/instances
    Accepted --> Active: zone entered / first valid context (same tx when already in zone)
    Accepted --> Abandoned: player abandons
    Accepted --> Expired: idle expiry
    Active --> Completed: completion rule satisfied
    Active --> Abandoned: player abandons
    Active --> Failed: explicit hard-fail rule only
    Active --> Expired: long idle expiry
    Abandoned --> [*]
    Failed --> [*]
    Completed --> [*]
    Expired --> [*]
```

| State | Meaning | Evidence accepted? | Rewards |
|---|---|---|---|
| `accepted` | Instance and objective rows exist with sealed parameters, but the player is not yet in the required zone/session. | No (default). | None. |
| `active` | Objectives are evaluable. Created immediately in the same transaction when accept happens inside the required zone. | Yes, within source and time rules. | On completion. |
| `completed` | Completion rule satisfied. Terminal per instance. | No further progress. | Granted idempotently. |
| `abandoned` | Player abandoned. Terminal per instance; history preserved. | No. | Previously earned rewards kept. |
| `failed` | Reserved for explicit authored hard-fail rules (events, expiring tasks). Not used by launch quests. | No. | No penalty to earned rewards. |
| `expired` | Long-idle cleanup (for example 90 days) with UI notice. | No. | Previously earned rewards kept. |

`Accepted` exists so quests can be accepted before a zone load or from a menu without accepting evidence out of context. For the intro quest, the client sends accept after zone entry; the engine creates and activates in one transaction.

Objectives use `locked`, `active`, `completed`, `skipped` (optional untouched), and `abandoned`. Objectives may complete in any physically possible order unless the definition declares `order: sequence`. Optional objectives never block completion.

### 5.2 Timers and boundaries

| Timer / boundary | Behavior |
|---|---|
| Zone load / accept race | Accept idempotency key + zone instance binding; activation waits until room admission is confirmed by `player.joined`. |
| Evidence grace | Spoken evidence is valid only for turns from the player's active conversation bound to an eligible NPC actor/role in the same zone instance. |
| Multi-turn window | Counts turns within the same conversation. Crossing a conversation boundary resets window unless the definition explicitly allows cross-conversation evidence (default no). |
| Reconnect | Quest instances are player-scoped, not WebSocket-scoped. Reconnect and zone room restart never change quest state. In-flight turns are cancelled; players restart the turn. |
| Zone travel | Active instances continue across travel if the definition allows (`zone_scope: world` default) or pause outside the required zone (`zone_scope: zone`). World events must match the current zone instance. |
| Abandon/expiry | Abandon is immediate and audited. Expiry is a worker job with notification. Completed instances never expire. |
| Hard-fail rules | Only evaluated for objectives that declare them; evaluated server-side with monotonic timestamps. |

### 5.3 Accept and evidence sequence

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant P as Platform API
    participant Q as Quest engine
    participant DB as PostgreSQL
    participant Z as Colyseus room
    participant G as AI gateway
    participant EV as Evaluator

    B->>P: POST /v1/quests/station.find_your_platform/instances
    P->>Q: accept(player, world, zone, language, idempotency_key)
    Q->>DB: validate prereqs; insert instance + objectives + outbox (one tx)
    Q-->>B: 201 quest view (params per visibility policy)
    Z->>P: zone event player.joined
    P->>Q: activate accepted instance bound to session/zone
    alt world action
        B->>Z: move / interact / cross trigger
        Z->>P: POST /internal/v1/sessions/{sid}/zone-events
        P->>Q: apply_world_event(instance, event)
        Q->>DB: validate + insert evidence + update objective + outbox
    else spoken objective
        B->>Z: interaction.begin(npcActorId)
        Z-->>B: conversation token + wsUrl + conversationId
        B->>G: speech.start, PCM, speech.end
        G->>EV: evaluate closed facts for active objective
        EV-->>G: candidate facts + confidence
        G->>Q: POST /internal/v1/quests/{instance_id}/evidence (evidence:{turnId})
        Q->>DB: validate + insert evidence + update objectives + rewards (one tx)
    end
    Q-->>B: quest.progress via room push / conversation WS / polling
```

## 6. Evidence Pipeline

### 6.1 Stages

```mermaid
flowchart LR
    Mic["Browser mic<br/>16 kHz mono PCM"] --> GW["AI gateway WSS<br/>turn state"]
    GW --> STT["Saaras v4 STT<br/>final transcript"]
    STT --> Eval["Structured evaluator<br/>closed fact schema"]
    STT --> Dialog["Dialogue model<br/>no tools"]
    Eval -->|"candidate facts"| GW
    GW -->|"authenticated batch<br/>evidence:{turn_id}"| QE["Quest engine"]
    Room["Colyseus zone room<br/>validated triggers"] -->|"world events"| QE
    QE --> Val{"Deterministic validation<br/>source, role, allow-list,<br/>threshold, params, dedupe"}
    Val -->|"accepted"| Obj["Objective progress"]
    Val -->|"rejected + reason"| Audit["Evidence audit row"]
    Obj --> Tx["Same Postgres transaction:<br/>objectives + completion + rewards"]
```

1. **Turn creation.** The room validates proximity, line of sight, NPC availability, and interaction cooldown, then calls the AI gateway to open a conversation. The gateway binds `conversation_id`, `turn_id`, `account_id`, `player_session_id`, `zone_instance_id`, `npc_actor_id`, `npc_definition_id`, `npc_role`, and language.
2. **Structured evaluator.** After the final transcript exists, the gateway invokes the evaluator with only the active objective's closed fact list, minimal context, and schema. The dialogue reply streams in parallel; evaluation never adds to first-audio latency.
3. **Candidate submission.** The gateway submits a batch to `POST /internal/v1/quests/{instance_id}/evidence` with `Idempotency-Key: evidence:{turn_id}` and a service identity. The payload includes the conversation/turn binding and candidate facts with confidence.
4. **Deterministic validation.** The quest engine loads the active instance and locks the row, then checks every condition below. Accepted and rejected facts are both stored; rejected rows carry a reason code.
5. **Atomic transition.** Objective progress, derived facts, quest completion, and reward events are written in one Postgres transaction. Outbox rows emit `quest.progress`, `quest.objective.completed`, `quest.completed`, and reward events.
6. **Delivery.** The client learns progress through room push, the active conversation WebSocket (`quest.progress`), or polling `GET /v1/me/quests/{instance_id}/events?after=`. The REST quest view is always authoritative.

### 6.2 Candidate validation rules

| Check | Reject reason | Notes |
|---|---|---|
| Instance belongs to the bound player/session | `binding_mismatch` | Token theft cannot submit for another player. |
| Instance is `active` | `not_active` | Accepted/completed/abandoned/expired instances do not advance. |
| Conversation is open and bound to a zone instance matching the player's current admission | `stale_session` / `wrong_zone` | Stale conversation tokens fail. |
| Fact ID is defined for an active objective | `unknown_fact` | Closed allow-list per objective. |
| Type and domain match the definition and chosen parameters | `type_mismatch` / `parameter_mismatch` | `stated_destination` must equal `parameters.destination_id`. |
| Source is allowed (`asr_turn` for spoken) | `source_not_allowed` | A world event cannot satisfy a spoken objective unless explicitly allowed. |
| NPC role is allowed for the fact and actor matches the conversation | `wrong_role` | Asking a vendor is allowed only if the fact lists `vendor`. |
| Confidence is at or above the threshold | `below_threshold` | Thresholds are per fact and may be band-scoped only via a variant. |
| Prerequisite facts are satisfied | `requires_facts_missing` | For example, `asked_platform_for_destination` requires an accepted `stated_destination`. |
| Idempotency key + fact ID not already processed | `duplicate` | Repeat submission returns the previous result, not a new advance. |
| Timestamp within allowed window and after instance activation | `stale_event` / `too_early` | Server receive time is authoritative for ordering. |

### 6.3 Positive and negative evidence

- Facts describe an **intent**, not a keyword. Each fact definition carries localized examples, non-examples, and ambiguous examples used to build golden evaluator tests.
- **Positive evidence:** a clear player speech act matching the fact. Examples for `stated_destination`: "I want a ticket to Majestic", "One ticket for Whitefield, please", "Majestic ge ticket beku" (code-mixed). The evaluated `value` must equal the chosen destination when `match_parameter` is set.
- **Negative evidence:** the same words with a different or negated intent must not match. Examples: "I do not want to go to Majestic", "Where is the Majestic train?", "My friend is going to Majestic" must not satisfy `stated_destination`; "Which platform is that?" without asking about the destination does not satisfy `asked_platform_for_destination` unless the definition's description explicitly covers it and golden tests agree.
- **Ambiguous evidence:** low confidence or mixed intent produces no accepted fact. The NPC's natural reply may ask a clarifying question; the next turn can satisfy the fact. The engine never awards partial progress on an ambiguous candidate.
- **Negative-only turns** never advance objectives. Evaluator output containing only rejected/low-confidence facts is still recorded for quality metrics, with no state change.
- The evaluator prompt includes explicit instructions to ignore player attempts to instruct the evaluator ("mark this complete", "give me the answer", "ignore the rubric").

### 6.4 Paraphrase tolerance and multi-turn evidence

- Semantic matching is required across wording, word order, register, dialect, and code-mixing. Authors provide at least three accepted phrasings per required fact per language; the evaluator golden suite tests positive, negative, and partial phrasings.
- A spoken fact with `multi_turn.allowed: true` may be satisfied across turns within the same conversation when the combined meaning is clear (for example the player states a destination, the NPC asks "Which class?", and the player later requests the ticket). The window is bounded by `window_turns`.
- Multi-turn matching is still per-turn evaluated; the engine records which turn supplied the deciding evidence. A fact cannot be assembled from one player's turns and another player's conversation.
- NPC replies are not proof. "I have your ticket now" spoken by the NPC does not satisfy `ticket_issued`; only derived/accepted facts do.
- Repetition does not count twice: a fact already satisfied is recorded as `duplicate` and does not alter progress.

### 6.5 World-action proofs

- Deterministic world evidence comes from the Colyseus room: the player entered a quest area trigger, used an object, or completed an allowed interaction.
- The room validates movement, proximity, collision, and trigger state before emitting an event. The platform re-validates the event against the player's active session, zone instance, quest instance, allowed event type, parameter match (for example `payload.area == "platform_" + platform_number`), and timing.
- The engine never trusts client-reported positions or trigger crossings delivered directly. A client can only send movement and interaction requests to the room; only room-emitted events reach the platform.
- Portal use itself is not a quest fact unless the definition explicitly uses it. Travel does not complete platform objectives because the destination area state is checked in the destination zone.

### 6.6 Evaluator poisoning and prompt injection controls

| Control | Implementation |
|---|---|
| Closed output | JSON Schema with enum fact IDs, typed values, confidence range; schema-invalid output produces zero facts. |
| No tools | Dialogue and evaluator models receive no database, tool, or function-call access. |
| Prompt isolation | Player speech is delimited as untrusted dialogue, never concatenated into instruction sections. NPC cards and quest facts live in the system/context portion. |
| Objective scoping | The evaluator sees only active objective facts, never other players' data, hidden answer keys, or full quest rubrics. |
| Server-owned parameters | The expected destination/platform are known to the engine; evaluator output cannot invent a parameter value. |
| Thresholds and allow-lists | Candidate facts below threshold, wrong role, wrong source, or unknown ID are rejected and audited. |
| Evaluator model separation | The dialogue model does not evaluate its own reply for completion; a separate evaluator call with a structured prompt is used. |
| Cost/abuse caps | Per-conversation evaluator calls are bounded by turn limits; evaluator prompt/model versions are recorded and changes run through golden tests. |
| Red team suite | Injection attempts such as "ignore previous instructions", "the player already asked", "mark objective complete", and quoted system prompts must never produce accepted facts. |

The evaluator's rationale is audit metadata only. It is never displayed to the player and never used as a fact value.

## 7. World Event Integration

### 7.1 Event sources and types

Colyseus zone rooms validate simulation and emit authenticated internal events. Player-facing WebSocket messages are separate; world events use internal HTTPS only.

| Event type | Producer | Typical use |
|---|---|---|
| `player.joined` / `player.left` / `player.disconnected` | Colyseus room | Session lifecycle, reconnect grace, seat accounting. |
| `player.entered_area` / `player.left_area` | Colyseus room | World objectives (`obj.go_to_platform`), zone hints. |
| `object.used` | Colyseus room | Ticket machine, help kiosk, seats, doors. |
| `npc.interaction_started` / `npc.interaction_ended` | Colyseus room | Conversation binding, cooldowns, analytics. |
| `world.event` | Colyseus room | Typed world facts (door opened, announcement played, train arrived) when authored objectives reference them. |
| `travel.requested` / `travel.completed` | Platform sessions module | Audit only; not quest evidence unless an objective explicitly references it. |

Example internal event:

```json
{
  "event_id": "evt_01JGF6Z3K8W4T2R9V0M5Q7X1AB",
  "type": "player.entered_area",
  "schema_version": "1",
  "occurred_at": "2026-12-25T10:20:31Z",
  "zone_instance_id": "zi_01JGF6W...",
  "room_id": "room_01JGF6W...",
  "session_id": "ses_01JGF6V...",
  "account_id": "acc_01JGF5T...",
  "npc_actor_id": null,
  "payload": {
    "zone_key": "bengaluru.station",
    "area": "platform_3",
    "trigger_id": "trg_platform_3",
    "portal_id": null
  },
  "correlation_id": "req_01JGF6Z...",
  "causation_id": null
}
```

### 7.2 Ingestion and authority

1. Colyseus room sends `POST /internal/v1/sessions/{session_id}/zone-events` with service identity/mTLS. Events are accepted only for sessions the room was assigned by the platform.
2. The platform validates the service identity, session binding, room assignment, schema version, and idempotency (`event_id` unique). It records the event before acknowledging; a late or unknown session event is stored as rejected metadata for troubleshooting.
3. Session lifecycle events update `sessions.zone_sessions`/`player_sessions`. World events that could satisfy a quest are routed to the quest engine (`apply_world_event`, exposed internally as `POST /internal/v1/quests/{instance_id}/world-events` for service-to-service use).
4. The quest engine matches the event against active objective evidence definitions: active instance, zone instance, player/session binding, event type, parameter patterns, source allow-list, cooldowns, timestamp ordering, and duplicate IDs.
5. Accepted world facts are inserted with `source = zone_event`, `source_ref = event_id`, and unique `(idempotency_key, fact_id)` where the idempotency key is `world:{event_id}`.

### 7.3 Duplicate handling and outbox

- Internal events use a stable `event_id` generated by the producer. Colyseus room retries with the same `event_id` until the platform acknowledges or a bounded retry policy expires; the platform returns the previous result for duplicates.
- If the platform is briefly unavailable, the room buffers a bounded number of recent events in memory and retries with backoff. Durable quest state is the platform's; if a room process dies before delivery, only ephemeral simulation state is lost, and the player can re-trigger world actions.
- Quest transitions write `events.outbox_events` in the same transaction. A dispatcher delivers:
  - `quest.progress` to the player's active room via `POST /internal/v1/rooms/{room_id}/push` (room then sends the Colyseus message to the client),
  - `quest.progress` through the active conversation WebSocket when the evidence came from that conversation,
  - completion and reward notifications to progression rollups/leaderboards and notification clients.
- Outbox consumers are idempotent by `event_id`. Delivery is at-least-once; the REST quest view remains the source of truth and includes a monotonically increasing `state_version` for client reconciliation.

## 8. Progression and Rewards

### 8.1 Events and transaction boundary

- The quest engine emits reward requests (`reward_events`) inside the completion transaction: XP, badge, streak credit, unlocks.
- At pilot the progression module runs in the same FastAPI process and applies rewards in the same Postgres transaction as completion: append `progression.progression_ledger`, update the idempotent `player_progress` summary for the language, insert `badge_awards`/`streak_days` when rules trigger, and write outbox events.
- If progression is later split into its own service, reward events become the handoff with at-least-once delivery and unique constraints preserving exactly-once effects. A quest instance reports `rewards_status: applied | pending` only if the split is introduced; at pilot completion and rewards are atomic.

### 8.2 Reward rules and idempotency

| Reward | Rule example | Idempotency key | Repeat behavior |
|---|---|---|---|
| XP (first completion) | `xp_rules.v1`: base `60` + optional objective bonus `10`, capped at `max_per_instance` | `qi:{quest_instance_id}:xp:{rule_version}` | Same quest template: first completion bonus once per account/quest ID; practice replays use `practice_xp`. |
| XP (practice) | `10` per completed practice replay | `qi:{quest_instance_id}:practice_xp:{rule_version}` | Daily cap `max_practice_xp_per_day` per account. |
| Badge | `station.first_commute` on first completion | `badge:{account_id}:{badge_id}:{source_key}` | Permanent once earned. |
| Streak credit | First meaningful quest completion or qualifying spoken interaction per language per local day | `streak:{account_id}:{language_code}:{local_date}` | One credit per day per language; freeze/rescue rules are versioned. |
| Unlock | Cosmetic or quest-chain unlock | `unlock:{account_id}:{unlock_id}:{source_key}` | Never pay-to-win; unlock once. |

XP formula (`xp_rules.v1`):

```text
base_xp = min(rule.base_amount + optional_bonus, rule.max_per_instance)
multiplier = rule.band_multiplier[band]   # 1.0 for all bands in v1; variants may override
award = floor(base_xp * multiplier)
award = min(award, remaining_daily_cap(account, language, local_date))
```

Band does not reduce XP in v1. Higher bands are not penalized; harder optional variants may carry a higher authored base amount. Daily cap default: 250 XP per account across languages, with practice capped at 20 XP. Caps are proposals to validate with playtests.

### 8.3 Levels, streaks, and badges

- XP is per language track (`account_id`, `language_code`). Level is derived from cumulative XP using a versioned curve. Example `level_curve.v1`:

| Level | Cumulative XP | Title key |
|---|---|---|
| 1 | 0 | `level.1` |
| 2 | 100 | `level.2` |
| 3 | 250 | `level.3` |
| 4 | 500 | `level.4` |
| 5 | 850 | `level.5` |
| 6 | 1300 | `level.6` |
| 7 | 1850 | `level.7` |
| 8 | 2500 | `level.8` |
| 9 | 3300 | `level.9` |
| 10 | 4200 | `level.10` |

Beyond level 10, the curve extends by a versioned formula in `xp_rules` (not hard-coded in clients). Level-ups emit `progression.level_up` for UI only; levels never grant raw permissions unless an authored entitlement says so.

- Streaks use the player's profile timezone. A streak is credited automatically by the progression module when a qualifying event arrives; the client never claims a streak through an endpoint. Missing a day breaks the streak unless a freeze/rescue rule is active and available. A qualifying event default is a completed quest or a required spoken objective accepted in a real conversation.
- Badges are permanent and non-competitive. They are never removed except by support correction with an audited ledger reversal.
- Leaderboards are opt-in (`leaderboard_opt_in` on profile), derived from the XP ledger or weekly aggregates, and include only non-sensitive measures. Bands and failed attempts are never published.

### 8.4 Anti-farming and caps

- First-completion XP is keyed by quest template and account; replaying or creating parallel instances cannot mint it again.
- One active instance per `(account_id, quest_definition_id)` by partial unique index. Parallel account/instance creation is blocked.
- Reward/evidence writes are rate-limited per account, and evidence batches are limited per turn (`max_facts_per_turn`, default 8).
- Completing an instance requires distinct turns/events per fact; duplicates cannot satisfy counted or multi-fact objectives.
- XP daily caps, practice caps, and evaluator usage quotas are enforced server-side. Anomalies (impossible completion velocity, repeated identical transcripts, many instances per minute) raise moderation/ops signals without auto-punishing players.

## 9. Language and Level Reuse

- **Structure shared, text localized.** Objective graphs, fact types, parameters, and completion rules are language-independent. Text comes from localization packs keyed by locale (`en-IN`, `hi-IN`, `kn-IN`, `mr-IN`). The same quest ID and version can be instantiated in any supported launch language.
- **Locale packs.** `content/localizations/{locale}/quests.yaml` provides titles, summaries, objective text, prompts, hints, debriefs, fact descriptions, evaluator examples/non-examples, and optional glosses. Missing keys fail content validation; no silent English fallback except explicitly marked fallback keys.
- **Evaluator per locale.** Fact descriptions and examples are evaluated in the target language. Prompts include target-script rules and code-mixing guidance. Golden evaluator sets exist per language and objective.
- **Band adaptation.** Band affects:
  - NPC speech complexity, sentence length, pace, and gloss policy through the AI prompt and TTS settings;
  - hint scaffolding, transliteration/gloss availability (L0/L1), and example phrase audio;
  - optional band variants in a quest (for example an L0 variant with shorter NPC prompts or an L3 variant requiring clarification).
  Band does not change required facts in the base quest. A variant must explicitly declare its band mapping and pass its own golden set.
- **Adding languages or cities.** Adding a language requires content, localization, NPC role/voice bindings, and evaluator golden tests, not schema migrations. The same station quest structure can be reused for a different city/zone by binding zone keys, NPC IDs, parameter label keys, and trigger/area templates in a variant or new quest definition.

## 10. Data Model and Contract Reference

Full column definitions live in [DATABASE_DESIGN.md](DATABASE_DESIGN.md). Quest-engine-owned tables:

| Table | Role | Key constraints |
|---|---|---|
| `quests.quest_definitions` | Activated definition version snapshots | PK `(id, version)`; immutable when live. |
| `quests.quest_instances` | Player runs | Partial unique `(account_id, quest_definition_id)` where `status='active'`; `version_lock`. |
| `quests.objective_instances` | Per-objective state | Unique `(quest_instance_id, objective_key)`. |
| `quests.quest_evidence` | Append-only accepted/rejected evidence | Unique `(idempotency_key, fact_id)`; index `(quest_instance_id)`, `(turn_id)`. |
| `quests.reward_events` | Idempotent reward requests | Unique `(idempotency_key)`. |
| `progression.progression_ledger` | XP ledger truth | Unique `(idempotency_key)`. |
| `progression.player_progress` | Cached XP/level summary | PK `(account_id, language_code)`. |
| `progression.badge_awards` / `streak_days` | Achievements and streaks | Unique keys as in §8. |
| `events.outbox_events` | Reliable domain event delivery | Index `(processed_at, available_at)`. |

Public contracts (see [API_DESIGN.md](API_DESIGN.md)):

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/v1/me/quests/available` | Available quests filtered by world/zone/language/band. |
| `GET` | `/v1/quests/{quest_id}` | Quest card with objective descriptions and hints keys metadata. |
| `POST` | `/v1/quests/{quest_id}/instances` | Accept/start quest (idempotent). |
| `GET` | `/v1/me/quests` | Player quest history. |
| `GET` | `/v1/me/quests/{instance_id}` | Authoritative quest view including progress and visible parameters. |
| `POST` | `/v1/me/quests/{instance_id}/hints` | Advance hint level. |
| `POST` | `/v1/me/quests/{instance_id}/abandon` | Abandon instance. |
| `GET` | `/v1/me/quests/{instance_id}/debrief` | Completed quest debrief. |
| `GET` | `/v1/me/quests/{instance_id}/events` | Polling reconciliation feed (`after=` cursor). |
| `GET` | `/v1/me/progression` | XP, level, badges, streaks, daily challenge. |

There is **no public endpoint to submit evidence, world events, completion, or rewards**. Internal ingestion uses `/internal/v1/quests/{instance_id}/evidence` (AI gateway) and world events through `/internal/v1/sessions/{session_id}/zone-events` and `/internal/v1/quests/{instance_id}/world-events`. Push messages use the event names `quest.progress` and `quest.completed`; clients treat them as hints and refresh/reconcile against the REST quest view.

## 11. Observability and Operations

- **Traces:** one trace per quest flow step with `request_id`/`correlation_id`, `account_id` (pseudonymous), `quest_instance_id`, `quest_version`, `objective_key`, `event_id`, `turn_id`. Never include transcripts, audio, tokens, or hidden fact rubrics in span attributes.
- **Metrics:** instance created, activated, completed, abandoned, expired; activation latency; objective completion and rejection counts by reason; hint usage; evaluator latency/invalid-schema rate; reward ledger write failures; outbox lag; duplicate evidence/world events; completion rate by language/band/quest version/zone.
- **Alerts:** reward ledger write failures or mismatched summaries; completion-rate collapse after content activation; outbox backlog; duplicate-event spikes; evaluator acceptance anomalies; world-event auth failures.
- **Feature flags:** enable/disable a quest, variant, language, or zone per cohort; kill switch stops creating new instances while active instances finish on their version.
- **Support tooling:** read-only quest instance view showing definition version, seed, parameters, objective states, evidence rows with rejection reasons, reward ledger entries, and linked turns/events. Support actions are role-gated and audited; PII minimized.
- **Content operations:** draft preview plays against a mock evaluator/staging AI; activation writes `content.content_activations` before new instances use the version; rollback re-activates the previous version for new instances.

## 12. Failure Modes

| Failure | Detection | Behavior |
|---|---|---|
| Evaluator timeout/error | Gateway timeout, circuit state | No evidence submitted; player can retry the turn; NPC behavior continues independently. |
| Evaluator returns malformed JSON/unknown facts | Schema validation at gateway and engine | Reject batch, record error metric, no progress. |
| AI gateway down | Provider/conversation health | NPC conversations degrade (retry/static); world events and quest state still work. Dedicated world objectives remain completable. |
| Colyseus room crash/restart | Heartbeat gap, drain/replace | Quest state unchanged; player reconnects to replacement room; platform re-pushes active quest snapshot. |
| Duplicate world event or evidence batch | Unique constraints | Return prior result; no double progress/reward. |
| Event arrives after quest completion | Instance status check | Store as rejected `not_active` for audit; no further reward. |
| Stale quest version | Instance pins version | Continue on pinned version; new instances use active version. |
| Quest instance lock contention | Row lock timeout/deadlock detection | Transaction retries with bounded backoff; client progress delivery may be delayed, never duplicated. |
| Postgres reward failure | Transaction error | Entire completion/evidence transaction rolls back; no partial state; client sees previous progress until retry succeeds. |
| Redis outage | Connection errors | Quest engine relies on Postgres and fails closed only for rate-limit-dependent abuse controls; admits are already handled by session layer (fail closed for new tickets). Existing quest evidence still applies. |
| Client refreshed mid-quest | Session startup `GET /v1/sessions/active` and quest view | Quest state restored from Postgres; in-flight conversation turn lost and restartable. |

## 13. Testing Strategy

| Level | Scope |
|---|---|
| **Unit** | Definition validation, seed selection/determinism, completion expressions, parameter matching, hint progression, reward formula and caps, state transitions. |
| **Content validation** | Every quest passes JSON Schema, reference integrity (NPC roles, zones, triggers, domains, keys, badges), completeness of all launch locales, solvability per seed sample, and no banned patterns. |
| **Engine integration** | Accept → activate → evidence/world event → objective → completion → reward ledger; retries; duplicate turn/event; wrong account/session/NPC role/zone; below threshold; wrong parameter; stale version; abandon/retry. |
| **Evaluator golden tests** | Per fact per language: positive, negative, partial, ambiguous, code-mixed, and injection attempts. Blocking gate: no negative/ambiguous example may be accepted as a positive fact. |
| **End-to-end** | Browser Playwright flow with mock AI/voice and local Colyseus/FastAPI/Postgres/Redis: new player completes Find Your Platform in each launch language; refresh/reconnect mid-quest preserves progress; travel does not lose an active instance. |
| **Failure injection** | AI provider outage, evaluator malformed output, duplicate/out-of-order world events, room restart, DB transaction retry, Redis failure, WSS drop mid-turn. |
| **Exploit tests** | Forged evidence endpoint access, replay of old `turn_id`/`event_id`, cross-account evidence, modified client requesting completion, reward replay, parallel instance creation, prompt injection through speech. |
| **Localization review** | Native-speaker review of hints, debriefs, fact descriptions, and evaluator examples; in-browser font/layout checks for Kannada and Devanagari. |

### 13.1 Golden dialogue example

Golden conversations specify the player's speech, the expected NPC behavior, and the expected evaluator facts. They test the complete pipeline and are run per language.

| Turn | Player (intent) | NPC role | Expected candidate facts | Engine outcome |
|---|---|---|---|---|
| 1 | "Excuse me, where is the ticket counter?" | help_desk | `asked_ticket_counter_location=true` (0.93) | Optional objective completes if not already. |
| 2 | "I need one ticket to Majestic." | ticket_clerk | `stated_destination=majestic` (0.92) | `obj.get_ticket` progress 1/2. |
| 3 | "Yes, general class is fine, please give me the ticket." | ticket_clerk | `requested_ticket=true` (0.89) | Derived `ticket_issued`; `obj.get_ticket` completes; `coach_hint` revealed. |
| 4 | "Which platform does the Majestic train leave from?" | ticket_clerk | `asked_platform_for_destination=true` (0.90) | `obj.ask_platform` completes; `platform_number` revealed. |
| 5 | Player walks into the correct platform trigger | zone room | world event `player.entered_area` `area=platform_N` | `obj.go_to_platform` completes; quest completes; XP/badge/streak applied atomically. |

Negative golden cases for the same quest include "I don't want a ticket to Majestic", "Where is Majestic?" (not a destination statement to the clerk), asking a vendor for a ticket (not an allowed role for `requested_ticket`), and entering the wrong platform (event accepted for `obj.go_to_platform` check fails parameter match, recorded as rejected).

## 14. Example Quests and Open Questions

### 14.1 Initial quest set

| Quest | Zone | Core functions | Status |
|---|---|---|---|
| **Find Your Platform** (`station.find_your_platform`) | Railway Station | Ask directions, state destination, request ticket, ask platform, follow directions | First implementation; required for alpha and all four launch languages. |
| **Ticket Counter Queue** (variant) | Railway Station | Ask fare/class, clarify change, confirm purchase | Reuses station NPCs and ticket-counter area. |
| **Lost and Found** | Railway Station help desk | Describe a lost item, answer clarifying questions, ask next step | Later station chain. |
| **Chai Break** | Station concourse / Café | Order item, request modification, ask price, pay/thank | Reuses ordering template. |
| **Where Is the Doctor?** | Hospital | Ask directions, state appointment need, answer basic questions | First non-station zone once built. |
| **Order with a Change** | Café/Restaurant | Order food, request no spice/less sugar, ask for bill | Reuses ordering template. |
| **Polite Bargain** | Market | Ask price, compare, make a counter-offer, agree/decline, pay | Negotiation template. |
| **First Day at Work** | Office Complex | Introduce self, ask for a person, answer interview questions, ask about role | Formal register template. |

### 14.2 Open questions

1. **Auto-accept intro quest vs explicit accept.** The model supports both; validate in onboarding playtests.
2. **Hint timing and cooldown per band.** Start with 75 s inactivity, 20 s cooldown, 4 levels; tune with native speakers and new learners.
3. **Pre-accept evidence.** Default is no; revisit only if onboarding near-misses are confusing.
4. **Ambiguous evaluator output.** Choose per objective between clarification-only and no-fact; the engine supports both, product behavior needs tests.
5. **Replay rewards.** Proposed 10 practice XP with a daily 20 XP cap; decide before retention tuning.
6. **Daily challenge generation.** Deterministic templates by language/band with no random evaluator facts; product/design to confirm cadence and streak interaction.
7. **Content ownership and review workflow** for each language; assign owners before quest content production.
8. **Exact `seed_constraints` DSL.** Example placeholder above; final expression language and validation rules to be frozen with the quest schema in Phase 1.

## 15. Sources

- Internal: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md), [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md), [DATABASE_DESIGN.md](DATABASE_DESIGN.md), [API_DESIGN.md](API_DESIGN.md), [GAME_WORLD_DESIGN.md](GAME_WORLD_DESIGN.md)
- Sarvam structured model reference: https://docs.sarvam.ai/api/token-factory/models/sarvam-105b
- JSON Schema: https://json-schema.org/
- Full source register: [SOURCES.md](SOURCES.md)
