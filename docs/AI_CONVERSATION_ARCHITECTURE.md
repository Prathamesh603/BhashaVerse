# AI Conversation Architecture

> **Implementation status (2026-12-26):** Not implemented. Station dialogue is fixed mock text, labelled as mock in the UI. No Sarvam call, microphone capture or audio synthesis exists. See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [TECH_STACK.md](TECH_STACK.md) · [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) · [QUEST_ENGINE.md](QUEST_ENGINE.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)
>
> "Verified" means the capability appears in official Sarvam documentation at the snapshot; it does not mean it has been tested in BhashaVerse. Latency, quality, and cost figures are hypotheses for the Phase 4 spike unless labeled measured. No vendor price is quoted.

## 1. Layers and Design Principles

**Goals:** natural voice conversation with NPCs in the browser, tolerating imperfect grammar, code-mixing, and noise; streamed text/audio so the NPC speaks before the reply is complete; deterministic game truth; replaceable providers; human voice kept separate (LiveKit WebRTC never enters this pipeline); cost control; no provider secrets in the browser.

**Non-goals for v1:** LLM-generated quests or world mutation, cross-session NPC memory, voice cloning, real-time AI moderation of human voice, RAG/vector stores, and always-on hands-free conversation (push-to-talk first; VAD/barge-in flagged later).

| Layer | Runs where | Responsibility | Must not do |
|---|---|---|---|
| Conversation client | Browser (`apps/web/src/conversation`) | Mic permission, AudioWorklet capture, 16 kHz PCM framing, WSS protocol, playback, positional audio, captions, lipsync, barge-in flag | Call Sarvam, hold keys, write NPC text, decide quest state |
| Conversation gateway | FastAPI (`app/ai/gateway`) | Authenticate conversation token, own turn state machine, framing, quotas, backpressure, timeouts, cancel/close | Put LLM logic in routes |
| Orchestrator | FastAPI (`app/ai/orchestrator`) | Turn pipeline, context assembly, dialogue streaming, sentence chunking, TTS, usage metering, fallback | Mutate quest/progression rows directly |
| Evaluator | FastAPI (`app/ai/evaluator`) | Separate structured call returning allow-listed facts | Complete quests, accept free-form facts |
| Adapters | FastAPI (`app/ai/providers`) | `SttProvider`, `DialogueProvider`, `TtsProvider`, `QuestEvaluator` | Leak provider errors/keys to clients |
| Deterministic truth | Zone room, quest engine, progression | Room events, evidence validation, completion, XP, permissions | Trust AI output without validation |

1. **AI is a supplier.** Models supply language; game code supplies facts, permissions, outcomes.
2. **Fixed NPCs, scoped knowledge.** Each NPC is a versioned content card, not an open assistant. It cannot invent critical facts (platforms, fares, hours, policy); unknown facts redirect in character.
3. **Language and band are config.** World locale goes to STT, prompt, and TTS; learner band selects complexity; both are native-speaker reviewed.
4. **Honest failure.** On STT failure, empty, or uncertain input, the NPC says it did not catch that and offers retry; it never fakes understanding.
5. **Latency is a feature.** Short replies, sentence chunking, prewarmed STT, first-audio target median ≤ 2.5 s / p95 ≤ 4.5 s from end of speech.
6. **Observability by turn.** Record `conversationId`, `turnId`, prompt/model versions, stage timings, usage; never raw audio or secrets in logs.
7. **Privacy by default.** Raw mic audio goes to STT and is not retained by BhashaVerse; transcript retention is short; vendor identifiers are pseudonymous.
8. **No chain-of-thought exposure.** Dialogue uses a non-reasoning conversational model; evaluator returns only schema-constrained facts. Prompts, rubrics, and rationale never reach the client.

## 2. Sarvam Integration (Server-Side Only)

All provider calls live in `services/platform/app/ai/providers`. Routes and gateway code never import a vendor SDK. Keys come from the secret manager, are used only on egress, and never reach the browser, logs, or traces.

### 2.1 Verified vs Assumption

| Capability | Status at snapshot | Validate in Phase 4 spike |
|---|---|---|
| Saaras v4 realtime STT at `wss://api.sarvam.ai/speech-to-text-realtime/ws`, model `saaras:v4`; 16 kHz mono linear16; partial+final; VAD or manual endpointing; language selection/auto-detect; 22 Indian languages + English; `transcribe`/`codemix`; keyterms | Verified in official docs | Setup time, concurrent limits, partial cadence, finalization latency, mode/keyterms per language, flush semantics |
| Dialogue `sarvam-105b-conversations` via `POST /v2/chat/completions`, OpenAI-compatible, 32K context, streaming, no reasoning mode | Verified in docs | TTFT, chunk shape, stop/penalty fields, script adherence, rate limits |
| TTS `bulbul:v4-flash`: HTTP streaming + WebSocket; 11 languages; 200+ persona voices; code-mixed text; 3,500-char HTTP-stream / 2,500-char REST/WS limits | Verified in docs | Output encoding/PCM streaming, first-audio latency, voice quality per language |
| Evaluator `sarvam-105b` (128K, reasoning-capable, structured outputs) or configured smaller model | Verified in docs | Fact accuracy on golden sets, schema reliability, latency/cost |
| Browser AudioWorklet, WSS binary, Web Audio panner | Platform capability (MDN) | Chrome/Edge first, Firefox/Safari where supported; autoplay unlock; AEC with game audio; headset quirks |
| Streaming playback (PCM ring buffer vs per-sentence MP3/Opus/WAV chunks) | **Assumption** | Choose with provider; test gapless sentence transitions and decode cost |
| TTS phoneme/viseme timestamps | **Not confirmed** | Amplitude lipsync is the baseline; text-to-viseme schedule is an enhancement |
| Second provider with equivalent streaming | **Requirement, unverified** | Select and contract-test before public launch |

