import path from "node:path"
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  turbopack: {
    root: __dirname,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    // The qualities pages may ask the optimizer for: 75 is next/image's default
    // (the homepage cards); 85 is for case study screenshots with small text
    // (lib/optimized-image.ts). Next 16 will refuse any quality not listed here.
    qualities: [75, 85],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "hebbkx1anhila5yf.public.blob.vercel-storage.com",
      },
    ],
  },
 
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Old portfolio URLs used /work and /work/[slug]; keep those bookmarks working.
  async redirects() {
    return [
      { source: "/work", destination: "/", permanent: true },
      { source: "/work/:slug", destination: "/:slug", permanent: true },
      // The contact form is retired (app/_contact). Temporary (307), not
      // permanent, so browsers don't cache it if the page ever comes back.
      // TODO: point this at /book once booking is live.
      { source: "/contact", destination: "/", permanent: false },
      // The about page is retired too (app/_about, which also holds /about/functions).
      // `:path*` matches zero or more segments, so this covers /about itself and
      // everything under it. Temporary for the same reason as /contact.
      // To restore: rename app/_about back to app/about and delete this line.
      // 📖 Learn: Next.js redirects path matching (:param, :param*)
      { source: "/about/:path*", destination: "/", permanent: false },
      // No resume page any more: send old links home
      { source: "/resume/:path*", destination: "/", permanent: false },
    ]
  },

  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: "https://us-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/array/:path*",
        destination: "https://us-assets.i.posthog.com/array/:path*",
      },
      {
        source: "/ingest/:path*",
        destination: "https://us.i.posthog.com/:path*",
      },
    ]
  },

  skipTrailingSlashRedirect: true,
}

// The case study editor (app/edit, app/api/edit) is for Richard's own computer only.
// Its files end in .local.tsx / .local.ts, and Next only treats those as pages when the
// dev server was started with `npm run edit`. Every other time, including `npm run dev`
// and every build for the live site, they're ordinary unused files: no page, no route,
// nothing in the build. 📖 Learn: Next.js pageExtensions, and config as a function of the phase
const PAGE_EXTENSIONS = ["tsx", "ts", "jsx", "js"]

export default function config(phase) {
  const editor = phase === PHASE_DEVELOPMENT_SERVER && process.env.CASE_STUDY_EDITOR === "1"
  return {
    ...nextConfig,
    pageExtensions: editor ? ["local.tsx", "local.ts", ...PAGE_EXTENSIONS] : PAGE_EXTENSIONS,
  }
}
