import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable React compiler (automatic memoization)
  reactStrictMode: true,
  // Compress responses
  compress: true,
  // Production source maps off
  productionBrowserSourceMaps: false,
  // Image optimization
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
  },
  // Experimental optimizations
  experimental: {
    // Optimize package imports to reduce bundle size
    optimizePackageImports: [
      "react-icons",
      "chart.js",
      "framer-motion",
      "date-fns",
    ],
    // Optimize server actions
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  // ── Security Headers ─────────────────────────────────────────────────────
  async headers() {
    /**
     * Content-Security-Policy
     * - default-src 'self'           → blocks everything not explicitly allowed
     * - script-src 'self' + unsafe-eval  → needed for Next.js runtime chunks
     * - style-src 'self' 'unsafe-inline' → Tailwind injects inline styles
     * - img-src *                    → student photos from Cloudinary etc.
     * - font-src 'self' fonts.gstatic.com → Google Fonts
     * - connect-src 'self'           → fetch/XHR only to same origin
     * - frame-ancestors 'none'       → prevents clickjacking (replaces X-Frame-Options)
     * - object-src 'none'            → blocks <object>/<embed>/<applet>
     * - base-uri 'self'              → prevents <base> injection
     */
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://sdk.cashfree.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src * data: blob:",
      "media-src 'self'",
      "connect-src 'self' https://api.cashfree.com https://sandbox.cashfree.com",
      "frame-src https://sdk.cashfree.com https://payments.cashfree.com https://checkout.cashfree.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "upgrade-insecure-requests",
    ].join("; ");

    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy",   value: csp },
          { key: "X-Content-Type-Options",    value: "nosniff" },
          // frame-ancestors in CSP supersedes X-Frame-Options; keep for older browsers
          { key: "X-Frame-Options",           value: "DENY" },
          { key: "Referrer-Policy",           value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
          { key: "X-XSS-Protection",          value: "1; mode=block" },
          {
            key:   "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
        ],
      },
      // API routes — no cache by default
      {
        source: "/api/(.*)",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