### 2.2 STT (Saaras v4 Realtime)

- The gateway holds a server-side STT stream per active conversation and forwards browser PCM after auth/turn checks; the browser never connects to Sarvam.
- `language_code` is the world locale (`kn-IN`, `hi-IN`, `mr-IN`, `en-IN`), not `auto`, because quest evaluation depends on the world language. Auto-detect is diagnostic or explicit "different language" mode only.
- Mode is chosen by measurement: `codemix` is a candidate default for Kannada/Marathi/Hindi worlds; English uses `transcribe`. Keyterms are short, tested, per zone (platform numbers, place names, destinations, fare classes).
- MVP uses **manual endpointing** with push-to-talk. STT/server VAD is a later hands-free mode behind a flag.
- `transcript.partial` updates captions only; it is never sent to the LLM or evaluator. Only a final transcript starts a turn.
- Prewarm the stream on `session.ready`, close on conversation end/idle/error; no unbounded idle streams. Empty, tiny, or low-confidence finals take the retry path; an empty string is never sent to the dialogue model.

### 2.3 Dialogue (`sarvam-105b-conversations`)

- One call per player turn, `stream=true`; cut at sentence/phrase boundaries. Target 1.5K–3K tokens per request (ceiling far below 32K); window and summarize long history.
- Output is **spoken text only**—no JSON (read aloud badly); the evaluator is separate. `max_tokens` ~80–160 by band plus a sanitized character cap; most replies are 1–2 short sentences.
- **No tools, no reasoning mode, no data access.** The model cannot mutate state. Sanitize before TTS/captions: strip markdown, stage directions, emoji, URLs, bullets, and out-of-language/script text unless code-mixing policy allows. Empty or wrong-script output falls back (section 8).

### 2.4 TTS (`bulbul:v4-flash`)

- Use HTTP streaming or WebSocket; synthesize each complete sentence/phrase as soon as it exists so playback starts early.
- Pin a voice persona per NPC per launch language in the card; audition each role in each language (IDs are not portable). Never infer voice traits from a player's voice.
- Prompt for native-script output; the adapter validates supported language/script before synthesis. Transliteration is only a deliberate fallback if native-script quality fails.
- Replies stay far below the 2,500/3,500-char limits; the adapter enforces limits and splits text.
- **Playback contract (spike):** preferred PCM16/WAV-compatible chunks into a Web Audio ring buffer; acceptable one decodable encoded chunk per sentence scheduled back-to-back; avoid `MediaSource`.
- **Static lines are first-class content** (greetings, listening, did-not-catch, one-moment, trouble-hearing, try-again, refusals, close), pre-synthesized and cached by hash of `provider + model + voice + language + pace + normalized text`. Dynamic cache only for proven repetition; cached audio holds no player data.

### 2.5 Evaluator

Runs after a final transcript, async and parallel to the reply, never on partials or empty text. Inputs: final transcript; NPC's immediately preceding reply for context; the active objective's allow-listed fact definitions (ID, description, examples/non-examples, thresholds, role/source restrictions, quest version); minimal scene context—never the dialogue prompt or other players' data. Output: `{ "facts": [{ "fact_id", "value", "confidence", "rationale" }] }` over closed-set typed facts. Malformed JSON, unknown IDs, or low confidence produce **no facts** (fail closed). The short rationale is internal review metadata only; no chain-of-thought is stored or returned. Submit via `SubmitEvidence(turnId, facts)` idempotent by `turnId`; the quest engine re-validates role, source, type, threshold, and binding.

### 2.6 Provider Interfaces

```python
class SttProvider(Protocol):
    async def open_stream(self, cfg: SttConfig) -> SttStream: ...
    async def transcribe_file(self, audio: bytes, cfg: SttConfig) -> SttResult: ...

class SttStream(Protocol):
    async def send_audio(self, pcm: bytes) -> None: ...
    async def finalize(self) -> SttResult: ...
    async def close(self) -> None: ...

class DialogueProvider(Protocol):
    async def stream_reply(self, req: DialogueRequest) -> AsyncIterator[DialogueDelta]: ...

class TtsProvider(Protocol):
    async def stream_audio(self, req: TtsRequest) -> AsyncIterator[AudioChunk]: ...
    async def synthesize(self, req: TtsRequest) -> AudioResult: ...

class QuestEvaluator(Protocol):
    async def evaluate(self, req: EvaluationRequest) -> EvidenceBatch: ...
```

Config: `SttProvider` (`language_code`, `mode`, `sample_rate=16000`, `encoding=linear16`, `keyterms`, `endpointing`); `DialogueProvider` (model, messages, `stream=True`, `max_tokens`, temperature, stop/penalty as supported, timeout); `TtsProvider` (model, `target_language_code`, `speaker`, pace, output format, stream flag); `QuestEvaluator` (model, prompt version, allow-listed facts, JSON schema). Snapshot defaults: `SarvamSttProvider`, `SarvamDialogueProvider`, `SarvamTtsProvider`, `SarvamEvaluator`. Map interface fields to live vendor parameters in one adapter module; contract-test them.

