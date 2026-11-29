import type { NextConfig } from "next";
import withBundleAnalyzer from '@next/bundle-analyzer';

const port = process.env.PORT ? String(process.env.PORT) : '';
const isDev = process.env.NODE_ENV === 'development';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: !isDev,

  reactStrictMode: false,

  experimental: {
    staleTimes: {
      dynamic: 0,
      static: 30,
    },
    optimizePackageImports: ['framer-motion', 'axios', '@types/*'],
    serverActions: {
      bodySizeLimit: '10mb',
    },
    proxyClientMaxBodySize: '10mb',
  },

  turbopack: {},

  distDir: process.env.NEXT_DIST_DIR || '.next',

  // VPS: skip tsc (already ran locally). Keeps the 4GB droplet from dying mid-build.
  typescript: {
    ignoreBuildErrors: process.env.EROGRAM_SKIP_TYPECHECK === '1',
  },

  serverExternalPackages: ['@ffmpeg-installer/ffmpeg', 'fluent-ffmpeg', 'sharp'],

  webpack: (config) => {
    return config;
  },

  images: {
    formats: ['image/webp', 'image/avif'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000, // 1 year - SEO: long cache for stable image URLs
    remotePatterns: [
      // Local development
      { protocol: 'http', hostname: 'localhost', pathname: '/**' },
      { protocol: 'https', hostname: 'localhost', pathname: '/**' },
      { protocol: 'http', hostname: '127.0.0.1', pathname: '/**' },
      { protocol: 'https', hostname: '127.0.0.1', pathname: '/**' },
      {
        protocol: 'https',
        hostname: 'images.pexels.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.erogramx.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'erogramx.com',
        pathname: '/**',
      },
      // OnlyFans CDN thumbnails (used for creator avatars/images pulled from OF)
      {
        protocol: 'https',
        hostname: '*.onlyfans.com',
        pathname: '/**',
      },
      // Cloudflare R2 public bucket (current + any future buckets)
      {
        protocol: 'https',
        hostname: 'pub-5800916b33a845e4b67e2d5be553c1e3.r2.dev',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.r2.dev',
        pathname: '/**',
      },
    ],
  },


  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'erogram.pro' }],
        destination: 'https://erogramx.com/:path*',
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.erogram.pro' }],
        destination: 'https://erogramx.com/:path*',
        permanent: true,
      },
      {
        source: '/groups/page',
        destination: '/groups',
        permanent: true,
      },
      {
        source: '/groups/page/',
        destination: '/groups',
        permanent: true,
      },
      // Removed Brazilian-Portuguese group pages. Old links go to the groups list.
      ...[
        '/lesbicas-gostosas-3',
        '/lesbicas-gostosas-2',
        '/lesbica-brasileira',
        '/mulheres-lesbicas',
        '/amigas-gostosasafada',
        '/amigas-lesbicas',
        '/lesbicas-amadoras',
        '/lesbicas-sa',
        '/seja-danada',
      ].map((source) => ({
        source,
        destination: '/groups',
        permanent: true,
      })),
      // Blog migration: old /articles → new /blog (301, preserves slug)
      {
        source: '/articles',
        destination: '/blog',
        permanent: true,
      },
      {
        source: '/articles/:slug',
        destination: '/blog/:slug',
        permanent: true,
      },
      {
        source: '/blog/category/:category',
        destination: '/blog',
        permanent: true,
      },
      {
        source: '/blog/category/:category/',
        destination: '/blog',
        permanent: true,
      },
    ];
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: [
              // Default security baseline
              "default-src 'self'",

              // Scripts allowed
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' " +
              "https://telegram.org " +
              "https://cdn.jsdelivr.net " +
              "https://www.googletagmanager.com " +
              "https://www.google-analytics.com " +
              "https://*.google-analytics.com " +
              "https://www.clarity.ms " +
              "https://*.clarity.ms " +
              "https://static.cloudflareinsights.com",

              // Styles
              "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",

              // Fonts
              "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net",

              // Images
              "img-src 'self' data: blob: https:",

              // Frames
              "frame-src 'self' https://telegram.org https://*.telegram.org",
              "frame-ancestors 'self' https://telegram.org https://*.telegram.org",

              // Network connections
              "connect-src 'self' " +
              "https://api.telegram.org " +
              "https://www.googletagmanager.com " +
              "https://www.google-analytics.com " +
              "https://*.google-analytics.com " +
              "https://analytics.google.com " +
              "https://stats.g.doubleclick.net " +
              "https://www.clarity.ms " +
              "https://*.clarity.ms " +
              "https://static.cloudflareinsights.com",

              // Workers / blobs / misc
              "worker-src 'self' blob:",
              "media-src 'self' https:",
              "object-src 'none'",
              "base-uri 'self'",
            ].join("; "),
          },
        ],
      },
      // Cache optimization for static assets
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // Cache optimization for images
      {
        source: "/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      // Cache optimization for MongoDB-served images
      {
        source: "/api/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // Cache optimization for fonts
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // Admin: never cache — always fresh so changes show immediately
      {
        source: "/admin",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
          { key: "Pragma", value: "no-cache" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
          { key: "Pragma", value: "no-cache" },
        ],
      },
    ];
  },
};

export default process.env.ANALYZE === 'true' ? withBundleAnalyzer()(nextConfig) : nextConfig;
