import type { MetadataRoute } from 'next';
import { course } from '@/course.config.mjs';

// Lets Chrome and Android install the site as an app. iOS and iPadOS use app/apple-icon.png
// and the appleWebApp metadata in app/layout.tsx instead.
export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: course.name,
    short_name: 'Idle → Est.',
    description: course.tagline,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#070a08',
    theme_color: '#070a08',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
