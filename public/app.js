const DAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9а-яё]/gi, '');
let me = null, meta = { good: [], bad: [] }, classes = [], tab = '';
const TABS = {
  admin: [['home', 'Bosh sahifa'], ['rec', 'Baholar'], ['tt', 'Dars jadvali'], ['cls', 'Sinflar'], ['tch', 'O‘qituvchilar'], ['stu', 'O‘quvchilar'], ['adm', 'Adminlar'], ['xl', 'Excel'], ['tg', 'Telegram']],
  teacher: [['sch', 'Dars jadvali'], ['rec', 'Baho va test']],
  student: [['me', 'Natijalarim']], parent: [['me', 'Farzandim natijalari']]
};
function toast(t, err) { const e = $('#toast'); e.textContent = t; e.className = 'show' + (err ? ' err' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 4200); }
// index.html fayl sifatida ochilsa (server yo'q), backend brauzerning o'zida ishlaydi: "sinov rejimi".
const FILE_MODE = location.protocol === 'file:';
let demoP = null, demoToken = ''; try { demoToken = localStorage.getItem('demo:token') || ''; } catch { }
const loadDemo = () => demoP ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = 'demo-backend.js';
  s.onload = () => res(window.SchoolDemo); s.onerror = () => { demoP = null; rej(new Error('demo-backend.js fayli topilmadi. Butun papkani birga saqlang')); }; document.head.appendChild(s);
});
async function api(p, o = {}) {
  const method = o.method || 'GET', body = o.body ? JSON.stringify(o.body) : undefined; let r;
  if (FILE_MODE) {
    const h = { 'Content-Type': 'application/json' }; if (demoToken) h['x-session'] = demoToken;
    r = await (await loadDemo())(new Request('https://demo.local/api/' + p, { method, headers: h, body }));
    const t = r.headers.get('x-session-token'); if (p === 'logout') demoToken = ''; else if (t) demoToken = t;
    try { localStorage.setItem('demo:token', demoToken); } catch { }
  } else r = await fetch('/api/' + p, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && me && p !== 'login') { me = null; loginV(); }
  if (!r.ok) throw new Error(j.error || 'Xatolik yuz berdi');
  return j;
}
function resetDemo() { if (confirm('Sinov rejimidagi barcha ma’lumotlar o‘chirilsinmi? Admin login va boshlang‘ich parol qayta tiklanadi.')) { window.SchoolDemoReset?.(); try { localStorage.removeItem('demo:token'); } catch { } location.reload(); } }
const run = async f => { try { await f(); } catch (e) { toast(e.message, 1); } };
const clsOpts = (sel, all) => (all ? '<option value="">Barcha sinflar</option>' : '') + classes.map(c => `<option value="${c.id}" ${c.id == sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
const gradeH = g => g ? `<span class="g ${g >= 8 ? 'hi' : g >= 5 ? 'mid' : 'lo'}">${g}</span>` : '—';
const starsH = n => n ? `<span class="star">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>` : '—';
const tagsH = (a, k) => (a || []).map(x => `<span class="tag ${k}">${esc(x)}</span>`).join('');
const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '—';
function modal(html) { const m = document.createElement('div'); m.className = 'modal'; m.id = 'md'; m.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; m.onclick = e => { if (e.target === m) m.remove(); }; document.body.appendChild(m); const f = m.querySelector('input,select,button'); f && f.focus(); return m; }
const closeModal = () => $('#md')?.remove();
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
const busy = async (btn, f) => { if (btn) btn.disabled = true; try { await f(); } catch (e) { toast(e.message, 1); } finally { if (btn) btn.disabled = false; } };

// Logodagi shakllardan olingan bezak
const MARK = `<svg viewBox="0 0 584 460" aria-hidden="true"><g fill="#fff"><rect x="0" y="4" width="82" height="453"/><rect x="85" y="4" width="122" height="223"/><circle cx="350" cy="117" r="117"/><rect x="493" y="4" width="91" height="453"/><circle cx="234" cy="350" r="117"/><rect x="378" y="234" width="89" height="223"/></g></svg>`;

function loginV() {
  $('#top').innerHTML = '';
  $('#app').style.cssText = 'max-width:none;padding:0';
  $('#app').innerHTML = `<div class="auth"><aside class="auth-art">${MARK}<b>Muhammad al Xorazmiy maktabi</b><p>Guliston filiali. Baholar, dars jadvali va uy vazifalari bir joyda.</p></aside>
  <section class="auth-form"><form id="lf"><img src="logo.png" alt="Muhammad al Xorazmiy maktabi logotipi"><h1>Portalga kirish</h1><p class="mut" style="margin:0">Muhammad al Xorazmiy nomidagi ixtisoslashtirilgan maktabi, Guliston filiali</p>
  <label for="lg">Login</label><input id="lg" autocomplete="username" autocapitalize="none" spellcheck="false" required><label for="pw">Parol</label><input id="pw" type="password" autocomplete="current-password" required>
  <button class="btn" id="lgb" type="submit">Kirish</button><p class="mut">Login va parolni maktab ma’muriyati beradi.</p>${FILE_MODE ? '<div class="warn file"><b>Sinov rejimi.</b> Sayt kompyuterdan ochilgan: <b>Admin</b> logini va administrator paroli bilan kiring. Ma’lumotlar faqat shu brauzerda saqlanadi va boshqa foydalanuvchilarga ko‘rinmaydi. Hamma uchun ishlashi uchun saytni Netlify’ga joylang.</div>' : ''}</form></section></div>`;
  $('#lf').onsubmit = e => { e.preventDefault(); busy($('#lgb'), async () => { me = await api('login', { method: 'POST', body: { login: $('#lg').value, password: $('#pw').value } }); await start(); }); };
  $('#lg').focus();
}
async function start() {
  $('#app').style.cssText = ''; $('#toast').className = '';
  [meta, classes] = await Promise.all([api('meta'), api('classes')]);
  drawHeader();
  const T = TABS[me.role];
  $('#nav').innerHTML = T.map(t => `<button data-t="${t[0]}">${t[1]}</button>`).join('');
  $('#nav').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.t); };
  go(T[0][0]);
}
function drawHeader() {
  $('#top').innerHTML = `<div class="hd"><img src="logo.png" alt=""><div><b>Muhammad al Xorazmiy maktabi</b><span class="sub">Guliston filiali</span></div><div class="sp"></div><span class="who">${esc(me.name)}</span>
  <button class="btn ghost sm" onclick="changePw()">Parolni almashtirish</button><button class="btn sm" onclick="logout()">Chiqish</button></div>
  ${FILE_MODE ? '<div class="warn"><span><b>Sinov rejimi.</b> Ma’lumotlar faqat shu brauzerda saqlanadi. Telegram va boshqa foydalanuvchilar ishlashi uchun saytni Netlify’ga joylang.</span><button class="btn sm" onclick="resetDemo()">Ma’lumotlarni tozalash</button></div>' : ''}${me.defaultPw ? '<div class="warn"><span><b>Standart parol o‘rnatilgan.</b> Sayt hamma uchun ochiq, shuning uchun administrator parolini hoziroq almashtiring.</span><button class="btn sm" onclick="changePw()">Parolni almashtirish</button></div>' : ''}<nav id="nav"></nav>`;
}
async function go(t) {
  tab = t; document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  $('#app').innerHTML = '<p class="mut">Yuklanmoqda…</p>'; await run(() => VIEWS[t]());
}
async function logout() { await api('logout', { method: 'POST' }).catch(() => { }); me = null; loginV(); }
function changePw() {
  modal(`<h2>Parolni almashtirish</h2><label for="po">Eski parol</label><input id="po" type="password" autocomplete="current-password"><label for="pn">Yangi parol (kamida 5 belgi)</label><input id="pn" type="password" autocomplete="new-password">
  <div class="bar"><button class="btn" id="pb">Saqlash</button><button class="btn ghost" onclick="closeModal()">Bekor qilish</button></div>`);
  $('#pb').onclick = () => busy($('#pb'), async () => { await api('password', { method: 'POST', body: { old: $('#po').value, pw: $('#pn').value } }); closeModal(); toast('Parol almashtirildi'); me.defaultPw = false; drawHeader(); $('#nav').innerHTML = TABS[me.role].map(t => `<button data-t="${t[0]}">${t[1]}</button>`).join(''); $('#nav').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.t); }; go(tab); });
}

// ---- Excel (brauzerda ishlaydi) ----
let xlP = null;
const loadXL = () => xlP ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  s.onload = () => res(window.XLSX); s.onerror = () => { xlP = null; rej(new Error('Excel moduli yuklanmadi. Internetga ulanishni tekshiring')); }; document.head.appendChild(s);
});
async function saveXlsx(rows, file) { const X = await loadXL(), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows), 'Sheet1'); X.writeFile(wb, file); }
const TEMPLATES = {
  schedule: [[{ 'O‘qituvchi login': 'AliValiyev', 'Kun': 'Dushanba', 'Soat': 1, 'Sinf': '7-Green' }], 'dars-jadvali-shablon.xlsx'],
  teachers: [[{ 'Ism Familiya': 'Azizbek Eshbekov', 'Fan': 'Rabototexnika', 'Login': 'AzizbekEshbekov', 'Parol': 'alxorazmiy1' }, { 'Ism Familiya': 'Ali Valiyev', 'Fan': 'Matematika', 'Login': 'AliValiyev', 'Parol': 'alxorazmiy2' }], 'oqituvchilar-shablon.xlsx'],
  students: [[{ 'Ism Familiya': 'Karim Karimov', 'Sinf': '5-Green', 'Login': 'KarimKarimov', 'Parol': 'alxorazmiy1', 'Ota-ona login': 'KarimovOta', 'Ota-ona parol': 'alxorazmiy1' }, { 'Ism Familiya': 'Madina Aliyeva', 'Sinf': '7-Blue', 'Login': 'MadinaAliyeva', 'Parol': 'alxorazmiy2', 'Ota-ona login': '', 'Ota-ona parol': '' }], 'oquvchilar-shablon.xlsx']
};
const tpl = k => run(() => saveXlsx(...TEMPLATES[k]));
async function exportRecs(btn) {
  await busy(btn, async () => {
    const c = $('#fc2')?.value, r = await api('records?limit=all' + (c ? '&class_id=' + c : ''));
    if (!r.length) return toast('Yuklab olish uchun yozuv yo‘q', 1);
    await saveXlsx(r.map(r => ({ 'O‘quvchi': r.student, 'Sinf': r.cls, 'Fan': r.subject, 'Sana': r.date, 'Baho (1-10)': r.grade ?? '', 'Uy vazifasi (1-10)': r.hw_grade ?? '', 'Axloq (1-5)': r.stars ?? '', 'Yaxshi hislatlar': r.good.join(', '), 'Yomon hislatlar': r.bad.join(', '), 'Test ball': r.test_score ?? '', 'Test max': r.test_max ?? '', 'Test javoblari': r.answers || '', 'Izoh': r.note || '', 'O‘qituvchi': r.teacher || '' })), 'baholar.xlsx');
  });
}
async function imp(kind, inp) {
  const f = inp.files[0]; if (!f) return; const out = $('#res-' + kind);
  await run(async () => {
    const X = await loadXL(), wb = X.read(await f.arrayBuffer()), raw = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    const pick = (r, ...n) => { for (const k of Object.keys(r)) if (n.includes(norm(k))) return String(r[k]).trim(); return ''; };
    const rows = raw.map((r, i) => kind === 'schedule' ? { row: i + 2, teacher_login: pick(r, 'oqituvchilogin', 'login'), day: pick(r, 'kun'), period: pick(r, 'soat'), sinf: pick(r, 'sinf') }
      : { row: i + 2, name: pick(r, 'ismfamiliya', 'ism', 'fio'), login: pick(r, 'login'), password: pick(r, 'parol'), subject: pick(r, 'fan'), sinf: pick(r, 'sinf'), parent_login: pick(r, 'otaonalogin'), parent_password: pick(r, 'otaonaparol') });
    if (!rows.length) return toast('Faylda qator topilmadi', 1);
    let ok = 0; const errors = [];
    for (let i = 0; i < rows.length; i += 40) {
      out.innerHTML = `<p class="mut">Yuklanmoqda… ${Math.min(i + 40, rows.length)} / ${rows.length}</p>`;
      const r = await api('import/' + kind, { method: 'POST', body: { rows: rows.slice(i, i + 40) } }); ok += r.ok; errors.push(...r.errors);
    }
    out.innerHTML = `<p><b>${ok} ta</b> yozuv qo‘shildi yoki yangilandi.</p>` + (errors.length ? `<ul class="errs">${errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : '');
    inp.value = '';
  });
}

