import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'About · STM Live Transit',
  description: 'Architecture and integration guide for STM Live Transit.',
};

export default function AboutPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <h1 className="text-3xl font-extrabold text-stm-blue">About STM Live Transit</h1>

      <section>
        <h2 className="text-xl font-bold mb-3">Architecture</h2>
        <div className="bg-gray-900 text-gray-100 rounded-xl p-5 font-mono text-sm leading-6">
          <pre>{`Claude / ChatGPT / Any AI
        │
        │  MCP (JSON-RPC 2.0)
        ▼
   ┌──────────┐
   │  MCP     │  apps/mcp  (port 3002)
   │  Server  │  Transports: stdio | sse | http
   └────┬─────┘
        │  HTTP
        ▼
   ┌──────────┐
   │  REST    │  apps/api  (port 3001)
   │  API     │  Redis cache · Rate limiting
   └────┬─────┘
        │  Protobuf / HTTP
        ▼
   ┌──────────┐
   │  STM     │  GTFS-Realtime feeds
   │  GTFS-RT │  vehiclePositions · tripUpdates
   └──────────┘

   ┌──────────┐
   │  Web     │  apps/web  (port 3000)
   │  Frontend│  Next.js 14 · Leaflet · Tailwind
   └──────────┘`}</pre>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold mb-3">Data Source</h2>
        <p className="text-gray-600 text-sm leading-7">
          Live data is sourced from the{' '}
          <a
            href="https://www.stm.info/en/about/developers"
            className="underline text-stm-blue"
            target="_blank"
            rel="noopener noreferrer"
          >
            STM Open Data portal
          </a>{' '}
          using GTFS-Realtime protobuf feeds. Vehicle positions refresh every
          ~10 seconds; arrival predictions are sourced from the trip-updates feed.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-bold mb-3">MCP Tools</h2>
        <div className="space-y-4">
          {[
            {
              name: 'get_live_bus_positions',
              args: '{ route?: string }',
              returns: 'GeoJSON FeatureCollection',
              desc: 'Fetch real-time positions of all active buses, optionally filtered by route.',
            },
            {
              name: 'get_next_arrivals',
              args: '{ stop_id: string }',
              returns: 'ArrivalResponse',
              desc: 'Upcoming arrival predictions at a specific STM stop.',
            },
            {
              name: 'generate_live_map_link',
              args: '{ route?: string }',
              returns: '{ url: string }',
              desc: 'Generate a shareable link to this map, optionally scoped to a route.',
            },
          ].map((tool) => (
            <div
              key={tool.name}
              className="border border-gray-200 rounded-lg p-4"
            >
              <code className="text-stm-blue font-bold">{tool.name}</code>
              <p className="text-xs text-gray-500 font-mono mt-1">
                Args: {tool.args} · Returns: {tool.returns}
              </p>
              <p className="text-sm text-gray-600 mt-1">{tool.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold mb-3">Open Source</h2>
        <p className="text-gray-600 text-sm">
          Built with{' '}
          <a href="https://modelcontextprotocol.io" className="underline text-stm-blue" target="_blank" rel="noopener noreferrer">
            Model Context Protocol
          </a>
          ,{' '}
          <a href="https://nextjs.org" className="underline text-stm-blue" target="_blank" rel="noopener noreferrer">
            Next.js
          </a>
          , and{' '}
          <a href="https://leafletjs.com" className="underline text-stm-blue" target="_blank" rel="noopener noreferrer">
            Leaflet
          </a>
          . Uses GTFS-Realtime protocol buffers for live feed decoding.
        </p>
      </section>
    </div>
  );
}
