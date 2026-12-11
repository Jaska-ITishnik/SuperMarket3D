# Korzinka 3D: qanday qurilgan va shunga o'xshash loyiha uchun roadmap

Dec 11, 2026 · @Jasurbek

## Umumiy ko'rinish

[korzinka.visage.my](https://korzinka.visage.my) brauzerda ishlaydigan 3D supermarket simulyatori. Foydalanuvchi zalda yuradi, javondan mahsulot oladi, aravacha bilan yuradi, tarozida tortadi va kassada demo to'lov qilib chek oladi. Sayt o'zini "Korzinka do'konining norasmiy 3D nusxasi" deb ataydi; narxlar namoyish uchun.

Bu hujjat sayt kodini va ma'lumotlarini ko'rib chiqib yozilgan. Kod siqilgan (minified), shuning uchun nomlar va ba'zi ichki tafsilotlar kuzatuvdan olingan xulosa.

| Ko'rsatkich | Qiymat |
| --- | --- |
| Fayllar | 1 ta HTML: \~4,4 MB, gzip bilan \~2,3 MB |
| Zal o'lchami | \~20,5 × 50 m, shift 4,2 m |
| Mahsulotlar | 751 ta: 677 donalab, 74 kg bilan |
| Kategoriya / brend | 57 / 300 |
| Aksiyadagi mahsulotlar | 182 ta, 6 turdagi aksiya |
| Qadoq shakllari | 70 dan ortiq shablon (quti, banka, shisha, paket...) |
| 3D odam modellari | 2 ta GLB, 80 ta suyak, 5 tadan animatsiya |
| Tillar | o'zbek, rus, ingliz |
| Grafika API | WebGPU, WGSL shaderlar, WebGL zaxirasi yo'q |
| Server | Hostinger CDN, statik fayl, backend so'rovlari yo'q |

## Arxitektura xaritasi

Sayt ikki oqimdan iborat. Yuklanishda ma'lumotdan sahna quriladi; o'yin paytida esa o'yin mantiqi kiritishni qabul qilib, rendererga kamera va holatni beradi.

&#91;embedded content: Korzinka 3D arxitekturasi · 8 qism\]

Renderer faqat chizadi, qaror qabul qilmaydi. Savat, yo'l topish va panellar 3D'dan mustaqil, UI bilan hodisalar (events) orqali gaplashadi.

## Yuklanish ketma-ketligi

Sahifa ochilgandan "Do'kon ochiq" yozuvigacha 7 bosqich o'tadi. Har biri progress-barga foiz va o'z yozuvini beradi, foydalanuvchi qotib qolgan ekranni ko'rmaydi.

1. **Tekshiruv (2%).** `navigator.gpu` bormi? Yo'q bo'lsa, qaysi brauzerlarda ishlashi yozilgan xato kartasi chiqadi.
2. **Qurilma ("Eshiklar ochilmoqda").** GPU adapter va device so'raladi, limitlar tekshiriladi. Masalan, rasm qatlamlari soni mahsulotlar sonidan (751) kam bo'lsa, davom etmaydi. Shu payt shriftlar ham yuklanadi.
3. **Javonlar ("Javonlar o'rnatilmoqda").** Zal rejasi JSON'dan javonlar, devorlar, kassalar va to'siqlar yasaladi.
4. **Mahsulotlar ("Mahsulotlar terilmoqda").** Har bir mahsulot javondagi joyiga instance sifatida qo'yiladi.
5. **Yorliqlar ("Yorliqlar chop etilmoqda").** Qadoq rasmlari Canvas 2D'da chiziladi va texture array'ga yoziladi. Ish Web Worker'larga bo'lingan.
6. **Yorug'lik va sahna ("Chiroqlar yoqilmoqda", "Pol artilmoqda").** Yorug'lik compute shader bilan 3D teksturaga bir marta hisoblanadi; to'qnashuv to'ri, o'yinchi, aravacha, odamlar va ovoz manbalari yaratiladi.
7. **Shader kompilyatsiyasi.** Barcha pipeline'lar oldindan kompilyatsiya qilinadi, keyin "Do'kon ochiq" chiqadi. Birinchi qadamda kadr tushib ketmaydi.

**Saboq:** og'ir ishni yuklanish ekraniga yig'ing va har bosqichni nomlab ko'rsating. O'yin davomida hech narsa kompilyatsiya qilinmasin.

## Ma'lumotlar modeli

Butun do'kon uch xil ma'lumotdan yig'iladi: mahsulotlar ro'yxati, zal rejasi va tarjimalar. 3D sahna shu ma'lumotdan avtomatik quriladi; qo'lda joylashtirilgan model deyarli yo'q.

**Mahsulot.** Saytdagi haqiqiy yozuvlardan biri:

```json
{
  "id": "actimel-multi",
  "brand": "Actimel",
  "cat": "yogurt",
  "name": { "uz": "Multimevali yogurt ichimligi", "ru": "...", "en": "Multifruit yogurt drink" },
  "size": "6 × 95 g",
  "price": 33990,
  "unit": "pc",
  "pack": "box",
  "dims": [0.17, 0.098, 0.1],
  "cap": "#ffffff",
  "promo": null
}
```

| Maydon | Vazifasi |
| --- | --- |
| `pack` | Qaysi 3D shablon ishlatilishi (`box`, `can`, `pet`, `wedge`, `pillow`...) |
| `dims` | Haqiqiy o'lcham, metrda: shablon shu o'lchamga cho'ziladi |
| `paint` | Yorliqni chizadigan funksiya: rang, brend, matn |
| `unit` | `pc` donalab yoki `kg`; kg mahsulot tarozida tortiladi |
| `promo`, `old` | Aksiya turi (`super`, `arzon`, `hafta`, `one`...) va eski narx |
| `stack` | Javonda nechta qavat qilib terilishi |

Narxlar so'mda butun son bilan saqlanadi (33990). Chekda QQS 12% narx ichidan ajratib ko'rsatiladi.

**Zal rejasi.** Zal chegarasi `{x0:0, x1:20.5, z0:-50, z1:4, height:4.2}` va jihozlar ro'yxati: har birida turi (`multideck`, `freezerIsland`, `breadCounter`, `checkout`...), joyi, eni va burilishi bor. Muzlatkich turidagi jihozlar avtomatik ovoz manbaiga ham aylanadi.

**Bo'limlar.** Kategoriyalar bo'limlarga birlashadi ("Sut mahsulotlari", "Go'sht va kolbasa"). Xaritadagi rangli zonalar va "bo'limga yo'l" shu ierarxiyadan olinadi.

**Tarjimalar.** Har bir kalitga uch tilda matn: `"basket.total": ["Jami", "Итого", "Total"]`. Rus va ingliz tillari uchun sonlarga qarab shakl tanlanadi (`one`, `few`, `many`).

**Saboq:** katalog va rejani koddan ajrating. Shunda yangi do'kon yoki yangi mahsulot qo'shish kod yozishni talab qilmaydi.

## Rendering dvijogi

Sayt tayyor 3D kutubxonani to'g'ridan-to'g'ri ishlatmaydi: WebGPU ustiga o'z rendererini yozgan. Sahna obyektlari (`Mesh`, `InstancedMesh`, kamera, guruhlar) Three.js'dagiga juda o'xshaydi, ehtimol shundan olingan. Shaderlar to'g'ridan-to'g'ri WGSL'da yozilgan.

**Bitta kadr qanday chiziladi** (pipeline nomlari koddan):

1. `productVisible`: compute shader ko'rinadigan mahsulotlarni tanlaydi. Kamera ko'rmaydigan va javon orqasida qolganlar chizilmaydi.
2. `scene`: zal, javonlar, mahsulotlar, odamlar MSAA bilan chiziladi (4 namuna; past sifatda 1).
3. `bloom`: yorug' joylar (chiroqlar, belgi yozuvlari) kichraytirilib xiralashtiriladi va qaytarib qo'shiladi.
4. `composite`: tone mapping, rang to'g'rilash va ekranga chiqarish.

**Ko'p mahsulotni tez chizish.** 751 xil mahsulot, javonlarda minglab nusxa. Har bir nusxa 48 baytlik yozuv: joyi, burilishi, o'lchami, qaysi mahsulotligi. Qadoq shakllari 70 ga yaqin shablonga guruhlangan, har biri 2 darajali LOD (yaqin va uzoq). Natijada bitta shablon bitta indirect draw bilan chiziladi, nusxalar soni GPU'ning o'zida hisoblanadi.

**Yorliqlar bitta teksturada.** Hamma mahsulot rasmi bitta `texture_2d_array`ga yoziladi: har mahsulotga bitta qatlam, 320, 256 yoki 128 piksel (sifatga qarab). Shader mahsulot raqami bo'yicha kerakli qatlamni oladi. Shuning uchun qurilma kamida 751 qatlamni qo'llashi kerak.

**Yorug'lik oldindan hisoblanadi.** `lightBake` compute shaderi zalni 3D katakchalarga bo'lib, har birida chiroqlardan keladigan yorug'likni hisoblaydi va 3D teksturaga yozadi. Kadr paytida faqat shu teksturadan o'qiladi. Shunda yuzlab chiroq real vaqtda hisoblanmaydi. Pol uchun alohida aks (reflection) va soya xaritalari (`floorMap`, `floorOcc`, `ceilMap`) bor.

**Materiallar.** Bitta umumiy PBR yorug'lik funksiyasi, prosedural shovqinlar (Perlin, Worley, fbm) yordamida pol plitkasi, metall va g'adir-budur yuzalar. Tashqi rasm teksturalari deyarli yo'q.

**Saboq:** 3D savdo sahnasida asosiy muammo poligonlar emas, obyektlar soni. Instancing, bitta texture array va oldindan hisoblangan yorug'lik shuni hal qiladi. O'z dvijogingizni yozish shart emas: Three.js `WebGPURenderer` va `InstancedMesh` shu ishlarning ko'pini beradi.

## Kontentni kod bilan yaratish

Saytning eng aqlli qarori: 751 mahsulot uchun 751 ta 3D model va rasm yo'q. Hammasi kod bilan yasaladi, shuning uchun butun do'kon 2,3 MB'ga sig'adi.

**Qadoq shakli = shablon + o'lcham.** 70 dan ortiq shablon bor: `box` (103 mahsulot), `pillow` (chips paketi, 87), `tray` (34), `pouch` (29), `shampoo` (23), `can`, `pet` (plastik shisha), `wedge` (pishloq bo'lagi) va boshqalar. Shablon kodda uchburchaklardan yig'iladi va mahsulotning `dims` o'lchamiga cho'ziladi. Olma, banan, karam kabi mevalar uchun alohida shakllar bor.

