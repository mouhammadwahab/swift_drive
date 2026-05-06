/** @type {import('next').NextConfig} */
/**
 * BACKEND_API_URL must be the server origin only, e.g. http://localhost:6000
 * (with or without a trailing /api — we normalize so rewrites never become /api/api/...).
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
