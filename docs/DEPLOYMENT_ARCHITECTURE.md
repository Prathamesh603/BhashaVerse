# Deployment Architecture

> **Implementation status (2026-12-26):** Not deployed. `npm run build` produces static files in `apps/city/dist` (station under `/station/`). See [PART_03_STATUS.md](PART_03_STATUS.md).

> Status: Planning baseline · Research snapshot: 2026-12-25 · Browser-only Three.js + WebGPU
> Related: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [TECH_STACK.md](TECH_STACK.md) · [MULTIPLAYER_ARCHITECTURE.md](MULTIPLAYER_ARCHITECTURE.md) · [AI_CONVERSATION_ARCHITECTURE.md](AI_CONVERSATION_ARCHITECTURE.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)
>
> All prices, sizes, and capacity numbers are **planning hypotheses or envelopes, not quotes or measured benchmarks**. Vendor pricing/terms/capabilities must be verified at contracting time. Cloud provider and LiveKit Cloud vs self-hosted SFU are not yet selected; the topology maps to managed services in an India region.

## 1. Deployment Principles

- **Static edge app, regional India stateful services.** The game is a Vite-built static web app (HTML/JS/WASM/GLB/KTX2/audio) served from a CDN. All stateful services — FastAPI platform + AI gateway, Colyseus realtime rooms, PostgreSQL, Redis, private object storage — run in an India region at pilot to keep latency low and data residency straightforward. The CDN is global; the stateful core is regional.
- **Browser renders 3D; no cloud GPU fleet.** Players' browsers render with Three.js WebGPU (WebGL2 fallback). There is no GPU render farm, no pixel streaming, no native client, no dedicated game-render server, and no Agones. The CDN serves GLB/KTX2/audio/JS chunks; compute spend is API, realtime rooms, and AI/voice.
- **Managed-first.** Managed PostgreSQL HA with PITR, managed Redis HA, managed object storage, a managed container service (or small VMs with Docker) for platform/realtime. LiveKit Cloud at pilot unless self-hosting is already an operational strength. No Kubernetes at pilot.
- **Two independently deployable planes.** FastAPI platform + workers and the Colyseus realtime service are separate images, scale policies, and failure domains. An API/AI outage or deploy must not crash running rooms; a room rollout must not block API deploys; a LiveKit outage leaves gameplay and NPC conversation working.
- **Reproducible infrastructure as code.** Terraform (or provider equivalent) for cloud resources, Dockerfiles + compose for local/dev, CI-built immutable images and static bundles. No manual snowflake production changes outside documented break-glass.
- **Zero-downtime-compatible paths, without overclaiming.** Static deploys are atomic pointer flips; API deploys are rolling/canary with graceful connection draining; room deploys use drain-and-replace; database migrations use expand/contract. Maintenance windows are acceptable at alpha only with in-game notice and preserved progress.
- **Cost awareness from day one.** AI variable cost, idle room capacity, and CDN egress are the three budget watch-items. Budgets, quotas, spend alarms, and a weekly cost review exist before alpha.
- **Everything versioned and observable.** Web bundle, content manifests, prompts, model IDs, DB migrations, and container images are versioned, tied to traces/metrics, and rollback-able.

## 2. Environments and Data Isolation

| Environment | Purpose | Data | Scale / topology | Access |
|---|---|---|---|---|
| **Local dev** | Individual developer work | Synthetic seed data only | Docker Compose: platform, worker, realtime room server, Postgres, Redis, MinIO/S3-compatible storage, fake AI provider, fake/optional local LiveKit, fake CDN (Vite dev/preview) | Developers |
| **Preview per PR** | Review UI/API changes, design QA, content preview | Ephemeral synthetic data; separate throwaway DB/Redis schema; no production PII; no real AI/voice spend (fake providers or spend-capped staging keys) | Static preview deploy of web build; API/room preview only when needed, torn down on PR close; locked behind auth or unguessable URL | PR author/reviewers |
| **CI ephemeral** | Automated tests | Ephemeral containers/services | Unit/integration/contract/e2e (Playwright + headless browser), lint, typecheck, asset budgets, migrations check, image build/scan, SBOM | CI only |
| **Staging** | Integration, content QA, playtests with team and invited testers | Synthetic/test accounts; no production PII; separate AI/LiveKit projects with hard spend caps | Production topology at smaller size, separate domains, same images and IaC with different variables | Team + invited testers |
| **Production (closed alpha → public)** | Real players | Production data | India region; HA platform; room pool/autoscaling; managed DB/Redis; CDN | On-call + restricted support |

Rules:

- **No production data in dev/staging/preview.** Do not copy production Postgres to staging without anonymization and approval; prefer synthetic fixtures. Production backups are restored only into isolated incident environments.
- **Separate accounts/projects and credentials per environment.** Sarvam, LiveKit, cloud, CDN, observability: distinct keys or projects per environment. Staging/preview keys have hard spend caps and cannot reach production data. Production keys are in a secret manager, scoped per service.
- **Same architecture, different sizes.** Staging uses the same Terraform modules, Dockerfiles, and container images as production with smaller instance sizes, single-AZ where safe, and cheaper retention. Differences are documented configuration, not a different architecture.
- **Feature flags and content activation are environment-specific.** A quest, zone, language, model route, or voice feature can be enabled in staging/alpha before production. Flags and content versions are recorded per environment.
- **DNS/TLS isolation.** `play.`, `api.`, `assets.`, `room.`, `voice.` hostnames per environment; production HSTS only on production domains. Preview deploys use per-PR subdomains under a separate domain.
- **Preview lifecycle.** Web previews are built from the PR bundle and deployed to a temporary static prefix; API/room previews, when enabled, use an isolated schema/container and are destroyed on PR close (with TTL cleanup). No production secrets are available to preview pipelines.

## 3. Production Topology (India Region)

```mermaid
flowchart TB
    subgraph Players["Players — desktop browsers"]
        B["Browser: Three.js WebGPU<br/>WebGL2 fallback · DOM/React UI"]
    end

    subgraph Edge["Edge / global delivery"]
        DNS["DNS + TLS"]
        WAF["WAF + API gateway<br/>rate limits · origin checks"]
        CDN["CDN<br/>app bundle · GLB/KTX2 · audio · manifests"]
    end

    subgraph India["India region — stateful core"]
        API["Platform container service<br/>FastAPI API + AI gateway (WSS)<br/>min 2 instances across AZs"]
        Worker["Worker deployment<br/>evaluations · cleanup · rollups · summaries"]
        RT["Realtime container service<br/>Node.js + Colyseus zone rooms<br/>autoscaling pool + spare capacity"]
        PG[("Managed PostgreSQL<br/>HA primary + standby · PITR")]
        Redis[("Managed Redis<br/>HA · persistence")]
        Obj[("Private object storage<br/>evidence · exports · backups")]
        Pub["Public object storage<br/>content-addressed assets"]
        Secret["Secret manager<br/>workload identity"]
    end

    subgraph External["External providers"]
        Sarvam["Sarvam AI<br/>Saaras v4 · 105B · Bulbul v4 Flash"]
        AltAI["Secondary AI provider<br/>(before public launch)"]
        LK["LiveKit Cloud<br/>or self-hosted SFU"]
    end

    subgraph Ops["Operations"]
        OTEL["OTel Collector"]
        Obs["Metrics · logs · traces · dashboards · alerts"]
        CI["CI/CD + artifact registry"]
    end

    B -->|"HTTPS: app, assets"| DNS --> CDN
    CDN -->|"origin fetch"| Pub
    B -->|"HTTPS REST"| DNS --> WAF --> API
    B <-->|"WSS: AI audio + turn control"| WAF
    B <-->|"WSS: Colyseus state sync/RPC"| WAF
    B <-->|"WebRTC: human voice"| LK

    WAF --> API
    WAF --> RT
    API --> PG
    API --> Redis
    API --> Obj
    API --> Secret
    API --> Sarvam
    API -.-> AltAI
    API -->|"tokens · admin APIs · webhooks"| LK
    Worker --> PG
    Worker --> Redis
    Worker --> Obj
    RT --> Redis
    RT -->|"internal HTTPS: events, heartbeat"| API
    API -->|"reserve/ensure/drain room"| RT

    API --> OTEL
    Worker --> OTEL
    RT --> OTEL
    OTEL --> Obs
    CI -.->|"deploy images + static bundle"| API
    CI -.-> Worker
    CI -.-> RT
    CI -.-> CDN
```

