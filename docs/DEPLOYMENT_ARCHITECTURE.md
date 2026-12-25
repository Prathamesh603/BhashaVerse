# Deployment Architecture

> Status: Operations baseline · Research snapshot: 2026-12-25
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md) · [TECH_STACK.md](TECH_STACK.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)

## 1. Deployment Principles

- **India-first pilot:** deploy platform, game servers, and primary data in an India region to keep latency low for the initial audience. Final cloud provider is not selected in this plan; map the topology to the chosen provider's India region and services.
- **Boring infrastructure at pilot:** managed Postgres/Redis/object storage, a small container service or VMs for the platform, and a small number of Linux game-server VMs. No Kubernetes/Agones on day one.
- **Two planes, separate failure domains:** the platform (API/AI/quests) and the zone-server fleet scale, deploy, and fail independently. A broken AI provider or API deploy should not crash running zone servers; a zone server failure should not lose quests/XP.
- **One deployable for platform + AI at pilot:** FastAPI modular monolith, with workers separated as a deployment for async jobs. Split conversation gateway into its own deployment when measured triggers fire.
- **Infrastructure as code:** Terraform (or provider equivalent) for cloud resources, Dockerfiles and compose for local/dev, scripts for game-server lifecycle. No manual snowflake production changes outside break-glass.
- **Everything versioned and observable:** builds, content manifests, prompts, model IDs, database migrations, and game-server images are versioned and tied to traces/metrics.

## 2. Environments

| Environment | Purpose | Data | Scale | Access |
|---|---|---|---|---|
| **Local dev** | Individual developer/feature work | Synthetic seed data only | Docker Compose: platform, worker, Postgres, Redis, MinIO/object storage, optional local fake AI/voice providers; zone server run locally | Developers |
| **CI ephemeral** | Automated tests per PR | Ephemeral containers | Unit/integration/contract tests; headless server tests where feasible | CI |
| **Shared dev/staging** | Integration, content preview, playtests with team | Synthetic/test accounts; no production PII | Small version of production topology; staging AI keys with spend caps; optional fake voice | Team |
| **Production (closed alpha → public)** | Real players | Production data | India region; platform HA; game-server pool/spares; managed DB/Redis | On-call + restricted support |

Rules:

- Never use production player data in dev/staging. Do not copy production Postgres to staging without anonymization and approval; prefer synthetic data for most tests.
- Staging uses the same infrastructure code and container images as production with smaller sizes; differences are documented config, not different architecture.
- Separate provider API keys per environment; staging/alpha keys have hard spend caps. Production keys are in the secret manager, scoped per service.
- Feature flags and content activation are environment-specific; a quest/language/zone can be live in staging/alpha before production.

## 3. Production Topology (India Region)

