"""Generates public/data/catalog.json: the Havas assortment as seen in the store review video
(docs/havas-store-model.md). Prices are UZS, in the range shown on the video's price tags.

Each row: (id, brand, (uz, ru, en), size, price, pack, (w, h, d) metres, bg, fg, cap, promo, art)
promo: None | ("sale", old) | ("bogo",).  Weighed goods use unit "kg".
"""
import json, pathlib

CATS = {
    "bakery":    (("Non va pishiriqlar", "Хлеб и выпечка", "Bakery"), "#c8954f"),
    "sweets":    (("Murabbo va shirinliklar", "Варенье и сладости", "Jams & sweets"), "#c2185b"),
    "hot":       (("Choy va qahva", "Чай и кофе", "Tea & coffee"), "#6d4c41"),
    "water":     (("Suv", "Вода", "Water"), "#1e88e5"),
    "soda":      (("Gazli ichimliklar", "Газированные напитки", "Soft drinks"), "#e53935"),
    "juice":     (("Sharbatlar", "Соки", "Juices"), "#fb8c00"),
    "candy":     (("Konfet va shokolad", "Конфеты и шоколад", "Candy & chocolate"), "#8e24aa"),
    "cookies":   (("Pechenye va vafli", "Печенье и вафли", "Cookies & wafers"), "#a1887f"),
    "snacks":    (("Chips va gazaklar", "Чипсы и снеки", "Chips & snacks"), "#fdd835"),
    "dairy":     (("Sut mahsulotlari", "Молочные продукты", "Dairy"), "#42a5f5"),
    "cheese":    (("Pishloq", "Сыр", "Cheese"), "#ffca28"),
    "sausage":   (("Kolbasa", "Колбаса", "Sausages"), "#d84315"),
    "grocery":   (("Yog', un, don", "Масло, мука, крупы", "Oil, flour, grains"), "#f9a825"),
    "canned":    (("Konserva va souslar", "Консервы и соусы", "Canned & sauces"), "#c62828"),
    "frozen":    (("Muzlatilgan", "Заморозка", "Frozen"), "#0097a7"),
    "icecream":  (("Muzqaymoq", "Мороженое", "Ice cream"), "#4fc3f7"),
    "paper":     (("Qog'oz mahsulotlari", "Бумажная продукция", "Paper goods"), "#ec407a"),
    "baby":      (("Bolalar uchun", "Детские товары", "Baby"), "#26c6da"),
    "hygiene":   (("Gigiyena", "Гигиена", "Hygiene"), "#7e57c2"),
    "cleaning":  (("Tozalash vositalari", "Бытовая химия", "Cleaning"), "#3949ab"),
    "pet":       (("Uy hayvonlari", "Для животных", "Pets"), "#8d6e63"),
    "fruit":     (("Mevalar", "Фрукты", "Fruit"), "#7cb342"),
    "veg":       (("Sabzavotlar", "Овощи", "Vegetables"), "#43a047"),
}

# Shorthands for sizes (metres).
BOTTLE_15 = (.09, .31, .09)
BOTTLE_2 = (.1, .33, .1)
BOTTLE_1 = (.075, .26, .075)
BOTTLE_05 = (.065, .21, .065)
CAN_033 = (.066, .115, .066)
CARTON_1 = (.07, .2, .07)
JUICE_1 = (.095, .2, .06)

