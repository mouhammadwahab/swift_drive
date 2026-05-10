/** @type {import('next').NextConfig} */
/**
 * BACKEND_API_URL must be the server origin only, e.g. http://localhost:6000
 * (with or without a trailing /api — we normalize so rewrites never become /api/api/...).
 *
 * Optional (admin dashboard live analytics): set NEXT_PUBLIC_SOCKET_URL to the same HTTP origin
 * as the API host (no /api), e.g. http://localhost:6000 — used by socket.io-client.
 * NEXT_PUBLIC_BACKEND_URL may be used as a fallback (origin without /api).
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
  // reactCompiler: true,  // Disabled due to babel-plugin-react-compiler dependency

  // API rewrites to proxy backend requests
  async rewrites() {
    const api = backendApiPrefix();
    return {
      beforeFiles: [
        {
          source: '/api/:path*',
          destination: `${api}/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