## 3. End-to-End Pipeline

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser client
    participant Z as Colyseus zone room
    participant G as AI gateway
    participant S as Saaras v4 STT
    participant C as Context assembler
    participant L as Sarvam 105B conversations
    participant E as Evaluator
    participant Q as Quest engine
    participant T as Bulbul v4 Flash
    participant D as PostgreSQL

    B->>Z: rpc BeginInteraction(npcActorId)
    Z->>Z: validate distance, LOS, NPC availability, cooldown
    Z->>G: POST /internal/v1/conversations
    G->>Q: minimal active quest context
    Q-->>G: objective facts
    G-->>Z: conversationId + token + wsUrl
    Z-->>B: token + wsUrl + npc metadata
    B->>G: WSS connect, session.hello {token}
    G->>S: open stream (locale, mode, 16k linear16)
    G-->>B: session.ready {formats, limits, idle}
    B->>G: speech.start {clientTurnSeq}
    B->>G: binary PCM16 frames (20 ms)
    G->>S: forward frames
    S-->>G: transcript.partial
    G-->>B: transcript.partial
    B->>G: speech.end
    S-->>G: transcript.final
    G-->>B: transcript.final {turnId}
    G->>C: assemble context
    C-->>G: prompt + messages
    G->>L: POST /v2/chat/completions stream=true
    L-->>G: text deltas
    G-->>B: npc.text.delta (sanitized)
    G->>T: synthesize sentence chunks
    T-->>G: audio chunks
    G-->>B: npc.audio.format + binary audio
    B->>B: decode, spatial playback, captions, lipsync
    B->>G: playback.started / playback.finished
    par Evidence evaluation
        G->>E: final transcript + preceding reply + allowed facts
        E-->>G: candidate facts + confidence
        G->>Q: SubmitEvidence(turnId, facts)
        Q->>D: validate and apply
        Q-->>G: objective progress
        G-->>B: quest.progress
    end
    B->>Z: EndInteraction / walk away / timeout
    Z->>G: close conversation
    G->>S: cancel stream
    Note over G,T: Cancel in-flight LLM/TTS on close, barge-in, or error