```mermaid
flowchart TB
    subgraph Players["Players — Windows PC"]
        PC["UE5 client"]
    end

    subgraph Edge["Edge / delivery"]
        DNS["DNS + TLS termination"]
        WAF["WAF + API gateway + rate limiting"]
        CDN["CDN + object storage<br/>client builds, patches, static content,<br/>short-lived audio evidence URLs"]
    end

    subgraph PlatformRegion["India region — platform"]
        API["Platform container service<br/>FastAPI API + AI gateway<br/>min 2 instances across AZs"]
        Worker["Worker deployment<br/>evaluations, summaries, cleanup,<br/>moderation jobs, usage rollups"]
        PG[("Managed PostgreSQL<br/>HA primary + standby, PITR, backups")]
        Redis[("Managed Redis<br/>HA, persistence")]
        Obj[("Private object storage<br/>evidence, exports, backups")]
        Secrets["Secret manager + workload identity"]
    end

    subgraph GameRegion["India region — game servers"]
        ZPool["Zone server pool<br/>Linux VMs or managed game hosting<br/>pre-warmed spares"]
        Orch["Orchestrator / fleet controller<br/>Docker scripts at pilot,<br/>Agones later"]
        ZS1["Zone instance<br/>bengaluru-kn station"]
        ZS2["Zone instance<br/>other shard/zone"]
    end

    subgraph Vendors["External"]
        Sarvam["Sarvam AI"]
        AltAI["Secondary AI — before public launch"]
        Vivox["Vivox voice network"]
    end

    subgraph Ops["Operations"]
        OTEL["OTel Collector"]
        Obs["Metrics / logs / traces / dashboards / alerts"]
        CI["CI/CD + artifact registry"]
    end

    PC --> DNS --> WAF --> API
    PC --> CDN
    PC <-->|"UE UDP"| ZS1
    PC <-->|"UE UDP"| ZS2
    PC <-->|"WSS conversation audio"| API
    PC <-->|"voice media"| Vivox

    API --> PG
    API --> Redis
    API --> Obj
    API --> Secrets
    API --> Sarvam
    API -.-> AltAI
    API --> Vivox
    Worker --> PG
    Worker --> Redis
    Worker --> Obj
    Worker --> Secrets

    Orch -->|"start/drain"| ZPool --> ZS1
    ZPool --> ZS2
    API -->|"allocate/drain command"| Orch
    ZS1 -->|"internal HTTPS events/heartbeat"| API
    ZS2 --> API

    API --> OTEL
    Worker --> OTEL
    ZS1 --> OTEL
    ZS2 --> OTEL
    OTEL --> Obs
    CI -.->|"deploy images + config"| API
    CI -.-> Worker
    CI -.-> ZPool
```

The diagram shows the first horizontally scalable shape. At pilot, API/worker can run on one small container service, and game servers can be 2–4 VMs plus spares. Provision enough redundancy for alpha only where it matters: durable data and the ability to recover.

## 4. Component Deployment Notes

### 4.1 Platform container service

- **Image:** Python 3.12 + FastAPI app (API and AI gateway in one image), built in CI, pinned dependencies, non-root user, read-only filesystem where practical, health endpoints `/v1/health/live` and `/v1/health/ready`.
- **Process model:** ASGI server (uvicorn/gunicorn workers) behind the container service load balancer. For WebSockets, terminate TLS at the edge/LB and enable long-lived connection timeouts/sticky behavior if needed; each gateway process must be able to handle concurrent streams. The gateway connection is stateful per conversation, so a reconnect goes through a fresh handshake; avoid requiring cross-instance WebSocket affinity except for the lifetime of that connection.
- **Sizing:** start with 2 small instances (API + WS) in different availability zones for availability at alpha. CPU/memory are driven by WebSocket audio processing, TLS, and JSON; LLM/STT/TTS workloads run at providers, so platform CPU is modest but audio fan-out and logging can add up. Measure and right-size; keep at least 20–30% headroom at peak.
- **Autoscaling:** horizontal autoscaling on CPU, memory, and active WebSocket/conversation count once metrics are reliable. Scale-in should not cut active conversations; use connection draining/graceful shutdown (stop accepting new conversations, close after grace or let existing finish). At pilot, manual or scheduled capacity is acceptable.
- **Workers:** separate deployment/process for async work (evaluation if not inline, conversation summaries, cleanup/retention jobs, usage rollups, moderation exports, email/OTP if any). One worker process is enough for alpha; use a Postgres-based job queue or Redis queue at pilot, not a heavy broker. Workers must be idempotent and safe to run twice. Leader election/locking for cron jobs so two replicas do not double-run.

### 4.2 PostgreSQL

