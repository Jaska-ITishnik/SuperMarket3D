# Havas 3D — virtual supermarket

Havas uchun brauzerda ishlaydigan 3D supermarket: zalda yurish, javondan mahsulot olib savatcha yoki
aravachaga solish, tarozi, kassa va chek. Do'konda kassirlar, xodimlar va xaridorlar harakatlanadi.
To'lov namunaviy (haqiqiy pul yechilmaydi).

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
| `src/game/` | Yurish va to'qnashuv, nishonga olish, poldagi yo'l, odamlar (`people.ts`), sintez tovushlar |
| `src/render/carrier.ts` | Savatcha va aravacha; olingan mahsulot uchib kelib ichiga joylashadi |
| `src/ui/`, `src/catalog2d/` | HTML interfeys va 2D zaxira katalog |

Yangi mahsulot: `catalog.json`ga bitta yozuv (`pack`, `dims`, `colors`, `art`) — 3D model ham, yorliq ham avtomatik yasaladi.
Haqiqiy qadoq rasmi: rasmni `public/products/` ga qo'ying va mahsulotga `"image": "products/<id>.webp"` qo'shing —
rasm mahsulotning old tomoniga bosiladi (yon tomonlari, shtrix-kod va shakl avtomatik qoladi).

Qadoq shakllari (`pack`): `box`, `carton` (sut/sharbat), `can`, `cup` (yogurt), `jar` (shisha banka), `bottle`, `pouch`, `tray`, `stick` (kolbasa), `produce`.

## Do'kon modeli

Zal va jihozlar Havas do'konining obzor videosidan olingan modelga qurilgan: `../docs/havas-store-model.md`
(ochiq shift va LED chiziqlar, yashil friz va sariq narx plakatlari, kulrang metall javonlar, karton lotoklar,
yog'och non javoni, shisha eshikli muzlatkichlar, yashil yashikli sabzavot stendi, muzlatkich+javon kombinatsiyasi,
sim savatlar, paletlar, kassa). Jihoz turlari: `src/core/fixtures.ts` (`SPEC`), joylashuv: `public/data/layout.json`.

## Brend va resurslar

| Fayl | Manba |
|---|---|
| `src/brand.ts`, `public/brand/havas-logo.svg` | Havas ranglari (#356C2D, #FADF00, #E96023), rasmiy logo — havasfood.uz |
| `@fontsource/montserrat` | Montserrat shrifti (OFL), havasfood.uz bilan bir xil |
| `public/models/human.fbx` | Quaternius "Animated Human", CC0 (litsenziya fayli yonida) |
Yangi javon: `layout.json`ga bitta jihoz (`type`, `x`, `z`, `rot`, `w`, `cats`).

## Korzinka 3D'ga nisbatan tuzatilganlar

- WebGPU bo'lmasa yoki ishlamay qolsa — avtomatik WebGL 2; u ham bo'lmasa — 2D katalog (o'sha savat va kassa bilan).
- 4,7 MB bitta HTML o'rniga ~245 KB gzip, hash'li fayllar (yaxshi keshlanadi), ma'lumot alohida JSON.
- Yuklanishda qulasa yoki GPU yo'qolsa — keyingi safar sifat pasayadi; savat `localStorage`da saqlanadi.
- `role="dialog"`, fokus tuzog'i, ekran o'quvchiga e'lonlar, `prefers-reduced-motion`, manifest va OG teglar.

`window.__havas` — avtomatik testlar uchun debug tutqich (sir saqlamaydi).
