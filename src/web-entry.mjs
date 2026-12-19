// Brauzerdagi sinov rejimi: backend + localStorage. public/demo-backend.js ga yig'iladi (npm run build:demo).
import { createApp } from './app.mjs';
import P from './platform-web.mjs';

const PREFIX = 'demo:', mem = new Map();
let ls = null; try { ls = window.localStorage; ls.setItem('__t', '1'); ls.removeItem('__t'); } catch { ls = null; }
const store = {
  async get(k) { const v = ls ? ls.getItem(PREFIX + k) : mem.get(k); return v == null ? null : JSON.parse(v); },
  async set(k, v) { const j = JSON.stringify(v); try { ls ? ls.setItem(PREFIX + k, j) : mem.set(k, j); } catch { throw new Error('Brauzer xotirasi to‘ldi. Eski ma’lumotlarni o‘chiring'); } },
  async del(k) { ls ? ls.removeItem(PREFIX + k) : mem.delete(k); },
  async list(prefix) { const out = []; if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k.startsWith(PREFIX + prefix)) out.push(k.slice(PREFIX.length)); } else mem.forEach((_, k) => k.startsWith(prefix) && out.push(k)); return out; }
};
window.SchoolDemo = createApp(store, {}, P);
window.SchoolDemoReset = () => { if (ls) Object.keys(ls).filter(k => k.startsWith(PREFIX)).forEach(k => ls.removeItem(k)); mem.clear(); };
