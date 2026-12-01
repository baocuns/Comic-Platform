import type { NextConfig } from 'next';

const configuredApiUrl = process.env.API_URL?.trim();
const isLocalPlaceholder =
  !!configuredApiUrl &&
  /^https?:\/\/(localhost|127\.0\.0\.1):4000(\/|$)/i.test(configuredApiUrl) &&
  process.env.USE_EXTERNAL_API !== 'true';
const apiOrigin = configuredApiUrl && !isLocalPlaceholder ? configuredApiUrl.replace(/\/$/, '') : '';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['shared'],
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: [
    '192.168.1.*',
    '*.local',
    'localhost:3000',
    '*.run.app',
    '*.trycloudflare.com',
    '*.loca.lt',
    '*.ngrok-free.app',
    '*.ngrok.io',
  ],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      ...(apiOrigin
        ? [
            {
              source: '/v1/:path*',
              destination: `${apiOrigin}/v1/:path*`,
            },
            {
              source: '/uploads/:path*',
              destination: `${apiOrigin}/uploads/:path*`,
            },
          ]
        : []),
      {
        source: '/@:username',
        destination: '/user/:username',
      },
    ];
  },
};

export default nextConfig;