// ---- yozuvlar jadvali ----
function recTable(rows, o = {}) {
  if (!rows.length) return '<p class="mut">Hozircha yozuv yo‘q.</p>';
  return `<div class="wrap"><table><tr><th>Sana</th>${o.hideStudent ? '' : '<th>O‘quvchi</th>'}<th>Fan</th><th>Baho</th><th>Uy vaz.</th><th>Axloq</th><th>Hulq</th><th>Test</th><th>Izoh</th><th></th></tr>` +
    rows.map(r => `<tr><td style="white-space:nowrap">${esc(r.date)}</td>${o.hideStudent ? '' : `<td>${esc(r.student)}<div class="mut">${esc(r.cls)}</div></td>`}<td>${esc(r.subject)}<div class="mut">${esc(r.teacher)}</div></td>
    <td>${gradeH(r.grade)}</td><td>${gradeH(r.hw_grade)}</td><td>${starsH(r.stars)}</td><td>${tagsH(r.good, '')}${tagsH(r.bad, 'b')}</td>
    <td>${r.test_max != null ? `${r.test_score ?? 0}/${r.test_max}` : '—'}${r.answers ? `<div class="mut">Javoblar: ${esc(r.answers)}</div>` : ''}</td><td>${esc(r.note)}</td>
    <td>${!o.noDel && (me.role === 'admin' || r.teacher_id === me.id) ? `<button class="btn del" onclick="delRec(${r.id},${r.student_id})">O‘chirish</button>` : ''}</td></tr>`).join('') + '</table></div>';
}
function delRec(id, sid) { if (confirm('Yozuv o‘chirilsinmi?')) run(async () => { await api(`records/${id}?student_id=${sid}`, { method: 'DELETE' }); loadRecs(); }); }
async function loadRecs() {
  const c = $('#fc2').value;
  if (me.role === 'admin' && !c) { $('#recs').innerHTML = '<p class="mut">Yozuvlarni ko‘rish uchun sinfni tanlang.</p>'; return; }
  $('#recs').innerHTML = recTable(await api('records' + (c ? '?class_id=' + c : '')));
}
async function loadStu() {
  const c = $('#fc').value;
  if (!c) { $('#fs').innerHTML = '<option value="">Avval sinfni tanlang</option>'; return; }
  const s = await api('students?class_id=' + c);
  $('#fs').innerHTML = s.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('') || '<option value="">Bu sinfda o‘quvchi yo‘q</option>';
}
async function saveRec(btn) {
  await busy(btn, async () => {
    const v = n => document.querySelector(`input[name=${n}]:checked`)?.value || '', all = n => [...document.querySelectorAll(`input[name=${n}]:checked`)].map(x => x.value);
    const r = await api('records', { method: 'POST', body: { student_id: +$('#fs').value, class_id: +$('#fc').value, subject: $('#fn').value, date: $('#fd').value, grade: v('gr'), stars: v('st'), good: all('gd'), bad: all('bd'), test_score: $('#ts').value, test_max: $('#tm').value, answers: $('#ta').value, note: $('#nt').value } });
    toast(r.telegram ? 'Saqlandi. Telegramga yuborildi' : 'Saqlandi');
    document.querySelectorAll('#frm input[type=checkbox]').forEach(x => x.checked = false);
    document.querySelectorAll('#frm input[type=radio][value=""]').forEach(x => x.checked = true);
    ['ts', 'tm', 'ta', 'nt'].forEach(i => $('#' + i).value = ''); loadRecs();
  });
}
const VIEWS = {};
VIEWS.rec = async () => {
  const adm = me.role === 'admin', N = (n, k, arr) => arr.map(x => `<label class="chip ${k}"><input type="checkbox" name="${n}" value="${esc(x)}"><span>${esc(x)}</span></label>`).join('');
  $('#app').innerHTML = `<section class="panel" id="frm"><h2>Yangi yozuv</h2>
  <div class="grid"><div><label for="fc">Sinf</label><select id="fc" onchange="run(loadStu)">${clsOpts('')}<option value="" selected disabled hidden>Sinfni tanlang</option></select></div><div><label for="fs">O‘quvchi</label><select id="fs"><option value="">Avval sinfni tanlang</option></select></div>
  <div><label for="fn">Fan</label><input id="fn" value="${esc(me.subject || '')}" ${adm ? '' : 'readonly'}></div><div><label for="fd">Sana</label><input id="fd" type="date" value="${today()}"></div></div>
  <label>Baho (1–10)</label><div class="chips"><label class="chip c"><input type="radio" name="gr" value="" checked><span>—</span></label>${Array.from({ length: 10 }, (_, i) => `<label class="chip c"><input type="radio" name="gr" value="${i + 1}"><span>${i + 1}</span></label>`).join('')}</div>
  <label>Darsdagi axloq (yulduz)</label><div class="chips"><label class="chip"><input type="radio" name="st" value="" checked><span>—</span></label>${[1, 2, 3, 4, 5].map(n => `<label class="chip"><input type="radio" name="st" value="${n}"><span>${'★'.repeat(n)}</span></label>`).join('')}</div>
  <label>Yaxshi hislatlar</label><div class="chips">${N('gd', '', meta.good)}</div>
  <label>Yomon hislatlar</label><div class="chips">${N('bd', 'b', meta.bad)}</div>
  <div class="grid"><div><label for="ts">Test balli</label><input id="ts" type="number" min="0"></div><div><label for="tm">Test maksimal bali</label><input id="tm" type="number" min="0"></div><div><label for="ta">Test javoblari</label><input id="ta" placeholder="1-A, 2-C, 3-B"></div></div>
  <label for="nt">Izoh</label><textarea id="nt" rows="2"></textarea><div class="bar"><button class="btn" onclick="saveRec(this)">Saqlash</button></div></section>
  <section class="panel"><div class="bar"><h2>Yozuvlar</h2><select id="fc2" onchange="run(loadRecs)" aria-label="Sinf bo‘yicha saralash">${clsOpts('', 1)}</select><button class="btn ghost sm" onclick="exportRecs(this)">Excelga yuklab olish</button></div>
  ${me.role === 'teacher' ? '<p class="mut">Siz yozgan yozuvlar va sinf rahbari bo‘lgan sinfingiz yozuvlari ko‘rinadi.</p>' : ''}<div id="recs"></div></section>`;
  $('#fc').value = ''; await loadRecs();
};
VIEWS.me = async () => {
  const [rows, hw, link] = await Promise.all([api('records'), api('homework'), api('tg/link')]), by = {};
  rows.forEach(r => (by[r.student_id] ??= { name: r.student, cls: r.cls, rows: [] }).rows.push(r));
  const tgCard = `<section class="panel"><h2>Telegramda xabar olish</h2>${link.linked ? '<p>Telegram ulangan. Yangi baho va uy vazifalari shu yerga ham yuboriladi.</p><button class="btn ghost sm" onclick="tgUnlink()">Uzish</button>'
    : link.available ? '<p>Baho, hulq va uy vazifalari haqidagi xabarlarni Telegramda oling. Tugmani bosib, botda "Start" ni bosing.</p><a class="btn" target="_blank" rel="noopener" href="' + esc(link.url) + '">Telegramni ulash</a> <button class="btn ghost" onclick="go(tab)">Ulandim, yangilash</button>'
      : '<p class="mut">Telegram bot hali sozlanmagan. Maktab ma’muriyatiga murojaat qiling.</p>'}</section>`;
  $('#app').innerHTML = tgCard + `<section class="panel"><h2>Uy vazifalari</h2>${hw.length ? `<div class="wrap"><table><tr><th>Berilgan</th><th>Fan</th><th>Topshiriq</th><th>Muddat</th></tr>${hw.slice(0, 15).map(h => `<tr><td>${esc(h.date)}</td><td>${esc(h.subject)}<div class="mut">${esc(h.teacher)}</div></td><td>${esc(h.text)}</td><td>${esc(h.due) || '—'}</td></tr>`).join('')}</table></div>` : '<p class="mut">Hozircha uy vazifasi yo‘q.</p>'}</section>` +
    (Object.values(by).map(g => `<section class="panel"><h2>${esc(g.name)}<small>${esc(g.cls)}</small></h2><div class="stats">
    <div><b>${avg(g.rows.filter(r => r.grade).map(r => r.grade))}</b>o‘rtacha baho (10 dan)</div><div><b>${(a => a === '—' ? a : a + ' ★')(avg(g.rows.filter(r => r.stars).map(r => r.stars)))}</b>o‘rtacha axloq</div>
    <div><b>${g.rows.reduce((n, r) => n + r.good.length, 0)} / ${g.rows.reduce((n, r) => n + r.bad.length, 0)}</b>yaxshi / yomon hislat</div></div>${recTable(g.rows, { hideStudent: 1, noDel: 1 })}</section>`).join('')
      || '<section class="panel"><h2>Natijalar</h2><p class="mut">Hozircha yozuv yo‘q. Birinchi baho qo‘yilgach shu yerda ko‘rinadi.</p></section>');
};
function tgUnlink() { run(async () => { await api('tg/unlink', { method: 'POST', body: {} }); toast('Telegram uzildi'); go(tab); }); }

