/**
 * MCP Tool Definitions
 *
 * Each tool is described with a JSON Schema–compliant `inputSchema`.
 * The `handler` receives validated arguments and must return an MCP
 * `CallToolResult` (array of content blocks).
 *
 * All external I/O goes through the REST API so this server stays
 * stateless and horizontally scalable.
 */

import axios from 'axios';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type {
  GetLiveBusPositionsArgs,
  GetNextArrivalsArgs,
  GenerateLiveMapLinkArgs,
  GetServiceAlertsArgs,
} from '@stm-mcp/types';

// ── Config ─────────────────────────────────────────────────────────────────

const API_URL = process.env.API_URL ?? 'http://localhost:3001';
const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3000';

const http = axios.create({
  baseURL: API_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

// ── Types ──────────────────────────────────────────────────────────────────

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

// Re-export the SDK type so handlers and server.ts share the same definition
export type { CallToolResult };

// ── Tool registry ──────────────────────────────────────────────────────────

export const toolDefinitions: ToolDefinition[] = [
  {
    name: 'get_live_bus_positions',
    description:
      'Retrieve real-time bus positions from the STM (Société de transport de Montréal) ' +
      'network as a GeoJSON FeatureCollection. Each feature represents one vehicle and ' +
      'includes its coordinates, route ID, bearing, and speed.',
    inputSchema: {
      type: 'object',
      properties: {
        route: {
          type: 'string',
          description:
            'Optional STM route ID to filter results (e.g. "80" for Parc Ave bus, ' +
            '"24" for Sherbrooke). Omit to receive all active vehicles.',
        },
      },
      required: [],
    },
  },
  {
    name: 'get_next_arrivals',
    description:
      'Get upcoming bus arrivals at a specific STM stop, ordered by arrival time. ' +
      'Returns trip ID, route ID, scheduled arrival/departure times, and delay in seconds.',
    inputSchema: {
      type: 'object',
      properties: {
        stop_id: {
          type: 'string',
          description:
            'The STM stop identifier, e.g. "51543". ' +
            'Stop IDs can be found on the STM website or GTFS static feed.',
        },
      },
      required: ['stop_id'],
    },
  },
  {
    name: 'generate_live_map_link',
    description:
      'Generate a shareable URL to the live transit map, optionally pre-filtered ' +
      'to a specific route.',
    inputSchema: {
      type: 'object',
      properties: {
        route: {
          type: 'string',
          description:
            'Optional route ID to show on the map. ' +
            'If omitted, the link shows all active vehicles.',
        },
      },
      required: [],
    },
  },
  {
    name: 'get_service_alerts',
    description:
      'Get current STM service alerts and disruption messages from the État du Service API. ' +
      'Returns active alerts for all lines, including metro, bus, and train services. ' +
      'Use this to check for delays, service interruptions, or planned work.',
    inputSchema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['metro', 'bus', 'train'],
          description:
            'Optional transport mode filter. ' +
            'One of "metro", "bus", or "train". ' +
            'Omit to receive alerts for all modes.',
        },
      },
      required: [],
    },
  },
];

// ── Handlers ───────────────────────────────────────────────────────────────

export async function handleGetLiveBusPositions(
  args: GetLiveBusPositionsArgs,
): Promise<CallToolResult> {
  const params = new URLSearchParams();
  if (args.route) params.set('route', args.route);

  const url = `/api/positions${params.toString() ? '?' + params.toString() : ''}`;
  const response = await http.get(url);

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(response.data, null, 2),
      },
    ],
  };
}

export async function handleGetNextArrivals(
  args: GetNextArrivalsArgs,
): Promise<CallToolResult> {
  if (!args.stop_id?.trim()) {
    return {
      content: [{ type: 'text', text: 'Error: stop_id is required and cannot be empty.' }],
      isError: true,
    };
  }

  const response = await http.get(`/api/arrivals?stopId=${encodeURIComponent(args.stop_id)}`);

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(response.data, null, 2),
      },
    ],
  };
}

export async function handleGenerateLiveMapLink(
  args: GenerateLiveMapLinkArgs,
): Promise<CallToolResult> {
  const params = new URLSearchParams();
  if (args.route) params.set('route', args.route);

  const url = `${WEB_URL}/map${params.toString() ? '?' + params.toString() : ''}`;

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({ url }, null, 2),
      },
    ],
  };
}

export async function handleGetServiceAlerts(
  args: GetServiceAlertsArgs,
): Promise<CallToolResult> {
  const params = new URLSearchParams();
  if (args.type) params.set('type', args.type);

  const url = `/api/alerts${params.toString() ? '?' + params.toString() : ''}`;
  const response = await http.get(url);

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(response.data, null, 2),
      },
    ],
  };
}