**Yorliq = chizish funksiyasi.** Har bir mahsulotda `paint` funksiyasi bor. U Canvas 2D'da fon rangi, brend nomi, mahsulot nomi va og'irligini chizadi. Bu ish Web Worker'larda `OffscreenCanvas` bilan bajariladi, keyin GPU teksturasiga yoziladi. Yozuvlar uchun 5 ta ochiq shrift HTML ichiga joylangan: Rubik, Oswald, Playfair Display, Lobster, Caveat.

**Belgilar va narx yorliqlari.** Bo'lim nomlari, aksiya plakatlari va narx yorliqlari ham kod bilan chiziladi. Narx ko'rinishi Korzinka uslubida: katta qiyshiq raqam, kichik tiyin qismi, sariq yoki qizil fon.

**Faqat odamlar tayyor model.** 2 ta odam modeli GLB formatida (580 va 800 KB, base64 bilan HTML ichida). Kiyimlar ham kod bilan bo'yaladi: kassir, qassob, novvoy, sotuvchi.

**Musiqa ham kod.** Fon musiqasi fayl emas: akkord ketma-ketliklari va ritm uslublari (`bossa`, `swing`, `waltz`, `slow`) dan Web Worker'da sintez qilinadi.

**Saboq:** ko'p o'xshash obyekt bo'lsa, har birini qo'lda modellashtirmang. Shablon + parametr + chizish funksiyasi tizimini quring. Keyin yangi mahsulot qo'shish bitta JSON qator bo'lib qoladi.

