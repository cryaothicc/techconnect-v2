import { request as httpRequest } from 'node:http';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig, type Plugin } from 'vite';

// Handle API requests before the TanStack Start development server renders routes.
function apiProxy(): Plugin {
  return {
    name: 'techconnect-api-proxy',
    enforce: 'pre',
    configureServer(server) {
      const target = new URL(
        process.env.TECHCONNECT_API_PROXY ?? 'http://127.0.0.1:3001',
      );
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        const upstream = httpRequest(
          {
            hostname: target.hostname,
            port: target.port,
            path: req.url,
            method: req.method,
            headers: req.headers,
          },
          (response) => {
            res.writeHead(response.statusCode ?? 502, response.headers);
            response.pipe(res);
          },
        );
        upstream.on('error', () => {
          if (!res.headersSent) res.writeHead(502);
          res.end();
        });
        req.pipe(upstream);
      });
    },
  };
}
export default defineConfig({
  plugins: [apiProxy(), tailwindcss(), tanstackStart(), viteReact(), nitro()],
  ssr: {
    noExternal: ['@phosphor-icons/react'],
  },
  optimizeDeps: {
    include: [
      'better-auth/react',
      'better-auth/client/plugins',
      '@better-auth/passkey/client',
      '@phosphor-icons/react',
      'hono/client',
      'radix-ui',
      'class-variance-authority',
    ],
  },
  server: {
    warmup: {
      clientFiles: ['./src/routes/*.tsx', './src/components/**/*.tsx'],
    },
  },
});
