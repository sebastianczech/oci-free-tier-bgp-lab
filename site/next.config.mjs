import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  // A static site in out/, served by Cloudflare Pages without a server.
  output: 'export',
  // Static export has no image optimizer; the diagrams are already sized PNGs.
  images: { unoptimized: true },
  trailingSlash: true,
  reactStrictMode: true,
};

export default withMDX(config);
