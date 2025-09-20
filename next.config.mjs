/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  experimental: {
    serverComponentsExternalPackages: ['puppeteer'],
  },
  // Ensure API routes are included in the build
  trailingSlash: false,
  // Add explicit API route handling for Vercel
  async rewrites() {
    return []
  },
}

export default nextConfig