// ---- Administrator: bosh sahifa ----
VIEWS.home = async () => {
  const s = await api('stats');
  const step = (done, t, d, to) => `<li class="${done ? 'done' : ''}"><b>${t}</b>${d}${!done && to ? ` <a href="#" onclick="go('${to}');return false">Ochish</a>` : ''}</li>`;
  $('#app').innerHTML = `<section class="panel"><h1>Xush kelibsiz, ${esc(me.name)}</h1><p class="mut" style="margin:0 0 12px">Maktab portalining umumiy holati</p><div class="stats">
  <div><b>${s.teachers}</b>o‘qituvchi</div><div><b>${s.students}</b>o‘quvchi</div><div><b>${s.parents}</b>ota-ona hisobi</div><div><b>${s.lessons}</b>jadvaldagi dars</div><div><b>${s.groups}/${s.classes}</b>sinf guruhi ulangan</div><div><b>${s.linked}</b>shaxsiy Telegram ulanishi</div></div></section>
  <section class="panel"><h2>Ishga tushirish bosqichlari</h2><ol class="steps">
  ${step(!me.defaultPw, 'Administrator parolini almashtiring', 'Hozir standart parol o‘rnatilgan, uni hamma biladi.', null)}
  ${step(s.teachers > 0, 'O‘qituvchilarni qo‘shing', '“O‘qituvchilar” bo‘limida bittalab yoki “Excel” orqali ko‘pchilik bilan.', 'tch')}
  ${step(s.students > 0, 'O‘quvchilar va ota-onalarni yuklang', 'Excel shabloni orqali sinf bo‘yicha yuklash eng tez usul.', 'xl')}
  ${step(s.lessons > 0, 'Dars jadvalini kiriting', 'O‘qituvchi kirganda birinchi bo‘lib o‘z jadvalini ko‘radi.', 'tt')}
  ${step(s.bot, 'Telegram botni ulang', '@BotFather bergan tokenni kiriting.', 'tg')}
  ${step(s.groups > 0, 'Sinf guruhlarini bog‘lang', '“Sinflar” bo‘limida har sinfga Telegram guruh ID sini yozing.', 'cls')}
  </ol></section>`;
};

