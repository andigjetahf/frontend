/** @type {import('next').NextConfig} */
const authServiceInternalUrl = (
  process.env.AUTH_SERVICE_INTERNAL_URL || 'http://192.168.200.11:4000'
).replace(/\/+$/, '');

const backendInternalUrl = (
  process.env.BACKEND_INTERNAL_URL || 'http://192.168.200.13:5000'
).replace(/\/+$/, '');

const bankInternalUrl = (
  process.env.BANK_INTERNAL_URL || 'http://192.168.200.17:5060'
).replace(/\/+$/, '');

const siaInternalUrl = (
  process.env.SIA_INTERNAL_URL || 'http://192.168.200.16:5070'
).replace(/\/+$/, '');

const nextConfig = {
  output: 'standalone',
  experimental: {
    // Allow up to 120s for proxied backend requests (e.g. Docker spawn / start)
    proxyTimeout: 120_000,
  },
  env: {
    NEXT_PUBLIC_AUTH_SERVICE_URL: process.env.NEXT_PUBLIC_AUTH_SERVICE_URL || '',
    NEXT_PUBLIC_BACKEND_URL: process.env.NEXT_PUBLIC_BACKEND_URL || '',
    NEXT_PUBLIC_CTF_DOMAIN: process.env.NEXT_PUBLIC_CTF_DOMAIN || 'ctf.andigjeta.com',
  },
  async rewrites() {
    return [
      {
        source: '/api/auth/:path*',
        destination: `${authServiceInternalUrl}/api/auth/:path*`,
      },
      {
        source: '/api/bank/:path*',
        destination: `${bankInternalUrl}/api/bank/:path*`,
      },
      {
        source: '/api/sia/:path*',
        destination: `${siaInternalUrl}/api/sia/:path*`,
      },
      {
        source: '/api/:path*',
        destination: `${backendInternalUrl}/api/:path*`,
      },
    ];
  },
};
module.exports = nextConfig;