Notes on the diagram:

- **Browser renders 3D.** The CDN delivers the app bundle, content-addressed GLB/KTX2 chunks, audio, localization, and zone manifests. No GPU render farm, no pixel streaming, no video of the 3D world is produced server-side.
- **WSS paths:** the browser opens WSS to the room service for Colyseus state sync and to the API gateway for AI conversation audio/control. The WAF/gateway terminates TLS, applies rate limits and `Origin` checks, and supports long-lived connections with idle timeouts/keepalive. Room WebSocket traffic can use its own hostname (`room.`) or path on the same load balancer; sticky routing is not required beyond the lifetime of a connection because rooms are addressed by room ID and seats are reserved in Redis.
- **FastAPI platform + AI gateway are one deployable at pilot** (same image, same service), drawn together because of that; they split later when measured WebSocket/connection load or deploy cadence requires it. Workers are a separate deployment/process from day one.
- **Realtime service** is a lightweight Node process pool, not a native game-server fleet. It does not render audio/video; it simulates rooms with Rapier and streams state patches.
- **Private bucket vs public bucket:** public content-addressed assets live in a CDN-fronted bucket; evidence/exports live in a separate private bucket with no public access, short-lived presigned URLs, lifecycle rules, and audit.
- **LiveKit** is external (Cloud or self-hosted in India). It receives WebRTC media directly from browsers. Platform mints scoped tokens and calls admin APIs/webhooks.
- **AI providers** are egress-only from the platform's India region. The browser never connects to Sarvam.

Pilot sizing (hypothesis): platform 2 small instances across AZs + 1 worker; realtime 1–3 room processes (or one small container service pool) with spare capacity; one managed Postgres HA instance; one managed Redis HA instance; CDN + two object buckets; LiveKit Cloud project. Closed alpha target is 100–300 registered users, 20–50 peak concurrent players, 1–2 zones, single region.

## 4. Component Deployment Notes

### 4.1 Static web app and CDN

- **Build:** Vite + TypeScript with content-hashed filenames, code-split UI, lazy-loaded game modules, hashed assets in `assets/`, `index.html` and small manifests as entry points. `base`/asset URLs point at the CDN host or are relative per environment.
- **Atomic deploy:** upload the entire build to a new immutable prefix (e.g., `/releases/<release-id>/`) in the public bucket; verify hashes against CI manifest; then update the pointer that `index.html`/the edge routing uses (or the release prefix selected by the edge function/HTML object). Old prefixes are retained for rollback and in-flight sessions (e.g., at least 7 days or until next release + buffer). Never overwrite an existing hashed asset.
- **Cache policy:** `assets/*` (hashed) → `public, max-age=31536000, immutable`; `index.html`, `manifest.json`, service-worker-like update manifest → `no-cache, no-store, must-revalidate` (or ETag + short TTL) so updates are immediate; audio/GLB/KTX2 chunks → immutable with long TTL. CDN respects origin cache headers; custom rules documented in `infra/static`.
- **Headers at edge:** strict CSP (nonce/hash for the bootstrap; see [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md)), HSTS, `nosniff`, referrer policy, COOP, CORP/CORS per host, Permissions-Policy, no directory listing, HTML compression (Brotli/gzip) and pre-compressed assets where supported.
- **Origin:** bucket is private; CDN accesses via origin access control/identity; `index.html` can be served from an edge function/template that injects the CSP nonce for the current release. No user uploads served from this origin. Separate cookie-less hostname.
- **Assets and budgets:** CI checks bundle size and per-zone asset manifests against budgets; large GLB/KTX2/audio are content-addressed and lazy-loaded; manifests include integrity hashes. CDN cache hit ratio, origin error rate, and 4xx/5xx are monitored.
- **Localization/content JSON:** small versioned JSON can be CDN-served with immutable hashes (content changes → new hash) or fetched from API if user-specific; prefer CDN for static content catalogs.
- **Rollback:** flip the pointer to the previous release prefix; because `index.html` is no-cache, clients get the previous version on next load. Long-lived sessions on the old bundle continue to work as long as API/room protocols remain compatible (dual-support window).

### 4.2 Platform container service (FastAPI API + AI gateway)

- **Image:** Python 3.12 + FastAPI; one image for API and AI gateway at pilot; pinned dependencies (`uv`/pip lock), multi-stage build, non-root user, read-only filesystem where practical, no shell/compilers in the runtime layer, health endpoints `GET /v1/health/live` and `GET /v1/health/ready` (checks DB/Redis/required config without calling AI providers on the hot path; provider health is a separate metric).
- **Process model:** ASGI server (uvicorn workers, e.g., gunicorn/uvicorn worker manager) behind the container service load balancer. TLS terminates at the edge/LB; WebSocket upgrade enabled with long idle timeouts and keepalive; per-worker connection and concurrency limits. The AI gateway connection is stateful per conversation; a dropped connection reconnects via a fresh conversation token/handshake, so no cross-instance affinity is required.
- **Config:** environment variables + secret manager injection (DB URL, Redis URL, S3, Sarvam key, LiveKit key/secret, JWT signing keys/JWKS, OTel endpoint, feature flags bootstrap). Config validated at startup; missing required values fail fast.
- **Sizing (hypothesis):** start with 2 small instances in different AZs for alpha availability; CPU/memory driven by TLS termination (at LB), JSON, WebSocket audio framing/fan-out, and logging; STT/LLM/TTS run at providers, so platform CPU is modest but audio fan-out and TLS can add up. Keep 20–30% peak headroom; measure and right-size. At alpha, manual/scheduled capacity is acceptable.
- **Autoscaling:** horizontal scaling on CPU, memory, and active WebSocket/conversation count once metrics are reliable. Scale-in must not cut active conversations: graceful shutdown stops accepting new connections, lets in-flight conversations/turns finish within a grace window (e.g., 60–120 s), then closes with structured close codes. Connection draining on the load balancer with deregistration delay. At pilot the container service may handle this natively; otherwise a small scheduler/runbook does.
- **Workers:** separate deployment/process for evaluations not on the hot path (if any), conversation summaries, retention cleanup, usage rollups, moderation exports, email/OTP jobs. Postgres-based queue or Redis queue at pilot; no heavy broker. Jobs are idempotent, safe to run twice, locked (advisory lock/leader election) so replicas don't double-run cron.
- **Health/readiness:** liveness must not depend on external providers; readiness checks DB/Redis connectivity and migration version compatibility. A failing provider does not make the API unready; the fallback controller degrades AI.