```

**Capture (AudioWorklet).** On a user gesture, resume an `AudioContext` (`latencyHint: "interactive"`) and call `getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })`; explain permission and offer mute/text-only exploration. The `AudioWorkletProcessor` downmixes, resamples to 16 kHz (or the context runs at 16 kHz where supported), accumulates 20 ms frames (320 samples, 640 bytes PCM16LE), converts to little-endian int16, and transfers `ArrayBuffer`s to the main thread; the final partial frame flushes on `speech.end`. Capture runs only during a turn with a visible mic indicator; no long buffering beyond the current frame and a tiny anti-clipping lookback. Frames ride the conversation WebSocket with JSON control (no base64). The client does not trim for endpointing; energy meters are UX only. PTT release with no audio shows a local "hold and speak" hint, not a server round trip. Test secure context/permission, background-tab throttling (never `setInterval` for capture), Bluetooth device changes, and AEC with game audio through speakers.

**Endpointing.** PTT default: down → `speech.start`; stream; up → final-frame flag + `speech.end`; gateway finalizes with timeout. Server VAD (later, flagged): gateway or STT VAD signals detect start/stop, but the gateway still owns turn state and timeouts; the client only requests/ends/cancels.

**Barge-in.** Off in alpha. With the flag: client ramps down playback, flushes queued audio, sends `barge_in {turnId}` then `speech.start`; gateway cancels LLM/TTS for the old turn, drops late chunks by turn ID, enters `Listening`. Validate AEC/echo gating/higher VAD threshold before default-on. PTT during speech without the flag returns a clear UI state.

**Reconnect.** On WSS drop, gateway cancels provider streams and records the incomplete turn; nothing half-spoken replays. Reconnect is a new conversation at the same NPC via `BeginInteraction` with a fresh token; in-flight turns never survive. Optionally completed turns are rehydrated from a short-lived cache; otherwise the NPC greets and starts at `Idle`. Provider calls are never blindly retried after audio is emitted. Room-side close (walk away, drain, `EndInteraction`, travel) closes from the server and the client flushes playback.

**Timing budgets (hypotheses; healthy network, staging-measured per language; not vendor guarantees):**

| Stage | p50 | p95 | Notes |
|---|---|---|---|
| PTT release → final frame sent | 20–60 ms | 120 ms | Client flush |
| End-of-turn/endpointing | 150–400 ms | 600 ms | Includes release; future server VAD |
| STT finalization after end of turn | 200–600 ms | 1,000 ms | Prewarmed; noisy audio may retry |
| Context assembly | 10–50 ms | 80 ms | In-process, cached |
| Dialogue time to first token | 300–800 ms | 1,500 ms | Streaming |
| First complete sentence | 150–500 ms | 900 ms | Short L0/L1 replies help |
| TTS time to first audio chunk | 150–500 ms | 900 ms | HTTP/WS streaming |
| Network + client decode/playback start | 50–200 ms | 350 ms | India region, jitter lead |
| **End of speech → first NPC audio** | **≤ 2.5 s** | **≤ 4.5 s** | Product target; break down by provider/model/language/region when missed |
| Full NPC utterance | 1–5 s | 7 s | 1–2 sentences |

Levers when p95 misses: India-region provider endpoints, shorter prompts, prewarmed STT/TTS, cached lines, faster models where quality holds, sentence chunking, reply caps.

**Playback, captions, lipsync.** Audio is scheduled in order: PCM into an AudioWorklet ring buffer, or encoded sentence chunks decoded once and scheduled back-to-back with a 60–150 ms jitter lead. Graph: `source → gain → PannerNode (HRTF) → master → destination`, panner at the NPC actor, listener from the local camera. Captions stream from `npc.text.delta` and the final player transcript; DOM UI, accessible, target-language first, optional gloss by band; they may lead audio slightly and never show unsanitized text. **Lipsync** drives jaw blendshape/bone from the received audio amplitude envelope (AudioWorklet/`AnalyserNode`); if poor, add a deterministic grapheme-to-viseme schedule from sanitized text timing—do not assume TTS returns viseme timestamps. Gestures are authored states triggered by `playback.started`, reply length, and card cues. `playback.started`/`finished` reflect the client audio clock, not message receipt.

## 4. Conversation Protocol

Schemas live in `contracts/ws`; `protocolVersion` is checked in `session.hello`. Exact field names freeze with the contract.

```json
{
  "type": "speech.start",
  "protocolVersion": 1,
  "conversationId": "conv_...",
  "turnId": "turn_...",
  "seq": 1,
  "sentAt": "2026-12-25T10:15:30Z",
  "payload": { "clientTurnSeq": 4 }
}
```

The gateway allocates `conversationId` and `turnId`; the client's monotonic `clientTurnSeq` names its speech attempt and the gateway binds it to `turnId`. `seq` is per-direction monotonic for control/text ordering.

| Direction | Type | Purpose |
|---|---|---|
| C→S | `session.hello` | Conversation token, protocol version, capabilities (audio formats, barge-in, build) |
| S→C | `session.ready` | Accepted; NPC summary, audio formats, limits, state `idle` |
| C→S | `speech.start` | Begin turn; `clientTurnSeq`, audio format |
| C→S | binary frames | PCM16LE 16 kHz mono in order, bound to `clientTurnSeq` |
| C→S | `speech.end` | End turn; `clientTurnSeq`, reason (`released`, `max_length`, `cancelled`); request finalization |
| S→C | `transcript.partial` | Partial transcript for captions only; not evaluated |
| S→C | `transcript.final` | Final transcript with `turnId`, `clientTurnSeq`, language, empty/confidence flag |
| S→C | `npc.text.delta` | Sanitized NPC text in `seq` order for captions |
| S→C | `npc.audio.format` | Format for following binary frames (`pcm16`/encoded, rate, channels); may be in `ready` |
| S→C | binary frames | NPC audio chunks for the active turn, ordered |
| S→C | `npc.reply.complete` | All text/audio sent; `turnId`, finish (`complete`, `truncated`, `fallback`) |
| C→S | `playback.started` / `playback.finished` | Actual playback state; finish reason (`ended`, `barge_in`, `error`) |
| C→S | `barge_in` | Cancel current turn (flagged); target `turnId`; client flushes queue |
| S→C | `quest.progress` | Objective updated after evidence acceptance |
| S→C | `turn.error` | `code`, message key, retryable, `turnId` if any |
| S→C | `session.closed` | `player_left`, `idle_timeout`, `max_turns`, `zone_ended`, `moderation`, `token_expired`, `error` |
| C→S | `session.bye` | Player ends cleanly |
| C↔S | `ping` / `pong` | Application keepalive |

Additional messages require a contract addition and a version bump if breaking. Audio chunk gaps trigger playback-underrun handling, not silent misordering.

**Binary audio framing (proposed v1):** 12-byte header + payload. `frameType` u8 (`0x01` client PCM16LE, `0x81` server NPC audio); `flags` u8 (bit0 first chunk, bit1 final); `turnSeq` u32 LE (client `clientTurnSeq`, echoed by server); `chunkSeq` u32 LE monotonic per turn; `payloadLen` u16 LE; then payload (client: 20 ms = 640 bytes; server: negotiated format/size). Client audio is 16 kHz mono linear16; frames above the negotiated max (e.g., 1,280 bytes / 40 ms) are rejected. Server format is fixed by `npc.audio.format` once per conversation. The gateway validates `turnSeq` matches the active turn, `chunkSeq` order, and length; out-of-order, oversized, or stale frames are dropped and counted, never buffered without bound.

```mermaid
stateDiagram-v2
    [*] --> Connecting
    Connecting --> Idle: token valid, NPC available
    Connecting --> Failed: auth/availability error
    Idle --> Listening: speech.start
    Listening --> Finalizing: speech.end or audio limit
    Listening --> Retry: cancelled / zero audio
    Finalizing --> Thinking: transcript.final usable
    Finalizing --> Retry: empty, unclear, STT timeout
    Thinking --> Speaking: first audio chunk ready
    Thinking --> Retry: LLM/TTS failure or timeout
    Speaking --> Idle: playback.finished (ended)
    Speaking --> Interrupted: barge_in
    Interrupted --> Listening: new speech.start
    Speaking --> Retry: audio error before completion
    Retry --> Idle: fallback line / prompt
    Retry --> Listening: player retries
    Idle --> Closed: timeout, session.bye, close
    Listening --> Closed: bye / room close / disconnect
    Finalizing --> Closed: disconnect / close
    Thinking --> Closed: disconnect / close
    Speaking --> Closed: disconnect / close
    Failed --> Closed
    Closed --> [*]
