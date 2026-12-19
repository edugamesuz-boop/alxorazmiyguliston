// Mahalliy sinov serveri (Netlify'siz). Ma'lumotlar ./.data papkasida saqlanadi.
// Ishga tushirish: node dev-server.mjs   →  http://localhost:8888
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createNodeApp } from './src/platform-node.mjs';
import { fileAdapter } from './src/store.mjs';

const root = path.dirname(fileURLToPath(import.meta.url)), pub = path.join(root, 'public');
const app = createNodeApp(fileAdapter(process.env.DATA_DIR || path.join(root, '.data')));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

http.createServer(async (rq, rs) => {
  try {
    const url = new URL(rq.url, 'http://' + rq.headers.host);
    if (url.pathname.startsWith('/api/')) {
      const chunks = []; for await (const c of rq) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const res = await app(new Request(url, { method: rq.method, headers: rq.headers, body: ['GET', 'HEAD'].includes(rq.method) ? undefined : body }));
      const h = {}; res.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
      const sc = res.headers.getSetCookie?.() || []; if (sc.length) h['set-cookie'] = sc;
      rs.writeHead(res.status, h); return rs.end(Buffer.from(await res.arrayBuffer()));
    }
    let f = path.join(pub, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!f.startsWith(pub)) { rs.writeHead(403); return rs.end(); }
    const data = await fs.readFile(f); rs.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); rs.end(data);
  } catch (e) { rs.writeHead(e.code === 'ENOENT' ? 404 : 500); rs.end(e.code === 'ENOENT' ? 'Topilmadi' : 'Xato'); }
}).listen(process.env.PORT || 8888, () => console.log('http://localhost:' + (process.env.PORT || 8888)));
