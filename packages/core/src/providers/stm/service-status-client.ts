import axios, { AxiosError } from 'axios';
import type { ServiceAlert, ServiceAlertsResponse, STMProviderConfig } from '@stm-mcp/types';

/**
 * Base URL for the STM État du Service API.
 * Distinct from the GTFS-RT base URL — different product / path.
 * Swagger: /pub/od/i3/v2/messages  →  GET /etatservice
 */
const SERVICE_STATUS_URL =
  'https://api.stm.info/pub/od/i3/v2/messages/etatservice';

const DEFAULT_TIMEOUT_MS = 10_000;

// ── Raw API shape (undocumented schema, inferred from STM portal) ──────────

interface RawMessage {
  Header?: string;
  Text?: string;
  Priority?: number;
  Type?: string;
}

interface RawLine {
  id?: string;
  name?: string;
  short_name?: string;
  type?: string;
  messages?: RawMessage[];
  // Some versions nest under a different key
  Messages?: RawMessage[];
}

interface RawServiceResponse {
  Lines?: RawLine[];
  lines?: RawLine[];
  // Fallback: the API may return an array directly
  [key: string]: unknown;
}

// ── Client ────────────────────────────────────────────────────────────────

/**
 * HTTP client for the STM État du Service (service alerts) API.
 *
 * The API returns JSON (not protobuf) and uses the same `apiKey` header
 * as the GTFS-RT feeds.
 */
export class ServiceStatusClient {
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(config: STMProviderConfig) {
    this.apiKey = config.apiKey;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  /**
   * Fetches current service alerts for all STM lines/modes.
   *
   * @param type  Optional filter: "metro" | "bus" | "train"
   */
  async fetchServiceAlerts(type?: string): Promise<ServiceAlertsResponse> {
    let raw: RawServiceResponse;

    try {
      const response = await axios.get<RawServiceResponse>(SERVICE_STATUS_URL, {
        headers: {
          apiKey: this.apiKey,
          Accept: 'application/json',
        },
        timeout: this.timeoutMs,
      });
      raw = response.data;
    } catch (err) {
      const axiosError = err as AxiosError;
      if (axiosError.isAxiosError) {
        const status = axiosError.response?.status;
        if (status === 401 || status === 403) {
          throw new Error(
            `STM API authentication failed (${status}). Check STM_API_KEY.`,
          );
        }
        if (status === 429) {
          throw new Error('STM API rate limit exceeded.');
        }
        throw new Error(`STM Service Status request failed: ${axiosError.message}`);
      }
      throw err;
    }

    // Normalise — the API may use "Lines" or "lines"
    const lines: RawLine[] = raw.Lines ?? raw.lines ?? [];

    const alerts: ServiceAlert[] = lines
      .filter((line): line is RawLine & { id: string } => typeof line.id === 'string')
      .filter((line) => !type || line.type?.toLowerCase() === type.toLowerCase())
      .map((line) => ({
        id: line.id,
        name: line.name,
        short_name: line.short_name,
        type: line.type,
        messages: (line.messages ?? line.Messages ?? []).map((m) => ({
          Header: m.Header,
          Text: m.Text,
          Priority: m.Priority,
          Type: m.Type,
        })),
      }));

    return {
      alerts,
      fetchedAt: Math.floor(Date.now() / 1000),
    };
  }
}