## O'yin mantiqi

O'yin mantiqi `app` nomli bitta asosiy klassda, render kodidan alohida. Uning holati: `loading` → `title` → `walk`, ustidan esa panel ochilishi mumkin (savat, qidiruv, xarita, kassa, chek, sozlamalar). Klassning metodlari: `add`, `remove`, `guide`, `beginCheckout`, `pay`, `_take`, `_return`, `_park`, `_ray`, `_pick`, `_fixedUpdate` va boshqalar.

| Tizim | Qanday ishlaydi |
| --- | --- |
| Yurish | Birinchi shaxs kamerasi. WASD/strelkalar, Shift tezroq. Kompyuterda Pointer Lock (sichqoncha qulflanadi), telefonda joystik yoki telefonni egish (giroskop). Qadam tovushi yurish tezligiga bog'langan |
| To'qnashuv | Fizika kutubxonasi yo'q. Javon va devorlar oddiy to'rtburchak bloklar; o'yinchi doira sifatida ulardan sirpanib o'tadi. Odamlar va aravacha ham itariladi |
| Mahsulot olish | Ekran markazidan nur (raycast) chiqarib, qaysi mahsulotga qaralayotgani topiladi; u yoritiladi va kartochka chiqadi. E yoki sichqoncha: olish, Q: joyiga qaytarish |
| Savat | `Map`: mahsulot id → soni (bitta mahsulotdan ko'pi bilan 99). Har o'zgarishda hodisa (event) chiqadi va `localStorage`ga saqlanadi. Sahifa yangilansa ham savat qoladi |
| Hisob | Jami, tejalgan summa, "bittasi tekin" aksiyalari va QQS savat sinfida hisoblanadi |
| Aravacha | Olinadi yoki qoldiriladi (T tugmasi). Olingan mahsulotlar aravachaga fizik ravishda tushadi. To'lib qolsa, faqat ro'yxatda ko'rinadi |
| Tarozi | kg mahsulotlar shu yerda tortiladi, narx og'irlikka qarab hisoblanadi |
| Kassa | Kassagacha navbat joyi, mahsulotlarni skanerlash animatsiyasi, to'lov turini tanlash (karta, naqd, ilova; hammasi demo), keyin chek |
| Yo'l ko'rsatish | Zal katakchali to'rga bo'linadi va yo'l qidiriladi (A\* turidagi algoritm, taxmin). Polda yo'l chizig'i va masofa ("12 m") chiqadi. Maqsad: mahsulot, kategoriya, bo'lim yoki kassa |
| Qidiruv | Nom yoki brend bo'yicha; topilmasa o'xshashlari va aksiyalar taklif qilinadi |
| Xarita | Yuqoridan ko'rinish: 180 ta shakl, bo'limlar ranglarda, "Siz shu yerdasiz" belgisi |

**Saboq:** holat (state) va hodisalarni rendererdan ajrating. Savat, qidiruv va yo'l topish 3D'siz ham ishlaydigan oddiy JS modullar bo'lsin. Ularni alohida test qilish oson va keyin 2D katalogga ham ulash mumkin.

## Odamlar va ovoz

Do'konni jonli qiladigan ikki narsa: xodimlar va fon tovushlari. Ikkalasi ham kam resurs bilan qilingan.

**Odamlar.** 2 ta skeletli model (erkak va ayol), har birida 80 ga yaqin suyak va 5 ta animatsiya: turish, atrofga qarash, gapirish, yelka qisish, qo'l silkitish. Kiyimlar rolga qarab bo'yaladi: kassir, qassob, novvoy, sotuvchi. Sahnada 12 tagacha odam bo'ladi. Suyak hisob-kitobi (skinning) GPU'da, bitta umumiy buferdan; odamlar yonida polga yumshoq soya chiziladi. Ular o'z joylari va yo'nalishlari bo'yicha harakatlanadi, o'yinchi va aravacha bilan to'qnashadi. Model va kiyim tayyorlash Web Worker'da bajariladi.

**Ovoz.** Web Audio API, fayllarsiz. Har bir muzlatkich, sovutkich, tandir va ochiq kassa zalda o'z joyiga ega ovoz manbai. Uzoqlashsangiz ovoz pasayadi. Qadam, mahsulot aravachaga tushishi va kassa skaneri tovushlari ham sintez qilinadi. Fon musiqasi 6 ta uslubdan tasodifiy tanlanadi; sozlamalardan o'chirsa bo'ladi.

**Saboq:** jonlilik uchun ko'p model shart emas. Ikki model + bo'yaladigan kiyim + joyga bog'langan ovoz yetarli taassurot beradi.

## UI qatlami

Interfeys 3D'dan butunlay alohida: canvas ustida oddiy HTML va CSS (\~47 KB stil). Framework ishlatilmagan, elementlar kichik `$()` yordamchi funksiyasi bilan yasaladi.

**Qismlar.**

- **Sarlavha ekrani:** logotip, til tanlash, yuklanish holati, "Do'konga kirish" tugmasi va boshqaruv eslatmasi.
- **HUD:** xarita, qidiruv, sozlamalar va savat tugmalari; savatda son va summa.
- **Panellar:** savat, qidiruv, xarita, kassa, chek, sozlamalar. Ochilganda o'yin to'xtaydi, Escape bilan yopiladi.
- **Toast:** qisqa xabarlar ("Aravacha siz bilan", "Bu joyga yo'l topilmadi").
- **Xato kartasi:** WebGPU yo'q, videokarta javob bermadi yoki boshqa xato.

**Klaviatura.** B savat, F yoki / qidiruv, M xarita, H sozlamalar, L tilni almashtirish, X yo'l ko'rsatishni to'xtatish, Tab savat, Escape orqaga.

**Telefon.** Ekranda joystik va qizil "olish" tugmasi, ekranni surib qarash, xohlasa telefonni egib yurish. Tugmalar `env(safe-area-inset-*)` bilan iPhone qirralaridan uzoqlashtirilgan.

**Foydalanish qulayligi.** Tugmalarda `aria-label`, savatga qo'shilganda ekran o'quvchi uchun e'lon ("Sut savatga olindi. Jami ..."), klaviatura fokusi panel ichida aylanadi.

**Uslub.** Korzinka ranglari (qizil `#d8232a`, sariq `#ffdf3a`), chek qog'ozi teksturasi, kesilgan burchakli kartochkalar. Sozlamalarda tovush, musiqa, sichqoncha sezgirligi, kamera tebranishi va sifat darajasi saqlanadi.

**Saboq:** menyular uchun 3D ichida UI chizmang. HTML ustki qatlam tezroq yoziladi, matni aniq ko'rinadi, tarjima qilinadi va ekran o'quvchiga tushunarli bo'ladi.

## Unumdorlik va moslashuv

Sayt qurilmaga qarab o'zini sozlaydi va xatodan keyin o'zini tiklaydi. Bu qism eng ko'p mehnat talab qilgan bo'lsa kerak.

| Mexanizm | Nima qiladi |
| --- | --- |
| 3 sifat darajasi | Boshlang'ich daraja qurilma xotirasi (`navigator.deviceMemory`) va sensorli ekranga qarab tanlanadi. Daraja yorliq o'lchamini (320/256/128 px), MSAA'ni (4 yoki 1), anizotropiyani (8/4/1) va maksimal pikselni belgilaydi |
| Piksel "gubernatori" | GPU kadr vaqtini o'lchaydi (`timestamp-query`). Maqsad \~11,7 ms; sekinlashsa ekran o'lchamini va detallarni pasaytiradi, tezlashsa qaytaradi. Topilgan qiymat `localStorage`ga yoziladi |
| Yuklanish himoyasi | Yuklanish 15 soniyadan oldin uzilib qolsa, keyingi ochilishda sifat avtomatik bir pog'ona tushadi |
| Device lost | Videokarta "yo'qolsa" yoki xotira tugasa, sahifa sifatni pasaytirib qayta yuklanadi. Savat `localStorage`da bo'lgani uchun yo'qolmaydi |
| Ko'rinmaslik | Kamera ko'rmaydigan va javon orqasidagi mahsulotlar compute shaderda tashlab yuboriladi; uzoqdagilar soddaroq LOD bilan chiziladi |
| Asinxron shaderlar | Pipeline'lar `createRenderPipelineAsync` bilan oldindan kompilyatsiya qilinadi |
| Worker'lar | Yorliq chizish, odam modelini tayyorlash va musiqa sintezi asosiy oqimni band qilmaydi |

**Saboq:** "hammaga ishlaydi" degani bitta sozlama emas. O'lchang, moslashing, tanlovni eslab qoling va yiqilganda pastroq sifatda qaytib turing.

## Deploy va yetkazish

Butun sayt bitta `index.html`: unda bitta `<canvas>`, ikkita `<style>` va 4,3 MB'lik bitta `<script type=module>`. Hosting Hostinger CDN, Brotli siqish va HTTP/3 bilan.

**Faylga nima joylangan:**

- JS kod (dvijok, o'yin mantiqi, UI, tarjimalar, katalog);
- 5 ta shrift (data URL);
- 2 ta odam modeli (base64 GLB, ichida WebP teksturalar);
- Worker kodi alohida fayl emas: o'sha skriptning o'zi `Blob` URL orqali Worker sifatida qayta ishga tushiriladi.

**Afzalligi:** bitta so'rov, kesh oson, oddiy statik hostingda ishlaydi, server kerak emas.

**Kamchiligi:** narx yoki bitta mahsulotni o'zgartirish uchun butun faylni qayta yig'ish kerak. Base64 faylni \~33% kattalashtiradi. Bundan tashqari haqiqiy buyurtma, foydalanuvchi va to'lov yo'q.

**Saboq:** demo uchun bitta fayl juda qulay. Haqiqiy mahsulotda dvijok kodini statik qoldiring, katalog va narxlarni esa API'dan oling.

## Roadmap

Shunga o'xshash loyihani 7 bosqichda qurish mumkin. Har bosqich ishlaydigan natija bilan tugaydi; keyingisiga shu natija tayyor bo'lgandagina o'ting. Muddatlar bir kishi, to'liq ish kuni uchun taxmin.

**Tavsiya etilgan stack:** TypeScript + Vite, Three.js `WebGPURenderer` (WebGL 2 zaxirasi bilan), UI uchun oddiy HTML yoki React, katalog uchun Django/DRF + PostgreSQL, to'lov uchun Payme/Click.

### 1. Yuriladigan zal (1 hafta)

- [ ] Vite + Three.js loyiha, `WebGPURenderer`, WebGL zaxirasi tekshirilgan
- [ ] Zal rejasi JSON'dan pol, devor va bloklar
- [ ] Birinchi shaxs kamerasi: Pointer Lock, WASD; telefonda joystik
- [ ] To'rtburchak bloklar bilan to'qnashuv

**Tayyor degani:** o'rtacha telefonda 60 FPS bilan yuriladi.

### 2. Javon va mahsulotlar (2 hafta)

- [ ] 5 ta qadoq shabloni (`box`, `can`, `bottle`, `pouch`, `tray`) kod bilan
- [ ] Mahsulot JSON sxemasi: `id`, `name`, `price`, `unit`, `pack`, `dims`, `cat`
- [ ] Yorliqni Canvas 2D'da chizish → bitta texture array
- [ ] Javonga avtomatik terish, `InstancedMesh`

**Tayyor degani:** 50 mahsulot, 2000+ nusxa silliq chiziladi.

### 3. Xarid jarayoni (1–2 hafta)

- [ ] Raycast bilan nishonga olish, yoritish, mahsulot kartochkasi
- [ ] Savat moduli (`Map` + hodisalar + `localStorage`), 3D'dan alohida
- [ ] Kassa paneli, demo to'lov, chek

**Tayyor degani:** kirishdan chekkacha to'liq yo'l.

### 4. Backend (1–2 hafta)

- [ ] DRF: mahsulot, kategoriya, aksiya, buyurtma
- [ ] Admin panelda narx va aksiyani o'zgartirish
- [ ] Frontend katalogni API'dan oladi

**Tayyor degani:** narx adminda o'zgarsa, do'konda ham o'zgaradi.

### 5. Qidiruv, xarita, yo'l (1 hafta)

- [ ] Zalni katakchali to'rga bo'lish, A\* yo'l topish
- [ ] Polda yo'l chizig'i va masofa
- [ ] Qidiruv paneli va yuqoridan xarita

### 6. Atmosfera (2–3 hafta)

- [ ] Oldindan hisoblangan yorug'lik (Blender'da bake yoki o'z compute shaderingiz)
- [ ] Bo'lim belgilari, narx yorliqlari, aksiya plakatlari
- [ ] Joyga bog'langan ovozlar, 1–2 ta animatsiyali xodim

### 7. Unumdorlik va chiqarish (1–2 hafta)

- [ ] 3 ta sifat darajasi va avtomatik tanlash
- [ ] Ko'rinmaydigan mahsulotlarni tashlash, LOD
- [ ] Xato kartalari va qayta tiklash
- [ ] Arzon Android, iPhone va Linux'da sinov

**MVP:** 1–4-bosqichlar, \~5–7 hafta. **To'liq versiya:** \~9–13 hafta.

**Huquqiy eslatma:** haqiqiy do'kon nomi, logotipi va mahsulot brendlarini ruxsatsiz tijoratda ishlatmang. Bu saytning kodi va modellarini ko'chirmang; o'z nomingiz va dizayningiz bilan quring.

## Mental model

Keyingi har qanday "3D muhitda xarid" yoki "3D muhitda harakat" loyihasini boshlashdan oldin shu 8 savolga javob bering.

1. **Ma'lumot birinchi.** Dunyo qaysi JSON'lardan quriladi: katalog, reja, tarjimalar? 3D shu ma'lumotning ko'rinishi, xolos.
2. **Shablon + parametr.** Qaysi obyektlar ko'p va o'xshash? Ularni bittadan modellashtirmang, shablondan yasang.
3. **Soni muhim.** Nechta obyekt chiziladi? Instancing, bitta texture array, ko'rinmaydiganini tashlash.
4. **Oldindan hisoblang.** Nima o'zgarmaydi? Yorug'lik, soyalar, yo'l to'ri yuklanishda bir marta hisoblansin.
5. **Mantiqni ajrating.** Savat, qidiruv, yo'l topish 3D'siz ishlay oladimi? Shunday bo'lishi kerak.
6. **UI HTML'da.** Menyu, panel va matn canvas ustidagi HTML'da.
7. **Qurilmaga moslashing.** Sifat darajalari, o'lchash, eslab qolish, yiqilganda pastga tushish.
8. **Zaxira yo'l.** GPU yoki brauzer yo'q bo'lsa, foydalanuvchi nima ko'radi? Kamida WebGL va oddiy 2D katalog bo'lsin.

Bu saytni o'rganish uchun eng yaxshi tartib: avval ma'lumot modeli (4-bo'lim), keyin o'yin mantiqi (7), keyin rendering (5). Grafika eng qiyin, lekin eng oxirgi qatlam.