// ---- Sinflar ----
VIEWS.cls = async () => {
  const t = await api('users?role=teacher'); classes = await api('classes');
  $('#app').innerHTML = `<section class="panel"><h2>Sinflar va sinf rahbarlari</h2><p class="mut">Telegram guruh ID sini kiritsangiz, shu sinf o‘quvchilariga qo‘yilgan baholar va uy vazifalari guruhga avtomatik yuboriladi. Guruh ID sini bilish uchun botni guruhga qo‘shing: bot ID ni o‘zi yozadi (yoki guruhda <span class="code">/id</span> deb yozing).</p>
  <div class="wrap"><table><tr><th>Sinf</th><th>Sinf rahbar</th><th>Telegram guruh ID</th><th></th></tr>${classes.map(c => `<tr><td><span class="dot ${c.color.toLowerCase()}"></span>${esc(c.name)}</td>
  <td><select id="ct${c.id}" aria-label="${esc(c.name)} sinf rahbari"><option value="">—</option>${t.map(x => `<option value="${x.id}" ${x.id === c.teacher_id ? 'selected' : ''}>${esc(x.name)} (${esc(x.subject)})</option>`).join('')}</select></td>
  <td><input id="cg${c.id}" value="${esc(c.tg_chat || '')}" placeholder="-1001234567890" aria-label="${esc(c.name)} guruh ID"></td><td style="white-space:nowrap"><button class="btn sm" onclick="saveCls(${c.id},this)">Saqlash</button> <button class="btn ghost sm" onclick="testCls(${c.id},this)">Sinash</button></td></tr>`).join('')}</table></div></section>`;
};
function saveCls(id, b) { busy(b, async () => { await api('classes/' + id, { method: 'PUT', body: { teacher_id: +$('#ct' + id).value || null, tg_chat: $('#cg' + id).value } }); classes = await api('classes'); toast('Saqlandi'); }); }
function testCls(id, b) { busy(b, async () => { await api('classes/' + id, { method: 'PUT', body: { teacher_id: +$('#ct' + id).value || null, tg_chat: $('#cg' + id).value } }); await api('telegram/test', { method: 'POST', body: { class_id: id } }); toast('Sinov xabari guruhga yuborildi'); }); }

