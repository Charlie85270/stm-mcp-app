/**
 * MCP Server factory
 *
 * Creates and configures a fully-specified MCP Server instance using the
 * official @modelcontextprotocol/sdk.
 *
 * Transport is NOT coupled here – the caller (index.ts) connects the server
 * to the chosen transport (stdio, SSE, or Streamable HTTP).
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { AxiosError } from 'axios';
import {
  handleGenerateLiveMapLink,
  handleGetLiveBusPositions,
  handleGetNextArrivals,
  handleGetServiceAlerts,
  toolDefinitions,
} from './tools';
import type {
  GenerateLiveMapLinkArgs,
  GetLiveBusPositionsArgs,
  GetNextArrivalsArgs,
  GetServiceAlertsArgs,
} from '@stm-mcp/types';

export function createMcpServer(): Server {
  const server = new Server(
    {
      name: 'stm-transit-mcp',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  // ── Tool discovery ─────────────────────────────────────────────────────────
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toolDefinitions,
  }));

  // ── Tool invocation ────────────────────────────────────────────────────────
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: rawArgs } = request.params;
    const args = (rawArgs ?? {}) as Record<string, unknown>;

    try {
      switch (name) {
        case 'get_live_bus_positions':
          return await handleGetLiveBusPositions(args as GetLiveBusPositionsArgs);

        case 'get_next_arrivals':
          return await handleGetNextArrivals(args as unknown as GetNextArrivalsArgs);

        case 'generate_live_map_link':
          return await handleGenerateLiveMapLink(args as GenerateLiveMapLinkArgs);

        case 'get_service_alerts':
          return await handleGetServiceAlerts(args as GetServiceAlertsArgs);

        default:
          throw new McpError(
            ErrorCode.MethodNotFound,
            `Unknown tool: "${name}"`,
          );
      }
    } catch (err) {
      // Re-throw MCP errors unchanged
      if (err instanceof McpError) throw err;

      // Map Axios errors to descriptive MCP errors
      if (err instanceof AxiosError) {
        const status = err.response?.status;
        if (status === 404) {
          throw new McpError(
            ErrorCode.InvalidParams,
            `API resource not found. Check that the REST API is running at ${process.env.API_URL}.`,
          );
        }
        if (status === 502 || status === 503) {
          throw new McpError(
            ErrorCode.InternalError,
            `Upstream STM API is unavailable (HTTP ${status}).`,
          );
        }
        throw new McpError(
          ErrorCode.InternalError,
          `API request failed: ${err.message}`,
        );
      }

      throw new McpError(
        ErrorCode.InternalError,
        `Tool execution failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  });

  return server;
}
