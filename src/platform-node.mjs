// Node.js uchun shifrlash (Netlify Functions va mahalliy server).
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { createApp } from './app.mjs';
const scrypt = promisify(crypto.scrypt), OPT = { N: 8192, r: 8, p: 1 };

export const platform = {
  randomHex: n => crypto.randomBytes(n).toString('hex'),
  async hashPw(pw) { const salt = crypto.randomBytes(16), h = await scrypt(pw, salt, 32, OPT); return `s1$${salt.toString('base64')}$${h.toString('base64')}`; },
  async checkPw(pw, stored) {
    const [v, s, h] = String(stored || '').split('$'); if (v !== 's1' || !s || !h) return false;
    const d = await scrypt(String(pw), Buffer.from(s, 'base64'), 32, OPT), e = Buffer.from(h, 'base64');
    return d.length === e.length && crypto.timingSafeEqual(d, e);
  },
  async hmac(secret, data, enc = 'base64url') { return crypto.createHmac('sha256', secret).update(data).digest(enc); },
  b64uEncode: s => Buffer.from(s).toString('base64url'),
  b64uDecode: s => Buffer.from(s, 'base64url').toString()
};
export const createNodeApp = (store, env = process.env) => createApp(store, env, platform);