### 4.3 Realtime room service (Node.js + Colyseus)

- **Image:** Node.js LTS + TypeScript compiled output; pinned dependencies, non-root, minimal runtime, health endpoint (`/health`), metrics endpoint/OTel exporter. No native runtime, no GPU, no rendering assets — only room logic, Rapier WASM, and protocol code.
- **Process model:** each process hosts one or more Colyseus rooms (zone instance/shard). Config via env/args: zone ID, room instance ID, shard, region, platform internal URL, verification keys (JWKS/`kid`), Redis URL, OTel endpoint, capacity limits, feature flags. Rooms are stateless with respect to durable progress; a restart loses only ephemeral positions/in-flight turns.
- **Hosting options:** managed container service with autoscaling, or small Linux VMs with Docker behind a TCP/TLS LB. Choose based on WebSocket handling, cost, network quality, and DDoS protection. No Kubernetes at pilot; `infra/k8s` is future.
- **Allocation/registry:** the platform's session service calls an internal realtime control API or a small registry/reconciler (`ensure room`, `reserve seat`, `drain`, `kick`, `health`, `registry`) authenticated as a service. At pilot, a registry backed by Redis + a small room-manager process (or direct calls to a realtime service with a shared room registry) is enough. Keep the control API stable so the implementation can change (container service → orchestrator).
- **Capacity:** hypothesis 24–40 players per zone room, validated by load tests at 24/40/60. Keep a soft cap and a hard cap below the tested limit; reserve spare room processes so a new shard/travel burst or a failed room can be replaced quickly. Never overbook: seat reservation is atomic in Redis; fail closed with retry when uncertain.
- **Autoscaling:** scale room processes on active players/rooms, CPU, and tick p95, with a warm buffer. Scale-in only after rooms drain. At pilot, manual/scheduled capacity plus a small spare pool is acceptable; container-service autoscaling can be enabled once metrics are stable.
- **Lifecycle:** start → load validated zone colliders/NPC definitions → register room instance + capacity → accept tickets. Drain: stop admitting, notify clients, stop new interactions/conversations, wait grace, exit. Health heartbeat every few seconds (tick p50/p95, players, capacity, version, protocol); missed heartbeats mark unhealthy, stop allocation, alert. Crash loops are capped with alerting.
- **Networking/security:** only ticket-authenticated WSS from browsers; `Origin` allow-list; internal API private/mTLS or service-token with identity checks; no admin/debug ports publicly exposed. Egress allow-listed to platform, Redis, OTel. Room servers verify tickets and never trust client state/coordinates/quest completion.
- **Patching/rollout:** immutable images; deploy by starting new room processes and draining old ones (see 5.4). Protocol/build version compatibility is enforced at ticket and join; client `min_build` is advertised by the platform. Canary one room/shard first and compare tick/errors.
- **Dependency policy:** Colyseus, `ws`, Rapier, Node LTS are pinned and scanned; Node runtime security releases applied on a monthly patch cadence (out-of-band for critical CVEs).

### 4.4 Managed PostgreSQL

- HA primary + standby in another AZ, automated backups, **point-in-time recovery (PITR)**, storage autoscaling, encryption at rest (customer-managed keys if available/required), TLS connections, private network, least-privilege roles (app role, migration role, read-only support role, replicator). No public endpoint.
- **Sizing:** small HA instance at alpha handles writes/reads for 20–50 concurrent players. Add a read replica only when analytics/support/reporting queries compete with gameplay or replica lag/cost is justified; route reporting there. Analytics can also run on periodic exports/aggregates to avoid replica cost early.
- **Connection pooling:** use a managed pooler (PgBouncer-compatible) when API/worker/room-registry instance counts grow; async drivers must not exhaust connections under WebSocket load. Note prepared-statement/transaction-pooler compatibility if transaction pooling is used.
- **Migrations:** run as a controlled CI/CD job before deploying the new app version, backward-compatible with the previous app version (expand/contract). No long exclusive locks on hot tables; add columns nullable/default, backfill in batches, dual-write/read-fallback where needed, contract after old instances are gone. Alembic migration check in CI (autogenerate diff + migration test on a restored/synthetic schema).
- **Backups/PITR:** automated daily snapshots + WAL/PITR; retention e.g. 14–35 days (decide with cost/legal). Test restore at least before alpha and quarterly; record restore time and verify app connectivity/integrity. Consider a cross-AZ/region backup copy if residency rules permit.
- **Health:** connections, slow queries, locks, replication lag, disk, backup/PITR status, failover events. Failed backup/PITR is a SEV2/SEV1 alert.

### 4.5 Managed Redis

- HA with automatic failover and persistence (AOF/RDB as supported) for seat reservations, presence/capacity registry, rate limits, idempotency/nonce cache, circuit state, queues (if used), leaderboards.
- **Not a system of record:** quests, XP, accounts, moderation, purchases live in Postgres. On total loss: rate limits/caps may reset (fail safe), leaderboards rebuild from Postgres, capacity/seats reconcile from active sessions/room heartbeats. New admissions fail closed until the registry is consistent; the platform returns retryable errors, not silent overbooking.
- **Keys/eviction:** prefixes per module/environment; TTLs on all ephemeral keys; bounded key growth; monitor memory/evictions/latency. Eviction policy must not randomly evict seat/nonce keys — size with headroom and separate logical DBs/clusters for queue/cache vs admission-critical keys if needed at scale. Never store large blobs or raw audio in Redis.
- **Sizing:** one managed HA instance at pilot; Redis Cluster only when memory/throughput requires it. If Redis is in the same region/AZ set as platform, keep client timeouts short with bounded retries and circuit breakers.

### 4.6 Object storage, CDN, and asset lifecycle

- **Public asset bucket:** content-addressed build/asset outputs; CDN origin access only; versioning enabled where cost allows; lifecycle to expire old release prefixes after a retention window (e.g., 14–30 days) with at least the previous release kept. No user uploads. Access logs minimal/sampled.
- **Private bucket:** reported evidence (only if enabled), account export packages, large admin exports, non-DB artifacts. Block public access; server-side encryption; presigned URLs short TTL and single-object/single-method; lifecycle deletes exports/evidence per retention; access logs + audit for evidence. Separate bucket and IAM role from public assets.
- **CORS:** public asset bucket/CDN allows only game origins for fetch/XHR (GLB/KTX2/audio via fetch), no credentials; private bucket no browser CORS except through presigned URLs from our API origin. Preflight cache short.
- **CDN:** India edge presence required; cache hit ratio, egress, origin 5xx, and latency monitored. Large assets benefit from range requests/resume and HTTP cache; Brotli for text; pre-compressed assets where supported. Do not serve API traffic through the CDN by default; keep API and asset hostnames separate.
- **Asset pipeline:** Blender → glTF/GLB + KTX2 + Meshopt/Draco; asset budgets and hash manifests validated in CI; content packs cannot carry executable code. Zone chunks and manifest versions are immutable; content releases are separate from app releases (a new quest/zone can ship as content JSON + assets referencing a compatible app build).
- **Hotlink/cost protection:** CDN token/allow-list for large assets if abuse appears (e.g., signed cookies or referer/origin rules) without breaking browser caching; monitor per-referrer egress.

### 4.7 LiveKit human voice (Cloud vs self-hosted SFU)

