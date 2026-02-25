import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      {/* Hero */}
      <section className="text-center mb-16">
        <div className="text-6xl mb-4">🚌</div>
        <h1 className="text-4xl sm:text-5xl font-extrabold text-stm-blue mb-4">
          STM Live Transit
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto mb-8">
          Real-time bus positions and arrival predictions for Montréal&apos;s public
          transit network, powered by GTFS-Realtime.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            href="/map"
            className="inline-flex items-center gap-2 bg-stm-blue text-white font-semibold px-6 py-3 rounded-lg hover:bg-stm-blue-dark transition-colors shadow-sm"
          >
            Open Live Map →
          </Link>
          <Link
            href="/about"
            className="inline-flex items-center gap-2 border border-gray-300 text-gray-700 font-semibold px-6 py-3 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Learn More
          </Link>
        </div>
      </section>

      {/* Feature cards */}
      <section className="grid sm:grid-cols-3 gap-6 mb-16">
        {[
          {
            icon: '📍',
            title: 'Live Positions',
            desc: 'Vehicle positions updated every 10 seconds from GTFS-RT feeds.',
          },
          {
            icon: '⏱️',
            title: 'Next Arrivals',
            desc: 'Real-time predictions with delay information for any STM stop.',
          },
          {
            icon: '🤖',
            title: 'AI-Ready MCP',
            desc: 'Ask ChatGPT or Claude about live transit via the MCP server.',
          },
        ].map(({ icon, title, desc }) => (
          <div
            key={title}
            className="bg-stm-blue-light border border-blue-100 rounded-xl p-6 text-center"
          >
            <div className="text-3xl mb-3">{icon}</div>
            <h2 className="font-bold text-stm-blue mb-2">{title}</h2>
            <p className="text-sm text-gray-600">{desc}</p>
          </div>
        ))}
      </section>

      {/* Quick API reference */}
      <section className="bg-gray-900 text-gray-100 rounded-xl p-6">
        <h2 className="font-bold text-lg mb-4 text-white">REST API Quick Reference</h2>
        <div className="space-y-2 text-sm font-mono">
          <div>
            <span className="text-green-400">GET</span>{' '}
            <span className="text-yellow-300">/api/positions</span>
            <span className="text-gray-400">               → GeoJSON FeatureCollection</span>
          </div>
          <div>
            <span className="text-green-400">GET</span>{' '}
            <span className="text-yellow-300">/api/positions?route=80</span>
            <span className="text-gray-400">      → Filter by route</span>
          </div>
          <div>
            <span className="text-green-400">GET</span>{' '}
            <span className="text-yellow-300">/api/arrivals?stopId=51543</span>
            <span className="text-gray-400"> → Next arrivals</span>
          </div>
          <div>
            <span className="text-green-400">GET</span>{' '}
            <span className="text-yellow-300">/api/health</span>
            <span className="text-gray-400">                  → Health check</span>
          </div>
        </div>
      </section>
    </div>
  );
}
