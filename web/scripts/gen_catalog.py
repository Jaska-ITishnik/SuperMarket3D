"""Generates public/data/catalog.json from the compact table below.

Edit the table (or the JSON directly) to change products: no app code changes are needed.
All brands are fictional; prices are demo values in UZS.
Columns: id, brand, cat, (uz, ru, en), size, price, unit, pack, dims[w,h,d] m, bg, fg, cap, promo
promo: None | ("sale", old_price) | ("bogo",)
"""
import json, pathlib

CATS = {
    "dairy":     (("Sut mahsulotlari", "Молочные продукты", "Dairy"), "#4aa3df"),
    "water":     (("Suv", "Вода", "Water"), "#29b6f6"),
    "drinks":    (("Ichimliklar", "Напитки", "Drinks"), "#ef6c00"),
    "bakery":    (("Non", "Хлеб", "Bakery"), "#a1662f"),
    "cookies":   (("Pechenye", "Печенье", "Cookies"), "#8d6e63"),
    "grocery":   (("Bakaleya", "Бакалея", "Grocery"), "#f9a825"),
    "hot":       (("Choy va qahva", "Чай и кофе", "Tea & coffee"), "#5d4037"),
    "snacks":    (("Gazaklar", "Снеки", "Snacks"), "#e53935"),
    "sweets":    (("Shirinliklar", "Сладости", "Sweets"), "#d81b60"),
    "household": (("Ro'zg'or buyumlari", "Бытовая химия", "Household"), "#3949ab"),
    "frozen":    (("Muzlatilgan", "Заморозка", "Frozen"), "#0097a7"),
    "fruit":     (("Mevalar", "Фрукты", "Fruit"), "#7cb342"),
    "veg":       (("Sabzavotlar", "Овощи", "Vegetables"), "#43a047"),
}