- Managed HA (primary + standby in another AZ) with automated backups and **point-in-time recovery**; storage autoscaling; encryption at rest; TLS connections from app; private network; least-privilege roles.
- At pilot, one primary is sufficient for writes and reads. Add a read replica only when analytics/support queries compete with gameplay; route reporting there.
- Connection pooling: use a pooler (managed or PgBouncer) when app instances grow; async drivers must not exhaust connections with WebSocket load. Set prepared statement/transaction pool compatibility carefully if a transaction pooler is used.
- Backups: automated daily snapshots + WAL/PITR; retention long enough for incident recovery (e.g., 14–35 days; decide with cost/legal). Test restore at least before alpha and quarterly; record restore time.
- Migrations run as a controlled CI/CD job before deploying the new app version, backward-compatible with the previous app version during rollout. No long exclusive locks in high-traffic tables; use expand/contract for destructive changes.

### 4.3 Redis

- Managed HA with persistence (AOF/RDB as supported) and automatic failover; used for seat reservations, presence/instance capacity, rate limits, queues, leaderboards, circuit state, nonce cache, idempotency cache.
- **Not a system of record** for quests, XP, accounts, purchases, or moderation. On total loss: caps/rate limits may reset (fail safe), leaderboards rebuild from Postgres, capacity reconciled from active sessions/instance state. The platform must handle Redis unavailable with fail-closed behavior for new admissions/rate-limited endpoints, and clear retryable errors rather than silent corruption.
- Key prefixes per module/environment; TTLs on all ephemeral keys; avoid unbounded key growth; monitor memory/evictions; eviction policy must not evict nonce/seat keys unpredictably—size memory with headroom and use separate logical DBs/clusters if needed at scale.
- At pilot, one HA managed instance is enough; no Redis Cluster until memory/throughput requires it.

### 4.4 Object storage and CDN

- **Public/content bucket:** client builds, patcher manifests, static content, localization assets, marketing site. Fronted by CDN with caching; immutable/versioned keys; access logs minimal. Client build files signed/hashed; update manifest includes hashes/signatures.
- **Private bucket:** reported voice evidence (only if enabled), account exports, large admin exports, backups of non-DB artifacts. No public access; short-lived presigned URLs; server-side encryption; lifecycle rules; access logs. Audit access to evidence.
- CDN should have an India edge presence; cache hit ratio and egress monitored. Build downloads are large: use range requests/resume, delta patches if supported by the chosen distribution/patch system, and keep old versions available for rollback during a release window.
- Do not serve API traffic through the CDN by default; keep API on its own domain/WAF. Static localization/content JSON can be CDN-served with version ETags.

### 4.5 Zone-server fleet

- **Image:** Linux dedicated server build from the same UE project, containerized. Each process runs one zone instance with a zone `_Server` map, config from env/args (zone, instance ID, shard, region, platform endpoint, signing public keys, OTel endpoint), no client rendering assets.
- **Hosting options at pilot:** Linux VMs in an India region with Docker, or a managed game-server hosting provider that supports custom container/UE Linux servers. Choose based on network quality, DDoS protection, CPU/RAM cost, and operational fit. VMs need public UDP endpoints (or a UDP relay/proxy) for client connections; platform/orchestrator ports are private.
- **Capacity:** hypothesis 24–40 players per station instance; confirm with load tests. Pre-warm **at least one ready spare per active zone/shard** at pilot to absorb bursts/travel and failures. Spare capacity can be a small pool of warm instances that are assigned when a shard is created or a zone needs a replacement.
- **Allocation:** orchestrator starts a process/VM with map/config, waits for ready/health, registers endpoint with platform. At pilot, `docker run` scripts plus a small reconciler are enough; later Agones/Kubernetes or a game hosting fleet API. The orchestrator API is stable (`allocate`, `drain`, `status`, `stop`) so the backend can change.
- **Drain:** platform stops routing new seats, zone server warns players, stops new interactions/conversations, waits grace, then exits. Clients reconnect to replacement instance/shard. Drain should be possible for deploys and host maintenance.
- **Health:** heartbeat every few seconds with tick, capacity, player count, version, state. Missed heartbeats mark unhealthy; orchestrator stops allocation and alerts. Restart policy should avoid crash loops (max attempts, alert).
- **Networking/security:** zone servers only accept ticket-authenticated connections from clients; platform/orchestrator internal APIs are private/mTLS; DDoS protection at hosting provider/edge if available. Never expose admin/console ports publicly.
- **Patching:** canary one zone/shard first, monitor tick/errors, then roll; keep previous image available for rollback. Client/server build compatibility is enforced at ticket/connect time (content/protocol version).

