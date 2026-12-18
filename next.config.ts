import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    const apiPort = process.env.API_PORT || '3001'
    return [
      {
        source: '/api/owners/:path*',
        destination: `http://127.0.0.1:${apiPort}/api/owners/:path*`,
      },
      {
        source: '/api/managers/:path*',
        destination: `http://127.0.0.1:${apiPort}/api/managers/:path*`,
      },
      {
        source: '/api/admin/:path*',
        destination: `http://127.0.0.1:${apiPort}/api/admin/:path*`,
      },
      {
        source: '/api/farms/:farmId/images/:imageId',
        destination: `http://127.0.0.1:${apiPort}/api/owners/farms/:farmId/images/:imageId`,
      },
      {
        source: '/api/farms/:id/images',
        destination: `http://127.0.0.1:${apiPort}/api/owners/farms/:id/images`,
      },
    ]
  },
}

export default nextConfig
