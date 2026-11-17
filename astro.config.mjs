import node from '@astrojs/node';
import { defineConfig } from 'astro/config';

// Server-side rendering: every page is complete HTML, readable without JavaScript.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  server: { host: true, port: 3000 },
  // Cross-site form check done by src/middleware.ts against the public address of the site:
  // Astro's own check compares with an address it cannot know behind a proxy.
  security: { checkOrigin: false },
  devToolbar: { enabled: false },
});
