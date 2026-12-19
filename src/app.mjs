// Maktab portali backendi. Netlify Functions ichida ham, mahalliy serverda ham bir xil ishlaydi.
// Ma'lumotlar `S` (store) orqali saqlanadi: get / set / del / list.
// Shifrlash `P` (platform) orqali: Node uchun src/platform-node.mjs, brauzer sinov rejimi uchun src/platform-web.mjs.

export const GOOD = ['Faol qatnashdi', 'Intizomli', 'Hurmat bilan muomala qildi', 'Darsga tayyor keldi', 'Boshqalarga yordam berdi', 'Mustaqil ishladi', 'Jamoada yaxshi ishladi'];
export const BAD = ['Darsga kech qoldi', 'Darsga xalaqit berdi', 'Uy vazifasi bajarilmagan', 'Telefon bilan chalg‘idi', 'Qo‘pol muomala qildi', 'Darsda gaplashdi', 'Darsni qoldirdi'];
const DAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const COLORS = ['Green', 'Blue', 'White'];
const LOGIN = /^[A-Za-z0-9_.]{3,40}$/;
const WEEK = 6048e5;

class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = (msg, code = 400) => new HttpError(code, msg);

const lc = s => String(s ?? '').trim().toLowerCase();
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9а-яё]/gi, '');
const newId = (() => { let last = 0; return () => { let id = Date.now() * 1000 + Math.floor(Math.random() * 1000); if (id <= last) id = last + 1; return (last = id); }; })();

async function pmap(arr, fn, n = 12) {
  const out = new Array(arr.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, arr.length) }, async () => { while (i < arr.length) { const k = i++; out[k] = await fn(arr[k], k); } }));
  return out;
}

const same = (a, b) => { a = String(a); b = String(b); let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; };