### 4.6 Voice vendor

- Managed service; no BhashaVerse media servers at pilot. Configure vendor project/environment, token auth endpoint, allowed origins/platforms, channel defaults, moderation webhooks/admin API, and retention/privacy settings per DPA.
- Channels are deterministic from `zoneInstanceId`/party/private ID; channel creation/join is client-side with server-issued token. Platform tracks membership/actions in Postgres; vendor is authoritative for media.
- If vendor goes down, voice is disabled; games/NPC conversations continue. If vendor commercial terms fail, LiveKit self-host/cloud is the evaluated alternative after a C++ UE wrapper spike.

### 4.7 AI providers

- Outbound HTTPS/WSS from platform to fixed vendor endpoints; no inbound vendor callbacks required for the streaming pipeline. API keys in secret manager, injected at runtime, never baked into image.
- Configure timeouts, retries only where safe, circuit breakers, concurrency limits, and budget alarms. Use provider's India-adjacent/available endpoints and measure latency from the chosen region.
- Secondary provider adapters deployed before public launch; endpoint selection via config/feature flag. No code deploy needed to switch provider route for a scaffolded fallback, but a new provider is a code/config release.

## 5. CI/CD Pipeline

```mermaid
flowchart LR
    PR["Pull request"] --> Checks["Lint · typecheck · unit tests<br/>content validation · secret scan · contract tests"]
    Checks --> BuildAPI["Build platform/worker image<br/>SBOM + scan + sign"]
    Checks --> BuildUE["Build UE dedicated server<br/>(and client for release)"]
    BuildAPI --> Push["Push images/artifacts to registry"]
    BuildUE --> Push
    Push --> Migrate["Run DB migrations<br/>(expand-compatible)"]
    Migrate --> Stage["Deploy to staging<br/>smoke + integration + load sample"]
    Stage --> Approve["Manual approval / release gate"]
    Approve --> Prod["Deploy production canary<br/>observe SLOs/errors"]
    Prod --> Full["Full rollout / zone fleet update"]
    Full --> Verify["Synthetic checks · reconnect/travel smoke"]
```

### 5.1 Pipelines

| Pipeline | Trigger | Stages | Gates |
|---|---|---|---|
| **Platform CI** | PR/push | Ruff/format/typecheck, unit tests, content validator, OpenAPI/JSON Schema validation, integration tests with Postgres/Redis containers, security scan | All checks pass; no secrets; contract compatibility |
| **Platform deploy** | Merge to main/manual release | Build/push image, SBOM/scan, migrate, deploy staging, smoke tests (health, auth, enter with fake zone, quest accept/evidence), load sample, promote to prod, canary | Staging smoke passes; migration backward-compatible; on-call aware |
| **Game server build** | Changes in `apps/game`/pinned engine | UE Linux server build, cook server maps, package, container image, size/reference check; client build scheduled separately | Server starts with `_Server` map, smoke join works, image scanned |
| **Client build/release** | Milestone/release | UE Windows client build, cook/pak, sign binaries, installer/patcher manifest, upload to CDN, test on clean machines | Signed, smoke install/launch/enter, version compatibility, rollback available |
| **Content release** | Changes in `content` | Validate schemas/refs/localization/solvability, package manifest, activate in staging, canary in production cohort | Validation + native-speaker review + playtest evidence; feature flag for rollback |
| **Infra changes** | PR in `infra` | Terraform fmt/validate/plan, policy checks, manual approval, apply per environment | Plan reviewed; no unintended destroys of data stores |
| **Game-server fleet update** | New server image | Canary one shard/instance, drain/migrate, health checks, roll out rest | Tick/error/latency within baseline; rollback image ready |

