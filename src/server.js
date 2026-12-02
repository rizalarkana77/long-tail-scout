import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { loadEnv, config } from './env.js';

loadEnv();
const DOCS = join(config.root, 'docs');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  // Live snapshot from data/state.json; fall back to the committed demo fixture.
  if (url === '/data/state.json') {
    const live = join(config.root, 'data', 'state.json');
    const path = existsSync(live) ? live : join(DOCS, 'data', 'demo.json');
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(readFileSync(path));
  }
  const rel = url === '/' ? 'index.html' : url.replace(/^\//, '');
  const path = join(DOCS, rel);
  if (!path.startsWith(DOCS) || !existsSync(path)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
  res.end(readFileSync(path));
});

server.listen(config.port, () => console.log(`[scout] dashboard at http://localhost:${config.port}`));
