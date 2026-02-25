/**
 * MCP Server entry point
 *
 * Supports three transport modes, selected via MCP_TRANSPORT:
 *
 *   stdio  – Spawned as a subprocess by Claude Desktop / Claude Code.
 *            Communication over stdin/stdout.
 *
 *   sse    – HTTP server exposing:
 *              GET  /sse      → Server-Sent Events channel (legacy MCP HTTP)
 *              POST /messages → Client → server JSON-RPC messages
 *            Compatible with Claude Desktop (HTTP config) and most MCP clients.
 *
 *   http   – HTTP server exposing:
 *              POST /mcp     → Streamable HTTP transport (MCP spec §6.3)
 *            Compatible with ChatGPT Actions, newer MCP clients.
 *            (default)
 */

import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { createMcpServer } from './server';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import crypto from 'crypto';

const TRANSPORT = (process.env.MCP_TRANSPORT ?? 'http') as 'stdio' | 'sse' | 'http';
const PORT = parseInt(process.env.MCP_PORT ?? '3002', 10);

// ── STDIO ─────────────────────────────────────────────────────────────────

async function startStdio(): Promise<void> {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Use stderr for logging so stdout stays clean for the MCP protocol
  process.stderr.write('[MCP] Running in STDIO mode\n');
}

// ── SSE HTTP (legacy) ─────────────────────────────────────────────────────

async function startSseHttp(): Promise<void> {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // sessionId → { server, transport } map for active SSE connections
  const sessions = new Map<string, { server: Server; transport: SSEServerTransport }>();

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', transport: 'sse', version: '1.0.0' });
  });

  // Client opens an SSE channel; the session ID is appended as a query param
  // so the matching POST /messages request can be routed correctly.
  app.get('/sse', async (req, res) => {
    const sessionId = crypto.randomUUID();
    const transport = new SSEServerTransport(`/messages?sessionId=${sessionId}`, res);
    const server = createMcpServer();

    sessions.set(sessionId, { server, transport });

    await server.connect(transport);

    req.on('close', () => {
      sessions.delete(sessionId);
    });
  });

  // Client posts JSON-RPC messages here; routed to the matching SSE transport
  app.post('/messages', async (req, res) => {
    const sessionId = req.query['sessionId'] as string | undefined;
    if (!sessionId) {
      res.status(400).json({ error: 'Missing sessionId query parameter' });
      return;
    }

    const session = sessions.get(sessionId);
    if (!session) {
      res.status(404).json({ error: `Session "${sessionId}" not found` });
      return;
    }

    await session.transport.handlePostMessage(req, res);
  });

  app.listen(PORT, () => {
    console.log(`[MCP] SSE server running on http://localhost:${PORT}`);
    console.log(`[MCP] SSE endpoint:      GET  http://localhost:${PORT}/sse`);
    console.log(`[MCP] Message endpoint:  POST http://localhost:${PORT}/messages`);
  });
}

// ── Streamable HTTP (current spec) ────────────────────────────────────────

async function startStreamableHttp(): Promise<void> {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // Stateful session store: sessionId → { server, transport }
  const sessions = new Map<
    string,
    { server: Server; transport: StreamableHTTPServerTransport }
  >();

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      transport: 'streamable-http',
      version: '1.0.0',
      activeSessions: sessions.size,
    });
  });

  // Single endpoint for all MCP communication per spec §6.3
  app.post('/mcp', async (req, res) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;

    // ── Resume existing session ────────────────────────────────────
    if (sessionId && sessions.has(sessionId)) {
      const { transport } = sessions.get(sessionId)!;
      await transport.handleRequest(req, res, req.body);
      return;
    }

    // ── Reject non-initialize requests without a session ──────────
    if (sessionId && !sessions.has(sessionId)) {
      res.status(404).json({ error: `Session "${sessionId}" not found or expired.` });
      return;
    }

    // ── New session (must be an initialize request) ────────────────
    if (!isInitializeRequest(req.body)) {
      res.status(400).json({
        error: 'First request must be an MCP initialize request.',
      });
      return;
    }

    const newSessionId = crypto.randomUUID();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => newSessionId,
      onsessioninitialized: (id) => {
        sessions.set(id, { server, transport });
      },
    });

    const server = createMcpServer();
    await server.connect(transport);

    transport.onclose = () => {
      sessions.delete(newSessionId);
    };

    await transport.handleRequest(req, res, req.body);
  });

  // DELETE /mcp — optional explicit session termination
  app.delete('/mcp', async (req, res) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (sessionId && sessions.has(sessionId)) {
      const { server } = sessions.get(sessionId)!;
      await server.close();
      sessions.delete(sessionId);
      res.status(204).end();
    } else {
      res.status(404).json({ error: 'Session not found' });
    }
  });

  app.listen(PORT, () => {
    console.log(`[MCP] Streamable HTTP server running on http://localhost:${PORT}`);
    console.log(`[MCP] MCP endpoint:  POST http://localhost:${PORT}/mcp`);
    console.log(`[MCP] Health check:  GET  http://localhost:${PORT}/health`);
  });
}

// ── Boot ─────────────────────────────────────────────────────────────────

switch (TRANSPORT) {
  case 'stdio':
    startStdio().catch((err) => {
      process.stderr.write(`[MCP] Fatal: ${err}\n`);
      process.exit(1);
    });
    break;
  case 'sse':
    startSseHttp().catch((err) => {
      console.error('[MCP] Fatal:', err);
      process.exit(1);
    });
    break;
  case 'http':
  default:
    startStreamableHttp().catch((err) => {
      console.error('[MCP] Fatal:', err);
      process.exit(1);
    });
}