### 5.2 Build infrastructure

- Unreal builds are heavy: use a dedicated Windows/Linux build agent or self-hosted runner with engine/toolchain cache, sufficient CPU/RAM/disk, and a clean workspace strategy. Do not run big UE builds on the same small runners as Python tests. Pin engine version and build toolchain; cache derived data/build artifacts where safe.
- Cache Python dependencies and Docker layers; use lockfiles. Keep build times visible; if CI takes too long, split jobs (not skip tests).
- Secrets in CI come from the CI secret store, scoped per environment; production deploys require protected environments and approval. No long-lived production credentials on developer machines.
- Artifact retention: keep release builds and the last N server/client images; keep symbols/debug files for crash analysis; restrict access.

### 5.3 Deployment strategies

- **Platform:** rolling/canary with at least 2 instances; health checks and graceful shutdown. Since WebSocket connections are stateful, draining must let active conversations finish or close with retry UI; don't kill processes mid-turn without a controlled error path. New conversations route to new instances; existing connections stay until done/closed.
- **Workers:** rolling; idempotent jobs; pause queue draining if migration/schema mismatch.
- **Zone servers:** immutable instances; deploy by starting new instances and draining old ones; never patch a running process in place. For alpha, a maintenance window with in-game notice is acceptable, but drain/reconnect should still preserve progress.
- **Database migrations:** run before app rollout if backward-compatible; destructive contract steps after all old app instances are gone. Have a rollback plan; not all schema changes are trivially rollback-able, so prefer forward-fix.
- **Feature flags:** separate deploy from release for quests/zones/languages/providers/voice; flag state stored in config/DB not only environment variables if live toggling is needed. Kill switches for AI voice, human voice, specific provider, evaluations, and new quests.

## 6. Observability and Alerting

### 6.1 Instrumentation

- **OpenTelemetry SDK** in platform, workers, zone servers (C++/plugin or sidecar exporter), and client telemetry where practical. One trace per API request and conversation turn: STT/LLM/TTS spans with provider, model, latency, status, token/char/audio usage, conversation/turn IDs (pseudonymous, no transcript content in span attributes).
- **Metrics:** RED (rate, errors, duration) for APIs; zone fleet (players, reservations, tick p50/p95/p99, disconnects, reconnect success, cluster CPU/memory, load status); AI (first-audio p50/p95, STT final latency, LLM TTFT, TTS TTFB, fallback rate, provider errors/rate limits, active conversations, queue depth); DB (connections, slow queries, locks, replication lag, disk, PITR/backup status); Redis (memory, evictions, latency, connections); cost (spend per hour/day by feature, cost per completed quest/session).
- **Logs:** structured JSON with timestamp, level, service, environment, release, request/trace ID, account/player ID if needed, error code; no tokens/audio/full prompts/PII. Centralized with access control and retention.
- **Client telemetry:** opt-in/consented where required; crash-free sessions, FPS/GPU/CPU bands, load times, disconnect reasons, voice join failures, network type/RTT bins; no always-on detailed hardware fingerprint beyond operational need.

### 6.2 Dashboards

1. **Player experience:** enter success/error mix, time to enter, zone load times, disconnects/reconnects, crashes, frame time by hardware tier.
2. **AI conversation:** first-audio p50/p95 by language/provider, stage latency breakdown, STT empty/unclear rate, evaluator acceptance/fallback, prompt-injection/safety flags, active conversations.
3. **Multiplayer:** players per shard/zone, seat utilization, soft/hard cap hits, tick p95 per instance, allocation time, drain status, voice join success.
4. **Quality/content:** quest funnel (accept → objectives → complete), retry/hint rates, abandon rate by language/band, quest version regression.
5. **Cost:** AI spend by provider/feature/language, cost per completed quest/session/active user, TTS cache hit, egress/CDN, game-server utilization.
6. **Safety:** reports per 1k voice hours, open queue by priority, time to first action, repeat offenders, evidence access audits.

