/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@stm-mcp/types'],

  // Allow the web app to call the local API in development
  async rewrites() {
    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    return [
      {
        source: '/api/:path*',
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
