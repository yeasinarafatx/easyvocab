/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  compress: true,
  poweredByHeader: false,
  turbopack: {
    root: __dirname,
  },
  allowedDevOrigins: ['*.trycloudflare.com', '192.168.0.100', '192.168.0.101', '192.168.0.102'],
  async headers() {
    return [
      {
        source: '/(icons|logos|sounds|og|favicon|app-icons)/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