| Option | Pilot default | When to choose |
|---|---|---|
| **LiveKit Cloud** | **Default at pilot** | Fastest to production, managed SFU/TURN, global/India edges, token/admin APIs, no media-server ops. Verify India latency, pricing, DPA, recording-off, webhooks |
| **Self-hosted LiveKit SFU** | Alternative if the team already has media/ops strength or Cloud terms/latency fail | Linux servers/VMs in India region with Redis, TURN/TLS, UDP ports or TURN over TLS, autoscaling SFU pools; more ops and cost control |

- **Configuration per environment:** separate LiveKit project; API key/secret in secret manager only on the platform; allowed origins; token TTL and grants; recording/egress/transcription features **disabled**; webhook URL signed and verified; admin API used for mute/remove/room metadata.
- **Room model:** one LiveKit room per zone instance/party/private room; room name derived server-side (`zoneInstanceId`, party ID, private room ID). Platform tracks membership/actions in Postgres; LiveKit is authoritative for media. Token issuance (`POST /v1/voice/token`) validates consent, sanctions, membership, and returns URL + room + JWT.
- **Outage behavior:** if LiveKit is unavailable, voice token issuance fails gracefully and the client shows "voice unavailable"; rooms, NPC AI conversation, movement, quests continue. Voice can be globally disabled by feature flag/kill switch.
- **Self-host notes:** terminate TURN/TLS on 443 for restrictive networks; expose media UDP range with DDoS protection or use TURN/TLS; run Redis for SFU coordination; monitor CPU/bandwidth/participant counts; deploy SFU pools with drain. Do not self-host at pilot unless the spike shows a clear need.
- **Cost/quality:** watch participant-minutes, peak concurrent voice users, and region latency; position audio is client-side Web Audio, so SFU cost is media relay only.

### 4.8 AI providers (Sarvam and secondary)

- Outbound HTTPS/WSS from the platform's India region to fixed vendor endpoints (AI conversation gateway). No inbound vendor callbacks required for the streaming pipeline (Sarvam). Egress allow-listed by destination; no arbitrary outbound from room servers.
- Provider keys in secret manager, injected at runtime, per environment; never baked into images, never sent to the browser, never logged. Configure provider-side spend/rate limits and usage alerts where available.
- **Timeouts, retries, fallbacks:** bounded connect/read timeouts; no blind retry after partial audio has been emitted (cancel and controlled retry); circuit breakers per provider/route; concurrency caps; static fallback lines; secondary provider route configured before public launch via config/flag.
- **Model/version config:** model IDs (`saaras:v4`, `sarvam-105b-conversations`, `bulbul:v4-flash`, evaluator model) are configuration with pinned IDs where supported; a change is a release with golden/red-team evaluation and rollback. Prompt/template versions are recorded per turn.
- **Latency measurement:** measure from the chosen region to provider endpoints; prefer India/Asia endpoints where available. Provider pricing/rate limits/DPA are **to verify**.

## 5. CI/CD

```mermaid
flowchart LR
    PR["Pull request / push"] --> Paths["Detect changed paths<br/>(monorepo)"]
    Paths --> Web["Web: lint · typecheck · unit ·<br/>build · bundle/asset budgets · e2e subset"]
    Paths --> API["Platform: ruff/mypy · unit ·<br/>contract · integration · migration check"]
    Paths --> RT["Realtime: lint · typecheck · unit ·<br/>room protocol tests · load smoke"]
    Paths --> Shared["Shared/contracts/content:<br/>schema + contract tests · content validation"]
    Web --> Sec["Secret scan · SAST · dependency audit"]
    API --> Sec
    RT --> Sec
    Shared --> Sec
    Sec --> Build["Build images (platform, worker, realtime)<br/>SBOM + scan + sign"]
    Build --> Stage["Deploy staging (immutable images + static prefix)"]
    Stage --> Smoke["Staging smoke · Playwright e2e ·<br/>load sample · prompt red-team on AI changes"]
    Smoke --> Approve{"Release gate<br/>manual approval"}
    Approve -->|"web"| WebDeploy["Atomic static deploy<br/>new prefix + pointer flip; canary"]
    Approve -->|"API/worker"| ApiDeploy["Expand migration → canary →<br/>observe → full rollout"]
    Approve -->|"realtime"| RtDeploy["Start new room processes →<br/>canary room → drain old → roll out"]
    WebDeploy --> Verify["Synthetic checks:<br/>auth · enter · quest · voice · CDN"]
    ApiDeploy --> Verify
    RtDeploy --> Verify
    Verify --> Rollback{"Regression?"}
    Rollback -->|"yes"| Revert["Rollback image / previous static prefix /<br/>disable flag; forward-fix migration"]
    Rollback -->|"no"| Done["Release recorded"]
```

### 5.1 Monorepo paths and required checks

| Path | Pipeline | Required checks (PR) |
|---|---|---|
| `apps/web` | Web CI + preview deploy | ESLint/Prettier, TypeScript strict typecheck, Vitest unit tests, Vite build, bundle-size and per-zone asset budgets, Playwright critical-path e2e (headless WebGL/SwiftShader where feasible), CSP violation check, no-secret bundle scan |
| `services/platform` | Platform CI | Ruff/format, mypy (or pyright), pytest unit + integration with Postgres/Redis containers, OpenAPI schema diff/contract tests, Alembic migration check and upgrade test, AI provider contract tests (fake providers), red-team prompt suite on prompt/AI changes |
| `services/realtime` | Realtime CI | TypeScript build/lint, Vitest unit tests for room logic/movement validation/ticket auth, Colyseus protocol schema tests, headless multi-client smoke (join/move/reconnect), dependency audit |
| `packages/shared` | Shared CI | Build + typecheck, protocol/schema tests; downstream web/realtime consume the same version in the PR |
| `contracts`, `content` | Contract/content CI | JSON Schema/OpenAPI/WS schema validation, backward-compatibility check (breaking change requires major + dual support), content schema/reference validation, localization completeness, quest solvability checks, license/provenance check for assets |
| `infra` | Infra CI | Terraform fmt/validate/plan against each environment (plan reviewed), policy checks, no state files in git, static header/cache rule checks |
| `tests` | Cross-cutting | Contract/integration/e2e/load/security suites where relevant; nightly full suite + load sample |

Changed-path detection keeps PR feedback fast: a docs-only change doesn't rebuild images; a shared contract change triggers web + realtime + platform contract tests.

### 5.2 Build, scan, and artifact policy

- **CI isolation:** builds run in isolated runners with least-privilege tokens (OIDC to registry/cloud where available). Production secrets are never exposed to PR builds; preview/staging credentials are scoped and spend-capped. Forked PRs do not receive secrets and do not deploy.
- **Caching:** cache package manager stores, Python wheels, Docker layers safely (cache keys include lockfiles); keep build times visible; split jobs rather than skipping tests. Static web builds are fast (minutes); container builds are moderate; no heavy native toolchains exist in this architecture.
- **Images:** build once per commit, tag by immutable digest + semver/build metadata; push to a private registry; scan for CVEs (fail on critical/high unless waived), generate CycloneDX SBOM, attach provenance/attestation where the registry supports it, sign images (cosign-style) and verify signature at deploy.
- **Static bundle:** artifact contains hashed files + `release-manifest.json` (file hashes, build metadata, content versions); CI signs/records it; the deploy job uploads and verifies.
- **Retention:** keep the last N release images and static prefixes (e.g., 5 images / 14–30 days of static releases) for rollback; keep debug symbols/source maps privately for error analysis; restrict artifact access.

