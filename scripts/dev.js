// Runs the site locally the way Vercel does: files from /public, functions from /api.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import handler from '../api/[action].js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const root = new URL('../public/', import.meta.url).pathname;
const port = Number(process.env.PORT || 3000);

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.startsWith('/api/')) return handler(req, res);
  try {
    // Like Vercel, /privacy serves privacy/index.html.
    const file = join(root, normalize(path.endsWith('/') ? `${path}index.html` : extname(path) ? path : `${path}/index.html`));
    const data = await readFile(file);
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.end('Not found');
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