### 6.3 Alerts (initial)

| Alert | Condition (tune with data) | Severity |
|---|---|---|
| API error budget burn | 5xx/error rate above threshold for 5–10 min | SEV2 |
| Conversation first-audio p95 breach | Staging/prod p95 > target for 10–15 min | SEV2 (degrade/report) |
| Provider outage/rate limit | Circuit open/error rate spike for a provider | SEV2, auto-fallback, page if primary |
| AI spend anomaly | Spend rate above plan/guard by X% or sudden spike | SEV2 (spend guard may auto-throttle) |
| Zone tick degradation | p95 above budget or players > hard cap / instance unhealthy | SEV1/2 for game ops |
| Zone fleet exhaustion | No healthy spare, allocation failure, high cap utilization | SEV2 |
| Reconnect/travel failure spike | Success below target | SEV2 |
| DB health | Primary down, replication lag, disk/connections high, backup/PITR failed | SEV1/2 |
| Redis health | Evictions, memory, failover, latency | SEV2 |
| Moderation backlog | High-priority reports older than SLA | SEV2/3 |
| Security | Auth anomaly, ticket replay spike, secret scan hit, evidence access unusual | SEV1/2 |

## 7. Scaling Plan and Triggers

| Stage | Users (hypothesis) | Topology | Triggers to move up |
|---|---|---|---|
| **Closed alpha** | 100–300 registered; 20–50 peak concurrent | 1 India region; 2 small platform instances; 1 worker; managed PG/Redis; 1 shard (station) + 1–2 spare zone instances; staging separate | Sustained CPU > 70% or WS connection limits; p95 latency breach; more than 1 shard needed |
| **Public v1 (India)** | Hundreds–low thousands concurrent | 1 region; 3+ API/gateway instances or split gateway; workers scaled; several shards; pre-warmed spare pool; maybe 2 zones | Zone cap frequent; allocation latency high; API/WS saturated; provider quotas/costs require routing/secondary |
| **Multi-region / millions** | Only after product-market fit | Multiple regions/shards; dedicated conversation gateway/worker services; Agones/K8s or managed game fleet; read replicas/warehouse; multi-provider AI | Latency/regulatory/data-residency need; measured ops bottleneck; single-service scaling insufficient |
| **Game fleet automation** | When manual scripts cause delays/errors at peaks | Agones on Kubernetes or game-server hosting platform, autoscaling pools, warm pool sizing per zone | Allocation/drain frequency, node failures, or cost of idle capacity becomes material |

**Concrete triggers:**

- Add API/gateway instances: CPU > 65–70% sustained, memory > 75%, active conversations approaching tested per-instance limit, or new-conversation latency above SLO.
- Split conversation gateway from platform: WebSocket/audio load or AI deploy cadence disrupts REST/scaling, or connection count exceeds a level where a single image is risky to restart. Use the same modular code and contract; don't rewrite unless profiling shows Python transport bottleneck (then Go/Node for hot gateway only).
- Add Postgres read replica: analytical/support queries cause primary CPU/IO pressure or blocking; not just "we have users".
- Redis Cluster: memory/throughput beyond one HA instance or need for isolated workloads; avoid premature cluster ops.
- Move to Agones/K8s: more than a handful of zone instances/allocations per day, frequent drains, need autoscaling/pre-warm orchestration beyond simple scripts, or multiple zones × shards causing capacity mismatches. If a managed game hosting platform already provides scheduling, use it instead of building.
- Multi-region: a meaningful share of players outside India with poor latency, regulatory requirement, or regional demand. Durable data residency/sharding design is required before opening a region; do not blindly multi-master Postgres.
- Secondary AI provider: **before public launch regardless of scale**; the trigger is launch readiness, not traffic.

