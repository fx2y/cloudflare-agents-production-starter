# Cloudflare Agents Production Starter

Reference architecture and starter kit for stateful serverless AI agents on **Cloudflare Durable Objects**, combining embedded SQLite storage, WebSocket/HTTP agent communication, Model Context Protocol (MCP) tool servers, Human-in-the-Loop (HITL) intervention flows, an OAuth 2.1 / JWT authentication gateway, and `workerd`-backed testing.

## Architecture Overview

Each agent runs as a Cloudflare Durable Object with three guarantees: globally addressable identity, durable state across requests, and single-threaded serial execution per instance.

### Core Patterns

- **Two-Tiered State (`this.state` + `this.sql`)**
  - **Reactive UI State (`this.state`)**: Small, volatile state updated atomically via the command pattern and synced to clients over WebSockets (`useAgent` / `useCommandAgent`).
  - **Embedded SQLite (`this.sql`)**: Per-instance, zero-latency SQLite database for chat transcripts, document storage, and versioned schema migrations (`MigratingAgent`, `HistoryAgent`, `ChatHistoryAgent`).
- **Digital Twin + Ephemeral Task Topology**
  - Long-lived orchestrators (`SupervisorAgent`) keep their event loop responsive by delegating heavy or long-running jobs to short-lived `WorkerAgent` instances rather than blocking canonical state.
- **Canonical RAG Workflow (`RAGAgent`)**
  - Treats per-agent SQLite as the source of truth for full document text and Cloudflare Vectorize (`VECTOR_DB`) as a rebuildable semantic index storing SQL row IDs in metadata.
- **Authentication Gateway (`src/index.ts`, `src/auth-handler.ts`)**
  - Enforces authentication in the Hono entrypoint Worker before requests reach any Durable Object, combining JWT/Bearer middleware on `/api/secure/*` with an OAuth 2.1 provider (`@cloudflare/workers-oauth-provider`) for MCP endpoints.
- **Model Context Protocol (MCP) Tools**
  - Exposes stateful tools over SSE/WebSocket via `McpAgent`, `SecureMcpAgent`, and `OAuthMcpWrapper` (`@modelcontextprotocol/sdk`).
- **Human-in-the-Loop (HITL) Intervention (`HITLAgent`)**
  - Pauses high-risk operations in `pending_review`, issues short-lived HS256 JWT intervention URLs (`jose`), and resumes, overrides, or aborts over a live WebSocket session.
- **Autonomous Scheduling & Resilience**
  - Durable delayed and cron-based execution via `this.schedule` (`ReminderAgent`, `ScheduleManagerAgent`, `OnboardingAgent`).
  - Migration-failure locking (`InstanceLockedError` returning HTTP 503), exponential backoff retries, circuit breaking (`ResilientChatAgent`), and recovery operations (`AdminAgent`).
- **Structured Observability (`src/utils/StructuredLogger.ts`, `src/utils/logger.ts`)**
  - Propagates `x-trace-id` at the Worker boundary and emits JSON logs containing `timestamp`, `agentClass`, `agentId`, `traceId`, `eventType`, `level`, `message`, and `data` for Cloudflare Logpush export.

## Repository Layout

```text
src/
  index.ts            Hono Worker entrypoint, auth gateway, routing, and error boundary
  auth-handler.ts     OAuth 2.1 login and discovery HTML handlers
  types.ts            WorkerEnv bindings and shared request/response types
  agents/             Durable Object agent implementations (state, RAG, MCP, HITL, resilience)
  adapters/           External service adapters
  client/             Typed HTTP/WebSocket client helpers
  hooks/ & ui/        React hooks and UI components (Chat, Counter, Intervention)
  workflows/          Cloudflare Workflows examples (EmailWorkflow)
  utils/              Structured logger, retry helpers, and typed errors
test/
  unit/               Isolated unit tests for agent classes, security, and error handling
  integration/        Multi-agent routing, recovery, HTTP, and WebSocket tests
  e2e/                End-to-end resilience and workflow tests
  *.spec.ts           Contract and workerd-oriented specifications
scripts/
  validate-config.js  Validates wrangler.jsonc bindings, SQLite migrations, and secret hygiene
  register-agents.js  Agent registration helper
```

## Quick Start

### Prerequisites

- Node.js 20+
- Cloudflare account and `wrangler` (for remote deployment)

### Install and Validate

```bash
git clone https://github.com/fx2y/cloudflare-agents-production-starter.git
cd cloudflare-agents-production-starter
npm ci
npm run validate
```

### Local Development

```bash
# Run the Worker and Durable Objects locally via Wrangler
npm run dev

# Or run the interactive demo frontend
npm run dev:demo
```

The Worker listens on `http://localhost:8787`. For local secrets, create a git-ignored `.dev.vars` file:

```dotenv
JWT_SECRET="local-dev-jwt-secret"
VALID_BEARER_TOKEN="local-dev-bearer-token"
INTERVENTION_JWT_SECRET="local-dev-hitl-secret"
GITHUB_API_TOKEN=""
```

### Testing

Unit, integration, and E2E suites run with Vitest, and `vitest.config.mts` provides a `@cloudflare/vitest-pool-workers` configuration for running stateful tests inside the `workerd` runtime:

```bash
# Typecheck
npx tsc --noEmit

# Run Vitest unit/spec suite
npm run test:unit

# Run unit + integration + e2e suites
npm run test:all

# Run inside Cloudflare workerd runtime via vitest-pool-workers
npx vitest run --config vitest.config.mts
```

### Deployment

Configure production secrets via Wrangler (never commit secrets) and deploy:

```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put INTERVENTION_JWT_SECRET
npm run deploy
```

## License

[MIT](./LICENSE)
