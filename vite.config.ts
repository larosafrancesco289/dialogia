import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { defineConfig, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { injectThemeClass } from './src/lib/html';
import { contentSecurityPolicy, headersFile, inlineScripts } from './src/lib/csp';

// The page's paper (--color-canvas in styles/tokens.css), so the browser's
// bars and a home-screen app's splash meet the page without a seam.
const THEME_LIGHT = '#fbf8f1';
const THEME_DARK = '#1a1510';

const resolvePath = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/**
 * The theme class has to land on <html> before first paint or the app flashes
 * the wrong palette. Injecting from the shared helper keeps the inline script
 * and the runtime theme logic on one source.
 */
const themeInit = () => ({
  name: 'dialogia-theme-init',
  transformIndexHtml() {
    return [{ tag: 'script', children: injectThemeClass(), injectTo: 'head' as const }];
  },
});

/**
 * The built page carries its Content Security Policy twice: as a <meta>, so
 * `vite preview` and the browser tests run under it, and in Cloudflare's
 * `_headers` with what a <meta> cannot set (frame-ancestors, nosniff). The
 * inline theme script is allowed by its hash, taken from the final HTML.
 */
const securityHeaders = () => ({
  name: 'dialogia-security-headers',
  apply: 'build' as const,
  enforce: 'post' as const,
  generateBundle(_options: unknown, bundle: Record<string, { type: string; source?: unknown }>) {
    const page = bundle['index.html'];
    if (!page || page.type !== 'asset' || typeof page.source !== 'string') return;
    const hashes = inlineScripts(page.source).map((body) =>
      createHash('sha256').update(body).digest('base64'),
    );
    const meta = `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(hashes, { meta: true })}" />`;
    page.source = page.source.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    ${meta}`,
    );
    (this as unknown as { emitFile: (file: object) => void }).emitFile({
      type: 'asset',
      fileName: '_headers',
      source: headersFile(hashes),
    });
  },
});

/**
 * `vite preview` and `vite dev` share port 3000, so a production preview leaves
 * its service worker registered on the dev origin, where it keeps serving the
 * stale precached bundle instead of dev modules. Serving a self-destroying
 * `/sw.js` in dev makes the stale worker unregister itself, purge its caches,
 * and reload the page on the next update check.
 */
const devSwSelfDestruct = () => ({
  name: 'dialogia-dev-sw-self-destruct',
  apply: 'serve' as const,
  configureServer(server: ViteDevServer) {
    server.middlewares.use((req, res, next) => {
      const path = req.url?.split('?')[0];
      if (path !== '/sw.js' && path !== '/registerSW.js') return next();
      res.setHeader('content-type', 'text/javascript');
      res.setHeader('cache-control', 'no-store');
      res.end(
        path === '/registerSW.js'
          ? '// no service worker in dev\n'
          : `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((client) => client.navigate(client.url));
    })(),
  );
});
`,
      );
    });
  },
});

/**
 * The heaviest things one message in many needs: diagram engines and the PDF reader. They go
 * in a folder of their own, which the service worker leaves out of a first visit's download
 * and keeps from their first use on. What any reply may need (maths, a code language) or the
 * whole app does (a translation) stays in it, so a person on a local model has it offline.
 */
const ON_DEMAND_MODULE = /node_modules\/(mermaid|cytoscape|elkjs|dagre-d3-es|d3|pdfjs-dist)/;

const chunkFileNames = ({ moduleIds }: { moduleIds: string[] }) =>
  moduleIds.some((id) => ON_DEMAND_MODULE.test(id))
    ? 'assets/on-demand/[name]-[hash].js'
    : 'assets/[name]-[hash].js';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    themeInit(),
    devSwSelfDestruct(),
    securityHeaders(),
    VitePWA({
      registerType: 'autoUpdate',
      // `src/main.tsx` registers it: no file of its own to fetch, and none to miss offline.
      injectRegister: false,
      includeAssets: [
        'favicon.ico',
        'favicon.svg',
        'favicon-32x32.png',
        'apple-touch-icon.png',
        'robots.txt',
      ],
      manifest: {
        name: 'Dialogia',
        short_name: 'Dialogia',
        description: 'Local-first, bring-your-own-key chat and tutoring with any model provider.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: THEME_LIGHT,
        theme_color: THEME_LIGHT,
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // The mark sits inside the safe circle on a full-bleed tile, so the
          // same image serves a launcher that crops icons to its own shape.
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // A new release takes over at once, open tabs included (`ui/newBuild` reloads one
        // that then misses a chunk). The plugin sets these only when it registers.
        skipWaiting: true,
        clientsClaim: true,
        // The app is precached, so it opens offline. `assets/on-demand/` and
        // KaTeX's fonts are left to the runtime cache, which keeps each from
        // the first message that needs it.
        globPatterns: [
          'index.html',
          'assets/*.{js,css}',
          'assets/newsreader-*.woff2',
          'assets/plus-jakarta-sans-*.woff2',
          'icon-*.png',
        ],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /\/assets\/.*\.(?:m?js|css|woff2|woff|ttf)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'dialogia-assets',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
              // For a file a release has removed the host answers with the page. Kept under a
              // script's address, that would break the script if the release is taken back.
              plugins: [
                {
                  cacheWillUpdate: async ({ response }) =>
                    response.ok && !response.headers.get('content-type')?.includes('text/html')
                      ? response
                      : null,
                },
              ],
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@/components': resolvePath('./src/components'),
      '@/lib': resolvePath('./src/lib'),
      '@/modules': resolvePath('./src/modules'),
      '@/data': resolvePath('./src/data'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    // The largest chunks are diagram engines, fetched by the diagram that needs one.
    chunkSizeWarningLimit: 1500,
    rolldownOptions: { output: { chunkFileNames } },
  },
  server: {
    port: 3000,
  },
});