## 8. Cost Model and Envelopes

Costs depend on chosen cloud provider, negotiated vendor rates, instance sizes, hours, traffic, and AI usage. The numbers below are **planning envelopes** to structure budgeting, not quotes or forecasts. Replace with actual prices/quotes during Phase 1/2.

### 8.1 Cost drivers

| Area | Driver | Reduction levers |
|---|---|---|
| **Zone servers** | Number of instances × hours × CPU/RAM; idle spares | Right-size, bin-pack, pre-warm only what's needed, shard consolidation, turn off unused zones, price/performance hosting choice |
| **Platform compute** | API/gateway instances + workers × hours | Small instances at pilot, autoscale carefully, avoid over-provisioning, split only when needed |
| **Postgres** | HA size, storage, backups/PITR, replicas | Right-size, retention policy, partition/prune high-volume tables, replica only when needed |
| **Redis** | HA memory, connections, persistence | TTL discipline, right-size memory, avoid storing large blobs |
| **Object storage/CDN** | Build/package size, downloads, egress, evidence/exports | Delta patches, compression, caching, lifecycle policies, keep CDN egress visible |
| **AI conversation** | STT seconds, LLM input/output tokens, TTS characters/minutes, evaluator calls, retries | Push-to-talk, short replies, prompt minimization, TTS cache, cheap evaluator, quotas/budgets, avoid retries on partial output |
| **Human voice** | Vendor participant minutes/peak CCU/moderator features | Opt-in, proximity ranges, vendor plan negotiation, alternative bake-off at scale |
| **Observability** | Log/trace/metric ingestion and retention | Sampling, retention tiers, don't log high-cardinality/PII, aggregate costs |
| **Build infra** | UE build agents, artifact storage | Cache, scheduled builds, clean workspaces, artifact retention |
| **Licenses/assets** | One-time purchases + custom work | See [ASSET_STRATEGY.md](ASSET_STRATEGY.md); buy reusable kits, track licenses |

### 8.2 Example envelopes (hypotheses)

| Stage | Monthly infra envelope (USD, excluding staff/assets/one-time) | Notes |
|---|---|---|
| Local/dev | $0–$50 | Mostly local; staging small |
| Closed alpha (20–50 peak concurrent) | ~$500–$3,000 | Depends on managed DB/Redis/zone VMs and AI minutes; AI can dominate if usage is heavy |
| Public v1 in India (hundreds–low thousands concurrent, depending on DAU) | ~$3,000–$20,000+ | Drawn by zone fleet, AI minutes, egress; model with real usage data |
| AI per-user envelope | Measure per turn in Phase 4 spike | Set daily minutes/turn budget so cost per active user is predictable; keep a margin for retries/evals |

At alpha, **AI variable cost** and **idle game-server capacity** are the two easiest ways to lose control of budget. Review cost dashboards weekly; set spend alerts and feature flags to throttle non-critical dynamic turns before they become a surprise.

### 8.3 Unit economics inputs needed before public launch

- Average conversations per daily active user, turns per conversation, audio seconds per turn.
- Average NPC reply characters/tokens, evaluator calls per turn, cache hit rate.
- Cost per 1,000 player-minutes in a zone including idle server capacity amortization.
- Voice opt-in rate and average voice minutes.
- Content/asset amortization per zone and per language.
- Payment/business model (if any) and entitlement mix.

## 9. Runbooks and Operational Readiness

Before closed alpha, document and rehearse:

