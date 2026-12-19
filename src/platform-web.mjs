// Brauzer uchun shifrlash (faqat "sinov rejimi": index.html fayl sifatida ochilganda).
const enc = new TextEncoder(), dec = new TextDecoder(), subtle = crypto.subtle;
const b64 = u => btoa(String.fromCharCode(...u));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64u = u => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4));
const hex = u => [...u].map(x => x.toString(16).padStart(2, '0')).join('');
const ITER = 60000;
async function pbkdf2(pw, salt) { const k = await subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']); return new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, k, 256)); }

export default {
  randomHex: n => hex(crypto.getRandomValues(new Uint8Array(n))),
  async hashPw(pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); return `p1$${b64(salt)}$${b64(await pbkdf2(String(pw), salt))}`; },
  async checkPw(pw, stored) {
    const [v, s, h] = String(stored || '').split('$'); if (v !== 'p1' || !s || !h) return false;
    return b64(await pbkdf2(String(pw), unb64(s))) === h;
  },
  async hmac(secret, data, e = 'base64url') {
    const k = await subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), u = new Uint8Array(await subtle.sign('HMAC', k, enc.encode(data)));
    return e === 'hex' ? hex(u) : b64u(u);
  },
  b64uEncode: s => b64u(enc.encode(s)),
  b64uDecode: s => dec.decode(unb64u(s))
};