### 5.3 Web and API deployment strategies

- **Web (static):** immutable prefix upload → verify hashes → atomic pointer flip. No long-lived cache for `index.html`. Canary is optional via a small percentage of users routed to the new prefix (edge routing by cookie/header/random) or by releasing to staging/alpha cohort first; for a single static bundle, cohort/canary is more naturally handled by feature flags inside the app. Rollback = flip pointer back; old API/room protocols must remain compatible for sessions still on the old bundle (dual-support window of at least one release cycle).
- **API/platform:** rolling or canary with at least 2 instances. Health checks and graceful shutdown; deregister from LB, stop accepting new connections, drain in-flight HTTP requests and WebSocket conversations up to a grace period, then exit. New connections go to new instances. Canary one instance/small percentage, compare error rate/latency/AI first-audio, then full. A failed canary is stopped and the previous image remains. Workers roll independently; pause queue consumption during incompatible schema changes.
- **Database migrations:** expand (backward-compatible) migration runs before new app rollout; contract (destructive) runs only after all old app instances are gone. If a migration must be rolled back, prefer a forward-fix migration; keep a tested restore path. App version ↔ schema version compatibility is explicit.
- **Feature flags:** separate deploy from release for zones, languages, quests, AI providers/models, evaluator, human voice, moderation rules, and browser quality tiers. Flags are server-side config/DB (not only env vars) so they can be toggled live; kill switches exist for AI voice, human voice, each AI provider, evaluator, voice moderation, and new content. Client flags are fetched/served but never trusted for authority.

### 5.4 Realtime room rollout (drain and replace)

Rooms are immutable instances; never patch a running room process in place.

1. Start new room processes/version in the pool; they load content version and register as ready.
2. Canary: route new seats for one test/alpha room (or one shard) to the new version; compare tick p95, join success, errors, disconnect rate, patch size.
3. For remaining rooms: mark old room instances as draining (stop new admissions), send an in-game notice ("moving to a new server"), allow in-flight interactions/turns to finish within a grace window, then close connections with a structured code.
4. Clients reconnect or travel to replacement room instances; platform re-reserves seats (or offers an alternative shard); durable progress is in Postgres and unaffected.
5. Roll back by keeping the previous image available and routing new rooms to it; drained rooms cannot be un-drained, but new rooms use the old version. Client protocol compatibility is enforced at join; avoid breaking joins without a dual-support window.

At alpha a short maintenance window with in-game notice is acceptable, but drain still preserves progress and avoids losing active turns where possible.

### 5.5 Static content and asset releases

- App releases and content releases are decoupled: quests/NPCs/localization/zone manifests are validated and activated via content registry flags. New GLB/KTX2/audio assets are uploaded to new content-addressed keys and referenced by new manifests; old assets remain until no active manifest references them (or retention expires).
- Content changes that require new client code (new shader, new component type) require an app release first with backward-compatible content handling; content activation follows the app rollout.
- Rollback: deactivate the content version/flag (instant) and/or point to the previous manifest; assets are immutable so no cache purge is needed for old keys.
- Quest/evaluator/prompt changes are treated as content+AI releases: golden-set evaluation, red-team suite, staged activation to alpha cohort, then production.

### 5.6 Rollback summary

| Change | Rollback mechanism | Caveats |
|---|---|---|
| Static web | Flip pointer to previous release prefix | Old bundle must still be API/room compatible |
| API/worker image | Redeploy previous image digest; stop canary | Schema must remain backward-compatible; forward-fix DB |
| DB migration | Forward-fix migration; or PITR restore for catastrophic cases | Not all migrations are trivially reversible; test restores |
| Realtime image | Route new rooms to previous image; drain new rooms | Existing rooms on old version unaffected until drained |
| Content/quest/language | Disable flag/activate previous content version | Cached manifests may need no-store pointer update |
| AI model/prompt | Switch route/flag to previous model/prompt version; provider fallback | Vendor model deprecation is outside our control; pin IDs |
| Feature (voice, provider) | Kill switch flag | Client should show degraded state, not crash |

## 6. Observability and Alerting

### 6.1 Instrumentation

- **OpenTelemetry** in platform, workers, realtime rooms, and browser client telemetry where practical (OTLP/HTTP or vendor SDK, consent-aware). One trace per API request and per conversation turn: STT → context → LLM → TTS spans with provider, model ID, latency, status, token/character/audio usage, and pseudonymous conversation/turn IDs. No transcript content, prompts, audio, or tokens in span attributes.
- **Metrics:** RED (rate, errors, duration) for APIs; realtime (players per room/shard, seat reservations, tick p50/p95/p99, patch bytes/sec, disconnects, reconnect success/time, room process CPU/memory, allocation/drain times); AI (first-audio p50/p95, STT final latency, LLM TTFT, TTS TTFB, provider errors/rate limits/timeouts, fallback rate, active conversations, evaluator acceptance/fallback, queue depth, spend); DB (connections, slow queries, locks, replication lag, disk, backup/PITR status); Redis (memory, evictions, latency, failovers); CDN (cache hit ratio, origin errors, egress, asset load failures); LiveKit (join success, participant minutes, connection quality, token issuance errors, webhook lag); moderation (reports per 1k voice hours, queue depth/age, time to first action, repeat offenders); cost (spend per hour/day by feature/language/provider, cost per completed quest/session/active user).
- **Logs:** structured JSON with timestamp, level, service, environment, release, request/trace ID, pseudonymous account/player ID where needed, error code. No tokens, cookies, audio, prompts, transcripts, emails. Centralized with role access and retention.
- **Browser telemetry (RUM):** consent-aware and minimized: client errors/crash-free sessions, WebGPU vs WebGL2 path, GPU/quality tier buckets, FPS/frame-time bands, load times (app shell, zone manifest, chunk), CDN asset failures/retries, WebSocket disconnect/reconnect reasons, microphone permission outcomes, voice join failures, CSP violations (metadata only), network RTT bucket. No always-on detailed hardware fingerprint, no content, no tokens. Sampling and batching; respect Do Not Track/consent where required. Use a first-party endpoint or a configured OTLP endpoint; allow-list in CSP `connect-src`.

### 6.2 Dashboards

1. **Player experience:** enter success/error mix, time to enter, zone load times, CDN asset load failures, browser compatibility/fallback rates, WebGPU vs WebGL2 distribution, client FPS tiers, crashes/refresh rate, disconnect/reconnect success.
2. **Realtime/multiplayer:** players per shard/zone, seat utilization, soft/hard cap hits, room tick p50/p95 per instance, patch size/bandwidth, allocation and drain times, reconnect/travel failures, room process CPU/memory, error/close-code breakdown.
3. **AI conversation:** first-audio p50/p95 by language/provider, stage latency breakdown (STT final, LLM TTFT, TTS TTFB), STT empty/unclear rate, evaluator acceptance/fallback, prompt-injection/safety flags, active conversations, queue depth, provider error/timeout/rate-limit rates.
4. **Quality/content:** quest funnel (accept → objectives → complete), retry/hint/abandon rate by language/band, quest version regression, content validation failures, localization coverage.
5. **Cost:** AI spend by provider/feature/language, cost per completed quest/session/active user, TTS cache hit, CDN egress and cache hit ratio, room utilization (idle capacity), DB/Redis spend, LiveKit participant minutes, observability ingestion.
6. **Safety/moderation:** reports per 1k voice hours, open queue by priority, time to first action, repeat offenders, evidence access audit, sanctions/appeals.
7. **Voice:** LiveKit join success, token issuance errors, participant minutes, disconnect/quality metrics, publish permission denials (sanction/consent gates).

