import assert from 'node:assert/strict';
import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path';
import { createNodeApp } from '../src/platform-node.mjs';
import { fileAdapter } from '../src/store.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'school-'));
const sent = [];
globalThis.fetch = async (url, o) => {
  const m = /bot([^/]+)\/(\w+)/.exec(url), body = JSON.parse(o.body || '{}');
  if (m[2] === 'sendMessage') sent.push(body);
  if (m[2] === 'getMe') return Response.json({ ok: true, result: { username: 'xorazmiy_bot', first_name: 'Xorazmiy' } });
  if (m[2] === 'getWebhookInfo') return Response.json({ ok: true, result: { url: '' } });
  return Response.json({ ok: true, result: {} });
};
const app = createNodeApp(fileAdapter(dir), {});
const origin = 'https://school.netlify.app';
function client() {
  let cookie = '';
  return async (method, p, body, extra = {}) => {
    const h = { 'content-type': 'application/json', host: 'school.netlify.app', 'x-forwarded-proto': 'https', ...extra }; if (cookie) h.cookie = cookie;
    const r = await app(new Request(origin + p, { method, headers: h, body: body && method !== 'GET' ? JSON.stringify(body) : undefined }));
    const sc = r.headers.getSetCookie(); if (sc.length) cookie = sc[0].split(';')[0].replace(/^t=$/, '');
    const j = await r.json(); return { s: r.status, j };
  };
}
const ok = async (p, msg) => { const r = await p; assert.equal(r.s, 200, msg + ' -> ' + JSON.stringify(r.j)); return r.j; };
const t = (n) => console.log('ok  ', n);

const A = client();
assert.equal((await A('POST', '/api/login', { login: 'Admin', password: 'wrong' })).s, 401); t('noto‘g‘ri parol rad etildi');
const me = await ok(A('POST', '/api/login', { login: 'admin', password: 'Aziz2002@' }), 'admin login');
assert.equal(me.role, 'admin'); assert.equal(me.defaultPw, false); t('Admin/Aziz2002@ bilan kirish (login katta-kichik harfga sezgir emas)');
assert.equal((await A('POST', '/api/logout', {})).s, 200);
assert.equal((await A('GET', '/api/me')).s, 401); t('chiqishdan keyin sessiya yopildi');
await ok(A('POST', '/api/login', { login: 'Admin', password: 'Aziz2002@' }));

const classes = await ok(A('GET', '/api/classes')); assert.equal(classes.length, 21); const c5g = classes.find(c => c.name === '5-Green'), c7b = classes.find(c => c.name === '7-Blue');
await ok(A('POST', '/api/users', { role: 'teacher', name: 'Ali Valiyev', subject: 'Matematika', login: 'AliValiyev', password: 'ali12345' }));
const bad1 = await A('POST', '/api/users', { role: 'teacher', name: 'X', login: 'ab', password: '123' }); assert.equal(bad1.s, 400); t('validatsiya ishlaydi: ' + bad1.j.error);
const imp = await ok(A('POST', '/api/import/students', { rows: [
  { row: 2, name: 'Karim Karimov', sinf: '5-Green', login: 'KarimKarimov', password: 'karim123', parent_login: 'KarimovOta', parent_password: 'ota12345' },
  { row: 3, name: 'Madina Aliyeva', sinf: '7-Blue', login: 'MadinaAliyeva', password: 'madina12' },
  { row: 4, name: 'Xato Sinf', sinf: '99-Red', login: 'XatoSinf', password: 'xato1234' }] }));
assert.equal(imp.ok, 2); assert.equal(imp.errors.length, 1); assert.match(imp.errors[0], /^4-qator/); t('Excel import: 2 ta qo‘shildi, 1 xato to‘g‘ri xabar bilan');
const teachers = await ok(A('GET', '/api/users?role=teacher')); const ali = teachers[0];
await ok(A('PUT', '/api/classes/' + c5g.id, { teacher_id: ali.id, tg_chat: '-1001234567890' }));
assert.equal((await A('PUT', '/api/classes/' + c5g.id, { teacher_id: ali.id, tg_chat: 'abc' })).s, 400);
await ok(A('POST', '/api/schedule', { teacher_id: ali.id, day: 1, period: 1, class_id: c5g.id }));
assert.equal((await A('POST', '/api/schedule', { teacher_id: ali.id, day: 1, period: 1, class_id: c7b.id })).s, 400); t('dars jadvali to‘qnashuvi aniqlandi');
const stu = await ok(A('GET', '/api/users?role=student')); assert.equal(stu.length, 2); assert.equal(stu.find(s => s.login === 'KarimKarimov').parents, 'KarimovOta');

