import node from '@astrojs/node';
import { defineConfig, passthroughImageService } from 'astro/config';
import { createHash } from 'node:crypto';
import { MARK_JS } from './src/lib/inline-script.mjs';

// Server-side rendering: every page is complete HTML, readable without JavaScript.
export default defineConfig({
  output: 'server',
  // No form of the site sends more than a few kilobytes.
  adapter: node({ mode: 'standalone', bodySizeLimit: 1024 * 1024 }),
  server: { host: true, port: 3000 },
  // The spaces between inline elements stay as written.
  compressHTML: true,
  // The pictures are ready to use: nothing to resize on demand.
  image: { service: passthroughImageService() },
  security: {
    // Cross-site form check done by src/middleware.ts against the public address of the site:
    // Astro's own check compares with an address it cannot know behind a proxy.
    checkOrigin: false,
    // Only the scripts of the site run, even if a text from a repository slipped one into a page.
    csp: {
      directives: [
        "default-src 'self'",
        // Profile pictures of GitHub.
        "img-src 'self' data: https://avatars.githubusercontent.com https://github.com",
        "object-src 'none'",
        "base-uri 'self'",
        // A form can lead to the GitHub sign-in when the session has ended.
        "form-action 'self' https://github.com",
        "frame-ancestors 'none'",
      ],
      scriptDirective: { hashes: [`sha256-${createHash('sha256').update(MARK_JS).digest('base64')}`] },
      // Colours and widths computed for each card are in `style` attributes.
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
  devToolbar: { enabled: false },
  // A compiled program: read from node_modules, not put in the pages.
  vite: { ssr: { external: ['@napi-rs/canvas'] } },
});