P = [
 # dairy
 ("milk-32","Oqsut","dairy",("Sut 3,2%","Молоко 3,2%","Milk 3.2%"),"1 L",13900,"pc","box",[.07,.2,.07],"#ffffff","#1d4e9e","#1d4e9e",None),
 ("milk-15","Oqsut","dairy",("Sut 1,5%","Молоко 1,5%","Milk 1.5%"),"1 L",12900,"pc","box",[.07,.2,.07],"#ffffff","#2e7d32","#7cc36b",("sale",14900)),
 ("kefir","Sutpar","dairy",("Kefir 2,5%","Кефир 2,5%","Kefir 2.5%"),"900 ml",11900,"pc","bottle",[.08,.22,.08],"#f4f8ff","#2a7a3b","#2a7a3b",None),
 ("yogurt-straw","Sutpar","dairy",("Qulupnayli yogurt","Йогурт клубника","Strawberry yogurt"),"125 g",6500,"pc","can",[.07,.08,.07],"#ffe3ea","#c2185b","#ffffff",("bogo",)),
 ("yogurt-peach","Sutpar","dairy",("Shaftolili yogurt","Йогурт персик","Peach yogurt"),"125 g",6500,"pc","can",[.07,.08,.07],"#ffe8c7","#e65100","#ffffff",None),
 ("smetana","Sutpar","dairy",("Smetana 20%","Сметана 20%","Sour cream 20%"),"400 g",14500,"pc","can",[.09,.09,.09],"#ffffff","#2a7a3b","#2a7a3b",None),
 ("cheese","Qo'ytosh","dairy",("Pishloq Gollandiya","Сыр Голландский","Dutch cheese"),"300 g",42000,"pc","tray",[.14,.04,.1],"#ffd54f","#6d4c00","#6d4c00",None),
 ("butter","Oqsut","dairy",("Sariyog' 82%","Масло сливочное 82%","Butter 82%"),"200 g",28000,"pc","box",[.12,.04,.07],"#fff3c4","#1d4e9e","#1d4e9e",("sale",31000)),
 # water
 ("water-15","Tiniq","water",("Gazsiz suv","Вода без газа","Still water"),"1,5 L",4500,"pc","bottle",[.09,.31,.09],"#e3f4ff","#0277bd","#29b6f6",None),
 ("water-05","Tiniq","water",("Gazsiz suv","Вода без газа","Still water"),"0,5 L",2900,"pc","bottle",[.065,.21,.065],"#e3f4ff","#0277bd","#29b6f6",None),
 ("water-gas","Tiniq","water",("Gazli suv","Вода газированная","Sparkling water"),"1 L",4900,"pc","bottle",[.08,.27,.08],"#d6ecff","#0d47a1","#1565c0",("sale",5900)),
 # drinks
 ("juice-apple","Bog'bon","drinks",("Olma sharbati","Сок яблочный","Apple juice"),"1 L",18900,"pc","box",[.095,.2,.06],"#c8e6a0","#33691e","#33691e",None),
 ("juice-orange","Bog'bon","drinks",("Apelsin sharbati","Сок апельсиновый","Orange juice"),"1 L",19900,"pc","box",[.095,.2,.06],"#ffb74d","#7a2e00","#e65100",("sale",22900)),
 ("juice-cherry","Bog'bon","drinks",("Olcha nektari","Нектар вишнёвый","Cherry nectar"),"1 L",17900,"pc","box",[.095,.2,.06],"#9c1c3a","#ffffff","#ffffff",None),
 ("cola","Shoxbek","drinks",("Kola","Кола","Cola"),"1,5 L",11900,"pc","bottle",[.09,.32,.09],"#b71c1c","#ffffff","#b71c1c",None),
 ("lemonade","Shoxbek","drinks",("Limonad","Лимонад","Lemonade"),"1,5 L",10900,"pc","bottle",[.09,.32,.09],"#fff59d","#2e7d32","#2e7d32",("bogo",)),
 ("ice-tea","Choyxona","drinks",("Muzli choy","Холодный чай","Iced tea"),"0,5 L",8900,"pc","bottle",[.07,.22,.07],"#ffcc80","#5d4037","#5d4037",None),
 # bakery
 ("bread-white","Nonvoy","bakery",("Oq non","Белый хлеб","White bread"),"500 g",4500,"pc","pouch",[.12,.11,.25],"#f5deb3","#8d5524","#8d5524",None),
 ("bread-rye","Nonvoy","bakery",("Javdar noni","Ржаной хлеб","Rye bread"),"400 g",6900,"pc","pouch",[.11,.1,.22],"#a1887f","#ffffff","#5d4037",None),
 ("baton","Nonvoy","bakery",("Baton","Батон","Baguette loaf"),"350 g",3900,"pc","pouch",[.1,.08,.3],"#ffe0b2","#8d5524","#8d5524",("sale",4500)),
 ("lavash","Nonvoy","bakery",("Lavash, 5 dona","Лаваш, 5 шт","Lavash, 5 pcs"),"400 g",3500,"pc","tray",[.2,.025,.25],"#fff8e1","#8d5524","#8d5524",None),
 # cookies
 ("cookies-choc","Shirinoy","cookies",("Shokoladli pechenye","Печенье шоколадное","Chocolate cookies"),"200 g",14900,"pc","box",[.2,.06,.07],"#5d4037","#ffcc80","#ffcc80",None),
 ("crackers","Shirinoy","cookies",("Kreker","Крекер","Crackers"),"180 g",9900,"pc","box",[.16,.2,.05],"#ffca28","#6d3b00","#6d3b00",("bogo",)),
 ("wafers","Shirinoy","cookies",("Vafli","Вафли","Wafers"),"150 g",8900,"pc","pouch",[.18,.06,.07],"#ef9a9a","#880e4f","#880e4f",None),
 # grocery
 ("rice","Oltin Don","grocery",("Guruch Lazer","Рис Лазер","Lazer rice"),"1 kg",21000,"pc","pouch",[.14,.22,.06],"#fffde7","#f57f17","#f57f17",None),
 ("pasta","Oltin Don","grocery",("Makaron Spiral","Макароны Спираль","Spiral pasta"),"400 g",9900,"pc","pouch",[.13,.2,.05],"#ffe082","#1a237e","#1a237e",("sale",11900)),
 ("flour","Oltin Don","grocery",("Un oliy nav","Мука высший сорт","Premium flour"),"2 kg",16500,"pc","pouch",[.16,.28,.08],"#ffffff","#1565c0","#1565c0",None),
 ("buckwheat","Oltin Don","grocery",("Grechka","Гречка","Buckwheat"),"800 g",18900,"pc","pouch",[.13,.2,.06],"#d7ccc8","#4e342e","#4e342e",None),
 ("sugar","Qandol","grocery",("Shakar","Сахар","Sugar"),"1 kg",13500,"pc","pouch",[.12,.2,.06],"#fafafa","#c62828","#c62828",None),
 ("salt","Qandol","grocery",("Osh tuzi","Соль поваренная","Table salt"),"1 kg",3500,"pc","box",[.09,.15,.06],"#e3f2fd","#0d47a1","#0d47a1",None),
 ("oil","Quyosh","grocery",("Kungaboqar yog'i","Масло подсолнечное","Sunflower oil"),"1 L",24900,"pc","bottle",[.085,.28,.085],"#fff176","#e65100","#ff8f00",("sale",27900)),
 # tea & coffee
 ("tea-black","Choyxona","hot",("Qora choy","Чай чёрный","Black tea"),"100 g",19900,"pc","box",[.1,.14,.06],"#1b5e20","#ffd54f","#ffd54f",None),
 ("tea-green","Choyxona","hot",("Ko'k choy","Чай зелёный","Green tea"),"100 g",18900,"pc","box",[.1,.14,.06],"#2e7d32","#ffffff","#a5d6a7",("bogo",)),
 ("coffee","Qahvaxon","hot",("Eriydigan qahva","Кофе растворимый","Instant coffee"),"95 g",54900,"pc","can",[.08,.13,.08],"#3e2723","#ffcc80","#d7ccc8",None),
 ("cocoa","Qahvaxon","hot",("Kakao","Какао","Cocoa"),"200 g",27900,"pc","can",[.09,.12,.09],"#6d4c41","#fff3e0","#fff3e0",None),
 # snacks
 ("chips-salt","Qarsildoq","snacks",("Chips tuzli","Чипсы с солью","Salted chips"),"90 g",12900,"pc","pouch",[.17,.24,.06],"#ffd600","#c62828","#c62828",None),
 ("chips-cheese","Qarsildoq","snacks",("Chips pishloqli","Чипсы с сыром","Cheese chips"),"90 g",12900,"pc","pouch",[.17,.24,.06],"#ff8f00","#ffffff","#ffffff",("sale",14900)),
 ("nuts","Qarsildoq","snacks",("Yong'oq aralashmasi","Ореховая смесь","Nut mix"),"150 g",24900,"pc","pouch",[.12,.18,.04],"#795548","#ffe0b2","#ffe0b2",None),
 ("seeds","Qarsildoq","snacks",("Kungaboqar urug'i","Семечки","Sunflower seeds"),"200 g",7900,"pc","pouch",[.13,.2,.04],"#212121","#fdd835","#fdd835",None),
 # sweets
 ("choc-milk","Shirinoy","sweets",("Sutli shokolad","Молочный шоколад","Milk chocolate"),"90 g",13900,"pc","box",[.16,.08,.02],"#4a148c","#ffffff","#ce93d8",None),
 ("choc-dark","Shirinoy","sweets",("Achchiq shokolad","Тёмный шоколад","Dark chocolate"),"90 g",14900,"pc","box",[.16,.08,.02],"#212121","#ffb300","#ffb300",("sale",16900)),
 ("candy","Shirinoy","sweets",("Konfetlar","Конфеты","Candies"),"250 g",24900,"pc","pouch",[.16,.22,.05],"#e91e63","#ffffff","#ffffff",None),
 ("halva","Shirinoy","sweets",("Holva","Халва","Halva"),"350 g",17900,"pc","tray",[.15,.05,.1],"#d7b98e","#5d4037","#5d4037",None),
 # household
 ("detergent","Musaffo","household",("Kir yuvish kukuni","Стиральный порошок","Washing powder"),"3 kg",69900,"pc","box",[.3,.3,.12],"#1976d2","#ffffff","#ffeb3b",("sale",79900)),
 ("dish","Musaffo","household",("Idish yuvish vositasi","Средство для посуды","Dish soap"),"500 ml",12900,"pc","bottle",[.075,.24,.05],"#69f0ae","#1b5e20","#00c853",None),
 ("soap","Musaffo","household",("Atirsovun","Мыло туалетное","Bar soap"),"100 g",6900,"pc","box",[.09,.04,.06],"#f8bbd0","#880e4f","#880e4f",("bogo",)),
 ("towels","Yumshoq","household",("Qog'oz sochiq","Бумажные полотенца","Paper towels"),"2 dona",15900,"pc","can",[.12,.23,.12],"#ffffff","#0288d1","#ffffff",None),
 ("toilet","Yumshoq","household",("Hojatxona qog'ozi","Туалетная бумага","Toilet paper"),"4 dona",14900,"pc","box",[.2,.11,.2],"#e1f5fe","#0288d1","#0288d1",None),
 # frozen
 ("plombir","Sovuq","frozen",("Plombir","Пломбир","Vanilla ice cream"),"80 g",7900,"pc","box",[.14,.035,.08],"#e3f2fd","#0d47a1","#0d47a1",("bogo",)),
 ("icecream-choc","Sovuq","frozen",("Shokoladli muzqaymoq","Мороженое шоколадное","Chocolate ice cream"),"450 g",29900,"pc","tray",[.16,.08,.11],"#4e342e","#ffffff","#ffffff",None),
 ("chuchvara","Sovuq","frozen",("Chuchvara","Пельмени","Dumplings"),"800 g",39900,"pc","pouch",[.2,.05,.28],"#e8f5e9","#c62828","#c62828",("sale",44900)),
 # fruit (kg)
 ("apple","","fruit",("Olma","Яблоки","Apples"),"1 kg",14000,"kg","produce",[.08,.075,.08],"#c62828","#ffffff","#7cb342",None),
 ("banana","","fruit",("Banan","Бананы","Bananas"),"1 kg",22000,"kg","produce",[.19,.045,.05],"#fdd835","#ffffff","#8d6e63",None),
 ("orange","","fruit",("Apelsin","Апельсины","Oranges"),"1 kg",25000,"kg","produce",[.085,.085,.085],"#fb8c00","#ffffff","#558b2f",None),
 ("lemon","","fruit",("Limon","Лимоны","Lemons"),"1 kg",30000,"kg","produce",[.075,.06,.06],"#fdd835","#ffffff","#558b2f",("sale",34000)),
 ("pear","","fruit",("Nok","Груши","Pears"),"1 kg",20000,"kg","produce",[.07,.09,.07],"#c0ca33","#ffffff","#6d4c41",None),
 # vegetables (kg)
 ("tomato","","veg",("Pomidor","Помидоры","Tomatoes"),"1 kg",18000,"kg","produce",[.075,.06,.075],"#e53935","#ffffff","#2e7d32",None),
 ("cucumber","","veg",("Bodring","Огурцы","Cucumbers"),"1 kg",12000,"kg","produce",[.04,.04,.17],"#43a047","#ffffff","#1b5e20",None),
 ("potato","","veg",("Kartoshka","Картофель","Potatoes"),"1 kg",6000,"kg","produce",[.08,.06,.065],"#bc9a6c","#ffffff","#8d6e63",None),
 ("onion","","veg",("Piyoz","Лук","Onions"),"1 kg",5000,"kg","produce",[.075,.07,.075],"#d7a35b","#ffffff","#8d6e63",("sale",6500)),
 ("carrot","","veg",("Sabzi","Морковь","Carrots"),"1 kg",9000,"kg","produce",[.035,.035,.18],"#ef6c00","#ffffff","#2e7d32",None),
]