### 6.3 Alerts (initial hypotheses, tune with data)

| Alert | Condition | Severity | Action |
|---|---|---|---|
| API error budget burn | 5xx/error rate above threshold for 5–10 min | SEV2 | Check recent deploy, depend on DB/Redis/provider, rollback if regression |
| API latency SLO breach | p95 above target for 10–15 min | SEV2 | Scale/investigate DB/provider |
| AI first-audio p95 breach | p95 > target (e.g., 4.5 s) for 10–15 min | SEV2 | Check provider latency/status, circuit breaker, route fallback |
| AI provider outage/rate limit | Circuit open/error spike for a provider | SEV2 | Auto-fallback/static lines; page if primary and prolonged |
| AI spend anomaly | Spend rate above plan/guard by X% or sudden spike | SEV2 | Spend guard may auto-throttle; review quotas/abuse |
| Room tick degradation | p95 above budget or room unhealthy | SEV1/2 | Drain/replace room, check CPU/GC/network |
| Room capacity exhaustion | No healthy spare, allocation failure, high cap utilization | SEV2 | Open new room process/shard, show alternative shards |
| WebSocket/reconnect failure spike | Join or reconnect success below target | SEV2 | Check LB/WAF, room health, Redis registry |
| CDN/asset load failure | 4xx/5xx or cache hit drop above threshold | SEV2 | Check origin bucket/CDN config, purge/rollback pointer |
| DB health | Primary down, replication lag, disk/connections high, backup/PITR failed | SEV1/2 | Failover/scale, restore test, incident |
| Redis health | Evictions, memory, failover, latency | SEV2 | Fail-closed admissions check, scale/reconcile |
| LiveKit health | Token issuance/join failure spike, webhook lag | SEV2/3 | Disable voice cohort? Voice is optional; check vendor status |
| Moderation backlog | High-priority reports older than SLA | SEV2/3 | Escalate to on-call moderator |
| Security | Auth anomaly, ticket replay spike, CSP/secret hit, unusual evidence access | SEV1/2 | See [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) incident process |
| Cost guard | Monthly/daily projected spend above plan | SEV2/3 | Throttle/quota review, notify owner |

Alert routing: on-call pager for SEV1/SEV2, chat/ticket for SEV3. Every alert links to a runbook (section 9). Alert fatigue is managed by tuning thresholds after the first weeks of alpha data; page only on actionable symptoms.

## 7. Scaling Plan and Triggers

| Stage | Users (hypothesis) | Topology | Triggers to move up |
|---|---|---|---|
| **Closed alpha** | 100–300 registered; 20–50 peak concurrent | 1 India region; 2 small platform instances; 1 worker; managed PG/Redis HA; 1 shard (station) + spare room capacity; LiveKit Cloud; staging separate | Sustained API CPU > 70% or WS connection limits; p95 latency breach; more than 1 shard needed; room tick near budget |
| **Public v1 (India)** | Hundreds–low thousands concurrent | 1 region; 3+ API/gateway instances or split AI gateway; workers scaled; several shards/zone room pools with autoscaling + spares; read replica if reporting competes; maybe 2+ zones; LiveKit Cloud scaled | Zone cap frequent; allocation latency high; API/WS saturated; provider quotas/cost require routing/secondary; CDN origin load; DB CPU/IO |
| **Regional expansion (later)** | Meaningful users outside India or residency requirement | Multiple regions; data residency/sharding design; regional realtime/API replicas; global CDN; routing by region; multi-region AI/voice endpoints | Latency from target region, regulatory requirement, or product expansion |
| **Orchestration upgrade** | Many room processes/services, frequent drains/rollouts | Managed autoscaling container service → Kubernetes/Agones or managed game-fleet orchestration; per-room routing registry | Manual allocation/drain becomes a bottleneck; node failures/capacity mismatches cost real money; multiple services need independent autoscaling |

Do not adopt Kubernetes prematurely. Concrete triggers:

- **Add API instances:** CPU > 65–70% sustained, memory > 75%, active WebSocket conversations approaching tested per-instance limits, or new-conversation latency above target.
- **Split the AI conversation gateway from FastAPI:** WebSocket/audio load or AI deploy cadence disrupts REST/scaling, or connection count makes a single image risky to restart. Use the same modules/contract; do not rewrite unless profiling shows Python transport is the bottleneck (then a Node/Go hot gateway only).
- **Add Postgres read replica:** analytical/support queries cause primary CPU/IO pressure, or reporting needs isolation; not just because user count grew.
- **Redis scale:** memory/throughput beyond one HA instance, eviction pressure, or need to isolate admission-critical keys from cache/queue keys; Redis Cluster only when justified.
- **Add room processes/shards:** soft cap utilization > ~70%, tick p95 near budget, allocation failures, or players waiting for a healthy room. Scale by adding shards/rooms, not by exceeding tested per-room capacity.
- **LiveKit scaling:** participant minutes/peak CCU grow; negotiate plan or evaluate self-hosted SFU only with measured media/ops need.
- **CDN:** cache hit ratio drop, origin egress cost, or asset load failure; tune caching/compression/chunking before adding providers.
- **Secondary AI provider:** before public launch regardless of traffic (launch readiness trigger).
- **Multi-region:** a meaningful share of players outside India with poor latency, a regulatory/data-residency requirement, or regional demand. Durable data residency/sharding must be designed first; do not blindly multi-master Postgres.

## 8. Cost Model

All figures are **planning envelopes and unit-economics inputs, not quotes, forecasts, or vendor price claims**. Actual costs depend on the chosen cloud provider, negotiated AI/LiveKit rates, instance sizes, storage/egress, AI usage per turn, and voice adoption. Replace with real prices and spike measurements in Phase 1/2.

### 8.1 Cost drivers and reduction levers

| Area | Driver | Reduction levers |
|---|---|---|
| **CDN / static egress** | App bundle + GLB/KTX2/audio bytes × requests × cache miss ratio; India/global egress rates | Aggressive chunking/LOD/KTX2/Meshopt, Brotli, immutable caching, preload budgets, zone chunk reuse, watch hotlinking, negotiate CDN commitment |
| **API compute** | Instance hours × size; active WebSocket conversations; TLS at LB | Small instances at pilot, right-size, autoscale on real metrics, split gateway only when needed, efficient logging/GC, avoid per-request external calls |
| **Workers** | Instance hours; cleanup/rollup/export jobs | Batch/schedule off-peak, idempotent pipelines, one replica at alpha, Postgres-based queue |
| **Realtime room compute** | Room processes × hours × CPU/RAM; idle shards/spares | Right-size Node processes, bin-pack rooms, warm spare sizing, turn off empty zones, shard consolidation, test capacity at 24/40/60 |
| **PostgreSQL** | HA instance size, storage, backups/PITR retention, replicas | Right-size, retention policy, partition/prune high-volume tables (transcripts/telemetry separate from core), replica only when needed |
| **Redis** | HA memory, connections, persistence | TTL discipline, no large blobs, separate cache vs critical keys, right-size |
| **Object storage** | Stored assets + versions + backups + private exports/evidence; lifecycle | Content-addressed dedupe, old release expiry, lifecycle rules, retention limits, compression |
| **AI conversation** | STT audio seconds, LLM input/output tokens, TTS characters/minutes, evaluator calls, retries, voice activity | Push-to-talk + VAD, short NPC replies, prompt/context minimization, TTS caching of static lines, cheaper evaluator model, quotas/budgets, avoid retries on partial output, batching where safe |
| **LiveKit human voice** | Participant minutes, peak CCU, E2EE/admin/moderator features, region | Opt-in, proximity ranges (subscribe only nearby), party/private rooms, negotiate plan, self-host only if measured |
| **Observability** | Log/trace/metric ingestion + retention; RUM sampling | Sampling/tail sampling, retention tiers, no high-cardinality/PII labels, aggregate cost metrics, avoid logging payloads |
| **Moderation** | Reviewer hours (people, not infra), tooling | Risk-based queue, reporter context, automation for prioritization, clear escalation |
| **Build/CI** | Runner minutes, artifact storage, registry | Path-filtered pipelines, caching, artifact retention |
| **Licenses/assets** | One-time purchases + custom work | See [ASSET_STRATEGY.md](ASSET_STRATEGY.md); buy reusable web-ready kits, track licenses |

