// Module: bench/servers
// Responsibility: The two servers a benchmark run needs: the built app, and a model
// that streams a long reply at a steady pace.

import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import type { AddressInfo } from 'node:net';

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

export type Running = { url: string; close: () => void };

const listen = (server: Server): Promise<Running> =>
  new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://localhost:${port}`,
        close: () => {
          server.close();
          server.closeAllConnections();
        },
      });
    });
  });

/** Serves a build directory (`dir` may change under it), falling back to index.html as the host does. */
export function serveBuild(dir: string | (() => string)): Promise<Running> {
  return listen(
    createServer((req, res) => {
      const path = normalize(new URL(req.url ?? '/', 'http://localhost').pathname);
      const send = (file: string, body: Buffer) => {
        res.writeHead(200, {
          'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
          'cache-control': path.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache',
        });
        res.end(body);
      };
      const root = typeof dir === 'string' ? dir : dir();
      const file = join(root, path === '/' ? 'index.html' : path);
      readFile(file)
        .then((body) => send(file, body))
        .catch(() => readFile(join(root, 'index.html')).then((body) => send('.html', body)));
    }),
  );
}

const SECTION = (n: number) => `## Section ${n}

The harbour was quiet by the time the last boat came in, and **nobody** on the quay spoke of the *weather*. It goes on for a while, so that it wraps across a few lines in the message column and the tail has some work to do.

1. First point, with a little detail.
2. Second point, with \`inline code\`.
3. Third point.

\`\`\`ts
export function step${n}(state: State): State {
  const next = { ...state, count: state.count + ${n} };
  return next.count > 10 ? reset(next) : next;
}
\`\`\`

| Column A | Column B |
| --- | --- |
| one | ${n} |

`;

/** About 40 kB of markdown: a long answer from a current model. */
const LONG_REPLY = `${Array.from({ length: 64 }, (_, i) => SECTION(i + 1)).join('')}The end.`;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, *',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const CHARS_PER_TICK = 40;
const TICK_MS = 8;

/** An OpenAI-compatible server whose every streamed reply is the same, a long one by default. */
export function serveModel(reply = LONG_REPLY): Promise<Running> {
  return listen(
    createServer((req, res) => {
      if (req.method === 'OPTIONS') return void res.writeHead(204, CORS).end();
      const json = (body: unknown) =>
        res
          .writeHead(200, { ...CORS, 'content-type': 'application/json' })
          .end(JSON.stringify(body));
      if (req.url?.endsWith('/models'))
        return void json({ data: [{ id: 'bench', object: 'model' }] });
      let raw = '';
      req.on('data', (chunk) => (raw += chunk));
      req.on('end', () => {
        if (!(JSON.parse(raw || '{}') as { stream?: boolean }).stream) {
          return void json({
            choices: [
              { index: 0, message: { role: 'assistant', content: 'Title' }, finish_reason: 'stop' },
            ],
          });
        }
        res.writeHead(200, { ...CORS, 'content-type': 'text/event-stream' });
        const started = Date.now();
        let sent = 0;
        // Paced by the clock, so a busy machine sends bigger pieces, not a slower reply.
        const timer = setInterval(() => {
          const due = Math.ceil((Date.now() - started) / TICK_MS) * CHARS_PER_TICK;
          while (sent < Math.min(due, reply.length)) {
            const content = reply.slice(sent, sent + CHARS_PER_TICK);
            sent += CHARS_PER_TICK;
            res.write(
              `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content } }] })}\n\n`,
            );
          }
          if (sent < reply.length) return;
          clearInterval(timer);
          res.write(
            `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`,
          );
          res.end('data: [DONE]\n\n');
        }, TICK_MS);
        res.on('close', () => clearInterval(timer));
      });
    }),
  );
}
