# Muhammad al Xorazmiy maktabi · Guliston filiali — maktab portali

Netlify'da ishlaydi (Netlify Functions + Netlify Blobs). Alohida server yoki ma’lumotlar bazasi kerak emas.

## Birinchi kirish
- Login: `Admin`
- Parol: `Aziz2002@`

Bu ma’lumotlar sayt **birinchi marta** ishga tushganda yaratiladi. Xohlasangiz Netlify'da `ADMIN_LOGIN` va `ADMIN_PASSWORD` muhit o‘zgaruvchilarini qo‘yib, kodda yozilgan parolni almashtirish mumkin (parol GitHub'da ko‘rinmaydi). Repozitoriyni **Private** qilib oching.
Saytda parolni keyin ham «Parolni almashtirish» tugmasi orqali o‘zgartirish mumkin.

## Netlify'ga joylash (GitHub orqali, eng oson)
1. [github.com](https://github.com) da yangi repozitoriy oching va shu papkadagi hamma fayllarni yuklang (`node_modules` kerak emas).
2. [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project** → GitHub → repozitoriyni tanlang.
3. Sozlamalarga tegmang (`netlify.toml` hammasini o‘zi belgilaydi) → **Deploy**.
4. 1–2 daqiqadan keyin `https://sizning-nom.netlify.app` manzili tayyor. **Site configuration → Change site name** orqali manzilni `alxorazmiyguliston` ga o‘zgartirish mumkin.

Boshqa usul (kompyuterdan): `npm i -g netlify-cli`, so‘ng shu papkada `netlify deploy --prod`.

> Netlify'ning oddiy "papkani sudrab tashlash" usuli bu loyiha uchun yaramaydi: funksiyalar paketlari o‘rnatilishi kerak.

## Telegram bot
1. Telegramda **@BotFather** → `/newbot` → bot yarating va tokenni oling.
2. Saytga administrator bo‘lib kiring → **Telegram** bo‘limi → tokenni kiriting → **Saqlash**.
3. Shu bo‘limda **Botni faollashtirish** tugmasini bosing (faqat Netlify manzilida ishlaydi).
4. Botni sinf guruhiga qo‘shing. Bot guruh ID sini o‘zi yozadi (yoki guruhda `/id` deb yuboring).
5. **Sinflar** bo‘limida ID ni tegishli sinfga yozing va **Sinash** ni bosing.

Natija:
- Baho, hulq va uy vazifalari sinf guruhiga yuboriladi.
- Ota-ona yoki o‘quvchi o‘z sahifasida **Telegramni ulash** tugmasini bossa, xabarlar shaxsiy chatiga ham keladi.

Token o‘rniga Netlify'da `TELEGRAM_BOT_TOKEN` muhit o‘zgaruvchisini ham qo‘yish mumkin (Site configuration → Environment variables). Unda token panelda ko‘rinmaydi.

## Foydalanuvchilar
- O‘qituvchi, o‘quvchi va ota-onalarni **Excel** bo‘limidan shablon orqali yuklash mumkin.
- Ota-ona hisobi o‘quvchi qatoridagi "Ota-ona login/parol" ustunlaridan avtomatik yaratiladi.
- Rollar: administrator, o‘qituvchi, o‘quvchi, ota-ona.

## Sinov rejimi (Netlify'siz)
`public/index.html` ni ikki marta bosib oching va `Admin` / `Aziz2002@` bilan kiring. Bu holatda backend brauzerning o‘zida ishlaydi va ma’lumotlar **faqat shu brauzerda** saqlanadi (boshqa odamlar ko‘rmaydi, Telegram ishlamaydi). Papkani butunligicha saqlang (`demo-backend.js` fayli kerak). Ma’lumotlarni tozalash: sahifa tepasidagi "Ma’lumotlarni tozalash" tugmasi.

Haqiqiy server bilan mahalliy sinash: Node.js o‘rnatilgan kompyuterda `start.bat` (yoki `node dev-server.mjs`) → http://localhost:8888. Testlar: `node test/smoke.mjs`.

Brauzer sinov rejimi fayli `public/demo-backend.js` ni qayta yig‘ish (kod o‘zgargandan keyin): `npx esbuild src/web-entry.mjs --bundle --format=iife --minify --outfile=public/demo-backend.js`

## Muhim cheklovlar
- Ma’lumotlar Netlify Blobs'da saqlanadi. Bir maktab uchun yetarli, lekin katta tizim uchun emas.
- Zaxira nusxa: **Baholar → Excelga yuklab olish** ni muntazam bajaring.
- Excel bilan ishlash uchun brauzer `cdnjs.cloudflare.com` dan kutubxona yuklaydi (internet kerak).