// ---- O'qituvchi / admin / o'quvchi ro'yxatlari ----
async function usersV(role) {
  const L = await api('users?role=' + role), T = role === 'teacher';
  $('#app').innerHTML = `<section class="panel"><h2>${T ? 'O‘qituvchi qo‘shish' : 'Yangi administrator qo‘shish'}</h2><div class="grid"><div><label for="un">Ism familiya</label><input id="un"></div>
  ${T ? '<div><label for="us">Fan</label><input id="us"></div>' : ''}<div><label for="ul">Login</label><input id="ul" autocapitalize="none"></div><div><label for="up">Parol</label><input id="up"></div></div>
  <div class="bar"><button class="btn" onclick="addUser('${role}',this)">Saqlash</button></div><p class="mut">Mavjud login kiritilsa, uning ma’lumoti va paroli yangilanadi. Parollar shifrlangan holda saqlanadi, ularni ko‘rib bo‘lmaydi.</p></section>
  <section class="panel"><h2>Ro‘yxat (${L.length})</h2><div class="wrap"><table><tr><th>Ism familiya</th>${T ? '<th>Fan</th>' : ''}<th>Login</th><th></th></tr>${L.map(u => `<tr><td>${esc(u.name)}</td>${T ? `<td>${esc(u.subject)}</td>` : ''}<td>${esc(u.login)}</td><td>${u.id === me.id ? '' : `<button class="btn del" onclick="delUser(${u.id})">O‘chirish</button>`}</td></tr>`).join('')}</table></div></section>`;
}
VIEWS.tch = () => usersV('teacher'); VIEWS.adm = () => usersV('admin');
function addUser(role, b) { busy(b, async () => { await api('users', { method: 'POST', body: { role, name: $('#un').value, subject: $('#us')?.value, login: $('#ul').value, password: $('#up').value } }); toast('Saqlandi'); go(tab); }); }
function delUser(id) { if (confirm('Foydalanuvchi o‘chirilsinmi? (o‘quvchi bo‘lsa, uning baholari ham o‘chadi)')) run(async () => { await api('users/' + id, { method: 'DELETE' }); go(tab); }); }
VIEWS.stu = async () => {
  $('#app').innerHTML = `<section class="panel"><h2>O‘quvchi qo‘shish</h2><div class="grid"><div><label for="sn">Ism familiya</label><input id="sn"></div><div><label for="sc">Sinf</label><select id="sc">${clsOpts()}</select></div>
  <div><label for="sl">Login</label><input id="sl" autocapitalize="none"></div><div><label for="sp">Parol</label><input id="sp"></div><div><label for="pl">Ota-ona logini (ixtiyoriy)</label><input id="pl" autocapitalize="none"></div><div><label for="pp">Ota-ona paroli</label><input id="pp"></div></div>
  <div class="bar"><button class="btn" onclick="addStu(this)">Saqlash</button></div></section>
  <section class="panel"><div class="bar"><h2>O‘quvchilar</h2><select id="sf" onchange="run(loadStuList)" aria-label="Sinf bo‘yicha saralash">${clsOpts('', 1)}</select></div><div id="slist"></div></section>`;
  await loadStuList();
};
async function loadStuList() {
  const c = $('#sf').value, L = await api('users?role=student' + (c ? '&class_id=' + c : ''));
  $('#slist').innerHTML = L.length ? `<div class="wrap"><table><tr><th>Ism familiya</th><th>Sinf</th><th>Login</th><th>Ota-ona logini</th><th>Telegram</th><th></th></tr>${L.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.cls)}</td><td>${esc(u.login)}</td><td>${esc(u.parents)}</td><td>${u.tg ? '<span class="pill ok">ulangan</span>' : '—'}</td><td><button class="btn del" onclick="delUser(${u.id})">O‘chirish</button></td></tr>`).join('')}</table></div>` : '<p class="mut">Hozircha o‘quvchi yo‘q. Yuqoridagi shakldan yoki “Excel” bo‘limidan qo‘shing.</p>';
}
function addStu(b) { busy(b, async () => { await api('users', { method: 'POST', body: { role: 'student', name: $('#sn').value, class_id: +$('#sc').value, login: $('#sl').value, password: $('#sp').value, parent_login: $('#pl').value, parent_password: $('#pp').value } }); toast('Saqlandi'); go(tab); }); }
VIEWS.xl = async () => {
  const card = (k, t, cols) => `<section class="panel"><h2>${t}</h2><p class="mut">Ustunlar: ${cols}</p><div class="bar"><button class="btn ghost sm" onclick="tpl('${k}')">Shablonni yuklab olish</button></div>
  <label for="f-${k}">To‘ldirilgan Excel faylni tanlang (.xlsx)</label><input id="f-${k}" type="file" accept=".xlsx,.xls" onchange="imp('${k}',this)"><div id="res-${k}"></div></section>`;
  $('#app').innerHTML = card('teachers', 'O‘qituvchilarni Excel orqali yuklash', 'Ism Familiya, Fan, Login, Parol') +
    card('students', 'O‘quvchilarni Excel orqali yuklash', 'Ism Familiya, Sinf (masalan 5-Green), Login, Parol, Ota-ona login, Ota-ona parol (oxirgi ikkitasi ixtiyoriy)') +
    '<section class="panel"><h2>Baholarni yuklab olish</h2><p class="mut">Sinf bo‘yicha yuklash uchun “Baholar” bo‘limidan foydalaning.</p><div class="bar"><button class="btn" onclick="exportRecs(this)">Barcha baholar (Excel)</button></div></section>';
};

// ---- Telegram (administrator) ----
VIEWS.tg = async () => {
  const t = await api('telegram'), bot = t.bot && !t.bot.error ? t.bot : null;
  $('#app').innerHTML = `<section class="panel"><h2>Telegram bot</h2>
  <p>Holati: ${!t.configured ? '<span class="pill no">ulanmagan</span>' : bot ? `<span class="pill ok">ulangan</span> <b>@${esc(bot.username)}</b>` : `<span class="pill no">xato</span> <span class="mut">${esc(t.bot?.error || '')}</span>`}</p>
  ${t.source === 'env' ? '<p class="mut">Token Netlify muhit o‘zgaruvchisidan (<span class="code">TELEGRAM_BOT_TOKEN</span>) olinmoqda.</p>' : `<label for="tk">Bot tokeni</label><div class="row2"><input id="tk" placeholder="123456789:AAH..." autocomplete="off" spellcheck="false" value=""><button class="btn" onclick="saveTok(this)">Saqlash</button></div>
  <p class="mut">${t.masked ? 'Saqlangan token: <span class="code">' + esc(t.masked) + '</span>. ' : ''}Tokenni <b>@BotFather</b> dan oling: <span class="code">/newbot</span> yuboring va ko‘rsatmalarga amal qiling.</p>${t.masked ? '<button class="btn del" onclick="delTok()">Tokenni o‘chirish</button>' : ''}`}</section>
  <section class="panel"><h2>Botni faollashtirish</h2><p>Faollashtirilgach bot: guruhga qo‘shilganda guruh ID sini o‘zi yozadi, <span class="code">/id</span> buyrug‘iga javob beradi va ota-onalarni shaxsiy xabarlarga ulaydi.</p>
  <p>Holati: ${t.webhook?.ok ? '<span class="pill ok">faol</span>' : '<span class="pill no">faol emas</span>'} ${t.webhook?.error ? `<span class="mut">Oxirgi xato: ${esc(t.webhook.error)}</span>` : ''}</p>
  <div class="bar"><button class="btn" ${t.configured ? '' : 'disabled'} onclick="setHook(this)">${t.webhook?.ok ? 'Qayta ulash' : 'Botni faollashtirish'}</button></div>${t.origin.startsWith('https://') ? '' : '<p class="mut">Faollashtirish faqat Netlify (HTTPS) manzilida ishlaydi.</p>'}</section>
  <section class="panel"><h2>Sinf guruhini ulash</h2><ol class="steps"><li><b>Botni guruhga qo‘shing</b>Telegramda sinf guruhini oching, a’zo qo‘shish orqali ${bot ? '<span class="code">@' + esc(bot.username) + '</span>' : 'botni'} toping.</li>
  <li><b>Guruh ID sini oling</b>Bot guruhga qo‘shilganda ID ni o‘zi yozadi. Yozmasa, guruhda <span class="code">/id</span> deb yuboring.</li>
  <li><b>ID ni sinfga yozing</b>“Sinflar” bo‘limida tegishli sinf qatoriga kiriting va “Sinash” tugmasini bosing.</li></ol></section>`;
};
function saveTok(b) { busy(b, async () => { const r = await api('telegram', { method: 'PUT', body: { token: $('#tk').value } }); toast('Bot ulandi: @' + r.bot); go(tab); }); }
function delTok() { if (confirm('Bot tokeni o‘chirilsinmi? Telegram xabarlari to‘xtaydi.')) run(async () => { await api('telegram', { method: 'DELETE' }); go(tab); }); }
function setHook(b) { busy(b, async () => { await api('telegram/webhook', { method: 'POST', body: {} }); toast('Bot faollashtirildi'); go(tab); }); }

// ===== Dars jadvali, dars oynasi, uy vazifasi =====
function weekDate(day) { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + day - 1); return ymd(d); }
let LS = null, HQ = {}, SCH = [];
VIEWS.sch = async () => {
  SCH = await api('schedule'); const td = (new Date().getDay() + 6) % 7 + 1, P = Math.max(6, ...SCH.map(x => x.period));
  const cell = (d, p) => SCH.filter(x => x.day === d && x.period === p).map(x => `<button class="les" onclick="openLesson(${x.id})">${esc(x.cls)}<small>${esc(x.subject || '')}</small></button>`).join('');
  $('#app').innerHTML = `<section class="panel"><h2>Mening dars jadvalim<small>${esc(me.name)}${me.subject ? ' · ' + esc(me.subject) : ''}</small></h2>` + (SCH.length ?
    `<p class="mut">Darsni ochish uchun jadvaldagi sinf nomini bosing. Bugungi kun ajratilgan.</p><div class="wrap"><table class="sch"><tr><th>Soat</th>${DAYS.map((n, i) => `<th class="${i + 1 === td ? 'today' : ''}">${n}</th>`).join('')}</tr>` +
    Array.from({ length: P }, (_, i) => `<tr><th>${i + 1}</th>${DAYS.map((_, d) => `<td>${cell(d + 1, i + 1)}</td>`).join('')}</tr>`).join('') + '</table></div>' : '<p>Dars jadvali hali kiritilmagan. Administratorga murojaat qiling.</p>') + '</section>';
};
function openLesson(id) {
  LS = { ...SCH.find(x => x.id === id) }; LS.date = weekDate(LS.day); HQ = {};
  $('#app').innerHTML = `<p><button class="btn ghost sm" onclick="go('sch')">← Jadvalga qaytish</button></p>
  <section class="panel"><h2>${esc(LS.cls)}<small>${esc(LS.subject)} · ${DAYS[LS.day - 1]}, ${LS.period}-soat</small></h2><div class="grid"><div><label for="ld">Dars sanasi</label><input id="ld" type="date" value="${LS.date}" onchange="LS.date=this.value;run(loadLesson)"></div></div><div id="lbody">Yuklanmoqda…</div></section>
  <section class="panel"><h2>Yangi uy vazifasi berish</h2><label for="hwt">Topshiriq</label><textarea id="hwt" rows="3" placeholder="Masalan: 25-betdagi 3–5-mashqlarni bajaring"></textarea>
  <div class="grid"><div><label for="hwd">Topshirish muddati</label><input id="hwd" type="date"></div></div><div class="bar"><button class="btn" onclick="giveHw(this)">Uy vazifasini yuborish</button></div>
  <p class="mut">Vazifa sinfning Telegram guruhiga va ulangan ota-onalarga ham yuboriladi.</p><div id="hwl"></div></section>`;
  run(async () => { await loadLesson(); await loadHw(); });
}
const hulqText = id => { const h = HQ[id]; return h.stars || h.good.length || h.bad.length ? `${'★'.repeat(h.stars)} +${h.good.length} −${h.bad.length}` : 'Hulqi'; };
async function loadLesson() {
  const [st, rc] = await Promise.all([api('students?class_id=' + LS.class_id), api('records?class_id=' + LS.class_id + '&date=' + LS.date + '&subject=' + encodeURIComponent(LS.subject))]);
  const mine = Object.fromEntries(rc.filter(r => r.teacher_id === me.id).map(r => [r.student_id, r]));
  st.forEach(s => { const r = mine[s.id]; HQ[s.id] = r ? { stars: r.stars || 0, good: r.good, bad: r.bad } : { stars: 0, good: [], bad: [] }; });
  const opt = v => '<option value="">—</option>' + Array.from({ length: 10 }, (_, i) => `<option ${v == i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('');
  LS.ids = st.map(s => s.id);
  $('#lbody').innerHTML = st.length ? `<div class="wrap"><table><tr><th>O‘quvchi</th><th>Baho (1–10)</th><th>Hulqi</th><th>Uy vazifasi (1–10)</th><th></th></tr>${st.map(s => { const r = mine[s.id];
    return `<tr><td><span data-nm>${esc(s.name)}</span>${r ? '<div class="mut">saqlangan ✓</div>' : ''}</td><td><select class="sm" id="lg${s.id}" aria-label="Baho">${opt(r?.grade)}</select></td><td><button class="btn ghost sm" id="hb${s.id}" onclick="hulq(${s.id})">${hulqText(s.id)}</button></td>
    <td><select class="sm" id="lh${s.id}" aria-label="Uy vazifasi bahosi">${opt(r?.hw_grade)}</select></td><td><button class="btn sm" onclick="busy(this,()=>saveLes(${s.id}))">Saqlash</button></td></tr>`; }).join('')}</table></div>
    <div class="bar"><button class="btn" onclick="saveAll(this)">Hammasini saqlash</button></div>` : '<p class="mut">Bu sinfda hozircha o‘quvchi yo‘q.</p>';
}
function hulq(id) {
  const h = HQ[id], nm = $('#hb' + id).closest('tr').querySelector('[data-nm]').textContent;
  const ch = (n, k, arr, sel) => arr.map(x => `<label class="chip ${k}"><input type="checkbox" name="${n}" value="${esc(x)}" ${sel.includes(x) ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('');
  modal(`<h2>Hulqi<small>${esc(nm)}</small></h2><label>Darsdagi axloq</label><div class="chips">${[0, 1, 2, 3, 4, 5].map(n => `<label class="chip"><input type="radio" name="hs" value="${n}" ${h.stars === n ? 'checked' : ''}><span>${n ? '★'.repeat(n) : '—'}</span></label>`).join('')}</div>
  <label>Yaxshi hislatlar</label><div class="chips">${ch('hg', '', meta.good, h.good)}</div><label>Yomon hislatlar</label><div class="chips">${ch('hbd', 'b', meta.bad, h.bad)}</div>
  <div class="bar"><button class="btn" onclick="hulqOk(${id})">Tayyor</button><button class="btn ghost" onclick="closeModal()">Bekor qilish</button></div>`);
}
function hulqOk(id) {
  const c = n => [...document.querySelectorAll(`input[name=${n}]:checked`)].map(x => x.value);
  HQ[id] = { stars: +(document.querySelector('input[name=hs]:checked')?.value || 0), good: c('hg'), bad: c('hbd') };
  $('#hb' + id).textContent = hulqText(id); closeModal();
}
async function saveLes(id, quiet) {
  const g = $('#lg' + id).value, w = $('#lh' + id).value, h = HQ[id];
  if (!g && !w && !h.stars && !h.good.length && !h.bad.length) { if (!quiet) toast('Avval baho yoki hulqni belgilang', 1); return false; }
  const r = await api('records', { method: 'POST', body: { student_id: id, class_id: LS.class_id, subject: LS.subject, date: LS.date, grade: g, hw_grade: w, stars: h.stars || '', good: h.good, bad: h.bad, upsert: 1, tg: !quiet } });
  if (!quiet) { toast(r.telegram ? 'Saqlandi. Telegramga yuborildi' : 'Saqlandi'); loadLesson(); }
  return true;
}
function saveAll(btn) {
  busy(btn, async () => {
    let n = 0; for (const id of LS.ids) if (await saveLes(id, 1)) n++;
    if (!n) return toast('Hech narsa belgilanmagan', 1);
    const r = await api('lesson/tg', { method: 'POST', body: { class_id: LS.class_id, date: LS.date, subject: LS.subject } });
    toast(n + ' ta o‘quvchi saqlandi' + (r.telegram ? ', Telegram guruhga yuborildi' : '')); loadLesson();
  });
}
function giveHw(btn) {
  busy(btn, async () => {
    const r = await api('homework', { method: 'POST', body: { class_id: LS.class_id, text: $('#hwt').value, due: $('#hwd').value } });
    $('#hwt').value = ''; toast(r.telegram ? 'Uy vazifasi berildi va Telegramga yuborildi' : 'Uy vazifasi berildi'); loadHw();
  });
}
async function loadHw() {
  const L = await api('homework?class_id=' + LS.class_id);
  $('#hwl').innerHTML = L.length ? `<div class="wrap"><table><tr><th>Berilgan</th><th>Topshiriq</th><th>Muddat</th><th></th></tr>${L.slice(0, 10).map(h => `<tr><td>${esc(h.date)}</td><td>${esc(h.text)}</td><td>${esc(h.due) || '—'}</td><td><button class="btn del" onclick="delHw(${h.id},${h.class_id})">O‘chirish</button></td></tr>`).join('')}</table></div>` : '';
}
function delHw(id, cid) { if (confirm('O‘chirilsinmi?')) run(async () => { await api(`homework/${id}?class_id=${cid}`, { method: 'DELETE' }); loadHw(); }); }
// administrator: dars jadvalini boshqarish
VIEWS.tt = async () => {
  const T = await api('users?role=teacher'), L = await api('schedule');
  L.sort((a, b) => a.teacher.localeCompare(b.teacher, 'uz') || a.day - b.day || a.period - b.period);
  $('#app').innerHTML = `<section class="panel"><h2>Dars qo‘shish</h2>${T.length ? `<div class="grid"><div><label for="tt1">O‘qituvchi</label><select id="tt1">${T.map(t => `<option value="${t.id}">${esc(t.name)} (${esc(t.subject)})</option>`).join('')}</select></div>
  <div><label for="tt2">Kun</label><select id="tt2">${DAYS.map((d, i) => `<option value="${i + 1}">${d}</option>`).join('')}</select></div><div><label for="tt3">Dars soati</label><select id="tt3">${Array.from({ length: 8 }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></div>
  <div><label for="tt4">Sinf</label><select id="tt4">${clsOpts()}</select></div></div><div class="bar"><button class="btn" onclick="addLesson(this)">Qo‘shish</button></div>` : '<p class="mut">Avval “O‘qituvchilar” bo‘limida o‘qituvchi qo‘shing.</p>'}</section>
  <section class="panel"><h2>Excel orqali yuklash</h2><p class="mut">Ustunlar: O‘qituvchi login, Kun, Soat, Sinf</p><div class="bar"><button class="btn ghost sm" onclick="tpl('schedule')">Shablonni yuklab olish</button></div><input type="file" accept=".xlsx,.xls" aria-label="Dars jadvali Excel fayli" onchange="imp('schedule',this)"><div id="res-schedule"></div></section>
  <section class="panel"><h2>Jadval (${L.length} ta dars)</h2>${L.length ? `<div class="wrap"><table><tr><th>O‘qituvchi</th><th>Kun</th><th>Soat</th><th>Sinf</th><th></th></tr>${L.map(x => `<tr><td>${esc(x.teacher)}<div class="mut">${esc(x.subject)}</div></td><td>${DAYS[x.day - 1]}</td><td>${x.period}</td><td>${esc(x.cls)}</td><td><button class="btn del" onclick="delLesson(${x.id})">O‘chirish</button></td></tr>`).join('')}</table></div>` : '<p class="mut">Jadval hali bo‘sh.</p>'}</section>`;
};
function addLesson(b) { busy(b, async () => { await api('schedule', { method: 'POST', body: { teacher_id: +$('#tt1').value, day: +$('#tt2').value, period: +$('#tt3').value, class_id: +$('#tt4').value } }); toast('Qo‘shildi'); go(tab); }); }
function delLesson(id) { if (confirm('Dars o‘chirilsinmi?')) run(async () => { await api('schedule/' + id, { method: 'DELETE' }); go(tab); }); }

run(async () => { try { me = await api('me'); await start(); } catch (e) { me = null; loginV(); } });