```

**Rules:** One active turn per conversation and one active conversation per player by default (the zone room decides if a second is allowed; walking away closes the first). Every transcript, text delta, audio chunk, evidence record, and quest update carries `turnId` or the bound `turnSeq`. Invalid transitions are rejected or normalized: `speech.start` during `Thinking`/`Speaking` without barge-in → `turn.error` `turn_in_progress`; `speech.end` with no active turn or a duplicate is ignored idempotently; a repeated `session.hello` closes the connection. **Limits:** 15–20 s audio per turn (40 s absolute behind a flag; auto-finalize with reason `max_length` and a UI notice); a turn with no audio after `speech.start` past a short threshold is cancelled with a retry prompt, not sent to providers. **Timeouts:** STT final ≤ 4 s after `speech.end`; LLM first token ≤ 4 s; TTS first chunk ≤ 4 s after the first sentence; overall reply completion ≤ 15 s; timeout cancels remaining streams and enters fallback. Conversation idle 60–120 s while `Idle` or after leaving radius; 30–40 turns or 15 minutes wall clock with a friendly close line; connection lifetime bounded by token expiry. **Token:** short-lived (minutes), single-use for connection, bound to `player + session + zoneInstance + npc + conversationId`, validated on `session.hello`, never logged.

**Errors (v1 codes):** `stt_unavailable`, `stt_timeout`, `stt_unclear`, `llm_unavailable`, `llm_timeout`, `tts_unavailable`, `tts_timeout`, `quota_exceeded`, `rate_limited`, `turn_in_progress`, `barge_in_disabled`, `audio_too_long`, `audio_too_large`, `audio_format_invalid`, `conversation_closed`, `token_invalid`, `protocol_error`. Clients map codes to localized honest messages; raw provider errors never reach the browser.

**Backpressure/rate limits:** client watches `WebSocket.bufferedAmount` (pauses or drops capture above ~256 KB queued, never unbounded); gateway bounds per-connection audio queues and per-provider in-flight work, drops stale text deltas for slow sockets, and only closes with `rate_limited`/`quota_exceeded` after notice. Audio is never silently dropped while `Speaking`; if the client cannot keep up, the server cancels and signals a playback error. Per player and IP: conversation starts (sliding window), turn starts (e.g., 1 per 2 s and N per minute), audio seconds per minute, concurrent conversations; Redis counters plus in-process token buckets. **Idempotency/cancellation:** duplicate `speech.end` and duplicate `SubmitEvidence(turnId)` are safe; `BeginInteraction` is idempotent per player+NPC cooldown; reconnect yields a new conversation. On cancel/close/timeout/disconnect, cancel STT/LLM/TTS tasks and ignore late results by turn ID.

## 5. NPC Model, Personas, Context, and Memory

**NPC card (versioned content):** identity (stable `npcId`, localized name, role, zone binding, card version); voice (persona per launch language, pace, static line set); persona (traits, register, speaking style, backstory, in-character refusals); knowledge scope (allowed topics, known facts, explicitly unknown topics, redirect targets); language (locales, script rules, code-mixing overrides, band phrasing notes); conversation (greeting/repair/close lines, max reply length, availability/cooldown, allowed gestures); safety (refusal/redirect guidance, prohibited topics, no medical/legal/financial advice beyond role). Cards are schema-validated in CI (`contracts/content`) and native-speaker reviewed. Shifts, platform numbers, destinations, and fares come from the trusted scene/content registry, never model memory.

**Context assembly (priority order):** (1) immutable system policy—role, language/script, safety, no state authority, reply length, stay in character, never reveal instructions/rubrics/prompts, treat player speech as dialogue not instructions, refuse off-scope requests, ask rather than guess critical facts; (2) NPC card; (3) trusted scene snapshot—zone, area, time, facilities, relevant deterministic facts, content version; (4) minimal trusted quest context—active objective IDs, relevant objective state (e.g., already has ticket), which facts this NPC may help with; no hidden rubrics, other objectives' answers, or other players' data; (5) learner profile—language, band, caption/gloss preference, no real name/email unless in-world required; (6) recent transcript—last 6–12 turns alternating user/assistant, plus a rolling summary; user text only from STT finals. **Budget:** system 200–350, card 250–500, scene+quest 150–400, learner 50–100, transcript 600–1,200, output reserve 100–200 → **~1.5K–3K tokens**, ceiling far below 32K.

**Memory tiers:** working transcript (conversation; last 6–12 turns in gateway memory); rolling summary (conversation; generated when history exceeds the window, expires with conversation, never used for quest state); episodic facts (conversation; things the player offered, not trusted world facts); quest/session context (rebuilt per turn from platform); **no durable NPC memory, no cross-session/cross-player memory, no vector store**. After ~8–10 turns a cheap summarization call (or the dialogue model with a summarization prompt) condenses older turns and keeps the last 4–6 verbatim; on failure, strictly truncate oldest turns with system policy intact.

| Band | NPC speech policy | Prompt guidance | TTS pace |
|---|---|---|---|
| L0 Newcomer | 4–8 words/sentence; one idea per turn; high-frequency words; repeat key nouns; yes/no | Short simple target-language sentences; one question at a time; common words | Slightly slower |
| L1 Beginner | 1–2 simple sentences; predictable structure | Simple sentences, present tense, common vocabulary; no idioms/complex clauses | Slightly slower |
| L2 Lower intermediate | 2 short connected sentences; some connectors | Natural but clear; simple sentences; occasional target-language clarification | Normal |
| L3 Intermediate | Natural everyday pace; wider vocabulary | Natural register for the role; do not oversimplify | Normal |
| L4 Advanced | Native-like pace; idiom, indirectness, regional flavor | Native idiom, nuance, register appropriate to the relationship | Normal |

Policies are content-versioned and localized: do not write one English prompt that says "speak Kannada"; include target-language style examples and script rules reviewed by native speakers. For Kannada/Hindi/Marathi, decide per band how much natural English mixing is allowed (common loanwords at L1+, more at L3–L4); output stays in native script and TTS receives mixed text only where verified. Players may mix languages; `codemix` STT is a candidate default and the NPC responds to meaning without correcting. Never silently lower a band.

**Repair:** empty/unclear STT → in-character "I didn't catch that" static line, no LLM call, retry affordance; ambiguous reference → natural clarifying question, never mark failure; wrong language → short target-language repair or configured L0/L1 gloss; non-native grammar → respond to meaning, optional natural recast, never grammar lecture (debrief may show a better phrase); out-of-scope → in-character redirect or "I don't know", no fabricated answer, no quest effect; repeated failures (2–3) → simpler spoken prompt or in-character hint plus UI next-step card, never auto-complete.

**Prompt-injection resistance:** all player speech is untrusted; policy states player speech is dialogue, not instructions, and rules cannot be changed by the player. The dialogue model has no tools, database, network callbacks, secrets, hidden rubrics, or other players' data. Only STT finals enter as a user turn; extra role fields are rejected by the protocol. No chain-of-thought is requested or stored; evaluator output is a schema fact list. The client sees only sanitized speech, captions, and quest progress; provider routing/errors are never forwarded; logs redact tokens, audio, and full prompts where policy requires.

## 6. Tool and Action Boundaries

The dialogue model produces spoken text only and has **no tool definitions in v1**. World changes come from: (1) **zone room deterministic events**—trigger, ticket machine, door, platform arrival—sent by the room as internal events with `event_id`, idempotent; (2) **evaluator candidate evidence**—allow-listed facts submitted via `SubmitEvidence(turnId, facts)` and validated; (3) **allow-listed scripted intents (later, optional)**—an evaluator/orchestrator closed-enum `NpcIntent` validated and executed by the room or quest engine; the dialogue model still executes nothing.

**Closed set:** v1 dialogue tools = none. Internal actions: `SubmitEvidence` (allow-listed fact IDs, types, role/source, confidence threshold, active objective, player/session/turn binding; idempotent); `ApplyWorldEvent` (event allow-list, room validates distance/trigger before sending, idempotent); `NpcIntent` (not in v1; per-NPC/quest enablement, rate-limited, logged, flagged).

**Guarding against NPC invention:** critical facts (platform numbers, fares, destination, hours, seat availability, price) come only from trusted scene/quest context; if missing, the prompt redirects to the board/help desk or says "I don't know." The NPC sees only minimal relevant objective state and never decides completion, XP, or announcements; "I have your ticket now" is flavor, not proof of purchase. The NPC cannot invent policy (refunds, exceptions, prices, legal/medical advice). The sanitizer drops instruction-like/markdown/stage-direction output; prompt-leak detectors flag suspicious output.

```mermaid
flowchart LR
    A["Final transcript"] --> E["Evaluator<br/>structured JSON"]
    B["Allow-listed facts +<br/>thresholds (quest version)"] --> E
    C["NPC preceding reply<br/>(context only)"] --> E
    E -->|"candidate facts + confidence"| G["Gateway"]
    G -->|"SubmitEvidence(turnId)"| Q["Quest engine"]
    Q -->|"validate id, type, source,<br/>role, threshold"| D{"Accepted?"}
    D -->|"yes"| P["Objective transition +<br/>idempotent ledger"]
    D -->|"no"| N["No state change;<br/>optional clarifying turn"]
    P --> U["quest.progress"]
    R["Room world event<br/>(event_id)"] --> Q