### 8.2 Example envelopes (hypotheses only)

| Stage | Monthly infra envelope (USD, excluding staff/assets/one-time) | Notes |
|---|---|---|
| Local/dev | $0–$50 | Mostly local; tiny staging |
| Closed alpha (20–50 peak concurrent, 1–2 zones) | ~$400–$2,500 | Managed PG/Redis + 2 small API instances + worker + 1–3 room processes + CDN + LiveKit Cloud + AI usage; AI can dominate at heavy usage; observability adds a tier |
| Public v1 India (hundreds–low thousands concurrent, depending on DAU and voice adoption) | ~$3,000–$20,000+ | Drawn by AI minutes/tokens, LiveKit participant minutes, CDN egress, room fleet (including idle spare capacity), DB/Redis, observability; model with real usage data |
| AI per active user | Measure per turn in the Phase 4 spike | Set daily minutes/turn budget so cost per active user is predictable; keep retry/evaluator margin |

Envelope sanity checks (illustrative, to replace with real numbers): if AI cost per NPC turn is c_turn and a DAU does T turns/day, monthly AI cost ≈ DAU × 30 × T × c_turn. Room compute ≈ room-process-hours × hourly rate; idle spare capacity can be 30–50% overhead at alpha and is the second easiest budget leak after AI. CDN ≈ bytes per first/cold load × new sessions + revalidation/chunk loads, divided by cache hit efficiency; asset weight discipline matters more than CDN price at pilot.

At alpha, review cost dashboards weekly. Set spend alerts and feature flags to throttle dynamic AI turns/voice before they become a surprise. AI and idle room capacity are the two areas most likely to exceed plan.

### 8.3 Unit-economics inputs to measure before launch

- **Cost per active hour:** (API + room + DB/Redis + CDN + AI + voice + observability for an hour) ÷ active player-hours in that hour.
- **Cost per completed quest:** total AI + compute attributable to a quest instance ÷ quests completed (include failed/abandoned attempts and retries).
- **Cost per voice minute:** STT seconds + LLM tokens + TTS characters/seconds + evaluator + retries for one minute of NPC conversation; separate human-voice minute (LiveKit) from AI voice minute.
- **CDN GB delivered:** app + assets per cold/warm session; cache hit ratio; egress per 1,000 sessions.
- **Room-hour:** room process cost per hour ÷ average players per room-hour; include spare/idle capacity amortization.
- **Voice opt-in rate / minutes per DAU** (human and AI separately), turns per conversation, average NPC reply length, evaluator calls per turn, TTS cache hit rate, retry/fallback rates.
- **Content/asset amortization** per zone and per language; payment/take-rate assumptions if monetized (business model is an open product decision).

## 9. Runbooks and Operational Readiness

Document and rehearse these before closed alpha. Each runbook lists triggers, first 15 minutes, communication, rollback/verification, and owner. Every runbook has a linked dashboard and alert.

| Runbook | Key steps |
|---|---|
| **Deploy (web/API/worker/room)** | Pre-checks (CI green, gate approved, DB migration compatible, on-call aware); deploy canary → observe errors/latency/first-audio → full rollout; verify synthetic checks; record release and flags |
| **Rollback** | Identify last-known-good image/static prefix/content version; flip pointer/redeploy digest; drain new rooms/route to old image; disable offending flag; verify synthetic journeys; notify |
| **Room drain and replace** | Mark room draining; in-game notice; stop new joins/conversations; wait grace; close with structured code; platform re-reserves seats/reconnects clients; confirm replacement room healthy; verify no duplicate/ghost players |
| **AI provider outage/latency** | Confirm circuit/status; switch route/secondary provider if available; rely on static fallback lines/retry UI; verify quest progress not corrupted; monitor spend/errors; communicate degraded AI if prolonged; post-incident review |
| **LiveKit outage** | Disable/limit voice token issuance (feature flag), show "voice unavailable"; confirm rooms/NPC AI/gameplay continue; check vendor status; restore when healthy; notify affected voice users |
| **Database failover/restore** | Confirm managed failover if automatic; for restore: declare incident, pause writes if needed, restore PITR to a new instance, verify integrity, repoint connection strings/secrets, reconcile sessions/outbox/seats, validate synthetic flow, postmortem. Target RTO/RPO documented and tested |
| **Redis loss/failover** | New admissions fail closed with retryable errors; confirm failover/recovery; reconcile seats/capacity from active sessions/room heartbeats; rebuild leaderboards from Postgres; verify rate limits/circuit state; monitor |
| **CDN origin issues** | Check origin bucket/CDN config/credentials; serve previous release prefix; verify CSP/header rules; monitor cache hit/4xx/5xx; invalidate only if necessary (prefer new prefix); communicate load failures |
| **Traffic spike/connection storm** | Edge rate limits/WAF; scale API/room pool; open new shards/rooms; shed new admissions with clear "busy, try another shard"; protect DB/Redis; watch AI quotas/cost; post-incident capacity review |
| **Moderation emergency** | Triage by severity; apply temporary voice/chat controls and global kill switch for the affected surface if needed; preserve minimal evidence per policy; escalate to on-call/legal; player comms; review automation rules |
| **Account/data deletion or export** | Verify request/identity; run job; verify deletion across DB/object storage/Redis/exports and document backup expiry; or deliver encrypted export with short-lived link; handle legal hold; record completion |
| **Credential leak** | Rotate affected keys/secrets; revoke sessions/tokens/voice tokens as needed; audit access/logs; block egress if required; notify security/legal per policy; post-incident review |
| **Evidence/private bucket access issue** | Lock down bucket/IAM/presigned URLs; preserve audit logs; assess exposure; rotate credentials; notify per policy; post-incident review |
| **Capacity exhaustion (no room/spare)** | Open new room process/shard if possible; if provider/cloud limit, show alternative shards/waitlist; prevent over-cap; communicate; follow up with capacity plan |

Also required before alpha: on-call rotation/contacts and escalation path, severity matrix, status page/player communication templates, maintenance window process, access review cadence (quarterly), dependency patch cadence, and a tabletop exercise for at least AI provider outage, DB restore, connection storm, and credential leak.

### 9.1 Backup, DR, and objectives (targets)