// Telegram sozlash
await ok(A('PUT', '/api/telegram', { token: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' })); const tg = await ok(A('GET', '/api/telegram')); assert.equal(tg.bot.username, 'xorazmiy_bot');
await ok(A('POST', '/api/telegram/test', { class_id: c5g.id })); assert.ok(sent.at(-1).text.includes('Sinov')); t('Telegram: token saqlandi, sinov xabari yuborildi');

// O'qituvchi baho qo'yadi
const T = client(); await ok(T('POST', '/api/login', { login: 'AliValiyev', password: 'ali12345' }));
const sch = await ok(T('GET', '/api/schedule')); assert.equal(sch.length, 1);
const karim = (await ok(T('GET', '/api/students?class_id=' + c5g.id)))[0];
const n0 = sent.length;
const r1 = await ok(T('POST', '/api/records', { student_id: karim.id, class_id: c5g.id, date: '2026-12-15', grade: 9, hw_grade: 8, stars: 5, good: ['Faol qatnashdi'], bad: [], upsert: 1 }));
assert.equal(r1.telegram, true); assert.equal(sent.length, n0 + 1); assert.equal(sent.at(-1).chat_id, '-1001234567890'); t('baho Telegram guruhga yuborildi');
const r2 = await ok(T('POST', '/api/records', { student_id: karim.id, class_id: c5g.id, date: '2026-12-15', grade: 9, hw_grade: 8, stars: 5, good: ['Faol qatnashdi'], bad: [], upsert: 1 }));
assert.equal(r2.telegram, false); assert.equal(sent.length, n0 + 1); t('o‘zgarmagan yozuv qayta yuborilmadi');
await ok(T('POST', '/api/records', { student_id: karim.id, class_id: c5g.id, date: '2026-12-15', grade: 10, upsert: 1 }));
let recs = await ok(T('GET', '/api/records?class_id=' + c5g.id)); assert.equal(recs.length, 1); assert.equal(recs[0].grade, 10); assert.equal(recs[0].student, 'Karim Karimov');
assert.equal((await T('GET', '/api/users?role=student')).s, 403); t('o‘qituvchi admin API sidan chetlatildi');
assert.equal((await T('POST', '/api/records', { student_id: karim.id, grade: 11 })).s, 400);
const hw = await ok(T('POST', '/api/homework', { class_id: c5g.id, text: '25-bet 3-mashq', due: '2026-12-20' })); assert.equal(hw.telegram, true);
await ok(T('POST', '/api/lesson/tg', { class_id: c5g.id, date: '2026-12-15', subject: 'Matematika' }));

// Ota-ona: ko'radi + Telegram ulaydi
const P = client(); await ok(P('POST', '/api/login', { login: 'KarimovOta', password: 'ota12345' }));
recs = await ok(P('GET', '/api/records')); assert.equal(recs.length, 1);
assert.equal((await ok(P('GET', '/api/homework'))).length, 1);
const link = await ok(P('GET', '/api/tg/link')); assert.equal(link.linked, false); const code = new URL(link.url).searchParams.get('start');
const st = await app(new Request(origin + '/api/tg/xxx', { method: 'POST', headers: { 'content-type': 'application/json', host: 'school.netlify.app' }, body: '{}' })); assert.equal(st.status, 403);
const wh = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).whSecret;
const hook = body => app(new Request(origin + '/api/tg/' + wh, { method: 'POST', headers: { 'content-type': 'application/json', host: 'school.netlify.app', 'x-telegram-bot-api-secret-token': wh.slice(0, 32) }, body: JSON.stringify(body) }));
await hook({ message: { chat: { id: 555, type: 'private' }, text: '/start ' + code } });
assert.match(sent.at(-1).text, /Ulandi: Ota-ona: Karim Karimov/); assert.equal((await ok(P('GET', '/api/tg/link'))).linked, true); t('ota-ona Telegram botga ulandi');
await ok(T('POST', '/api/records', { student_id: karim.id, class_id: c5g.id, date: '2026-12-16', grade: 7, upsert: 1 }));
assert.ok(sent.some(m => m.chat_id === 555 && m.text.includes('Baho: 7/10'))); t('baho ota-onaning shaxsiy Telegramiga ham yuborildi');
await hook({ message: { chat: { id: -100999, type: 'supergroup' }, text: '/id@xorazmiy_bot' } }); assert.match(sent.at(-1).text, /-100999/); t('/id buyrug‘i guruh ID sini qaytardi');
await hook({ message: { chat: { id: 555, type: 'private' }, text: '/stop' } }); assert.equal((await ok(P('GET', '/api/tg/link'))).linked, false);

// Parolni almashtirish va o'chirish
await ok(A('POST', '/api/password', { old: 'Aziz2002@', pw: 'YangiParol1' })); assert.equal((await ok(A('GET', '/api/me'))).defaultPw, false);
const A2 = client(); assert.equal((await A2('POST', '/api/login', { login: 'Admin', password: 'Aziz2002@' })).s, 401); await ok(A2('POST', '/api/login', { login: 'Admin', password: 'YangiParol1' })); t('admin paroli almashtirildi');
await ok(A('DELETE', '/api/users/' + karim.id)); assert.equal((await ok(A('GET', '/api/users?role=student'))).length, 1);
assert.equal((await A('DELETE', '/api/users/' + me.id)).s, 400);
// CSRF / origin
assert.equal((await A('POST', '/api/logout', {}, { origin: 'https://evil.example' })).s, 403); t('boshqa saytdan kelgan so‘rov rad etildi');
// Rate limit
const B = client(); for (let i = 0; i < 10; i++) await B('POST', '/api/login', { login: 'Nobody', password: 'x' });
assert.equal((await B('POST', '/api/login', { login: 'Nobody', password: 'x' })).s, 429); t('ko‘p urinishdan keyin bloklash ishlaydi');
console.log('\nHAMMA SINOVLAR O‘TDI'); fs.rmSync(dir, { recursive: true });
