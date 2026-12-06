// Serves public/ on a free local port, with the same clean addresses Vercel
// uses, and the test pages in test/pages under /pages.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../public', import.meta.url));
const PAGES = fileURLToPath(new URL('./pages', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

export async function startShop() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/\/$/, '');
    const inPages = path.startsWith('/pages/');
    const root = inPages ? PAGES : ROOT;
    const local = inPages ? path.slice('/pages'.length) : path;
    for (const candidate of [local, `${local}.html`, join(local, 'index.html')]) {
      try {
        const data = await readFile(join(root, candidate));
        res.writeHead(200, { 'content-type': TYPES[extname(candidate)] ?? 'application/octet-stream' });
        return res.end(data);
      } catch {}
    }
    res.writeHead(404).end('Not found');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => server.close(resolve)) };
}