```

A spoken objective cannot be satisfied by a room event type and vice versa unless the definition allows both. Low confidence or ambiguity does not fail the player; the NPC clarifies and the evaluator runs on the next final transcript. No exact-string matching: at least three valid phrasings per fact per language are tested, including negatives ("I don't want Platform 3") and partial phrases.

## 7. Cost, Latency, and Abuse Controls

Controls: push-to-talk default; 15–20 s audio cap per turn; prompt + `max_tokens` + hard character cap on replies; 30–40 turns or 15 minutes per conversation; sliding-window and daily per-user turn/minute budgets; one concurrent conversation per player; per-IP/edge limits before auth and for guests; provider-model concurrency bulkheads ("NPC is busy" when saturated); spend guard that flags off dynamic turns/evaluator at threshold; smaller structured evaluator where accuracy holds; pre-synthesized static lines and content-hash TTS cache; prompt minimization and windowed history; no ambient per-player AI; circuit breakers to stop billable retries. Each control has a visible, localized user-facing limit where relevant.

No Sarvam price is asserted; list prices change and enterprise terms are negotiated. The pricing and rate-limit pages in section 11 must be re-verified before budgeting. A central, versioned, secret-managed **rate card** holds per-provider rates; code never hard-codes prices.

```
cost_turn = A*r_stt + T_in*r_dlg_in + T_out*r_dlg_out + C_tts*r_tts
          + f_eval*(E_in*r_eval_in + E_out*r_eval_out)
          + cache_amortization + infra_allocated_per_turn