# Picture printed on the pack (emoji drawn on the label; the UI falls back gracefully without colour emoji).
ART = {
 "milk-32":"🥛","milk-15":"🥛","kefir":"🥛","yogurt-straw":"🍓","yogurt-peach":"🍑","smetana":"🥄","cheese":"🧀","butter":"🧈",
 "water-15":"💧","water-05":"💧","water-gas":"🫧","juice-apple":"🍏","juice-orange":"🍊","juice-cherry":"🍒","cola":"🥤",
 "lemonade":"🍋","ice-tea":"🧊","bread-white":"🍞","bread-rye":"🍞","baton":"🥖","lavash":"🫓","cookies-choc":"🍪",
 "crackers":"🍘","wafers":"🧇","rice":"🍚","pasta":"🍝","flour":"🌾","buckwheat":"🌾","sugar":"🍬","salt":"🧂","oil":"🌻",
 "tea-black":"🍃","tea-green":"🍵","coffee":"☕","cocoa":"🍫","chips-salt":"🥔","chips-cheese":"🧀","nuts":"🥜","seeds":"🌻",
 "choc-milk":"🍫","choc-dark":"🍫","candy":"🍬","halva":"🥮","detergent":"🫧","dish":"🍋","soap":"🌸","towels":"🧻",
 "toilet":"🧻","plombir":"🍦","icecream-choc":"🍨","chuchvara":"🥟",
}
# Realistic pack shapes for some products (gable-top cartons, cups).
PACK = {"milk-32":"carton","milk-15":"carton","juice-apple":"carton","juice-orange":"carton","juice-cherry":"carton",
        "yogurt-straw":"cup","yogurt-peach":"cup","smetana":"cup"}

def promo(p):
    if p is None: return None
    return {"type": "sale", "old": p[1]} if p[0] == "sale" else {"type": "bogo"}

out = {
    "cats": {k: {"name": dict(zip(("uz", "ru", "en"), n)), "color": c} for k, (n, c) in CATS.items()},
    "products": [
        {k: v for k, v in {
            "id": i, "brand": b, "cat": c, "name": dict(zip(("uz", "ru", "en"), n)), "size": s,
            "price": pr, "unit": u, "pack": PACK.get(i, pk), "dims": d, "colors": {"bg": bg, "fg": fg, "cap": cap},
            "promo": promo(pm), "art": ART.get(i),
        }.items() if v is not None}
        for (i, b, c, n, s, pr, u, pk, d, bg, fg, cap, pm) in P
    ],
}
ids = [p["id"] for p in out["products"]]
assert len(ids) == len(set(ids)), "duplicate id"
assert all(p["cat"] in CATS for p in out["products"])
dst = pathlib.Path(__file__).resolve().parent.parent / "public" / "data" / "catalog.json"
dst.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"{len(ids)} products -> {dst}")