| Runbook | Key steps |
|---|---|
| **Deploy platform** | Migrate (if needed), canary, verify health/smoke, observe error/latency, rollback image if regression |
| **Deploy zone server image** | Start canary instance, validate health/join/tick, drain old instances, roll out, keep rollback image |
| **Rollback** | Previous app image + backward-compatible schema; zone rollback by draining new/starting old; client rollback only if patcher supports; content flag disable |
| **AI provider outage** | Confirm circuit/status, switch route or rely on static fallback, verify retry UI, monitor spend/error, notify players if prolonged |
| **Voice vendor outage** | Disable voice feature/token issuance, inform players, confirm game/AI continue, monitor recovery |
| **Zone server crash/drain** | Alert on-call, confirm orchestrator replacements/spare, players reconnect to new instance/shard, durable progress intact |
| **Database restore** | Declare incident, stop writes if needed, restore PITR to new instance, verify integrity, repoint, reconcile sessions/outbox, postmortem |
| **Redis loss** | Fail closed for admissions/limits if needed, rebuild leaderboards, reconcile seats from active sessions, monitor, postmortem |
| **Credential leak** | Rotate keys/secrets, revoke sessions/voice tokens if needed, audit access/logs, notify per policy |
| **Moderation surge** | Triage by priority, apply temporary voice controls, escalate, preserve evidence per policy, player comms |
| **Account deletion/export** | Verify request, run job, verify data removal/export package, handle legal hold, record completion |
| **Game-server capacity exhaustion** | Open new shard/spares if possible, show busy/alternative shards, prevent over-cap, communicate status |

Also: on-call rotation/contacts, incident severity matrix, status page/player communication templates, maintenance window process, and access review cadence.

## 10. Pre-Launch Operational Checklist

- [ ] Production cloud/account/region chosen; cost budget and alerts configured.
- [ ] Terraform/state and CI/CD production credentials set up with least privilege and approvals.
- [ ] Managed Postgres HA/PITR/backup restore tested; Redis HA; object storage buckets/lifecycle; CDN.
- [ ] Domain/TLS/WAF/rate limits; API and CDN endpoints configured in client builds.
- [ ] Secret manager, key rotation, provider keys per environment, spend caps.
- [ ] Platform canary deploy, rollback tested; migration process tested.
- [ ] UE Linux server image pipeline builds reproducibly; zone instance start/health/drain tested; spare capacity.
- [ ] Client build signed, installer/patcher works, old/new version compatibility tested, CDN download tested from India.
- [ ] AI primary/secondary routes and static fallbacks tested; budgets/quotas active; prompt/model versions pinned.
- [ ] Voice vendor production project, tokens, channel isolation, moderation actions, kill switch tested.
- [ ] Observability dashboards/alerts live; OTel traces span API → AI → quest.
- [ ] Runbooks written and tabletop exercised; on-call schedule and escalation.
- [ ] Content/quests/languages activated for alpha cohort; quest completion end-to-end verified in each language.
- [ ] Legal/privacy launch gates (see [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)) signed off.
- [ ] Load/abuse/security tests passed at alpha target; capacity numbers recorded.

## 11. Open Infrastructure Decisions

1. **Cloud provider and India region:** choose based on managed Postgres/Redis, container service, CDN/edge, game-server networking/DDoS, region latency, cost, and data residency. Do not assume a provider in architecture docs.
2. **Game-server hosting:** VMs with Docker vs a game-hosting provider at pilot; evaluate network quality and UDP handling.
3. **Orchestrator implementation:** a small Python fleet controller/agent service vs scripts + systemd/docker at alpha; keep API stable.
4. **Observability backend:** managed OTel-compatible service vs self-hosted Grafana/Loki/Tempo/Prometheus; decide by budget/ops capacity.
5. **Artifact/build infrastructure:** UE build agents (self-hosted or CI provider with GPU/large runners), artifact storage; budget for it.
6. **CDN/installer/patch distribution:** direct installer vs store distribution (Steam/Epic) impacts auth, updates, and telemetry; decide with business/distribution plan.
7. **Private room capacity pool** and whether private rooms share public shard resources; affects cost and fairness.
8. **Exact alpha capacity numbers** after load tests; all current caps are hypotheses.