P = [
 # ── bakery (wooden racks by the entrance)
 ("non-oq","Havas","bakery",("Oq non","Белый хлеб","White bread"),"500 g",4500,"pouch",(.12,.11,.26),"#f3dfb5","#8d5524","#8d5524",None,"🍞"),
 ("non-javdar","Havas","bakery",("Javdar noni","Ржаной хлеб","Rye bread"),"400 g",6900,"pouch",(.11,.1,.22),"#a1887f","#ffffff","#5d4037",None,"🍞"),
 ("baton","Havas","bakery",("Baton","Батон","Long loaf"),"350 g",3900,"pouch",(.1,.08,.3),"#ffe0b2","#8d5524","#8d5524",("sale",4500),"🥖"),
 ("bulochka","Nonvoy","bakery",("Bulochka kunjutli","Булочки с кунжутом","Sesame buns"),"6 dona",8900,"pouch",(.18,.08,.24),"#fff3e0","#bf360c","#bf360c",None,"🥯"),
 ("kruassan","7 Days","bakery",("Kruassan shokoladli","Круассан шоколадный","Chocolate croissant"),"65 g",4900,"pouch",(.16,.06,.09),"#4e342e","#ffd54f","#ffd54f",("bogo",),"🥐"),
 ("keks","Bonvita","bakery",("Keks mayizli","Кекс с изюмом","Raisin cake"),"300 g",12900,"box",(.2,.08,.08),"#ffcc80","#6d4c41","#6d4c41",None,"🍰"),
 ("rulet","Bonvita","bakery",("Rulet shokoladli","Рулет шоколадный","Choc roll"),"200 g",11900,"pouch",(.2,.07,.07),"#3e2723","#ffcc80","#ffcc80",None,"🍫"),
 ("grissini","Torti","bakery",("Grissini kunjutli","Гриссини с кунжутом","Grissini"),"125 g",14500,"box",(.07,.25,.05),"#fff8e1","#d84315","#d84315",None,"🥖"),
 # ── jams & sweets (wall)
 ("murabbo-olcha","Sad Bog'","sweets",("Olcha murabbosi","Варенье вишнёвое","Cherry jam"),"720 g",24900,"jar",(.085,.13,.085),"#880e4f","#ffffff","#c62828",None,"🍒"),
 ("murabbo-orik","Sad Bog'","sweets",("O'rik murabbosi","Варенье абрикосовое","Apricot jam"),"720 g",24900,"jar",(.085,.13,.085),"#ef6c00","#ffffff","#c62828",None,"🍑"),
 ("asal","Bal","sweets",("Tabiiy asal","Мёд натуральный","Natural honey"),"500 g",39900,"jar",(.08,.12,.08),"#ffb300","#4e342e","#ffd54f",None,"🍯"),
 ("nutella","Nutella","sweets",("Shokoladli pasta","Шоколадная паста","Choc spread"),"350 g",44900,"jar",(.075,.12,.075),"#ffffff","#5d4037","#ffffff",("sale",49900),"🍫"),
 ("sgushchenka","Rogachev","sweets",("Quyultirilgan sut","Сгущёнка","Condensed milk"),"380 g",14900,"can",(.078,.1,.078),"#e3f2fd","#1565c0","#b0bec5",None,"🥛"),
 # ── tea & coffee
 ("tess-earl","Tess","hot",("Earl Grey choy","Чай Earl Grey","Earl Grey tea"),"25 paket",19900,"box",(.075,.13,.065),"#c62828","#ffffff","#ffd54f",None,"🍵"),
 ("tess-green","Tess","hot",("Ko'k choy Lime","Зелёный чай Lime","Green tea lime"),"25 paket",19900,"box",(.075,.13,.065),"#2e7d32","#ffffff","#c5e1a5",None,"🍃"),
 ("curtis","Curtis","hot",("Choy Delicate Mango","Чай Delicate Mango","Mango tea"),"25 paket",17900,"box",(.075,.13,.065),"#4a148c","#ffd54f","#ffd54f",("sale",21900),"🥭"),
 ("ahmad","Ahmad Tea","hot",("Qora choy English","Чёрный чай English","English tea"),"100 paket",54900,"box",(.12,.14,.08),"#1a237e","#ffd54f","#ffd54f",None,"🍵"),
 ("choy-kok-95","Bayrak","hot",("Ko'k choy 95","Зелёный чай 95","Green tea 95"),"200 g",14900,"box",(.09,.16,.05),"#43a047","#ffffff","#ffeb3b",None,"🍃"),
 ("nescafe-gold","Nescafe","hot",("Nescafe Gold","Nescafe Gold","Nescafe Gold"),"95 g",59900,"jar",(.08,.13,.08),"#212121","#ffd54f","#bf9b30",None,"☕"),
 ("jacobs","Jacobs","hot",("Jacobs Monarch","Jacobs Monarch","Jacobs Monarch"),"150 g",69900,"pouch",(.14,.2,.05),"#3e2723","#ffd54f","#ffd54f",("sale",79900),"☕"),
 ("maccoffee","MacCoffee","hot",("3 v 1 qahva","Кофе 3 в 1","Coffee 3-in-1"),"25 paket",29900,"box",(.2,.12,.08),"#b71c1c","#ffffff","#ffd54f",None,"☕"),
 # ── water
 ("chortoq-1","Chortoq","water",("Mineral suv gazli","Минеральная вода","Mineral water"),"1 L",10500,"bottle",BOTTLE_1,"#1b5e20","#ffffff","#2e7d32",None,"⛰️"),
 ("chortoq-05","Chortoq","water",("Mineral suv","Минеральная вода","Mineral water"),"0,5 L",6500,"bottle",BOTTLE_05,"#1b5e20","#ffffff","#2e7d32",None,"⛰️"),
 ("nestle-15","Nestle Pure Life","water",("Gazsiz suv","Вода без газа","Still water"),"1,5 L",5950,"bottle",BOTTLE_15,"#e3f2fd","#0d47a1","#1e88e5",None,"💧"),
 ("hydrolife-5","Hydrolife","water",("Gazsiz suv","Вода без газа","Still water"),"5 L",13950,"bottle",(.16,.33,.16),"#e1f5fe","#0277bd","#0288d1",("sale",15900),"💧"),
 ("bonaqua","Bonaqua","water",("Gazli suv","Газированная вода","Sparkling water"),"1 L",6950,"bottle",BOTTLE_1,"#e3f2fd","#01579b","#0d47a1",None,"💧"),
 # ── soft drinks
 ("cola-2","Coca-Cola","soda",("Coca-Cola","Coca-Cola","Coca-Cola"),"2 L",18400,"bottle",BOTTLE_2,"#c62828","#ffffff","#c62828",None,"🥤"),
 ("pepsi-225","Pepsi","soda",("Pepsi","Pepsi","Pepsi"),"2,25 L",17900,"bottle",BOTTLE_2,"#0d47a1","#ffffff","#0d47a1",None,"🥤"),
 ("fanta-2","Fanta","soda",("Fanta apelsin","Fanta апельсин","Fanta orange"),"2 L",18400,"bottle",BOTTLE_2,"#ef6c00","#ffffff","#1565c0",None,"🍊"),
 ("sprite-15","Sprite","soda",("Sprite","Sprite","Sprite"),"1,5 L",13950,"bottle",BOTTLE_15,"#2e7d32","#ffffff","#1b5e20",None,"🍋"),
 ("7up-1","7Up","soda",("7Up","7Up","7Up"),"1 L",9900,"bottle",BOTTLE_1,"#43a047","#ffffff","#2e7d32",("bogo",),"🍋"),
 ("pepsi-can","Pepsi","soda",("Pepsi banka","Pepsi банка","Pepsi can"),"0,33 L",5800,"can",CAN_033,"#0d47a1","#ffffff","#b0bec5",None,"🥤"),
 ("flash","Flash Up","soda",("Energetik ichimlik","Энергетик","Energy drink"),"0,45 L",8900,"can",(.066,.16,.066),"#212121","#ffeb3b","#b0bec5",None,"⚡"),
 ("goal-can","Goal","soda",("Limonad Goal","Лимонад Goal","Goal lemonade"),"0,33 L",5950,"can",CAN_033,"#00897b","#ffffff","#b0bec5",None,"⚽"),
 ("party-can","Party","soda",("Party gilos","Party вишня","Party cherry"),"0,33 L",5950,"can",CAN_033,"#ad1457","#ffffff","#b0bec5",("sale",6950),"🍒"),
 ("ice-tea","Fuse Tea","soda",("Muzli choy shaftoli","Холодный чай персик","Peach iced tea"),"1 L",10900,"bottle",BOTTLE_1,"#ffb74d","#4e342e","#ef6c00",None,"🍑"),
 # ── juices
 ("bliss-olma","Bliss","juice",("Olma sharbati","Сок яблочный","Apple juice"),"1 L",14900,"carton",JUICE_1,"#c5e1a5","#2e7d32","#2e7d32",None,"🍏"),
 ("bliss-anor","Bliss","juice",("Anor sharbati","Сок гранатовый","Pomegranate juice"),"1 L",17900,"carton",JUICE_1,"#880e4f","#ffffff","#880e4f",None,"🍎"),
 ("bliss-shaftoli","Bliss","juice",("Shaftoli nektari","Нектар персиковый","Peach nectar"),"1 L",14900,"carton",JUICE_1,"#ffcc80","#bf360c","#bf360c",("sale",16900),"🍑"),
 ("bliss-apelsin","Bliss","juice",("Apelsin sharbati","Сок апельсиновый","Orange juice"),"1 L",15900,"carton",JUICE_1,"#ff9800","#ffffff","#e65100",None,"🍊"),
 ("rich-multi","Rich","juice",("Multifrukt sharbati","Сок мультифрукт","Multifruit juice"),"1 L",21900,"carton",JUICE_1,"#fff176","#e65100","#e65100",None,"🍹"),
 ("dena-gilos","Dena","juice",("Gilos nektari","Нектар черешня","Cherry nectar"),"0,2 L",3500,"carton",(.05,.11,.035),"#b71c1c","#ffffff","#b71c1c",None,"🍒"),
 # ── candy & chocolate
 ("snickers","Snickers","candy",("Snickers","Snickers","Snickers"),"50 g",8500,"box",(.14,.03,.03),"#4e342e","#ffffff","#1565c0",None,None),
 ("mars","Mars","candy",("Mars","Mars","Mars"),"50 g",8500,"box",(.14,.03,.03),"#212121","#e53935","#e53935",None,None),
 ("twix","Twix","candy",("Twix","Twix","Twix"),"55 g",8500,"box",(.14,.03,.03),"#ffb300","#c62828","#c62828",("bogo",),None),
 ("bounty","Bounty","candy",("Bounty","Bounty","Bounty"),"55 g",8500,"box",(.14,.03,.03),"#e3f2fd","#1565c0","#1565c0",None,"🥥"),
 ("kitkat","KitKat","candy",("KitKat","KitKat","KitKat"),"40 g",7900,"box",(.15,.03,.025),"#d32f2f","#ffffff","#ffffff",None,None),
 ("alpen-gold","Alpen Gold","candy",("Sutli shokolad","Молочный шоколад","Milk chocolate"),"85 g",13900,"box",(.16,.08,.015),"#283593","#ffd54f","#ffd54f",None,"🍫"),
 ("chupa","Chupa Chups","candy",("Chupa Chups","Chupa Chups","Chupa Chups"),"12 g",2500,"pouch",(.06,.12,.03),"#ffeb3b","#d32f2f","#d32f2f",None,"🍭"),
 ("alpella","Alpella","candy",("Alpella shokoladli","Alpella шоколадные","Alpella choc"),"80 g",6900,"box",(.18,.04,.06),"#5d4037","#ffcc80","#e53935",("sale",7900),"🍫"),
 ("konfet-assorti","Shirin","candy",("Konfet assorti","Конфеты ассорти","Assorted candy"),"1 kg",54900,"pouch",(.18,.24,.08),"#6a1b9a","#ffd54f","#ffd54f",None,"🍬"),
 ("kinder","Kinder","candy",("Kinder Surprise","Kinder Сюрприз","Kinder Surprise"),"20 g",16500,"box",(.05,.07,.05),"#ffffff","#e53935","#e53935",None,"🥚"),
 # ── cookies & wafers
 ("lovita","Lovita","cookies",("Lovita pechenye","Печенье Lovita","Lovita cookies"),"127 g",9900,"box",(.18,.06,.07),"#29b6f6","#ffffff","#e53935",None,"🍪"),
 ("velvet","Velvet","cookies",("Velvet pechenye","Печенье Velvet","Velvet cookies"),"190 g",11900,"box",(.18,.07,.07),"#f5f5f5","#6d4c41","#6d4c41",None,"🍪"),
 ("ole","Ole","cookies",("Ole vafli","Вафли Ole","Ole wafers"),"120 g",6900,"pouch",(.18,.05,.07),"#ffd600","#d84315","#d84315",("bogo",),"🧇"),
 ("mini-wafli","Mini","cookies",("Mini vafli","Мини вафли","Mini wafers"),"250 g",12900,"box",(.16,.12,.06),"#ff7043","#ffffff","#ffffff",None,"🧇"),
 ("pryanik","Shirin","cookies",("Pryanik","Пряники","Gingerbread"),"400 g",14900,"pouch",(.18,.18,.07),"#ffcc80","#6d4c41","#6d4c41",None,"🍪"),
 ("kreker","Yubileynoe","cookies",("Kreker","Крекер","Crackers"),"220 g",9900,"box",(.16,.2,.05),"#1565c0","#ffeb3b","#ffeb3b",None,"🍘"),
 # ── chips & snacks
 ("lays-salt","Lay's","snacks",("Lay's tuzli","Lay's с солью","Lay's salted"),"140 g",19900,"pouch",(.2,.28,.07),"#ffd600","#c62828","#c62828",None,"🥔"),
 ("lays-sour","Lay's","snacks",("Lay's smetana-ko'kat","Lay's сметана и зелень","Lay's sour cream"),"140 g",19900,"pouch",(.2,.28,.07),"#1e88e5","#ffeb3b","#c62828",None,"🥔"),
 ("lays-crab","Lay's","snacks",("Lay's krab","Lay's краб","Lay's crab"),"140 g",19900,"pouch",(.2,.28,.07),"#e53935","#ffeb3b","#c62828",("sale",22900),"🦀"),
 ("cheers","Cheers","snacks",("Cheers pishloqli","Cheers сырные","Cheers cheese"),"80 g",7900,"pouch",(.17,.24,.06),"#ffca28","#1565c0","#1565c0",None,"🧀"),
 ("nachos","Nachos","snacks",("Nachos","Начос","Nachos"),"150 g",14900,"pouch",(.18,.26,.07),"#7b1fa2","#ffd54f","#ffd54f",None,"🌮"),
 ("pringles","Pringles","snacks",("Pringles original","Pringles оригинал","Pringles original"),"165 g",39900,"can",(.075,.23,.075),"#c62828","#ffffff","#c62828",None,"🥔"),
 ("kuku","Kuku","snacks",("Kungaboqar urug'i","Семечки","Sunflower seeds"),"200 g",7900,"pouch",(.15,.22,.04),"#212121","#ffeb3b","#ffeb3b",None,"🌻"),
 ("yeryongoq","Snack","snacks",("Yeryong'oq tuzlangan","Арахис солёный","Salted peanuts"),"150 g",9900,"pouch",(.13,.19,.04),"#ff7043","#ffffff","#ffffff",None,"🥜"),
 ("kirieshki","Kirieshki","snacks",("Suxariki","Сухарики","Croutons"),"60 g",5900,"pouch",(.13,.2,.04),"#00897b","#ffffff","#ffeb3b",("bogo",),"🍞"),
 # ── dairy
 ("sut-32","Lactel","dairy",("Sut 3,2%","Молоко 3,2%","Milk 3.2%"),"1 L",13900,"carton",CARTON_1,"#ffffff","#1565c0","#1565c0",None,"🥛"),
 ("sut-25","Bio Sut","dairy",("Sut 2,5%","Молоко 2,5%","Milk 2.5%"),"1 L",12900,"carton",CARTON_1,"#e3f2fd","#2e7d32","#43a047",("sale",14500),"🥛"),
 ("kefir","Bio Sut","dairy",("Kefir 2,5%","Кефир 2,5%","Kefir 2.5%"),"900 ml",11900,"bottle",(.08,.22,.08),"#ffffff","#2e7d32","#2e7d32",None,"🥛"),
 ("ayron","Bio Sut","dairy",("Ayron","Айран","Ayran"),"0,5 L",6500,"bottle",(.065,.19,.065),"#ffffff","#0277bd","#0277bd",None,"🥛"),
 ("danone-straw","Danone","dairy",("Yogurt qulupnay","Йогурт клубника","Strawberry yogurt"),"110 g",5500,"cup",(.07,.075,.07),"#ffffff","#c2185b","#e91e63",("bogo",),"🍓"),
 ("danone-peach","Danone","dairy",("Yogurt shaftoli","Йогурт персик","Peach yogurt"),"110 g",5500,"cup",(.07,.075,.07),"#ffffff","#ef6c00","#ff9800",None,"🍑"),
 ("ehrmann","Ehrmann","dairy",("Grek yogurti","Греческий йогурт","Greek yogurt"),"140 g",6500,"cup",(.075,.07,.075),"#e8eaf6","#283593","#283593",None,"🥄"),
 ("essi-tvorog","Essi","dairy",("Tvorog 5%","Творог 5%","Cottage cheese 5%"),"400 g",15950,"pouch",(.13,.18,.05),"#ffffff","#7b1fa2","#7b1fa2",None,"🥛"),
 ("smetana","Prostokvashino","dairy",("Smetana 20%","Сметана 20%","Sour cream 20%"),"350 g",14950,"cup",(.09,.08,.09),"#ffffff","#1565c0","#1565c0",None,"🥄"),
 ("sariyog","President","dairy",("Sariyog' 82%","Масло сливочное 82%","Butter 82%"),"180 g",32500,"box",(.12,.04,.07),"#fff3c4","#1565c0","#1565c0",None,"🧈"),
 # ── cheese
 ("viola","Viola","cheese",("Viola eritilgan pishloq","Плавленый сыр Viola","Viola processed cheese"),"400 g",61950,"tray",(.18,.06,.13),"#d32f2f","#ffffff","#d32f2f",None,"🧀"),
 ("hochland","Hochland","cheese",("Hochland pishloq","Сыр Hochland","Hochland cheese"),"400 g",54950,"tray",(.18,.06,.13),"#ffffff","#1565c0","#1565c0",("sale",61950),"🧀"),
 ("president-slice","President","cheese",("Tilimlangan pishloq","Сыр ломтики","Cheese slices"),"150 g",25900,"tray",(.12,.02,.12),"#1565c0","#ffffff","#ffd54f",None,"🧀"),
 ("oltermanni","Valio","cheese",("Oltermanni pishloq","Сыр Oltermanni","Oltermanni cheese"),"250 g",47950,"tray",(.15,.04,.1),"#ffd54f","#1a237e","#1a237e",None,"🧀"),
 ("kashar","Kashar","cheese",("Kashar pishloq","Сыр Кашар","Kashar cheese"),"300 g",31500,"tray",(.15,.04,.1),"#fafafa","#2e7d32","#2e7d32",None,"🧀"),
 ("brinza","Bio Sut","cheese",("Brinza","Брынза","Brinza"),"300 g",20950,"tray",(.13,.05,.1),"#e3f2fd","#1565c0","#1565c0",("sale",24900),"🧀"),
 ("mozzarella","Bahodirov","cheese",("Pishloq Mozzarella","Сыр Моцарелла","Mozzarella"),"250 g",34950,"tray",(.13,.04,.13),"#212121","#e91e63","#e91e63",("sale",39950),"🍕"),
 # ── sausages (open fridge, lying)
 ("kolbasa-doktor","Sherin","sausage",("Doktorskaya kolbasa","Докторская колбаса","Doctor sausage"),"500 g",36900,"stick",(.075,.075,.28),"#f8bbd0","#c62828","#c62828",None,"🥩"),
 ("kolbasa-servelat","Sherin","sausage",("Servelat","Сервелат","Cervelat"),"350 g",42900,"stick",(.05,.05,.32),"#8d2c1f","#ffd54f","#ffd54f",None,"🥩"),
 ("sosiska","Extra","sausage",("Sosiskalar mol go'shti","Сосиски говяжьи","Beef franks"),"400 g",29900,"tray",(.18,.035,.12),"#ff8a65","#ffffff","#c62828",("bogo",),"🌭"),
 ("sardelki","Sherin","sausage",("Sardelka mol go'shtidan","Сардельки говяжьи","Beef sardelki"),"700 g",53950,"tray",(.2,.05,.13),"#e64a19","#ffffff","#ffd54f",("sale",59950),"🌭"),
 ("kolbasa-qazi","Saffro","sausage",("Qazi","Казы","Qazi"),"400 g",79900,"stick",(.06,.06,.3),"#6d1b1b","#ffd54f","#ffd54f",None,"🥩"),
 # ── oil, flour, grains
 ("miller-5","Miller","grocery",("Kungaboqar yog'i","Подсолнечное масло","Sunflower oil"),"5 L",89900,"bottle",(.16,.33,.11),"#fff176","#1b5e20","#1b5e20",("sale",96900),"🌻"),
 ("zarina-1","Zarina","grocery",("Kungaboqar yog'i","Подсолнечное масло","Sunflower oil"),"1 L",21900,"bottle",(.085,.28,.085),"#ffee58","#c62828","#c62828",None,"🌻"),
 ("un-2","Sifatli","grocery",("Un oliy nav","Мука высший сорт","Premium flour"),"2 kg",15900,"pouch",(.16,.3,.08),"#ffffff","#ef6c00","#ef6c00",None,"🌾"),
 ("un-10","Sifatli","grocery",("Un oliy nav","Мука высший сорт","Premium flour"),"10 kg",69900,"pouch",(.32,.45,.12),"#fff8e1","#2e7d32","#2e7d32",None,"🌾"),
 ("guruch-lazer","Bulg'or","grocery",("Guruch Lazer","Рис Лазер","Lazer rice"),"1 kg",21000,"pouch",(.14,.22,.06),"#fffde7","#f57f17","#f57f17",None,"🍚"),
 ("guruch-devzira","Bulg'or","grocery",("Guruch Devzira","Рис Девзира","Devzira rice"),"1 kg",29900,"pouch",(.14,.22,.06),"#fff3e0","#bf360c","#bf360c",None,"🍚"),
 ("grechka","Bulg'or","grocery",("Grechka","Гречка","Buckwheat"),"800 g",18900,"pouch",(.13,.2,.06),"#d7ccc8","#4e342e","#4e342e",None,"🌾"),
 ("mosh","Bulg'or","grocery",("Mosh","Маш","Mung beans"),"800 g",17900,"pouch",(.13,.2,.06),"#c5e1a5","#1b5e20","#1b5e20",None,"🫘"),
 ("makaron","Makfa","grocery",("Makaron spiral","Макароны спирали","Spiral pasta"),"400 g",9900,"pouch",(.13,.2,.05),"#ffeb3b","#1565c0","#1565c0",("sale",11900),"🍝"),
 ("shakar","Qand","grocery",("Shakar","Сахар","Sugar"),"1 kg",13500,"pouch",(.12,.2,.06),"#fafafa","#c62828","#c62828",None,"🧂"),
 ("tuz","Qand","grocery",("Osh tuzi","Соль","Salt"),"1 kg",3500,"box",(.09,.15,.06),"#e3f2fd","#0d47a1","#0d47a1",None,"🧂"),
 # ── canned & sauces (also above freezers)
 ("bonduelle-makka","Bonduelle","canned",("Shirin makkajo'xori","Кукуруза сладкая","Sweet corn"),"340 g",17900,"can",(.075,.11,.075),"#1b5e20","#ffeb3b","#b0bec5",None,"🌽"),
 ("bonduelle-noxat","Bonduelle","canned",("Ko'k no'xat","Зелёный горошек","Green peas"),"400 g",16900,"can",(.075,.11,.075),"#2e7d32","#ffffff","#b0bec5",None,"🫛"),
 ("tushonka","Rosich","canned",("Mol go'shti tushonka","Говядина тушёная","Stewed beef"),"325 g",29950,"can",(.1,.08,.1),"#5d4037","#ffd54f","#b0bec5",("sale",34950),"🥫"),
 ("bodring","Salyut","canned",("Tuzlangan bodring","Огурцы маринованные","Pickles"),"720 g",18500,"jar",(.09,.15,.09),"#c5e1a5","#1b5e20","#2e7d32",None,"🥒"),
 ("tomat-pasta","Salyut","canned",("Tomat pastasi","Томатная паста","Tomato paste"),"700 g",24900,"jar",(.09,.12,.09),"#c62828","#ffffff","#c62828",None,"🍅"),
 ("ketchup-heinz","Heinz","canned",("Ketchup tomatli","Кетчуп томатный","Tomato ketchup"),"800 g",32900,"bottle",(.08,.25,.06),"#c62828","#ffffff","#ffffff",None,"🍅"),
 ("ketchup-calve","Calve","canned",("Ketchup shashlik","Кетчуп шашлычный","BBQ ketchup"),"700 g",21900,"bottle",(.08,.24,.06),"#d32f2f","#ffeb3b","#ffeb3b",("bogo",),"🍅"),
 ("mayonez","Calve","canned",("Mayonez 67%","Майонез 67%","Mayonnaise 67%"),"700 g",24900,"pouch",(.14,.22,.05),"#fffde7","#1565c0","#1565c0",None,"🥚"),
 ("ramen-kimchi","Paldo","canned",("Ramen Kimchi","Рамен Кимчи","Kimchi ramen"),"120 g",9500,"pouch",(.15,.16,.04),"#d32f2f","#ffffff","#ffeb3b",None,"🍜"),
 ("kuksi-cup","Doshirak","canned",("Lapsha stakanda","Лапша в стакане","Cup noodles"),"90 g",6900,"cup",(.1,.1,.1),"#ef6c00","#ffffff","#ef6c00",None,"🍜"),
 # ── frozen
 ("chuchvara","Joja","frozen",("Chuchvara","Пельмени","Dumplings"),"800 g",39900,"pouch",(.22,.05,.28),"#2e7d32","#ffffff","#ffeb3b",("sale",44900),"🥟"),
 ("joja-tovuq","Joja","frozen",("Tovuq oyoqchalari","Куриные голени","Chicken drumsticks"),"1 kg",42900,"pouch",(.24,.07,.3),"#43a047","#ffffff","#ffeb3b",None,"🍗"),
 ("pitsa","La Trattoria","frozen",("Pitsa Pepperoni","Пицца Пепперони","Pepperoni pizza"),"400 g",29900,"box",(.27,.04,.27),"#fafafa","#c62828","#c62828",None,"🍕"),
 ("qiyma","Gruma","frozen",("Mol go'shti qiyma","Фарш говяжий","Beef mince"),"1 kg",109950,"tray",(.2,.05,.15),"#8d2c1f","#ffffff","#ffffff",None,"🥩"),
 ("steyk","Gruma","frozen",("Mol go'shti steyk","Стейк говяжий","Beef steak"),"500 g",159950,"tray",(.2,.04,.15),"#6d1b1b","#ffffff","#ffd54f",None,"🥩"),
 ("baliq","Ocean","frozen",("Muzlatilgan baliq","Рыба замороженная","Frozen fish"),"1 kg",54950,"pouch",(.22,.06,.32),"#0277bd","#ffffff","#ffffff",("sale",59950),"🐟"),
 # ── ice cream
 ("plombir","Kotovsk","icecream",("Plombir vafli stakanda","Пломбир в стаканчике","Plombir cone cup"),"80 g",4900,"cup",(.07,.08,.07),"#e3f2fd","#0d47a1","#ffffff",("bogo",),"🍦"),
 ("eskimo","Inmarko","icecream",("Eskimo shokoladli","Эскимо шоколадное","Choc eskimo"),"70 g",6900,"pouch",(.07,.18,.03),"#4e342e","#ffffff","#ffd54f",None,"🍫"),
 ("muzqaymoq-450","Kotovsk","icecream",("Muzqaymoq vanilli","Мороженое ванильное","Vanilla ice cream"),"450 g",24900,"tray",(.16,.08,.11),"#fff8e1","#6d4c41","#6d4c41",None,"🍨"),
 ("rojok","Bahor","icecream",("Muzqaymoq rojok","Мороженое рожок","Ice cream cone"),"110 g",8500,"pouch",(.08,.22,.04),"#1565c0","#ffeb3b","#ffeb3b",None,"🍦"),
 # ── paper goods (floor stacks)
 ("papia-12","Papia","paper",("Hojatxona qog'ozi 3 qatlam","Туалетная бумага 3 слоя","Toilet paper 3-ply"),"12 rulon",49900,"box",(.36,.22,.24),"#ffffff","#c2185b","#c2185b",("sale",56900),"🧻"),
 ("veiro-4","Veiro","paper",("Hojatxona qog'ozi","Туалетная бумага","Toilet paper"),"4 rulon",15950,"box",(.2,.11,.2),"#ffffff","#2e7d32","#d32f2f",None,"🧻"),
 ("sochiq","Monteila","paper",("Qog'oz sochiq","Бумажные полотенца","Paper towels"),"2 rulon",17900,"box",(.23,.23,.12),"#c5e1a5","#1b5e20","#1b5e20",None,"🧻"),
 ("salfetka","Linte","paper",("Qog'oz ro'mol","Салфетки","Napkins"),"100 dona",4500,"box",(.14,.06,.14),"#f8bbd0","#880e4f","#880e4f",("sale",8950),"🧻"),
 # ── baby
 ("huggies-4","Huggies","baby",("Huggies Classic 4","Huggies Classic 4","Huggies Classic 4"),"14 dona",32500,"pouch",(.24,.3,.12),"#d32f2f","#ffffff","#ffffff",None,"👶"),
 ("lody-5","Lody Baby","baby",("Taglik 5, 11-25 kg","Подгузники 5","Diapers 5"),"34 dona",54900,"pouch",(.26,.32,.14),"#b2ebf2","#00838f","#00838f",None,"👶"),
 ("pipitto","Pipitto","baby",("Taglik-trusik 5","Трусики 5","Pull-ups 5"),"40 dona",69900,"pouch",(.26,.32,.14),"#7e57c2","#ffffff","#ffd54f",("sale",99900),"👶"),
 ("nutrilak","Nutrilak","baby",("Bolalar aralashmasi 1","Смесь детская 1","Infant formula 1"),"350 g",44900,"box",(.12,.18,.07),"#3949ab","#ffffff","#e91e63",None,"🍼"),
 ("nestogen","Nestogen","baby",("Nestogen 3","Nestogen 3","Nestogen 3"),"300 g",42900,"box",(.12,.18,.07),"#43a047","#ffffff","#ffffff",None,"🍼"),
 ("nan","NAN","baby",("NAN Optipro 1","NAN Optipro 1","NAN Optipro 1"),"400 g",119900,"can",(.1,.17,.1),"#e3f2fd","#0d47a1","#1e88e5",None,"🍼"),
 ("bebivita","Bebivita","baby",("Bo'tqa grechkali","Каша гречневая","Buckwheat porridge"),"200 g",21900,"box",(.12,.18,.06),"#fff3e0","#ef6c00","#ef6c00",None,"🥣"),
 # ── hygiene
 ("colgate","Colgate","hygiene",("Tish pastasi","Зубная паста","Toothpaste"),"100 ml",14900,"box",(.2,.05,.04),"#d32f2f","#ffffff","#ffffff",None,"🦷"),
 ("kotex","Kotex","hygiene",("Gigiyenik prokladka","Прокладки","Pads"),"10 dona",19900,"pouch",(.12,.15,.05),"#f8bbd0","#6a1b9a","#6a1b9a",None,"🌸"),
 ("nivea-krem","Nivea","hygiene",("Nivea krem","Крем Nivea","Nivea cream"),"150 ml",34900,"can",(.09,.04,.09),"#0d47a1","#ffffff","#0d47a1",None,"🧴"),
 ("rexona","Rexona","hygiene",("Dezodorant","Дезодорант","Deodorant"),"150 ml",29900,"can",(.05,.17,.05),"#1a237e","#ffffff","#b0bec5",("bogo",),"🧴"),
 ("shampun","Head&Shoulders","hygiene",("Shampun","Шампунь","Shampoo"),"400 ml",49900,"bottle",(.075,.22,.05),"#1565c0","#ffffff","#ffffff",None,"🧴"),
 ("sovun","Duru","hygiene",("Atir sovun","Мыло туалетное","Bar soap"),"4×90 g",14900,"box",(.18,.05,.06),"#ff80ab","#880e4f","#880e4f",None,"🧼"),
 ("salfetka-nam","Huggies","hygiene",("Nam salfetka","Влажные салфетки","Wet wipes"),"56 dona",14900,"pouch",(.19,.08,.1),"#e1f5fe","#0277bd","#ffffff",None,"🧻"),
 # ── cleaning
 ("fairy","Fairy","cleaning",("Idish yuvish limon","Средство для посуды лимон","Dish soap lemon"),"450 ml",19900,"bottle",(.075,.24,.05),"#ffeb3b","#2e7d32","#2e7d32",("sale",23900),"🍋"),
 ("persil","Persil","cleaning",("Kir yuvish kukuni","Стиральный порошок","Washing powder"),"3 kg",89900,"box",(.3,.3,.12),"#2e7d32","#ffffff","#c62828",None,"🫧"),
 ("ariel-gel","Ariel","cleaning",("Kir yuvish geli","Гель для стирки","Laundry gel"),"1,3 L",69900,"bottle",(.13,.25,.08),"#1b5e20","#ffffff","#7cb342",None,"🫧"),
 ("biolan","Biolan","cleaning",("Kir yuvish kukuni","Стиральный порошок","Washing powder"),"1,5 kg",29900,"pouch",(.22,.3,.07),"#ffffff","#0277bd","#d32f2f",None,"🫧"),
 ("domestos","Domestos","cleaning",("Tozalash vositasi","Чистящее средство","Cleaner"),"750 ml",24900,"bottle",(.09,.27,.06),"#1565c0","#ffffff","#ffeb3b",None,"🧽"),
 ("vanish","Vanish","cleaning",("Dog' ketkazuvchi","Пятновыводитель","Stain remover"),"1 L",39900,"bottle",(.1,.25,.07),"#e91e63","#ffffff","#ffffff",None,"🫧"),
 ("grass-ayna","Grass","cleaning",("Oyna tozalagich","Для стёкол","Glass cleaner"),"500 ml",17900,"bottle",(.08,.27,.05),"#4fc3f7","#ffffff","#7cb342",("bogo",),"✨"),
 # ── pets
 ("leo-mushuk","Leo","pet",("Mushuk ozuqasi","Корм для кошек","Cat food"),"400 g",14900,"pouch",(.16,.24,.06),"#c62828","#ffffff","#ffffff",None,"🐈"),
 ("leo-it","Leo","pet",("It ozuqasi","Корм для собак","Dog food"),"1 kg",29900,"pouch",(.22,.3,.08),"#ef6c00","#ffffff","#ffffff",None,"🐕"),
 # ── fruit (kg)
 ("olma","","fruit",("Olma","Яблоки","Apples"),"1 kg",14950,"produce",(.08,.075,.08),"#c62828","#ffffff","#7cb342",None,None),
 ("olma-yashil","","fruit",("Olma Semerenko","Яблоки Семеренко","Green apples"),"1 kg",17950,"produce",(.078,.072,.078),"#9ccc65","#ffffff","#6d4c41",None,None),
 ("nok","","fruit",("Nok Deveci","Груша Девечи","Pears"),"1 kg",19950,"produce",(.07,.09,.07),"#cddc39","#ffffff","#6d4c41",None,None),
 ("shaftoli","","fruit",("Shaftoli","Персики","Peaches"),"1 kg",24950,"produce",(.075,.07,.075),"#ffab91","#ffffff","#6d4c41",("sale",28950),None),
 ("uzum","","fruit",("Uzum qora","Виноград чёрный","Black grapes"),"1 kg",17950,"produce",(.02,.02,.02),"#311b92","#ffffff","#33691e",None,None),
 ("banan","","fruit",("Banan","Бананы","Bananas"),"1 kg",22950,"produce",(.19,.045,.05),"#fdd835","#ffffff","#8d6e63",None,None),
 ("mandarin","","fruit",("Mandarin","Мандарины","Mandarins"),"1 kg",35950,"produce",(.065,.055,.065),"#fb8c00","#ffffff","#558b2f",None,None),
 ("qovun","","fruit",("Qovun","Дыня","Melon"),"1 kg",8950,"produce",(.2,.17,.2),"#e6c77a","#ffffff","#8d6e63",None,None),
 ("tarvuz","","fruit",("Tarvuz","Арбуз","Watermelon"),"1 kg",2190,"produce",(.3,.27,.3),"#2e7d32","#ffffff","#1b5e20",None,None),
 # ── vegetables (kg)
 ("kartoshka","","veg",("Kartoshka","Картофель","Potatoes"),"1 kg",6950,"produce",(.08,.06,.065),"#c8a165","#ffffff","#8d6e63",None,None),
 ("piyoz","","veg",("Piyoz","Лук","Onions"),"1 kg",6550,"produce",(.075,.07,.075),"#d7a35b","#ffffff","#8d6e63",None,None),
 ("sabzi","","veg",("Sabzi sariq","Морковь жёлтая","Yellow carrots"),"1 kg",7850,"produce",(.035,.035,.18),"#ffa726","#ffffff","#2e7d32",None,None),
 ("karam","","veg",("Karam","Капуста","Cabbage"),"1 kg",5850,"produce",(.18,.16,.18),"#c5e1a5","#ffffff","#7cb342",("sale",6950),None),
 ("pomidor","","veg",("Pomidor","Помидоры","Tomatoes"),"1 kg",17950,"produce",(.075,.06,.075),"#e53935","#ffffff","#2e7d32",None,None),
 ("bodring-yangi","","veg",("Bodring","Огурцы","Cucumbers"),"1 kg",12950,"produce",(.04,.04,.17),"#43a047","#ffffff","#1b5e20",None,None),
 ("qalampir","","veg",("Bulg'or qalampiri","Перец болгарский","Bell peppers"),"1 kg",19950,"produce",(.08,.09,.08),"#ef5350","#ffffff","#2e7d32",None,None),
 ("kokat","","veg",("Ko'kat ukrop","Укроп","Dill"),"1 bog'",2850,"produce",(.05,.04,.25),"#388e3c","#ffffff","#1b5e20",None,None),
]

def promo(p):
    if p is None: return None
    return {"type": "sale", "old": p[1]} if p[0] == "sale" else {"type": "bogo"}

out = {
    "cats": {k: {"name": dict(zip(("uz", "ru", "en"), n)), "color": c} for k, (n, c) in CATS.items()},
    "products": [],
}
for (i, b, c, n, s, pr, pk, d, bg, fg, cap, pm, art) in P:
    rec = {
        "id": i, "brand": b, "cat": c, "name": dict(zip(("uz", "ru", "en"), n)), "size": s, "price": pr,
        "unit": "kg" if pk == "produce" else "pc", "pack": pk, "dims": list(d),
        "colors": {"bg": bg, "fg": fg, "cap": cap},
    }
    if pm: rec["promo"] = promo(pm)
    if art: rec["art"] = art
    out["products"].append(rec)

ids = [p["id"] for p in out["products"]]
assert len(ids) == len(set(ids)), "duplicate id"
assert all(p["cat"] in CATS for p in out["products"])
dst = pathlib.Path(__file__).resolve().parent.parent / "public" / "data" / "catalog.json"
dst.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"{len(ids)} products -> {dst}")
