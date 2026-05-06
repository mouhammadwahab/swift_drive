/** @type {import('next').NextConfig} */
/**
 * BACKEND_API_URL: origin only (http://localhost:6000) or …/api — both work after normalize.
 */
function backendApiPrefix() {
  let base = (process.env.BACKEND_API_URL || 'http://localhost:6000').trim();
  base = base.replace(/\/+$/, '');
  while (base.endsWith('/api')) {
    base = base.slice(0, -4).replace(/\/+$/, '');
  }
  return `${base}/api`;
}

const nextConfig = {
  reactCompiler: true,

  // Proxies to SwiftDrive backend only when no matching App Router `app/api/**/route`.
  // (`beforeFiles` would run before the filesystem and swallowed Next-local routes like `/api/auth/set-session`.)
  async rewrites() {
    const api = backendApiPrefix();
    return {
      afterFiles: [
        {
          source: '/api/:path*',
          destination: `${api}/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
