# Deploying to Railway

Railway supports pnpm monorepos natively. Deploy each service as a separate
Railway service pointing at the same repository root.

---

## Prerequisites

1. [Railway account](https://railway.app)
2. Railway CLI: `npm i -g @railway/cli` then `railway login`

---

## 1. Create a new Railway project

```bash
railway init --name stm-mcp-app
```

---

## 2. Add a Redis service

In the Railway dashboard → New → Database → Redis.
Copy the `REDIS_URL` connection string for use below.

---

## 3. Deploy the REST API

```bash
# From repo root
railway up --service api \
  --environment production

# Set env vars
railway variables set \
  STM_API_KEY=<your_key> \
  STM_API_BASE_URL=https://api.stm.info/pub/od/gtfs-rt/ic/v2 \
  REDIS_URL=<from_step_2> \
  NODE_ENV=production \
  --service api
```

Railway auto-detects the Dockerfile at `apps/api/Dockerfile`.

Set the **Root Directory** to the repository root (not `apps/api`).
Set the **Start Command** to the default (uses CMD in Dockerfile).

After deployment, copy the generated public URL, e.g.
`https://stm-api.up.railway.app`.

---

## 4. Deploy the MCP Server

```bash
railway up --service mcp --environment production

railway variables set \
  MCP_TRANSPORT=http \
  API_URL=https://stm-api.up.railway.app \
  WEB_URL=https://stm-web.up.railway.app \
  NODE_ENV=production \
  --service mcp
```

Railway auto-detects `apps/mcp/Dockerfile`.

After deployment, note the MCP service URL, e.g.
`https://stm-mcp.up.railway.app`.

---

## 5. Deploy the Web Frontend

The web app is best deployed to Vercel (see `vercel.json`). If you prefer
Railway:

```bash
railway up --service web --environment production

railway variables set \
  NEXT_PUBLIC_API_URL=https://stm-api.up.railway.app \
  API_URL=https://stm-api.up.railway.app \
  --service web
```

For Railway deployments, override the build command to:
```
cd apps/web && pnpm build
```
and start command to:
```
cd apps/web && pnpm start
```

---

## 6. Health checks

| Service | URL                                         |
|---------|---------------------------------------------|
| API     | `GET https://stm-api.up.railway.app/api/health` |
| MCP     | `GET https://stm-mcp.up.railway.app/health`     |

---

## Environment variable reference

| Variable              | Required for | Description                              |
|-----------------------|-------------|------------------------------------------|
| `STM_API_KEY`         | api         | STM open-data API key                    |
| `STM_API_BASE_URL`    | api         | Defaults to STM prod URL                 |
| `REDIS_URL`           | api         | ioredis connection string                |
| `API_PORT`            | api         | Port (Railway injects `PORT` too)        |
| `MCP_TRANSPORT`       | mcp         | `http` \| `sse` \| `stdio`              |
| `MCP_PORT`            | mcp         | Port for HTTP/SSE mode                   |
| `API_URL`             | mcp         | REST API base URL                        |
| `WEB_URL`             | mcp         | Web frontend base URL (for map links)    |
| `NEXT_PUBLIC_API_URL` | web         | Browser-visible API URL                  |