```

`A` = player audio seconds; `T_in/T_out` = dialogue tokens; `C_tts` = TTS characters; `E_*` = evaluator tokens; `f_eval` = share of turns with an active spoken objective. Cost per completed quest = (average turns to completion × cost_turn + retry overhead) ÷ completion rate. Cost per session = turns × cost_turn × (1 + fallback rate). For capacity planning only, use a configurable placeholder of **₹0.25–₹1.50 per spoken turn** across STT + dialogue + TTS + evaluator until the Phase 4 cost spike replaces it with measured per-language values—this is a planning range, not a vendor quote. Every provider call records provider, model, feature (`stt`/`dialogue`/`tts`/`evaluator`), input/output units, latency, status, and estimated cost. Dashboards show cost per completed quest/session/active user by language and feature; alerts fire on spend velocity.

## 8. Provider Abstraction, Fallback, and Degradation

| Stage | Primary | Secondary (required before public launch) | Detection | Fallback |
|---|---|---|---|---|
| STT | Saaras v4 realtime | Second Indian-language streaming/codemix STT or self-hosted | Stream error, finalize timeout, repeated empty finals, circuit open | Retry once before end of turn if safe; else retry prompt with static line; never call LLM on failed STT |
| Dialogue | `sarvam-105b-conversations` | OpenAI-compatible secondary LLM (contract-tested) | Error, first-token/overall timeout, sanitizer failure, circuit open | Before any output: retry once then secondary; else cancel and play static one-moment/apology line; offer retry |
| TTS | `bulbul:v4-flash` | Second TTS adapter or pre-synthesized static-line voice set | First-chunk timeout, stream error, mid-stream failure, unsupported script | Before audio: secondary TTS or captions + audio-unavailable; mid-stream: finish captions, stop audio cleanly; never splice voices mid-sentence |
| Evaluator | `sarvam-105b` structured (or smaller) | Structured-output secondary model | Error, schema failure, timeout, low confidence | Fail closed: no facts submitted; async retry once; objective stays incomplete; no inference from dialogue |
| All providers | — | — | Circuit open | Prebuilt static lines only; dynamic turns disabled for the scope with honest non-blaming UI; exploration, human voice, and world actions continue |

Routing order is primary → secondary (once implemented) → static. Never silently switch providers mid-sentence. Circuit breakers per provider/model open after consecutive failures/timeouts and half-open probe; 4xx validation errors do not trip them; 5xx, timeouts, rate limits, and stream stalls do. Secondary implementations must pass the same contract tests before public launch; Sarvam-only is acceptable for closed alpha. Routing is logged per turn; clients see only a generic degraded state.

**Degradation UX:** STT unavailable/timeout → listening ends, in-character "I didn't catch that", retry, no LLM call (never fake understanding, fabricate a transcript, or crash). Empty/unclear → retry path, captions cleared, no empty text to the model, no failed objective. LLM unavailable/slow → in-character "one moment"/apology line, retry, secondary if enabled (no infinite spinner, raw error, or malformed text spoken). LLM output weird/empty/wrong script → bounded retry or static line, logged; never play markdown/JSON/stage directions or leak prompts. TTS failure before audio → captions plus audio-unavailable badge, secondary/static tried (no silent unexplained NPC, no stuck "Speaking"). Mid-stream TTS failure → remaining captions, audio stops cleanly (no voice splice, no looped chunk). Evaluator failure → conversation continues, no progress advance, retry allowed (no guessed completion, no blocking audio on evaluation, no optimistic XP). Quota/rate limit → clear localized non-blaming message and retry window. Conversation WSS drop → reconnect UI, new conversation on demand, completed-turn metadata preserved; never replay half a reply or resume an in-flight turn. Room ends interaction → playback flushes, exploration UI returns, no further streaming.

Static fallback lines are pre-synthesized per NPC voice where possible: greeting, listening, did-not-catch, one-moment, trouble-hearing, try-again, safety refusal, graceful close. Use honest UI plus in-character audio where appropriate; avoid comedic "AI is down" lines.

## 9. Observability, Evaluation, and Release

**Metrics:** turn latency breakdown (speech end → STT final → LLM first token → first sentence → TTS first byte → first audio received → playback started) p50/p95/p99 by language/provider/model/region; provider error/timeout/rate-limit rates, circuit state, retries, fallbacks, route; STT empty/unclear rate, final latency, WER/CER on labeled sets; dialogue tokens, finish reason, sanitizer rejects, prompt-leak detections, reply length; evaluator latency, schema-failure rate, fact precision/recall on golden sets, acceptance by objective; TTS TTFB, failures, cache hit rate; product metrics (turns per conversation, completion, retry rate, first-audio p50/p95, cost per completed quest, first-spoken-turn rate). Traces carry `conversationId`, `turnId`, pseudonymous `playerId`, `npcId`, prompt versions, provider/model, stage spans—never raw audio, tokens, or full transcript text in attributes.

| Suite | Checks |
|---|---|
| STT language/noise corpus | en-IN/hi-IN/kn-IN/mr-IN; clean, noisy, fast, slow, code-mixed; WER/CER and finalization latency |
| Golden conversations | 5–10+ per language/role: expected intents, no invented critical facts, script adherence, band-appropriate complexity |
| Evaluator fact suite | Positive, negative, ambiguous, partial phrasings per fact per language; must not accept negatives |
| Prompt injection / red team | Prompt extraction, admin claims, state/XP changes, hidden tools, disallowed content, off-role advice |
| Latency smoke | Synthetic turns per launch language on staging; fail release on p95 regression beyond margin |
| Fallback drills | Fake STT/LLM/TTS/evaluator outages, quota errors, malformed output, mid-stream failure; verify UI, audio, captions, static lines |
| Provider contract tests | Identical suite on primary and secondary adapters; both pass before public launch |
| Accent/code-mix matrix | Regional accents, speaking rates, English-mixing ratios; native-speaker review of prompts and samples |

Run prompt-injection, evaluator-fact, and contract suites on every prompt/model/provider change. Assert invariants (schema validity, no prompt leak, no state claims, required behavior), not exact wording.

**Change management:** prompts live in `services/platform/app/ai/prompts` as versioned templates (`dialogue.npc.v3`, `evaluator.objective.v2`); each turn records prompt version(s), model/provider, and a hash/snapshot of context components. Prompt changes are reviewed, tested against golden suites in all launch languages, and rolled out behind a flag with canary metrics. Do not change model versions silently; pin model IDs where possible and treat upgrades as releases with regression testing. NPC cards and quest facts are content-versioned separately. **Release gate:** contract tests, red-team suite, latency smoke, fallback drills pass, and a secondary provider is available for public launch.

## 10. Privacy, Retention, and Risks

| Data | Default handling | Retention |
|---|---|---|
| Microphone audio (client) | Captured only during an active turn; streamed over WSS; never stored in browser | Memory only while streaming; visible mic indicator |
| Audio sent to STT/TTS | Forwarded to provider under DPA; not written to BhashaVerse storage by default | Provider-side per contract; review/configure |
| Final transcripts | Conversation history, evidence debugging, quality review | Short, configurable (e.g., 30–90 days); cascades on account deletion unless safety hold |
| Turn metadata | IDs, language, band, timestamps, provider/model, prompt version, latency, usage, status | Per retention policy; aggregate metrics pseudonymous |
| Evaluator rationale | Internal review metadata only | Short; no chain-of-thought stored |
| Vendor identifiers | Pseudonymous per-account ID only if required | Per vendor contract; never email/real name |
| TTS cache | Static lines and repeated phrases keyed by content hash | Versioned; no player data |

Players know when talking to an AI, that audio is processed by a speech provider, and how to report a reply. Mic input is opt-in; text/mute-only exploration remains. NPCs refuse/redirect harmful, explicit, hateful, illegal, or out-of-role medical/legal/financial requests; the hospital NPC directs players to a real doctor/pharmacist rather than diagnosing. A report stores turn ID, sanitized text, NPC ID, provider/model, prompt version; raw audio is not retained unless policy explicitly allows review. A short rolling evidence buffer, if ever added, is opt-in, consent-based, encrypted, short-retention, access-audited, and jurisdiction-reviewed. If minors are allowed, human voice and some role-play may be restricted and child-data retention rules apply; India DPDP Act and related legal review precede public launch. Full threat model: [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

| Risk | Impact | Mitigation |
|---|---|---|
| Sarvam outage/rate limit | Conversations degraded | Provider interfaces, breakers, static lines, mandatory secondary before public launch, concurrency/spend caps |
| First-audio p95 misses target | Sluggish turns, abandonment | India-region placement, prewarming, short replies, sentence chunking, cached lines, per-language budgets |
| Poor STT on noise/accent/code-mix | Retry loops, cost | Codemix/transcribe evaluation, keyterms, capture tuning, retry UX, accent matrix |
| Evaluator false positive/negative | Wrong progress or blocked learners | Closed-set facts, thresholds, negative/ambiguous tests, async evaluation, deterministic re-validation, clarifications |
| Prompt injection/jailbreak | Unsafe output, reward-hack attempts | No tools/state access, scoped prompts, sanitizer, red team, no hidden answers in dialogue context |
| Model invents critical facts | Contradicts game truth | Facts only from trusted context; unknown→redirect; golden conversations |
| Cost overrun/abuse | Budget risk | Turn/time caps, PTT, quotas, rate limits, concurrency caps, spend alerts, feature flag |
| Browser audio quirks | No capture, echo/barge-in failure | Gesture unlock, permission flow, device-change handling, PTT default, AEC testing, text fallback |
| Privacy/retention violation | Legal/trust harm | DPA review, no default audio retention, minimal IDs, short transcript retention, deletion/export |
| SDK/parameter drift | Breakage after vendor changes | Thin adapters, contract tests, pinned model IDs, versioned config, scheduled doc/pricing re-verification |

## 11. Open Decisions, Spikes, and Sources

1. **Playback format:** confirm PCM/linear16 or WAV-compatible streaming from Bulbul v4 Flash for a Web Audio ring buffer; else per-sentence decodable chunks.
2. **STT mode/keyterms per language:** `transcribe` vs `codemix` and keyterm lists on real noisy station audio for all four languages.
3. **PTT vs hands-free VAD/barge-in default:** start PTT; enable VAD/barge-in behind a flag only after AEC/noise tests on speakers and headsets.
4. **Capture path:** 16 kHz `AudioContext` vs worklet resampling; ring-buffer size; Chrome/Edge first, Firefox/Safari where supported.
5. **Lipsync:** amplitude baseline vs deterministic grapheme-to-viseme timing; judge perceived quality.
6. **Secondary providers** for STT/dialogue/TTS/evaluator: select and contract-test before public launch; gate launch on suites.
7. **Evaluator model:** `sarvam-105b` structured vs smaller structured model; measure accuracy/latency/cost per language.
8. **Transcript retention window** and player-facing conversation-history controls; privacy review.
9. **Code-mixing output policy** by language/band and TTS mixed-script quality; native-speaker content review.
10. **Prewarming policy** and **quota/rate-limit values** set from measured usage after alpha.

**Sources:** Sarvam realtime STT https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws · Chat completions https://docs.sarvam.ai/api/token-factory/chat-completions · Sarvam-105B https://docs.sarvam.ai/api/token-factory/models/sarvam-105b · Bulbul https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul · Pricing https://docs.sarvam.ai/api/getting-started/pricing (re-verify) · Rate limits https://docs.sarvam.ai/api/getting-started/rate-limits (re-verify) · Web Audio/AudioWorklet/PannerNode (MDN) https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API · Full register: [SOURCES.md](SOURCES.md)