export function createApp(S, env = {}, P) {
  const hashPw = P.hashPw, checkPw = P.checkPw;
  const locks = new Map();
  const lock = (k, fn) => { const prev = locks.get(k) || Promise.resolve(); const next = prev.catch(() => { }).then(fn); locks.set(k, next); next.finally(() => { if (locks.get(k) === next) locks.delete(k); }).catch(() => { }); return next; };
  const tz = env.TZ_NAME || 'Asia/Tashkent';
  const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: tz });

  // ---------- Boshlang'ich ma'lumotlar ----------
  let secret = env.JWT_SECRET || null, seeding = null;
  const classId = (grade, color) => grade * 10 + COLORS.indexOf(color) + 1;
  async function seed() {
    if (await S.get('meta')) { if (!secret) secret = (await S.get('settings')).secret; return; }
    const classes = [];
    for (let g = 5; g <= 11; g++) for (const c of COLORS) classes.push({ id: classId(g, c), name: g + '-' + c, grade: g, color: c, teacher_id: null, tg_chat: null });
    const admin = { id: newId(), login: env.ADMIN_LOGIN || 'Admin', hash: await hashPw(env.ADMIN_PASSWORD || 'Aziz2002@'), role: 'admin', name: 'Administrator' };
    const old = (await S.get('settings')) || {};
    const settings = { secret: old.secret || P.randomHex(32), whSecret: old.whSecret || P.randomHex(18), ...old };
    await S.set('settings', settings); await S.set('classes', classes);
    await S.set('users/admin', [admin]); await S.set('logins', { admin: 'admin' });
    await S.set('meta', { v: 1, created: Date.now() });
    if (!secret) secret = settings.secret;
  }
  const ready = () => (seeding ||= seed().catch(e => { seeding = null; throw e; }));

  // ---------- Foydalanuvchilar bo'limlari ----------
  // users/admin, users/teacher, users/parent, users/c<sinfId> (o'quvchilar)
  const loadPart = async k => (await S.get('users/' + k)) || [];
  const savePart = (k, a) => S.set('users/' + k, a);
  const getClasses = async () => (await S.get('classes')) || [];
  const classParts = classes => classes.map(c => 'c' + c.id);
  const pub = u => ({ id: u.id, login: u.login, role: u.role, name: u.name, subject: u.subject, class_id: u.class_id, tg: !!u.tg_id, defaultPw: !!u.defaultPw });

  async function findUser(login) {
    const part = (await S.get('logins') || {})[lc(login)]; if (!part) return null;
    const u = (await loadPart(part)).find(x => lc(x.login) === lc(login)); return u ? { u, part } : null;
  }
  async function locate(id) {
    id = +id; const cl = await getClasses();
    for (const part of ['admin', 'teacher', 'parent', ...classParts(cl)]) { const a = await loadPart(part), u = a.find(x => x.id === id); if (u) return { u, part, arr: a }; }
    return null;
  }

  // ---------- Token ----------
  const sign = async payload => { const p = P.b64uEncode(JSON.stringify(payload)); return p + '.' + await P.hmac(secret, p); };
  async function verify(t) {
    const [p, sig] = String(t || '').split('.'); if (!p || !sig || !same(await P.hmac(secret, p), sig)) return null;
    try { const d = JSON.parse(P.b64uDecode(p)); return d.exp > Date.now() ? d : null; } catch { return null; }
  }
  async function sessionUser(req) {
    const m = /(?:^|;\s*)t=([^;]+)/.exec(req.headers.get('cookie') || ''), p = await verify((m && m[1]) || req.headers.get('x-session')); if (!p) return null;
    const u = (await loadPart(p.part)).find(x => x.id === p.id); return u ? { ...u, part: p.part } : null;
  }

  // ---------- Telegram ----------
  async function tgSettings() { return (await S.get('settings')) || {}; }
  async function tgToken() { return env.TELEGRAM_BOT_TOKEN || (await tgSettings()).tgToken || ''; }
  async function tgCall(method, body, token) {
    token ||= await tgToken(); if (!token) return { ok: false, description: 'Bot tokeni kiritilmagan' };
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
      return await r.json().catch(() => ({ ok: false, description: 'Telegram javobi noto‘g‘ri' }));
    } catch (e) { return { ok: false, description: 'Telegramga ulanib bo‘lmadi: ' + e.message }; }
  }
  const tgSend = async (chat, text) => !!chat && !!(await tgCall('sendMessage', { chat_id: chat, text })).ok;

  // Sinf guruhiga va ulangan o'quvchi/ota-onalarga yuborish. Natija: kamida bittasi yetib bordimi.
  async function notify(studentOrClass, text, { group = true } = {}) {
    if (!(await tgToken())) return false;
    const cls = (await getClasses()).find(c => c.id === studentOrClass.class_id); const jobs = [];
    if (group && cls?.tg_chat) jobs.push(tgSend(cls.tg_chat, text));
    const kids = studentOrClass.role === 'student' ? [studentOrClass] : (await loadPart('c' + studentOrClass.class_id));
    const pids = new Set(); kids.forEach(k => (k.parents || []).forEach(p => pids.add(p)));
    kids.forEach(k => k.tg_id && jobs.push(tgSend(k.tg_id, text)));
    if (pids.size) (await loadPart('parent')).forEach(p => pids.has(p.id) && p.tg_id && jobs.push(tgSend(p.tg_id, text)));
    return (await Promise.all(jobs)).some(Boolean);
  }

  // ---------- Foydalanuvchi qo'shish / yangilash ----------
  async function bulkPeople(items) {
    return lock('people', async () => {
      const errors = []; let ok = 0, loginsDirty = false;
      const logins = (await S.get('logins')) || {}, parts = new Map(), dirty = new Set(), classes = await getClasses();
      const getPart = async k => { if (!parts.has(k)) parts.set(k, await loadPart(k)); return parts.get(k); };

      async function upsert(role, o, classIdx) {
        const login = String(o.login ?? '').trim(), password = String(o.password ?? ''), name = String(o.name ?? '').trim();
        if (!LOGIN.test(login)) throw new Error('Login faqat lotin harf, raqam, _ va . dan iborat bo‘lsin (kamida 3 belgi): ' + login);
        if (password.length < 5) throw new Error('Parol kamida 5 belgi bo‘lsin (' + login + ')');
        if (!name) throw new Error('Ism familiya kiritilmagan (' + login + ')');
        const subject = String(o.subject || '').trim();
        if (role === 'teacher' && !subject) throw new Error('Fan kiritilmagan (' + login + ')');
        const part = role === 'student' ? 'c' + classIdx : role, key = lc(login), exPart = logins[key], hash = await hashPw(password);
        if (exPart) {
          const arr = await getPart(exPart), ex = arr.find(u => lc(u.login) === key);
          if (!ex || ex.role !== role) throw new Error(login + ' logini boshqa rolda band');
          ex.hash = hash; ex.name = name; delete ex.defaultPw; if (role === 'teacher') ex.subject = subject;
          dirty.add(exPart);
          if (role === 'student') {
            if (exPart !== part) { arr.splice(arr.indexOf(ex), 1); ex.class_id = classIdx; (await getPart(part)).push(ex); logins[key] = part; loginsDirty = true; dirty.add(part); }
            const pp = await getPart('parent'); pp.forEach(p => (p.children || []).forEach(c => { if (c.id === ex.id) { c.class_id = classIdx; dirty.add('parent'); } }));
          }
          return ex;
        }
        const u = { id: newId(), login, hash, role, name };
        if (role === 'teacher') u.subject = subject;
        if (role === 'student') { u.class_id = classIdx; u.parents = []; }
        if (role === 'parent') u.children = [];
        (await getPart(part)).push(u); logins[key] = part; loginsDirty = true; dirty.add(part); return u;
      }

      for (const it of items) {
        const tag = it.row ? `${it.row}-qator: ` : '';
        try {
          const role = it.role;
          if (!['admin', 'teacher', 'student'].includes(role)) throw new Error('Rol noto‘g‘ri');
          if (role !== 'student') { await upsert(role, it); ok++; continue; }
          const c = it.class_id ? classes.find(c => c.id === +it.class_id) : classes.find(c => norm(c.name) === norm(it.sinf));
          if (!c) throw new Error('Sinf topilmadi (' + (it.sinf || it.class_id || '?') + '). Masalan: 5-Green, 7-Blue, 11-White');
          const s = await upsert('student', it, c.id), pl = String(it.parent_login || '').trim();
          if (pl) {
            const pPart = logins[lc(pl)]; let p = pPart ? (await getPart(pPart)).find(x => lc(x.login) === lc(pl)) : null;
            if (pPart && pPart !== 'parent') throw new Error(pl + ' logini boshqa rolda band');
            if (!p || it.parent_password) { if (!it.parent_password) throw new Error('Ota-ona paroli kiritilmagan (' + pl + ')'); p = await upsert('parent', { login: pl, password: it.parent_password, name: 'Ota-ona: ' + it.name }); }
            if (!(s.parents ||= []).includes(p.id)) s.parents.push(p.id);
            const ch = (p.children ||= []).find(x => x.id === s.id); if (ch) ch.class_id = c.id; else p.children.push({ id: s.id, class_id: c.id });
            dirty.add('c' + c.id); dirty.add('parent');
          }
          ok++;
        } catch (e) { errors.push(tag + e.message); }
      }
      for (const k of dirty) await savePart(k, parts.get(k));
      if (loginsDirty) await S.set('logins', logins);
      return { ok, errors };
    });
  }

  async function deleteUser(id, selfId) {
    return lock('people', async () => {
      const f = await locate(id); if (!f) throw bad('Topilmadi');
      if (f.u.id === selfId) throw bad('O‘zingizni o‘chira olmaysiz');
      if (f.u.role === 'admin' && f.arr.length < 2) throw bad('Oxirgi administratorni o‘chirib bo‘lmaydi');
      f.arr.splice(f.arr.indexOf(f.u), 1); await savePart(f.part, f.arr);
      const logins = (await S.get('logins')) || {}; delete logins[lc(f.u.login)]; await S.set('logins', logins);
      if (f.u.tg_id) await S.del('tglink/' + f.u.tg_id);
      if (f.u.role === 'student') {
        await S.del('rec/' + f.u.id);
        const pp = await loadPart('parent'); let ch = false;
        pp.forEach(p => { const n = (p.children || []).length; p.children = (p.children || []).filter(c => c.id !== f.u.id); if (p.children.length !== n) ch = true; });
        if (ch) await savePart('parent', pp);
      }
      if (f.u.role === 'parent') for (const cid of new Set((f.u.children || []).map(c => c.class_id))) {
        const a = await loadPart('c' + cid); a.forEach(s => { s.parents = (s.parents || []).filter(p => p !== f.u.id); }); await savePart('c' + cid, a);
      }
      if (f.u.role === 'teacher') {
        const cl = await getClasses(); cl.forEach(c => { if (c.teacher_id === f.u.id) c.teacher_id = null; }); await S.set('classes', cl);
        await lock('schedule', async () => S.set('schedule', ((await S.get('schedule')) || []).filter(x => x.teacher_id !== f.u.id)));
      }
    });
  }

  // ---------- Baholar ----------
  const teacherNames = async () => Object.fromEntries((await loadPart('teacher')).concat(await loadPart('admin')).map(t => [t.id, t.name]));
  async function teacherClassIds(u) {
    const cl = await getClasses(), ids = new Set(cl.filter(c => c.teacher_id === u.id).map(c => c.id));
    ((await S.get('schedule')) || []).forEach(x => x.teacher_id === u.id && ids.add(x.class_id)); return [...ids];
  }
  async function visibleStudents(u, q) {
    const cl = await getClasses();
    if (u.role === 'student') return [{ ...u, cls: cl.find(c => c.id === u.class_id)?.name }];
    let ids;
    if (u.role === 'parent') { const want = new Set((u.children || []).map(c => c.id)); ids = [...new Set((u.children || []).map(c => c.class_id))]; return (await pmap(ids, i => loadPart('c' + i))).flat().filter(s => want.has(s.id)).map(s => ({ ...s, cls: cl.find(c => c.id === s.class_id)?.name })); }
    ids = q.class_id ? [+q.class_id] : u.role === 'teacher' ? await teacherClassIds(u) : cl.map(c => c.id);
    let st = (await pmap(ids, i => loadPart('c' + i))).flat();
    if (q.student_id) st = st.filter(s => s.id === +q.student_id);
    return st.map(s => ({ ...s, cls: cl.find(c => c.id === s.class_id)?.name }));
  }
  async function queryRecords(u, q) {
    const st = await visibleStudents(u, q), head = new Set(u.role === 'teacher' ? (await getClasses()).filter(c => c.teacher_id === u.id).map(c => c.id) : []);
    const tn = await teacherNames(), by = Object.fromEntries(st.map(s => [s.id, s]));
    let rows = (await pmap(st, async s => ((await S.get('rec/' + s.id)) || []).map(r => ({ ...r, student_id: s.id })))).flat();
    rows = rows.filter(r => (u.role !== 'teacher' || r.teacher_id === u.id || head.has(by[r.student_id].class_id)) && (!q.date || r.date === q.date) && (!q.subject || r.subject === q.subject));
    rows.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const lim = q.limit === 'all' ? 20000 : Math.min(+q.limit || 500, 2000);
    return rows.slice(0, lim).map(r => ({ ...r, student: by[r.student_id].name, cls: by[r.student_id].cls, teacher: tn[r.teacher_id] || '' }));
  }
  const num = (v, lo, hi, label) => {
    if (v === '' || v == null) return null; const n = Number(v);
    if (!Number.isFinite(n) || n < lo || n > hi) throw bad(label + ' ' + lo + ' dan ' + hi + ' gacha bo‘lsin'); return n;
  };

  // ---------- Dars jadvali ----------
  async function addLessons(list) {
    return lock('schedule', async () => {
      const sch = (await S.get('schedule')) || [], teachers = await loadPart('teacher'), classes = await getClasses(), errors = []; let ok = 0;
      for (const o of list) {
        try {
          const t = teachers.find(x => x.id === +o.teacher_id), c = classes.find(x => x.id === +o.class_id), day = +o.day, period = +o.period;
          if (!t) throw new Error('O‘qituvchi topilmadi'); if (!c) throw new Error('Sinf topilmadi');
          if (!(day >= 1 && day <= 6)) throw new Error('Kun noto‘g‘ri'); if (!(period >= 1 && period <= 10)) throw new Error('Soat 1 dan 10 gacha bo‘lsin');
          const x = sch.find(s => s.day === day && s.period === period && (s.teacher_id === t.id || s.class_id === c.id));
          if (x) throw new Error(x.teacher_id === t.id ? `${t.name} uchun ${DAYS[day - 1]} ${period}-soatda boshqa dars bor` : `${c.name} sinfida ${DAYS[day - 1]} ${period}-soatda boshqa dars bor`);
          sch.push({ id: newId(), teacher_id: t.id, day, period, class_id: c.id }); ok++;
        } catch (e) { errors.push((o.row ? o.row + '-qator: ' : '') + e.message); }
      }
      await S.set('schedule', sch); return { ok, errors };
    });
  }

  // ---------- Telegram bot (webhook) ----------
  const linkSig = async (part, id) => (await P.hmac(secret, 'tg|' + part + '|' + id, 'hex')).slice(0, 20);
  const linkCode = async u => `${u.part}-${u.id}-${await linkSig(u.part, u.id)}`;
  async function botUpdate(up) {
    const m = up.message, mc = up.my_chat_member;
    if (mc && ['member', 'administrator'].includes(mc.new_chat_member?.status) && mc.chat.type !== 'private')
      return tgSend(mc.chat.id, `Bot ulandi ✅\nBu guruhning ID raqami: ${mc.chat.id}\n\nUni administrator panelida "Sinflar" bo‘limida kerakli sinfga yozing.`);
    if (!m?.text) return;
    const chat = m.chat.id, text = m.text.trim(), [cmdRaw, arg] = text.split(/\s+/, 2), cmd = cmdRaw.split('@')[0].toLowerCase();
    if (cmd === '/id' || cmd === '/chatid') return tgSend(chat, `Bu chat ID raqami: ${chat}`);
    if (m.chat.type !== 'private') return;
    if (cmd === '/start' && arg) {
      const [part, id, sig] = arg.split('-'), idn = +id;
      if (!part || !idn || !same(sig, await linkSig(part, id))) return tgSend(chat, 'Havola eskirgan yoki noto‘g‘ri. Portalga kirib, "Telegramni ulash" tugmasini qayta bosing.');
      const arr = await loadPart(part), u = arr.find(x => x.id === idn);
      if (!u || !['parent', 'student'].includes(u.role)) return tgSend(chat, 'Foydalanuvchi topilmadi.');
      if (u.tg_id && u.tg_id !== chat) await S.del('tglink/' + u.tg_id);
      u.tg_id = chat; await savePart(part, arr); await S.set('tglink/' + chat, { part, id: idn });
      return tgSend(chat, `✅ Ulandi: ${u.name}\nEndi baholar, hulq va uy vazifalari shu yerga yuboriladi.\n\nUzish uchun: /stop`);
    }
    if (cmd === '/stop') {
      const l = await S.get('tglink/' + chat); if (!l) return tgSend(chat, 'Ulangan hisob topilmadi.');
      const arr = await loadPart(l.part), u = arr.find(x => x.id === l.id); if (u) { delete u.tg_id; await savePart(l.part, arr); }
      await S.del('tglink/' + chat); return tgSend(chat, 'Xabarlar o‘chirildi. Qayta ulash uchun portaldagi tugmadan foydalaning.');
    }
    if (cmd === '/start') return tgSend(chat, 'Assalomu alaykum! Bu Muhammad al Xorazmiy maktabi (Guliston filiali) boti.\n\nFarzandingiz natijalarini shu yerda olish uchun portalga kiring va "Telegramni ulash" tugmasini bosing.\n\nGuruh ID sini bilish uchun guruhda /id deb yozing.');
  }

  // ---------- Marshrutlar ----------
  const routes = [];
  const R = (method, pattern, roles, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), roles, fn });
  const ANY = null;

  // Kirish
  R('POST', '/api/login', 'public', async c => {
    const { login = '', password = '' } = c.body || {}, ip = c.req.headers.get('x-nf-client-connection-ip') || c.req.headers.get('x-forwarded-for') || 'ip', keys = ['rl/' + lc(login).slice(0, 40), 'rl/ip:' + ip.split(',')[0].trim()];
    const lims = [10, 40], st = await Promise.all(keys.map(async (k, i) => { const t = (await S.get(k)) || { n: 0, at: Date.now() }; if (Date.now() - t.at > 9e5) { t.n = 0; t.at = Date.now(); } return t; }));
    if (st.some((t, i) => t.n >= lims[i])) throw bad('Juda ko‘p urinish. 15 daqiqadan keyin qayta urinib ko‘ring', 429);
    const f = await findUser(login);
    if (!f || !(await checkPw(password, f.u.hash))) { await Promise.all(keys.map((k, i) => S.set(k, { n: st[i].n + 1, at: st[i].at }))); throw bad('Login yoki parol xato', 401); }
    await Promise.all(keys.map(k => S.del(k)));
    c.token = await sign({ id: f.u.id, part: f.part, exp: Date.now() + WEEK }); c.cookie('t=' + c.token + '; Max-Age=' + WEEK / 1000);
    return pub(f.u);
  });
  R('POST', '/api/logout', 'public', async c => { c.cookie('t=; Max-Age=0'); return { ok: 1 }; });
  R('GET', '/api/me', ANY, async c => pub(c.u));
  R('GET', '/api/meta', ANY, async () => ({ good: GOOD, bad: BAD }));
  R('POST', '/api/password', ANY, async c => {
    const { old = '', pw = '' } = c.body || {};
    if (!(await checkPw(old, c.u.hash))) throw bad('Eski parol xato');
    if (String(pw).length < 5) throw bad('Yangi parol kamida 5 belgi bo‘lsin');
    const arr = await loadPart(c.u.part), u = arr.find(x => x.id === c.u.id); u.hash = await hashPw(String(pw)); delete u.defaultPw; await savePart(c.u.part, arr); return { ok: 1 };
  });

  // Sinflar
  R('GET', '/api/classes', ANY, async c => {
    const cl = await getClasses(), tn = await teacherNames(), rows = cl.map(x => ({ ...x, teacher_name: tn[x.teacher_id] || null }));
    return c.u.role === 'admin' ? rows : rows.map(({ tg_chat, ...r }) => r);
  });
  R('PUT', '/api/classes/:id', ['admin'], async c => {
    const { teacher_id = null, tg_chat = '' } = c.body || {}, cl = await getClasses(), x = cl.find(k => k.id === +c.params.id); if (!x) throw bad('Sinf topilmadi');
    if (teacher_id && !(await loadPart('teacher')).some(t => t.id === +teacher_id)) throw bad('O‘qituvchi topilmadi');
    const chat = String(tg_chat).trim(); if (chat && !/^(-?\d{5,20}|@\w{4,})$/.test(chat)) throw bad('Telegram guruh ID noto‘g‘ri. Masalan: -1001234567890');
    x.teacher_id = teacher_id ? +teacher_id : null; x.tg_chat = chat || null; await S.set('classes', cl); return { ok: 1 };
  });

  // Foydalanuvchilar
  R('GET', '/api/users', ['admin'], async c => {
    const role = ['admin', 'teacher', 'student'].includes(c.query.role) ? c.query.role : 'teacher', cl = await getClasses(), parents = Object.fromEntries((await loadPart('parent')).map(p => [p.id, p.login]));
    let list = role === 'student' ? (await pmap(c.query.class_id ? [+c.query.class_id] : cl.map(k => k.id), i => loadPart('c' + i))).flat() : await loadPart(role);
    return list.map(u => ({ id: u.id, login: u.login, name: u.name, subject: u.subject, class_id: u.class_id, cls: cl.find(k => k.id === u.class_id)?.name, parents: (u.parents || []).map(p => parents[p]).filter(Boolean).join(', '), tg: !!u.tg_id }))
      .sort((a, b) => a.name.localeCompare(b.name, 'uz'));
  });
  R('POST', '/api/users', ['admin'], async c => {
    const r = await bulkPeople([c.body || {}]); if (r.errors.length) throw bad(r.errors[0]); return { ok: 1 };
  });
  R('DELETE', '/api/users/:id', ['admin'], async c => { await deleteUser(c.params.id, c.u.id); return { ok: 1 }; });
  R('POST', '/api/import/:kind', ['admin'], async c => {
    const kind = c.params.kind, rows = Array.isArray(c.body?.rows) ? c.body.rows.slice(0, 200) : [];
    if (!['teachers', 'students', 'schedule'].includes(kind)) throw bad('Noto‘g‘ri tur');
    if (kind === 'schedule') {
      const teachers = await loadPart('teacher'), cl = await getClasses(), errors = [], list = [];
      rows.forEach(r => {
        const t = teachers.find(x => lc(x.login) === lc(r.teacher_login)), k = norm(r.day), cc = cl.find(x => norm(x.name) === norm(r.sinf));
        if (!t) return errors.push(`${r.row}-qator: o‘qituvchi topilmadi`); if (!cc) return errors.push(`${r.row}-qator: sinf topilmadi`);
        list.push({ row: r.row, teacher_id: t.id, class_id: cc.id, period: +r.period, day: DAYS.findIndex(d => norm(d) === k) + 1 || +k });
      });
      const res = await addLessons(list); return { ok: res.ok, errors: errors.concat(res.errors) };
    }
    return bulkPeople(rows.map(r => ({ ...r, role: kind === 'teachers' ? 'teacher' : 'student' })));
  });

  // O'quvchilar ro'yxati (baho qo'yish uchun)
  R('GET', '/api/students', ['admin', 'teacher'], async c => {
    const cl = await getClasses();
    const st = (await pmap(c.query.class_id ? [+c.query.class_id] : cl.map(k => k.id), i => loadPart('c' + i))).flat();
    return st.map(s => ({ id: s.id, name: s.name, class_id: s.class_id, cls: cl.find(k => k.id === s.class_id)?.name })).sort((a, b) => a.name.localeCompare(b.name, 'uz'));
  });

  // Baholar
  R('GET', '/api/records', ANY, async c => queryRecords(c.u, c.query));
  R('POST', '/api/records', ['admin', 'teacher'], async c => {
    const b = c.body || {}, cl = await getClasses();
    let s = null;
    for (const i of b.class_id ? [+b.class_id] : cl.map(k => k.id)) { s = (await loadPart('c' + i)).find(x => x.id === +b.student_id); if (s) break; }
    if (!s) throw bad('O‘quvchi topilmadi');
    const subject = c.u.role === 'teacher' ? c.u.subject : String(b.subject || '').trim(); if (!subject) throw bad('Fan ko‘rsatilmagan');
    const hw = num(b.hw_grade, 1, 10, 'Uy vazifasi bahosi'), grade = num(b.grade, 1, 10, 'Baho'), stars = num(b.stars, 1, 5, 'Axloq'), ts = num(b.test_score, 0, 1e6, 'Test balli'), tm = num(b.test_max, 0, 1e6, 'Test maksimali');
    const good = (b.good || []).filter(x => GOOD.includes(x)), bd = (b.bad || []).filter(x => BAD.includes(x));
    const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : today(), answers = String(b.answers || '').slice(0, 500), note = String(b.note || '').slice(0, 1000);
    const changed = await lock('rec/' + s.id, async () => {
      const arr = (await S.get('rec/' + s.id)) || [], old = b.upsert && arr.find(r => r.teacher_id === c.u.id && r.subject === subject && r.date === date);
      if (old) {
        const was = JSON.stringify([old.grade, old.hw_grade, old.stars, old.good, old.bad, old.test_score, old.test_max, old.answers, old.note]);
        Object.assign(old, { grade, hw_grade: hw, stars, good, bad: bd, test_score: ts ?? old.test_score, test_max: tm ?? old.test_max, answers: answers || old.answers, note: note || old.note });
        await S.set('rec/' + s.id, arr);
        return was !== JSON.stringify([old.grade, old.hw_grade, old.stars, old.good, old.bad, old.test_score, old.test_max, old.answers, old.note]);
      }
      arr.push({ id: newId(), teacher_id: c.u.id, subject, date, grade, hw_grade: hw, stars, good, bad: bd, test_score: ts, test_max: tm, answers, note, created: Date.now() });
      await S.set('rec/' + s.id, arr); return true;
    });
    const cname = cl.find(k => k.id === s.class_id)?.name;
    const msg = [`🏫 ${cname} · ${s.name}`, `📅 ${date} · ${subject}`, grade != null && `🎯 Baho: ${grade}/10`, hw != null && `📚 Uy vazifasi bahosi: ${hw}/10`, stars && `⭐ Axloq: ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`,
      good.length && `👍 Yaxshi: ${good.join(', ')}`, bd.length && `⚠️ Yomon: ${bd.join(', ')}`, tm != null && `📝 Test: ${ts ?? 0}/${tm}`, answers && `✅ Javoblar: ${answers}`, note && `💬 ${note}`, `O‘qituvchi: ${c.u.name}`].filter(Boolean).join('\n');
    return { ok: 1, telegram: changed ? await notify(s, msg, { group: b.tg !== false }) : false };
  });
  R('DELETE', '/api/records/:id', ['admin', 'teacher'], async c => {
    const sid = +c.query.student_id; if (!sid) throw bad('O‘quvchi ko‘rsatilmagan');
    return lock('rec/' + sid, async () => {
      const arr = (await S.get('rec/' + sid)) || [], r = arr.find(x => x.id === +c.params.id); if (!r) throw bad('Topilmadi');
      if (c.u.role !== 'admin' && r.teacher_id !== c.u.id) throw bad('Ruxsat yo‘q', 403);
      await S.set('rec/' + sid, arr.filter(x => x !== r)); return { ok: 1 };
    });
  });

  // Dars jadvali
  R('GET', '/api/schedule', ['admin', 'teacher'], async c => {
    const mine = c.u.role === 'teacher', tn = Object.fromEntries((await loadPart('teacher')).map(t => [t.id, t])), cl = await getClasses();
    return ((await S.get('schedule')) || []).filter(x => !mine || x.teacher_id === c.u.id).filter(x => tn[x.teacher_id])
      .map(x => ({ ...x, teacher: tn[x.teacher_id].name, subject: tn[x.teacher_id].subject, cls: cl.find(k => k.id === x.class_id)?.name })).sort((a, b) => a.day - b.day || a.period - b.period);
  });
  R('POST', '/api/schedule', ['admin'], async c => { const r = await addLessons([c.body || {}]); if (r.errors.length) throw bad(r.errors[0]); return { ok: 1 }; });
  R('DELETE', '/api/schedule/:id', ['admin'], async c => lock('schedule', async () => { await S.set('schedule', ((await S.get('schedule')) || []).filter(x => x.id !== +c.params.id)); return { ok: 1 }; }));

  // Uy vazifalari
  R('GET', '/api/homework', ANY, async c => {
    const u = c.u, cl = await getClasses(); let ids;
    if (u.role === 'student') ids = [u.class_id]; else if (u.role === 'parent') ids = [...new Set((u.children || []).map(k => k.class_id))];
    else if (c.query.class_id) ids = [+c.query.class_id]; else ids = u.role === 'teacher' ? await teacherClassIds(u) : cl.map(k => k.id);
    const tn = await teacherNames();
    return (await pmap(ids, async i => ((await S.get('hw/' + i)) || []).map(h => ({ ...h, class_id: i, cls: cl.find(k => k.id === i)?.name, teacher: tn[h.teacher_id] || '' }))))
      .flat().filter(h => u.role !== 'teacher' || h.teacher_id === u.id).sort((a, b) => b.id - a.id).slice(0, 200);
  });
  R('POST', '/api/homework', ['admin', 'teacher'], async c => {
    const b = c.body || {}, cl = (await getClasses()).find(k => k.id === +b.class_id), text = String(b.text || '').trim().slice(0, 2000);
    if (!cl) throw bad('Sinf topilmadi'); if (!text) throw bad('Topshiriq matnini yozing');
    const subject = c.u.role === 'teacher' ? c.u.subject : String(b.subject || '').trim(), due = /^\d{4}-\d{2}-\d{2}$/.test(b.due) ? b.due : '';
    await lock('hw/' + cl.id, async () => { const a = (await S.get('hw/' + cl.id)) || []; a.push({ id: newId(), teacher_id: c.u.id, subject, text, due, date: today(), created: Date.now() }); await S.set('hw/' + cl.id, a.slice(-200)); });
    const msg = ['📚 Yangi uy vazifasi', `🏫 ${cl.name} · ${subject}`, due && `⏰ Muddat: ${due}`, `📝 ${text}`, `O‘qituvchi: ${c.u.name}`].filter(Boolean).join('\n');
    return { ok: 1, telegram: await notify({ role: 'class', class_id: cl.id }, msg) };
  });
  R('DELETE', '/api/homework/:id', ['admin', 'teacher'], async c => {
    const cid = +c.query.class_id; return lock('hw/' + cid, async () => {
      const a = (await S.get('hw/' + cid)) || [], h = a.find(x => x.id === +c.params.id); if (!h) throw bad('Topilmadi');
      if (c.u.role !== 'admin' && h.teacher_id !== c.u.id) throw bad('Ruxsat yo‘q', 403);
      await S.set('hw/' + cid, a.filter(x => x !== h)); return { ok: 1 };
    });
  });

  // Butun sinf uchun bitta Telegram xabari
  R('POST', '/api/lesson/tg', ['admin', 'teacher'], async c => {
    const b = c.body || {}, cls = (await getClasses()).find(k => k.id === +b.class_id); if (!cls) throw bad('Sinf topilmadi');
    const st = await loadPart('c' + cls.id), lines = [];
    for (const s of st) {
      const r = ((await S.get('rec/' + s.id)) || []).find(x => x.teacher_id === c.u.id && x.date === String(b.date) && x.subject === String(b.subject)); if (!r) continue;
      lines.push(`• ${s.name}: ` + [r.grade != null && `baho ${r.grade}`, r.hw_grade != null && `uy vazifasi ${r.hw_grade}`, r.stars && `hulq ${'★'.repeat(r.stars)}`, r.good?.length && `👍 ${r.good.join(', ')}`, r.bad?.length && `⚠️ ${r.bad.join(', ')}`].filter(Boolean).join('; '));
    }
    if (!lines.length || !cls.tg_chat) return { telegram: false };
    const head = `🏫 ${cls.name} · ${b.subject}\n📅 ${b.date}\nO‘qituvchi: ${c.u.name}\n`; let ok = true, cur = head;
    for (const l of lines) { if ((cur + l).length > 3500) { ok = (await tgSend(cls.tg_chat, cur)) && ok; cur = head; } cur += '\n' + l; }
    return { telegram: (await tgSend(cls.tg_chat, cur)) && ok };
  });

  // Telegram sozlamalari (administrator)
  const mask = t => t ? t.slice(0, 6) + '…' + t.slice(-4) : '';
  R('GET', '/api/telegram', ['admin'], async c => {
    const st = await tgSettings(), token = await tgToken(), out = { configured: !!token, source: env.TELEGRAM_BOT_TOKEN ? 'env' : token ? 'saved' : null, masked: mask(token), bot: null, webhook: null, origin: c.origin };
    if (token) {
      const me = await tgCall('getMe', {}, token); out.bot = me.ok ? { username: me.result.username, name: me.result.first_name } : { error: me.description };
      const wh = await tgCall('getWebhookInfo', {}, token); if (wh.ok) out.webhook = { url: wh.result.url || '', pending: wh.result.pending_update_count, error: wh.result.last_error_message || '', ok: !!wh.result.url && wh.result.url.includes(st.whSecret) };
    }
    return out;
  });
  R('PUT', '/api/telegram', ['admin'], async c => {
    const token = String(c.body?.token || '').trim(); if (!/^\d{5,}:[\w-]{20,}$/.test(token)) throw bad('Token noto‘g‘ri. @BotFather bergan token shunday ko‘rinadi: 123456789:AAH...');
    const me = await tgCall('getMe', {}, token); if (!me.ok) throw bad('Telegram tokenni qabul qilmadi: ' + (me.description || 'xato'));
    await lock('settings', async () => S.set('settings', { ...(await tgSettings()), tgToken: token, botUsername: me.result.username })); return { ok: 1, bot: me.result.username };
  });
  R('DELETE', '/api/telegram', ['admin'], async () => lock('settings', async () => { const s = await tgSettings(); delete s.tgToken; delete s.botUsername; await S.set('settings', s); return { ok: 1 }; }));
  R('POST', '/api/telegram/webhook', ['admin'], async c => {
    const st = await tgSettings(); if (!c.origin.startsWith('https://')) throw bad('Webhook faqat HTTPS saytda ishlaydi (Netlify manzilida)');
    const r = await tgCall('setWebhook', { url: `${c.origin}/api/tg/${st.whSecret}`, secret_token: st.whSecret.slice(0, 32), allowed_updates: ['message', 'my_chat_member'], drop_pending_updates: true });
    if (!r.ok) throw bad('Webhook ulanmadi: ' + (r.description || 'xato')); return { ok: 1 };
  });
  R('POST', '/api/telegram/test', ['admin'], async c => {
    const cl = (await getClasses()).find(k => k.id === +c.body?.class_id); if (!cl) throw bad('Sinf topilmadi'); if (!cl.tg_chat) throw bad('Bu sinfga Telegram guruh ID kiritilmagan');
    const r = await tgCall('sendMessage', { chat_id: cl.tg_chat, text: `✅ Sinov xabari: ${cl.name} sinfi guruhi portalga ulandi.` });
    if (!r.ok) throw bad('Yuborilmadi: ' + (r.description || 'xato') + '. Botni guruhga qo‘shib, guruhga yozish huquqini bering.'); return { ok: 1 };
  });
  // O'quvchi / ota-ona: shaxsiy Telegram ulash
  R('GET', '/api/tg/link', ['parent', 'student'], async c => {
    const st = await tgSettings(), token = await tgToken(); let bot = st.botUsername;
    if (token && !bot) { const me = await tgCall('getMe', {}, token); if (me.ok) bot = me.result.username; }
    return { linked: !!c.u.tg_id, available: !!(token && bot), url: token && bot ? `https://t.me/${bot}?start=${await linkCode(c.u)}` : null };
  });
  R('POST', '/api/tg/unlink', ['parent', 'student'], async c => {
    const arr = await loadPart(c.u.part), u = arr.find(x => x.id === c.u.id); if (u?.tg_id) { await S.del('tglink/' + u.tg_id); delete u.tg_id; await savePart(c.u.part, arr); } return { ok: 1 };
  });
  // Bosh sahifa statistikasi
  R('GET', '/api/stats', ['admin'], async () => {
    const cl = await getClasses(), kids = (await pmap(cl.map(k => k.id), i => loadPart('c' + i))).flat(), parents = await loadPart('parent');
    return { classes: cl.length, groups: cl.filter(k => k.tg_chat).length, teachers: (await loadPart('teacher')).length, students: kids.length, parents: parents.length,
      linked: kids.filter(k => k.tg_id).length + parents.filter(p => p.tg_id).length, lessons: ((await S.get('schedule')) || []).length, bot: !!(await tgToken()) };
  });

  // ---------- Kirish nuqtasi ----------
  const json = (code, data, headers = [], token) => { const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); headers.forEach(x => h.append('Set-Cookie', x)); if (token) h.set('X-Session-Token', token); return new Response(JSON.stringify(data), { status: code, headers: h }); };

  return async function handle(req) {
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/', method = req.method;
    try {
      await ready();
      const forwardedHttps = (req.headers.get('x-forwarded-proto') || '').includes('https'), https = url.protocol === 'https:' || forwardedHttps;
      const origin = (https ? 'https://' : 'http://') + (req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host);
      // Telegram webhook (maxfiy yo'l + sarlavha bilan himoyalangan)
      const wh = /^\/api\/tg\/([A-Za-z0-9]+)$/.exec(path);
      if (method === 'POST' && wh) {
        const st = await tgSettings();
        if (!st.whSecret || wh[1] !== st.whSecret || req.headers.get('x-telegram-bot-api-secret-token') !== st.whSecret.slice(0, 32)) return json(403, { error: 'Ruxsat yo‘q' });
        try { await botUpdate(await req.json()); } catch (e) { console.error('tg update:', e.message); }
        return json(200, { ok: 1 });
      }
      if (method !== 'GET') {
        const o = req.headers.get('origin'); if (o && new URL(o).host !== new URL(origin).host) throw bad('Ruxsat yo‘q', 403);
        if (!(req.headers.get('content-type') || '').includes('application/json')) throw bad('Noto‘g‘ri so‘rov turi', 415);
      }
      const q = Object.fromEntries(url.searchParams);
      for (const r of routes) {
        if (r.method !== method) continue; const m = r.re.exec(path); if (!m) continue;
        const cookies = [], c = { req, query: q, params: m.groups || {}, origin, cookie: v => cookies.push(v + '; Path=/; HttpOnly; SameSite=Lax' + (https ? '; Secure' : '')) };
        if (method !== 'GET' && method !== 'DELETE') c.body = await req.json().catch(() => ({}));
        if (r.roles !== 'public') {
          c.u = await sessionUser(req); if (!c.u) throw bad('Kirish talab qilinadi', 401);
          if (r.roles && !r.roles.includes(c.u.role)) throw bad('Ruxsat yo‘q', 403);
        }
        const out = await r.fn(c); return json(200, out, cookies, c.token);
      }
      throw bad('Topilmadi', 404);
    } catch (e) {
      if (e instanceof HttpError) return json(e.code, { error: e.message });
      console.error(e); return json(500, { error: 'Server xatosi. Birozdan keyin qayta urinib ko‘ring' });
    }
  };
}
