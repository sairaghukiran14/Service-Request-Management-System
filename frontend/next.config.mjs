/**
 * Next.js configuration.
 *
 * The rewrite forwards every /api/* call from the browser to the Express backend
 * (BACKEND_URL). The browser therefore only ever talks to this site, so no CORS
 * setup is needed and the Authorization header passes straight through.
 */

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Proxy /api/* to the backend. BACKEND_URL defaults to the local dev server.
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL || "http://localhost:5001";
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  reactStrictMode: false,
};

export default nextConfig;
