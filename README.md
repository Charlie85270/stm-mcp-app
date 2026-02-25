# STM Live Transit — MCP + REST API + Next.js

A **production-ready monorepo** that exposes Montreal STM real-time transit data through a standards-compliant [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server, a REST API, and a live map frontend.

Works with **any MCP-compatible AI client**: Claude, ChatGPT, Claude Code, open-source agents.

```
┌───────────────────────────────────────┐
│        AI Clients (any vendor)        │
│  Claude · ChatGPT · Claude Code · ... │
└───────────────┬───────────────────────┘
                │ MCP JSON-RPC 2.0
                ▼
        ┌───────────────┐
        │   MCP Server  │ apps/mcp  :3002
        │  stdio|sse|http│
        └───────┬───────┘
                │ REST
                ▼
        ┌───────────────┐
        │   REST API    │ apps/api  :3001
        │ Redis cache   │
        └───────┬───────┘
                │ GTFS-RT protobuf
                ▼
        ┌───────────────┐
        │   STM GTFS-RT │ api.stm.info
        └───────────────┘

        ┌───────────────┐
        │  Next.js Web  │ apps/web  :3000
        │  Live Map     │
        └───────────────┘
```

---

## Table of Contents

1. [Monorepo structure](#structure)
2. [Prerequisites](#prerequisites)
3. [Local development](#local-dev)
4. [Connect to Claude Desktop](#connect-claude-desktop)
5. [Connect to Claude Code (STDIO)](#connect-claude-code)
6. [Connect to ChatGPT](#connect-chatgpt)
7. [REST API reference](#api-reference)
8. [MCP tools reference](#mcp-tools)
9. [Deployment](#deployment)

---

## Structure {#structure}

```
stm-mcp-app/
├── apps/
│   ├── api/          Node.js + Express REST API
│   ├── mcp/          MCP server (stdio | sse | http)
│   └── web/          Next.js 14 frontend
├── packages/
│   ├── core/         TransitProvider abstraction + STM implementation
│   └── types/        Shared TypeScript types
├── deploy/
│   └── railway.md    Railway deployment guide
├── turbo.json
├── pnpm-workspace.yaml
└── .env.example
```

---

## Prerequisites {#prerequisites}

| Tool | Version |
|------|---------|
| Node.js | ≥ 20 |
| pnpm | 9 |
| Redis | ≥ 7 |
| STM API key | Free from [stm.info/developers](https://www.stm.info/en/about/developers) |

Install pnpm if needed:
```bash
npm install -g pnpm@9
```

---

## Local Development {#local-dev}

### 1. Clone and install

```bash
git clone <repo-url> stm-mcp-app
cd stm-mcp-app
pnpm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env and set STM_API_KEY
```

For each app, copy its own `.env.example`:
```bash
cp apps/api/.env.example apps/api/.env
cp apps/mcp/.env.example apps/mcp/.env
cp apps/web/.env.local.example apps/web/.env.local
# Edit each file as needed
```

### 3. Start Redis

```bash
# Docker (recommended)
docker run -d --name redis -p 6379:6379 redis:7-alpine

# Or via Homebrew on macOS
brew services start redis
```

### 4. Build packages then start all services

```bash
# Build shared packages
pnpm --filter @stm-mcp/types build
pnpm --filter @stm-mcp/core build

# Start all apps in parallel
pnpm dev
```

Or start individually:
```bash
# Terminal 1 — REST API (port 3001)
pnpm --filter @stm-mcp/api dev

# Terminal 2 — MCP server (port 3002, HTTP mode)
pnpm --filter @stm-mcp/mcp dev

# Terminal 3 — Next.js frontend (port 3000)
pnpm --filter @stm-mcp/web dev
```

### 5. Verify

```bash
# API health
curl http://localhost:3001/api/health

# Live positions (GeoJSON)
curl http://localhost:3001/api/positions | jq '.features | length'

# Next arrivals at stop 51543
curl "http://localhost:3001/api/arrivals?stopId=51543"

# MCP health
curl http://localhost:3002/health
```

Open the map: <http://localhost:3000/map>

---

## Connect to Claude Desktop {#connect-claude-desktop}

Claude Desktop can connect using either **STDIO** (recommended for local) or **SSE HTTP**.

### Option A — STDIO (recommended)

Build the MCP server first:
```bash
pnpm --filter @stm-mcp/types build && pnpm --filter @stm-mcp/mcp build
```

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS):

```json
{
  "mcpServers": {
    "stm-transit": {
      "command": "node",
      "args": ["/absolute/path/to/stm-mcp-app/apps/mcp/dist/index.js"],
      "env": {
        "MCP_TRANSPORT": "stdio",
        "API_URL": "http://localhost:3001",
        "WEB_URL": "http://localhost:3000"
      }
    }
  }
}
```

Restart Claude Desktop. The STM tools will appear in the tool panel.

### Option B — SSE HTTP

Start the MCP server in SSE mode:
```bash
MCP_TRANSPORT=sse MCP_PORT=3002 pnpm --filter @stm-mcp/mcp dev
```

In `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "stm-transit": {
      "url": "http://localhost:3002/sse"
    }
  }
}
```

---

## Connect to Claude Code {#connect-claude-code}

Claude Code uses STDIO transport. Add the server to your project's MCP config:

```bash
# From the repo root
claude mcp add stm-transit -- \
  node apps/mcp/dist/index.js

# With env vars
claude mcp add stm-transit \
  -e MCP_TRANSPORT=stdio \
  -e API_URL=http://localhost:3001 \
  -e WEB_URL=http://localhost:3000 \
  -- node /absolute/path/to/apps/mcp/dist/index.js
```

Or add to `.mcp.json` in your project root:
```json
{
  "mcpServers": {
    "stm-transit": {
      "command": "node",
      "args": ["apps/mcp/dist/index.js"],
      "env": {
        "MCP_TRANSPORT": "stdio",
        "API_URL": "http://localhost:3001"
      }
    }
  }
}
```

Then use it in conversation:
```
> What buses are currently on route 80?
> When is the next bus at stop 51543?
> Show me the live map link for route 24.
```

---

## Connect to ChatGPT {#connect-chatgpt}

ChatGPT uses the **Streamable HTTP** transport (MCP spec §6.3).

1. Deploy the MCP server to a public URL (see [Deployment](#deployment)).
2. In the ChatGPT plugin / GPT builder settings, add a new action:
   - **URL**: `https://your-mcp-server.railway.app/mcp`
   - **Authentication**: None (or add bearer token via `Authorization` header middleware)
3. Import the OpenAPI schema or paste the tool descriptions.

> **Note:** ChatGPT may require HTTPS and a publicly reachable URL.
> Local testing is possible via `ngrok http 3002` or similar tunnels.

---

## REST API Reference {#api-reference}

Base URL: `http://localhost:3001` (dev) or your deployed URL.

### `GET /api/positions`

Returns all live vehicle positions as a [GeoJSON FeatureCollection](https://geojson.org/).
Results cached for **5 seconds** in Redis.

| Query param | Type | Description |
|-------------|------|-------------|
| `route` | string? | Filter by route ID (e.g. `80`, `24`) |

**Response:**
```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [-73.567, 45.501] },
      "properties": {
        "vehicleId": "STM-1234",
        "routeId": "80",
        "tripId": "trip_abc",
        "bearing": 270,
        "speed": 8.3,
        "timestamp": 1708000000
      }
    }
  ]
}
```

---

### `GET /api/arrivals`

Returns upcoming arrivals at a stop, sorted soonest-first.
Results cached for **10 seconds** in Redis.

| Query param | Type | Description |
|-------------|------|-------------|
| `stopId` | string | **Required.** STM stop identifier |

**Response:**
```json
{
  "stopId": "51543",
  "fetchedAt": 1708000000,
  "arrivals": [
    {
      "tripId": "trip_abc",
      "routeId": "80",
      "stopId": "51543",
      "arrivalTime": 1708000120,
      "departureTime": 1708000130,
      "delay": 60
    }
  ]
}
```

---

### `GET /api/health`

```json
{
  "status": "ok",
  "version": "1.0.0",
  "uptime": 3600,
  "checks": { "redis": "ok" }
}
```

---

## MCP Tools Reference {#mcp-tools}

### `get_live_bus_positions`

```json
{
  "name": "get_live_bus_positions",
  "arguments": { "route": "80" }
}
```
Returns a GeoJSON FeatureCollection.

### `get_next_arrivals`

```json
{
  "name": "get_next_arrivals",
  "arguments": { "stop_id": "51543" }
}
```
Returns `{ stopId, arrivals[], fetchedAt }`.

### `generate_live_map_link`

```json
{
  "name": "generate_live_map_link",
  "arguments": { "route": "80" }
}
```
Returns `{ "url": "https://your-web-app/map?route=80" }`.

---

## Deployment {#deployment}

### Vercel (Web frontend)

```bash
# From repo root
npx vercel --cwd apps/web

# Set env vars
vercel env add NEXT_PUBLIC_API_URL production
```

Or import the repo in the Vercel dashboard; `apps/web/vercel.json` handles the rest.

### Railway (API + MCP)

See [`deploy/railway.md`](./deploy/railway.md) for step-by-step instructions.

### Docker Compose (local full-stack)

```yaml
# docker-compose.yml (add to repo root)
version: '3.9'
services:
  redis:
    image: redis:7-alpine
    ports: ['6379:6379']

  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    environment:
      STM_API_KEY: ${STM_API_KEY}
      REDIS_URL: redis://redis:6379
      API_PORT: 3001
    ports: ['3001:3001']
    depends_on: [redis]

  mcp:
    build:
      context: .
      dockerfile: apps/mcp/Dockerfile
    environment:
      MCP_TRANSPORT: http
      API_URL: http://api:3001
      WEB_URL: http://localhost:3000
      MCP_PORT: 3002
    ports: ['3002:3002']
    depends_on: [api]
```

```bash
docker compose up --build
```

---

## Adding a New Transit Provider

1. Implement `TransitProvider` in `packages/core/src/providers/<agency>/`:

```typescript
export class TTCProvider implements TransitProvider {
  getProviderName() { return 'TTC – Toronto Transit Commission'; }
  async getVehiclePositions(route?: string) { /* ... */ }
  async getArrivals(stopId: string) { /* ... */ }
}
```

2. Export it from `packages/core/src/index.ts`.
3. Instantiate it in `apps/api/src/routes/` alongside the STM provider,
   using a `?agency=ttc` query param to route requests.

The MCP server and frontend require no changes — they consume the REST API.

---

## License

MIT
