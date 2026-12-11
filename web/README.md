# Havas 3D — norasmiy demo prototip

Brauzerda ishlaydigan 3D supermarket: zalda yurish, javondan mahsulot olish, tarozi, savat,
kassa va chek. Havas tarmog'i bilan bog'liq emas; brendlar to'qima, to'lov namunaviy.

## Ishga tushirish

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # savat, narx/aksiya, qidiruv, joylashtirish, yo'l topish testlari
npm run build      # dist/ — istalgan statik hostingga qo'yiladi
```

URL parametrlari: `?mode=2d` (3D'siz katalog), `?renderer=webgl` (WebGL 2 ni majburlash).

## Tuzilish

| Papka | Vazifasi |
|---|---|
| `public/data/` | `catalog.json` (61 mahsulot), `layout.json` (zal rejasi), `i18n.json` (uz/ru/en) — kodsiz tahrirlanadi |
| `scripts/gen_catalog.py` | Katalogni qulay jadvaldan qayta yaratadi |
| `src/core/` | 3D'siz mantiq: savat, narx/aksiya/QQS, qidiruv, A* yo'l, mahsulotlarni javonga terish |
| `src/render/` | three.js (WebGPU → WebGL 2): zal, jihozlar, qadoq shablonlari, Canvas yorliq atlasi, instancing |
| `src/game/` | Yurish va to'qnashuv, nishonga olish, poldagi yo'l, sintez tovushlar |
| `src/ui/`, `src/catalog2d/` | HTML interfeys va 2D zaxira katalog |

Yangi mahsulot: `catalog.json`ga bitta yozuv (`pack`, `dims`, `colors`) — 3D model ham, yorliq ham avtomatik yasaladi.
Yangi javon: `layout.json`ga bitta jihoz (`type`, `x`, `z`, `rot`, `w`, `cats`).

## Korzinka 3D'ga nisbatan tuzatilganlar

- WebGPU bo'lmasa yoki ishlamay qolsa — avtomatik WebGL 2; u ham bo'lmasa — 2D katalog (o'sha savat va kassa bilan).
- 4,7 MB bitta HTML o'rniga ~245 KB gzip, hash'li fayllar (yaxshi keshlanadi), ma'lumot alohida JSON.
- Yuklanishda qulasa yoki GPU yo'qolsa — keyingi safar sifat pasayadi; savat `localStorage`da saqlanadi.
- `role="dialog"`, fokus tuzog'i, ekran o'quvchiga e'lonlar, `prefers-reduced-motion`, manifest va OG teglar.

`window.__havas` — avtomatik testlar uchun debug tutqich (sir saqlamaydi).