| Item | Target (to validate) | Mechanism |
|---|---|---|
| PostgreSQL RPO | Near zero for committed transactions (e.g., < 1–5 min) | Synchronous/HA standby + WAL/PITR; verify failover behavior with provider |
| PostgreSQL RTO | e.g., < 1 hour for failover; < 4 hours for PITR restore (test) | Managed HA, tested restore runbook, IaC for replacement instance |
| Redis RPO/RTO | Ephemeral; seconds–minutes acceptable; loss handled fail-closed | HA + persistence; rebuildable state; runbook |
| Object storage durability | Provider durability + versioning/lifecycle; evidence/export retention | Separate buckets, lifecycle, restore test sample |
| Static assets | Rebuildable from CI artifacts + bucket versioning; RTO minutes | Immutable release prefixes, keep last N builds, CDN rollback |
| Room state | Ephemeral; loss affects in-flight positions/turns only | Durable progress in Postgres; clients reconnect/respawn |
| Config/IaC | Recoverable from Git + Terraform state (locked remote backend) | Remote state with locking, backup, break-glass procedure |
| DR test | Restore test before alpha and quarterly; tabletop before alpha | Recorded runbook, measured times |

## 10. Pre-Launch Checklist and Open Infrastructure Decisions

### 10.1 Pre-launch operational checklist

- [ ] Cloud provider and India region chosen; managed services (Postgres HA/PITR, Redis HA, object storage, container service) provisioned via Terraform; cost budget and spend alerts configured.
- [ ] Remote Terraform state with locking/backups; CI/CD production credentials scoped with protected environments and approvals; least-privilege workload identities.
- [ ] DNS/TLS/WAF/rate limits; separate hostnames for play/API/assets/room/voice; HSTS only on production; CORS/CSP/header rules verified at edge.
- [ ] CDN + public asset bucket with private origin access, atomic release prefixes, `index.html` no-cache, `assets/*` immutable; rollback flip tested; asset load tested from India.
- [ ] Private bucket for evidence/exports with block-public, encryption, lifecycle, presigned URL policy, access audit.
- [ ] Platform image builds reproducibly (pinned deps, non-root), health/readiness endpoints, graceful shutdown/drain tested; canary + rollback tested; migration expand/contract process tested.
- [ ] Worker deployment/process for cleanup/rollups/exports; idempotency and locking verified.
- [ ] Realtime room image builds reproducibly; room start/health/tick tests pass; ticket auth/origin checks verified; drain/kick/replace flow tested with multi-client smoke; spare capacity configured; capacity numbers recorded from load tests (24/40/60 players).
- [ ] Managed Postgres backups/PITR enabled and restore tested; Redis HA/failover tested; connection pooling sized.
- [ ] LiveKit project (Cloud or self-hosted) configured: token issuance, room isolation, admin moderation API, webhooks signed/verified, recording/egress/transcription disabled, kill switch tested.
- [ ] AI primary/secondary routes, circuit breakers, quotas, budgets, static fallbacks, pinned model IDs, prompt/template versions, red-team/golden suites pass; provider DPAs and no-training/retention terms verified.
- [ ] Observability live: OTel traces span API → AI → quest; dashboards for API/realtime/AI/CDN/LiveKit/moderation/cost; alerts routed to on-call with runbooks; browser RUM consent-aware and sampled.
- [ ] Security: CSP/Trusted Types/COOP/CORS/CSRF/cookie flags verified in staging and production e2e; secret scan clean; dependency/SBOM artifacts produced; external penetration test done or scheduled with findings triaged; vulnerability disclosure contact published.
- [ ] Runbooks written and tabletop exercised (AI outage, DB restore, connection storm, credential leak, moderation surge); on-call schedule, escalation, status templates ready.
- [ ] Content/quests/languages activated for alpha cohort; quest completion end-to-end verified in each launch language; aurora/asset budgets within limits.
- [ ] Privacy/legal launch gates signed off by counsel: DPDP notices/consent, age policy, voice recording/evidence position, vendor DPAs/subprocessors, retention schedule, grievance contact, deletion/export workflow tested.
- [ ] Load/abuse/security tests passed at alpha target with recorded numbers; cost per active hour/quest/voice minute baselines measured.

### 10.2 Open infrastructure decisions

1. **Cloud provider and India region:** choose based on managed Postgres/Redis, container service/WebSocket support, CDN edge presence, LiveKit/vendor latency, data residency, DDoS protection, cost. Do not assume a provider in architecture docs.
2. **Realtime hosting shape:** managed container service vs small VMs with Docker at pilot; room registry/control-plane implementation (small room-manager service vs direct registry calls); keep the internal API stable.
3. **Observability backend:** managed OTel-compatible service vs self-hosted Grafana/Loki/Tempo/Prometheus; decide by budget/ops capacity and data-residency review.
4. **LiveKit Cloud vs self-hosted SFU:** pilot default Cloud; validate India latency, pricing, DPA, recording-off; self-host only with measured need/ops strength.
5. **Secondary AI provider selection** and routing policy (cost/latency/quality thresholds); contract and region review.
6. **CDN provider and asset delivery details:** edge function support for CSP nonce/pointer routing, Brotli/pre-compressed assets, India POP performance, pricing model; signed-URL/token protection for large assets if hotlinking appears.
7. **Postgres/Redis sizing and retention:** exact instance sizes, backup/PITR retention, read replica timing, partitioning of high-volume tables (transcripts/telemetry separate schema or store).
8. **Private room capacity pool** and whether private rooms share public shard room processes or get separate isolated rooms (cost vs fairness/isolation).
9. **Analytics/RUM vendor vs self-hosted:** privacy/consent posture, sampling, data residency; first-party endpoint recommended.
10. **Domain/account portal/branding:** hostnames, cookie scoping, whether a separate account portal exists, support/help center, status page.
11. **Exact alpha capacity numbers and cost envelopes** after the Phase 2 visual/perf and Phase 4 Sarvam spikes; all current caps are hypotheses.
12. **CI/CD platform and runner topology:** path-filtered monorepo pipeline, registry, signing/provenance support, preview deploy mechanism, protected production environments.

### 10.3 Open questions that affect deployment (not blocking architecture)

- Expected DAU/concurrent player curve for the first public months (drives room pool, DB size, cost envelope).
- AI turn volume per active hour, average NPC reply length, and voice opt-in rate (drives AI/LiveKit cost).
- Whether human voice is enabled at alpha or v1, and for which cohorts (drives LiveKit plan and moderation staffing).
- Zone/language release cadence (drives content pipeline, CDN asset weight, room shards).
- Business model and payment provider (adds billing infrastructure, entitlements, tax/PCI scope).
- Whether any feature requires cross-origin isolation/SAB (would require COOP/COEP/CORP and asset CORS changes).

## 11. Sources

- Three.js / WebGPU / Vite: https://threejs.org/docs/#api/en/renderers/WebGPURenderer · https://vite.dev/
- Colyseus docs: https://docs.colyseus.io/
- Rapier: https://rapier.rs/docs/
- FastAPI: https://fastapi.tiangolo.com/
- LiveKit docs: https://docs.livekit.io/
- Sarvam docs: https://docs.sarvam.ai/
- OpenTelemetry: https://opentelemetry.io/docs/
- India DPDP Act 2023 (India Code/MeitY): https://www.indiacode.nic.in/ · https://www.meity.gov.in/
- Full research register: [SOURCES.md](SOURCES.md)
