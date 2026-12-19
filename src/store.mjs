// Saqlash qatlami: Netlify Blobs (ishlab chiqarishda) yoki oddiy fayllar (mahalliy sinov uchun).
import fs from 'node:fs/promises';
import path from 'node:path';

// Netlify Blobs ustidagi adapter. `store` — @netlify/blobs getStore() natijasi.
export function blobAdapter(store) {
  return {
    async get(key) { return (await store.get(key, { type: 'json' })) ?? null; },
    async set(key, value) { await store.setJSON(key, value); },
    async del(key) { await store.delete(key); },
    async list(prefix) {
      const out = [];
      const r = await store.list({ prefix });
      for (const b of r.blobs || []) out.push(b.key);
      return out;
    }
  };
}

// Oddiy fayl adapteri: har bir kalit — alohida JSON fayl.
export function fileAdapter(dir) {
  const f = key => path.join(dir, encodeURIComponent(key) + '.json');
  return {
    async get(key) {
      try { return JSON.parse(await fs.readFile(f(key), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
    },
    async set(key, value) {
      await fs.mkdir(dir, { recursive: true });
      const tmp = f(key) + '.' + process.pid + '.tmp';
      await fs.writeFile(tmp, JSON.stringify(value)); await fs.rename(tmp, f(key));
    },
    async del(key) { try { await fs.unlink(f(key)); } catch (e) { if (e.code !== 'ENOENT') throw e; } },
    async list(prefix) {
      try { return (await fs.readdir(dir)).filter(n => n.endsWith('.json')).map(n => decodeURIComponent(n.slice(0, -5))).filter(k => k.startsWith(prefix)); }
      catch (e) { if (e.code === 'ENOENT') return []; throw e; }
    }
  };
}
