import type { NextConfig } from "next";
import { PHOTO_PATHS, photoHosts } from "./lib/image-hosts";

const API_URL = process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || 'https://backend-hairbraiding.onrender.com';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        // The admin rules below come later, so they win where both set a header.
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Content-Security-Policy', value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'" },
        ],
      },
      {
        source: '/admin',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
        ],
      },
      {
        source: '/admin/:path*',
        // Google sign-in needs the site's name; page addresses, which can hold reset links, stay private.
        headers: [{ key: 'Referrer-Policy', value: 'strict-origin' }],
      },
    ];
  },
  images: {
    // Next.js 16 blocks local image sources with query strings unless they
    // are explicitly allowed. The proxy route validates the upstream origin
    // and gallery path before fetching, so dynamic `?url=` values are safe
    // for this one local endpoint.
    localPatterns: [
      {
        pathname: '/backend-api/api/gallery/image/**',
        search: '',
      },
      {
        pathname: '/api/gallery/image/**',
        search: '',
      },
      {
        pathname: '/api/proxy-image',
      },
      {
        pathname: '/hero/**',
        search: '',
      },
      {
        pathname: '/Gallery/**',
        search: '',
      },
      {
        pathname: '/uploads/**',
        search: '',
      },
      {
        pathname: '/images/**',
        search: '',
      },
      {
        pathname: '/contact/**',
        search: '',
      },
      {
        pathname: '/services/**',
        search: '',
      },
      {
        pathname: '/academy/**',
        search: '',
      },
      {
        pathname: '/chat-braid-woman.webp',
        search: '',
      },
    ],
    remotePatterns: [
      ...(process.env.NODE_ENV === 'development'
        ? PHOTO_PATHS.map((path) => ({
            protocol: 'http' as const,
            hostname: 'localhost',
            port: '8080',
            pathname: `${path}**`,
          }))
        : []),
      ...photoHosts(API_URL, process.env.NEXT_PUBLIC_API_URL).flatMap((hostname) =>
        PHOTO_PATHS.map((path) => ({
          protocol: 'https' as const,
          hostname,
          pathname: `${path}**`,
        })),
      ),
    ],
  },
  async rewrites() {
    return [
      {
        source: '/backend-api/:path*',
        destination: `${API_URL}/:path*`,
      },
      {
        source: '/api/gallery/image/:path*',
        destination: `${API_URL}/api/gallery/image/:path*`,
      },
    ];
  },
};

export default nextConfig;
