# Builds the Stage 7 drafts (stage7-books-food-ent.html, stage7-travel-tools.html). Run: python stage7_gen.py
import hashlib, math, pathlib

HERE = pathlib.Path(__file__).parent
PIC = '../../assets/home/'

CSS = '''*{box-sizing:border-box;margin:0}
body{background:#d9d6cf;font-family:"Segoe UI",-apple-system,sans-serif;color:#1d1d1f;padding:28px;width:1560px}
.top{font-size:26px;font-weight:700}.lead{color:#55575c;font-size:14px;margin-top:4px;max-width:1500px}
.row{display:flex;gap:30px;margin-top:26px;align-items:flex-start}
.col h3{font-size:16px;margin-bottom:8px}
.wall{background:linear-gradient(170deg,#f3f1ec 0%,#e7e3db 40%,#cfcac0 70%,#e9e6e0 100%)}
.pc{width:1080px;height:800px;border-radius:12px;overflow:hidden;border:1px solid #b9b4aa;display:flex;position:relative}
.side{width:170px;margin:10px;border-radius:16px;background:#faf9f7ee;padding:14px 10px;font-size:13px}
.side b{display:block;font-size:15px;margin:0 6px 14px}.side div{padding:7px 10px;border-radius:14px;margin-bottom:2px}
.side .on{background:#1f6fd6;color:#fff}
.page{flex:1;padding:16px 20px;overflow:hidden;position:relative}
.head{display:flex;align-items:center;gap:12px}
.bp{display:flex;align-items:center;height:36px;padding:0 13px;border-radius:18px;background:#ffffffb8;border:1px solid #0001;box-shadow:0 4px 14px #0002;color:#1a73e8;font-weight:600;font-size:14px;white-space:nowrap}
.pic{width:52px;height:52px;border-radius:13px;object-fit:cover}
h1{font-size:30px;font-weight:700;line-height:1.05}.sub{font-size:13px;color:#55575c;font-weight:600}
.hb{margin-left:auto;display:flex;gap:8px}
.btn{height:34px;border-radius:17px;padding:0 14px;display:flex;align-items:center;font-weight:600;font-size:13px;white-space:nowrap}
.btn.pri{background:#1a73e8;color:#fff}.btn.sec{background:#fffc;border:1px solid #0001}
.chips{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}
.chip{height:28px;border-radius:14px;padding:0 12px;display:flex;align-items:center;font-size:13px;font-weight:600;background:#fffc;border:1px solid #0001}
.chip.on{background:#1d1d1f;color:#fff}
.grid{display:grid;grid-template-columns:repeat(12,1fr);gap:12px;margin-top:12px}
.card{background:#fffd;border:1px solid #0000000f;border-radius:18px;padding:12px 14px;min-width:0}
.s12{grid-column:span 12}.s8{grid-column:span 8}.s7{grid-column:span 7}.s6{grid-column:span 6}.s5{grid-column:span 5}.s4{grid-column:span 4}
.ch{display:flex;align-items:center;gap:8px;margin-bottom:8px}.ch b{font-size:15px;flex:1}.ch i{font-style:normal;color:#8a8c91;font-size:12px;background:#0000000a;border-radius:9px;padding:1px 7px}
.ch a{color:#1a73e8;font-size:13px;font-weight:600}
.r{display:flex;gap:10px;align-items:center;padding:6px 0;border-top:1px solid #0000000d;font-size:13px}
.r:first-of-type{border-top:0}.r .t{flex:1;min-width:0}.r .t div{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.r .t span{display:block;font-size:12px;color:#8a8c91;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.r small{font-size:12px;color:#8a8c91;white-space:nowrap}
.st{color:#ff9500;font-size:12px;letter-spacing:1px}.st u{color:#d4d4d8;text-decoration:none}
.cov{border-radius:8px;color:#fff;font-weight:700;font-size:11px;padding:6px;display:flex;flex-direction:column;justify-content:flex-end;aspect-ratio:2/3;line-height:1.15;box-shadow:0 2px 6px #0002}
.cov span{font-weight:500;opacity:.85;font-size:10px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:10px}.tiles>div{min-width:0}
.tiles small{display:block;font-size:11px;color:#55575c;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:8px}.stats div{background:#0000000a;border-radius:12px;padding:8px 10px}
.stats b{display:block;font-size:22px}.stats span{font-size:11px;color:#55575c}
.bar{display:flex;align-items:center;gap:8px;font-size:12px;padding:4px 0}.bar span{width:70px}.bar div{height:10px;border-radius:5px}.bar small{color:#55575c}
.tick{width:18px;height:18px;border-radius:9px;border:2px solid #34c759;flex:none}
.tick.on{background:#34c759}
blockquote{font-size:14px;font-style:italic;border-left:3px solid #ff9500;padding-left:10px;color:#2d2f33}
.phone{position:relative;width:390px;height:800px;border-radius:46px;overflow:hidden;border:8px solid #2b2d31}
.status{height:44px;display:flex;justify-content:space-between;padding:14px 28px 0;font-size:15px;font-weight:600}
.island{position:absolute;top:11px;left:50%;transform:translateX(-50%);width:118px;height:34px;border-radius:20px;background:#000}
.pp{padding:6px 14px;overflow:hidden;height:740px}
.phone .card{margin-top:10px}
.lbl{font-size:12px;color:#8a8c91;margin:8px 0 3px}
.in{height:34px;border-radius:10px;background:#fff;border:1px solid #0000001a;display:flex;align-items:center;padding:0 10px;font-size:14px}
.ta{border-radius:10px;background:#fff;border:1px solid #0000001a;padding:8px 10px;font-size:13px;line-height:1.45}
.seg{display:flex;background:#0000000d;border-radius:10px;padding:2px;margin-top:8px}.seg div{flex:1;text-align:center;font-size:13px;font-weight:600;padding:6px 0;border-radius:8px}
.seg .on{background:#fff;box-shadow:0 1px 3px #0002}
.photo{border-radius:12px;height:120px;display:flex;flex-direction:column;justify-content:flex-end;padding:10px;color:#fff;font-weight:700}
.pills{display:flex;gap:4px;flex-wrap:wrap;margin-top:-26px;padding:0 8px 8px;position:relative}.pills span{background:#fff;color:#1d1d1f;font-size:10px;font-weight:700;border-radius:8px;padding:2px 7px}
.rc{border-radius:14px;overflow:hidden;background:#fff;border:1px solid #0000000f}.rc .photo{border-radius:0;height:96px}
.rc b{display:block;font-size:13px;padding:6px 9px 0}.rc small{display:block;font-size:11px;color:#8a8c91;padding:0 9px 8px}
.num{position:absolute;width:26px;height:26px;border-radius:13px;background:#e0446a;color:#fff;font-weight:700;font-size:14px;display:grid;place-items:center;box-shadow:0 2px 8px #0004;z-index:9}
.legend{margin-top:18px;display:grid;grid-template-columns:1fr 1fr;gap:6px 30px;max-width:1500px;font-size:14px;color:#2d2f33}
.legend span{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:10px;background:#e0446a;color:#fff;font-weight:700;font-size:12px;margin-right:8px}
.legend .q{grid-column:span 2;background:#fff6d6;border-radius:10px;padding:8px 12px}
.badge{width:30px;height:30px;border-radius:8px;color:#fff;font-weight:700;display:grid;place-items:center;flex:none}
.tool{background:#fff;border:1px solid #0000000f;border-radius:14px;padding:10px;font-size:12px}
.tool .h{display:flex;gap:8px;align-items:center}.tool .h b{font-size:13px;display:block}.tool .h small{color:#8a8c91}
.tool p{color:#55575c;margin:6px 0;line-height:1.35;height:32px;overflow:hidden}
.cmd{font-family:Consolas,monospace;font-size:11px;background:#f1f1f4;border-radius:6px;padding:3px 6px;display:flex;justify-content:space-between}
.cmd span{color:#1a73e8;font-family:"Segoe UI";font-weight:600}
.open{color:#1a73e8;font-weight:600;margin-top:6px;display:block}
.search{height:36px;border-radius:12px;background:#fffc;border:1px solid #0001;display:flex;align-items:center;padding:0 12px;color:#8a8c91;font-size:14px;flex:1}
'''

PAL = [('#3a7bd5', '#00d2ff'), ('#2f9e57', '#9be15d'), ('#f7971e', '#ffd200'), ('#e53935', '#ff8a65'),
       ('#7b2ff7', '#c471f5'), ('#0f9b8e', '#5ee7df'), ('#b79a6a', '#e8d5b0'), ('#636e72', '#b2bec3')]


def grad(title):
    a, b = PAL[int(hashlib.md5(title.encode()).hexdigest(), 16) % 8]
    return f'background:linear-gradient(150deg,{a},{b})'


def cover(title, sub=''):
    return f'<div class="cov" style="{grad(title)}">{title}<span>{sub}</span></div>'


def stars(n):
    return f'<span class="st">{"★" * n}<u>{"★" * (5 - n)}</u></span>'


def side(on):
    items = ['Home', 'Inbox', 'Calendar', 'Ongoing', 'Areas', 'Collections', 'Notes', 'Settings']
    return '<div class="side"><b>Kompas</b>' + ''.join(f'<div class="{"on" if i == on else ""}">{i}</div>' for i in items) + '</div>'


def head(pic, title, sub, buttons):
    b = ''.join(f'<div class="btn {"pri" if i == len(buttons) - 1 else "sec"}">{x}</div>' for i, x in enumerate(buttons))
    return (f'<div class="head"><div class="bp">‹ Home</div><img class="pic" src="{PIC}{pic}"><div><h1>{title}</h1>'
            f'<div class="sub">{sub}</div></div><div class="hb">{b}</div></div>')


def chips(items, on=0):
    return '<div class="chips">' + ''.join(f'<div class="chip {"on" if i == on else ""}">{x}</div>' for i, x in enumerate(items)) + '</div>'


def card(span, title, count, body, link=''):
    c = f'<i>{count}</i>' if count != '' else ''
    a = f'<a>{link}</a>' if link else ''
    return f'<div class="card {span}"><div class="ch"><b>{title}</b>{c}{a}</div>{body}</div>'


def row(t, sub='', right=''):
    s = f'<span>{sub}</span>' if sub else ''
    return f'<div class="r"><div class="t"><div>{t}</div>{s}</div><small>{right}</small></div>'


def num(n, x, y):
    return f'<div class="num" style="left:{x}px;top:{y}px">{n}</div>'


def pc(body, marks=''):
    return f'<div class="pc wall">{side("Collections")}<div class="page">{body}</div>{marks}</div>'


def phone(body, marks=''):
    return f'<div class="phone wall"><div class="island"></div><div class="status"><span>9:41</span><span>●●● 100%</span></div><div class="pp">{body}</div>{marks}</div>'


def legend(items, q=''):
    s = ''.join(f'<div><span>{i + 1}</span>{t}</div>' for i, t in enumerate(items))
    if q:
        s += f'<div class="q">{q}</div>'
    return f'<div class="legend">{s}</div>'


def page(title, lead, rows):
    return f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body><div class="top">{title}</div><div class="lead">{lead}</div>{rows}</body></html>'


# ---------------------------------------------------------------- BOOKS
reading = [('Atomové návyky', 'James Clear · 2018', 'Started 2 Dec · 15 days'), ('Hluboká práce', 'Cal Newport · 2016', 'Started 10 Nov · 37 days')]
rn = ''.join(f'<div class="r" style="align-items:flex-start"><div style="width:56px">{cover(t)}</div><div class="t"><div>{t}</div><span>{a}</span><span>{s}</span></div></div>' for t, a, s in reading)
want = [('Sapiens', 'Harari'), ('Mýtus o kráse', 'Wolf'), ('Ikigai', 'García'), ('Deník', 'Frank'), ('Prach', 'Jurský'), ('Flow', 'Csíkszentmihályi')]
wt = '<div class="tiles">' + ''.join(f'<div>{cover(t)}<small>{a}</small></div>' for t, a in want) + '</div>'
practice = [('Ráno 2 minuty pravidlo', 'Atomové návyky'), ('Telefon mimo ložnici', 'Hluboká práce'), ('Týdenní plán v neděli', 'Esencialismus')]
pr = ''.join(f'<div class="r"><div class="tick"></div><div class="t"><div>{t}</div><span style="color:#1a73e8">{b}</span></div></div>' for t, b in practice)
books_pc = pc(
    head('BOOKS.webp', 'Books', '2 reading · 9 read in 2026 · 7 on the list', ['New book'])
    + '<div class="grid">'
    + card('s8', 'Reading now', 2, rn)
    + card('s4', 'Books in 2026', '', '<div class="stats"><div><b>9</b><span>read this year</span></div><div><b>4,2</b><span>average rating</span></div><div><b>2</b><span>reading</span></div><div><b>7</b><span>want to read</span></div></div>')
    + card('s8', 'Want to read', 7, wt)
    + card('s4', 'To put into practice', '3 open', pr)
    + card('s6', 'Recently finished', 3, row('Esencialismus', 'Greg McKeown', stars(5) + ' 28 Nov') + row('Malý princ', 'Saint-Exupéry', stars(4) + ' 14 Nov') + row('Proč spíme', 'Matthew Walker', stars(4) + ' 2 Nov'))
    + card('s6', 'A quote from your books', '', '<blockquote>„Nestoupáte na úroveň svých cílů. Padáte na úroveň svých systémů.“</blockquote><div style="font-size:12px;color:#1a73e8;margin-top:8px;font-weight:600">Atomové návyky · James Clear</div>', 'Another')
    + '</div>',
    num(1, 196, 128) + num(2, 920, 255) + num(3, 952, 296))
book_phone = phone(
    '<div class="bp" style="display:inline-flex">‹ Books</div>'
    '<div class="card"><div style="display:flex;gap:12px"><div style="width:96px">' + cover('Atomové návyky', 'James Clear') + '</div><div style="flex:1">'
    '<div class="seg"><div>Want</div><div class="on">Reading</div><div>Read</div></div><div style="margin-top:8px">' + stars(4).replace('12px', '20px') + '</div>'
    '<div class="lbl">Author</div><div class="in">James Clear</div><div style="font-size:12px;color:#55575c;margin-top:8px">Reading for 15 days</div></div></div>'
    '<div style="display:flex;gap:8px"><div style="flex:1"><div class="lbl">Started</div><div class="in">2026-12-02</div></div><div style="flex:1"><div class="lbl">Finished</div><div class="in" style="color:#aaa">—</div></div></div></div>'
    '<div class="card"><div class="ch"><b>Main idea</b></div><div class="ta">Malé změny každý den se sčítají v obrovský rozdíl.</div></div>'
    '<div class="card"><div class="ch"><b>Chapters</b><i>3</i><a>+ Add chapter</a></div>'
    '<div class="r"><div class="badge" style="background:#1a73e8;width:22px;height:22px;font-size:12px">1</div><div class="t"><div>Překvapivá síla návyků</div><span>Shrnutí: 1 % lepší každý den…</span></div></div>'
    '<div class="r"><div class="badge" style="background:#1a73e8;width:22px;height:22px;font-size:12px">2</div><div class="t"><div>Jak návyky formují identitu</div><span>Shrnutí: …</span></div></div></div>'
    '<div class="card"><div class="ch"><b>To put into practice</b><i>1 open</i></div><div class="r"><div class="tick on"></div><div class="t"><div style="text-decoration:line-through;color:#8a8c91">Návykový tracker na lednici</div></div></div><div class="r"><div class="tick"></div><div class="t"><div>Ráno 2 minuty pravidlo</div></div></div></div>',
    num(4, 330, 120) + num(5, 330, 420))

# ---------------------------------------------------------------- FOOD
recipes = [('Svíčková', 'traditional', '180 min · Náročné · 6 porcí'), ('Lívance', 'breakfast', '25 min · Snadné · 4 porce'),
           ('Kuře na paprice', 'dinner', '50 min · Střední · 4 porce'), ('Bolognese', 'sauce', '60 min · Snadné · 6 porcí'),
           ('Tvarohový koláč', 'dessert', '70 min · Střední · 8 porcí'), ('Kristinin salát', 'Kristina', '15 min · Snadné · 2 porce')]
rg = '<div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px">' + ''.join(
    f'<div class="rc"><div class="photo" style="{grad(t)}"></div><div class="pills" style="margin-top:-22px"><span>{c}</span></div><b>{t}</b><small>{m}</small></div>' for t, c, m in recipes) + '</div>'
diff = ''.join(f'<div class="bar"><span>{n}</span><div style="width:{w}px;background:{c}"></div><small>{v}</small></div>' for n, w, c, v in [('Snadné', 180, '#34c759', 12), ('Střední', 105, '#ff9500', 7), ('Náročné', 45, '#ff3b30', 3)])
food_pc = pc(
    head('FOOD.webp', 'Food', '22 recipes · 6 tips · 9 ready in 30 minutes', ['Random recipe', 'New tip', 'New recipe'])
    + chips(['All', 'Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Sauce', 'Traditional', 'Kristina'])
    + '<div class="grid">'
    + card('s12', 'Recipes', 22, rg)
    + card('s6', 'Ready in 30 minutes', 9, row('Kristinin salát', 'Kristina', '15 min') + row('Míchaná vejce', 'Breakfast', '10 min') + row('Lívance', 'Breakfast', '25 min'))
    + card('s6', 'Tips and tricks', 6, row('Cibule bez slz', '', '12 Dec') + row('Jak uvařit rýži', '', '3 Dec') + row('Ostrý nůž za minutu', '', '28 Nov'))
    + card('s6', 'Difficulty', '', diff)
    + card('s6', 'Recently added', 5, row('Kuře na paprice', '', '15 Dec') + row('Bolognese', '', '11 Dec') + row('Lívance', '', '9 Dec'))
    + '</div>',
    num(6, 640, 26) + num(7, 196, 122))
recipe_phone = phone(
    '<div class="bp" style="display:inline-flex">‹ Food</div>'
    f'<div class="card"><div class="photo" style="{grad("Lívance")}">Lívance<br><small style="font-weight:500">25 min</small></div>'
    '<div class="chips"><div class="chip on">Breakfast</div><div class="chip">Lunch</div><div class="chip">Dinner</div><div class="chip">Dessert</div><div class="chip">…</div></div>'
    '<div class="seg"><div class="on">Snadné</div><div>Střední</div><div>Náročné</div></div>'
    '<div style="display:flex;gap:8px"><div style="flex:1"><div class="lbl">Time</div><div class="in">25 min</div></div><div style="flex:1"><div class="lbl">Servings</div><div class="in">4</div></div></div>'
    '<div class="lbl">Original recipe</div><div class="in" style="justify-content:space-between"><span style="color:#55575c">recepty.cz/livance</span><b style="color:#1a73e8;font-size:13px">Open ↗</b></div></div>'
    '<div class="card"><div class="ch"><b>Ingredients</b></div><div class="ta">250 g polohrubé mouky<br>300 ml mléka<br>2 vejce<br>1 lžička droždí</div></div>'
    '<div class="card"><div class="ch"><b>Steps</b></div><div class="ta">1. Droždí rozmíchej v teplém mléce.<br>2. Přidej mouku a vejce, nech 20 min kynout.<br>3. Peč na pánvi dozlatova.</div></div>',
    num(8, 330, 210))

# ---------------------------------------------------------------- ENTERTAINMENT
watch = [('Duna: Část druhá', 'Film · 2024 · sci-fi'), ('Medvěd', 'Series · 2022 · drama · watching'), ('Oppenheimer', 'Film · 2023 · drama'),
         ('Shōgun', 'Series · 2024 · drama'), ('Pelíšky', 'Film · 1999 · komedie'), ('Severance', 'Series · 2022 · thriller')]
wl = '<div class="tiles" style="grid-template-columns:repeat(6,minmax(0,1fr))">' + ''.join(f'<div>{cover(t)}<small>{c}</small></div>' for t, c in watch) + '</div>'
genres = ''.join(f'<div class="bar"><span>{n}</span><div style="width:{w}px;background:{c}"></div><small>{v}</small></div>' for n, w, c, v in
                 [('drama', 150, '#5856d6', 14), ('komedie', 96, '#ff9500', 9), ('sci-fi', 64, '#0066cc', 6), ('rock', 43, '#34c759', 4)])
albums = '<div class="tiles" style="grid-template-columns:repeat(6,minmax(0,1fr))">' + ''.join(f'<div>{cover(t)}<small>{a}</small></div>' for t, a in [('Kid A', 'Radiohead'), ('Blue', 'Joni Mitchell'), ('Ok Computer', 'Radiohead'), ('Kind of Blue', 'Miles Davis')]) + '</div>'
ent_pc = pc(
    head('ENTERTAINMENT.webp', 'Entertainment', '31 films · 8 series · 12 albums', ['+ New'])
    + chips(['All', 'Films', 'Series', 'Music'])
    + '<div class="grid">'
    + card('s8', 'Watchlist', 11, wl)
    + card('s4', 'In numbers', '', '<div class="stats"><div><b>36</b><span>seen or heard</span></div><div><b>15</b><span>on the list</span></div><div><b>3,9</b><span>average rating</span></div><div><b>17</b><span>rated 4★ or more</span></div></div>')
    + card('s8', 'Music to listen to', 4, albums)
    + card('s4', 'By genre', '', genres)
    + card('s12', 'Recently seen or heard', 6, row('Chudáčci', 'Film · 2023 · drama', stars(4)) + row('In Rainbows', 'Album · Radiohead · 2007 · rock', stars(5)))
    + '</div>',
    num(9, 196, 122))
ent_phone = phone(
    '<div class="bp" style="display:inline-flex">‹ Entertainment</div>'
    '<div class="card"><div style="display:flex;gap:12px"><div style="width:96px">' + cover('Medvěd', '2022') + '</div><div style="flex:1">'
    '<div class="lbl" style="margin-top:0">Type</div><div class="seg" style="margin-top:0"><div>Film</div><div class="on">Series</div><div>Album</div></div>'
    '<div class="lbl">Status</div><div class="seg" style="margin-top:0"><div>Want</div><div class="on">Watching</div><div>Seen</div></div>'
    '<div style="margin-top:8px">' + stars(0).replace('12px', '20px') + '</div></div></div>'
    '<div style="display:flex;gap:8px"><div style="flex:1"><div class="lbl">Year</div><div class="in">2022</div></div><div style="flex:2"><div class="lbl">Genre</div><div class="in">drama, komedie</div></div></div></div>'
    '<div class="card"><div class="ch"><b>Impression</b></div><div class="ta" style="height:90px">Druhá řada je ještě lepší než první. Epizoda 7 jedním záběrem!</div></div>',
    num(10, 330, 130))

A = page('Stage 7 drafts: Books, Food, Entertainment',
         'Every collection gets its own page laid out as in obsidian_glass: a header with its picture and count line, filter chips, and cards. Item pages have a head card (cover left, controls right) above their sections, and save as you type. Czech values stay as you used them (chci číst, Snadné, viděno…).',
         f'<div class="row"><div class="col"><h3>Books on the PC</h3>{books_pc}</div><div class="col"><h3>A book on the iPhone</h3>{book_phone}</div></div>'
         f'<div class="row"><div class="col"><h3>Food on the PC</h3>{food_pc}</div><div class="col"><h3>A recipe on the iPhone</h3>{recipe_phone}</div></div>'
         f'<div class="row"><div class="col"><h3>Entertainment on the PC (films, series, albums)</h3>{ent_pc}</div><div class="col"><h3>A series on the iPhone</h3>{ent_phone}</div></div>'
         + legend(['Count line: reading, read this year, on the list. New book asks title, author, number of chapters and status.',
                   'Books in 2026: four numbers. Reading now shows how many days you have been on each book.',
                   'To put into practice: open ticks from every book in one list; tick here and it is ticked in the book.',
                   'Want / Reading / Read: choosing Reading fills Started with today, Read fills Finished, and the page counts the days.',
                   'Chapters (name, summary, notes; add and remove), key ideas, quotes (they feed "A quote from your books") and the checklist.',
                   'Random recipe opens a random one from the category you are looking at.',
                   'Categories: breakfast, lunch, dinner, dessert, sauce, traditional, Kristina. Recipes show a photo, or a coloured card until you add one.',
                   'A recipe: categories, difficulty, time, servings, link to the original with Open, photo; Ingredients, Steps (numbered for you), Notes.',
                   'Films, Series, Music filter every card. Watchlist holds what you want to see; albums to listen to have their own card.',
                   'Status follows the type: series also have Watching; albums are Want to listen / Listened and add Artist and Favourite tracks.']))
(HERE / 'stage7-books-food-ent.html').write_text(A, encoding='utf-8')

# ---------------------------------------------------------------- TRAVEL (drawn map)
BORDER = [(12.09, 50.25), (12.5, 50.40), (13.0, 50.50), (13.5, 50.70), (13.9, 50.79), (14.3, 51.05), (14.8, 50.88), (15.03, 51.01), (15.4, 50.80),
          (16.0, 50.63), (16.4, 50.66), (16.2, 50.42), (16.6, 50.17), (16.9, 50.42), (17.25, 50.33), (17.7, 50.32), (18.05, 50.06), (18.55, 49.92),
          (18.85, 49.52), (18.4, 49.32), (17.95, 49.0), (17.4, 48.81), (16.95, 48.62), (16.5, 48.80), (16.0, 48.75), (15.4, 48.98), (15.0, 49.0),
          (14.72, 48.60), (14.3, 48.56), (13.83, 48.77), (13.4, 49.05), (13.0, 49.30), (12.55, 49.65), (12.4, 49.97), (12.2, 50.15)]
CITIES = [('Praha', 14.42, 50.08), ('Brno', 16.61, 49.20), ('Ostrava', 18.29, 49.83), ('Plzeň', 13.38, 49.75), ('České Budějovice', 14.47, 48.97),
          ('Liberec', 15.06, 50.77), ('Olomouc', 17.25, 49.59), ('Hradec Králové', 15.83, 50.21), ('Karlovy Vary', 12.87, 50.23), ('Jihlava', 15.59, 49.40)]
PINS = [('Boubín', 13.82, 48.99, 1), ('Lipno', 14.16, 48.63, 0), ('Sněžka', 15.74, 50.74, 1), ('Praděd', 17.23, 50.08, 0), ('Pravčická brána', 14.28, 50.88, 1),
        ('Macocha', 16.73, 49.37, 0), ('Kokořínsko', 14.57, 50.43, 0), ('Lednice', 16.80, 48.80, 1)]
K = 0.645 * 118


def xy(lon, lat):
    return (lon - 12.0) * K + 14, (51.12 - lat) * 118 + 8


def czmap(w=560, h=330):
    pts = ' '.join(f'{x:.0f},{y:.0f}' for x, y in (xy(a, b) for a, b in BORDER))
    s = f'<svg viewBox="0 0 560 330" width="{w}" height="{h}"><polygon points="{pts}" fill="#e9f2e4" stroke="#7ba36a" stroke-width="2"/>'
    for n, a, b in CITIES:
        x, y = xy(a, b)
        s += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="2.5" fill="#8a8c91"/><text x="{x + 4:.0f}" y="{y - 3:.0f}" font-size="10" fill="#8a8c91">{n}</text>'
    for n, a, b, v in PINS:
        x, y = xy(a, b)
        c = '#34c759' if v else '#ff9500'
        s += f'<path d="M{x:.0f},{y:.0f} l-7,-12 a8,8 0 1,1 14,0 z" fill="{c}" stroke="#fff" stroke-width="1.5"/><text x="{x + 9:.0f}" y="{y - 10:.0f}" font-size="11" font-weight="600" fill="#1d1d1f">{n}</text>'
    return s + '</svg>'


regions = [('Šumava', 6, 3), ('Krkonoše', 4, 2), ('Jeseníky', 3, 0), ('České Švýcarsko', 3, 2), ('Jižní Morava', 5, 2), ('Kokořínsko', 2, 0)]
rt = '<div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px">' + ''.join(
    f'<div style="background:#fff;border-radius:12px;padding:9px;border:1px solid #0000000f"><b style="font-size:13px">{n}</b><div style="font-size:11px;color:#8a8c91">{t} places · {v} visited</div>'
    f'<div style="height:6px;border-radius:3px;background:#0000000f;margin-top:6px"><div style="height:6px;border-radius:3px;background:#34c759;width:{int(100 * v / t)}%"></div></div></div>' for n, t, v in regions) + '</div>'
travel_pc = pc(
    head('TRAVEL.webp', 'Travel', '6 regions · 23 places · 9 visited', ['New place'])
    + chips(['All', 'Příroda', 'Výhled', 'Jídlo', 'Ubytování', 'Památka', 'Muzeum', 'Pro děti'])
    + '<div class="grid">'
    + card('s12', 'Regions', 6, rt)
    + card('s7', 'Map', '', '<div style="background:#f6f9fb;border-radius:12px">' + czmap(510, 300) + '</div><div style="font-size:12px;color:#55575c;margin-top:4px"><span style="color:#34c759">●</span> visited · <span style="color:#ff9500">●</span> want to go · 2 without GPS</div>')
    + card('s5', 'Want to go', 14, row('Praděd', 'Jeseníky · výhled') + row('Macocha', 'Jižní Morava · příroda') + row('Lipno', 'Šumava · ubytování') + row('Kokořínský důl', 'Kokořínsko · příroda') + row('Muzeum Šumavy', 'Šumava · muzeum'))
    + '</div>',
    num(1, 196, 240) + num(2, 520, 240))
place_phone = phone(
    '<div class="bp" style="display:inline-flex">‹ Šumava</div>'
    f'<div class="card"><div class="photo" style="{grad("Boubín")}">Boubín<br><small style="font-weight:500">Šumava</small></div>'
    '<div class="chips"><div class="chip on">příroda</div><div class="chip">výhled</div><div class="chip">jídlo</div><div class="chip">…</div></div>'
    '<div class="seg"><div>Want to go</div><div class="on">Visited</div></div><div style="margin-top:8px">' + stars(5).replace('12px', '20px') + '</div>'
    '<div style="display:flex;gap:8px"><div style="flex:1"><div class="lbl">Visited on</div><div class="in">2026-08-14</div></div><div style="flex:1.3"><div class="lbl">GPS</div><div class="in" style="justify-content:space-between">48.99, 13.82<b style="color:#1a73e8;font-size:12px">Mapy.cz ↗</b></div></div></div>'
    '<div class="lbl">Short note</div><div class="in">Parkování Zátoň, 2 h pěšky</div></div>'
    '<div class="card"><div class="ch"><b>Why go</b></div><div class="ta">Prales s 300 let starými stromy<br>Rozhledna na vrcholu</div></div>'
    '<div class="card"><div class="ch"><b>Notes from the trip</b></div><div class="ta" style="height:60px">Šli jsme s dětmi, zvládly to.</div></div>',
    num(3, 330, 252))

# ---------------------------------------------------------------- TOOLS
def tool(name, host, desc, cmd='', pinned=False):
    a, b = PAL[int(hashlib.md5(name.encode()).hexdigest(), 16) % 8]
    star = '<b style="color:#ffb400;margin-left:auto">★</b>' if pinned else '<b style="color:#c7c7cc;margin-left:auto">☆</b>'
    c = f'<div class="cmd">{cmd}<span>Copy</span></div>' if cmd else '<div style="height:20px"></div>'
    return (f'<div class="tool"><div class="h"><div class="badge" style="background:linear-gradient(150deg,{a},{b})">{name[0]}</div>'
            f'<div><b>{name}</b><small>{host}</small></div>{star}</div><p>{desc}</p>{c}<span class="open">Open {host} ↗</span></div>')


tg = lambda xs: '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">' + ''.join(xs) + '</div>'
tools_pc = pc(
    head('TOOLS.webp', 'Tools', '38 tools in 6 categories', ['Add tool'])
    + '<div style="display:flex;gap:8px;margin-top:12px"><div class="search">Find a tool…</div></div>'
    + chips(['All', 'Claude skills', 'AI', 'Design – resources', 'Design – apps', 'Development', 'Websites'])
    + '<div class="grid">'
    + card('s12', 'Pinned', 2, tg([tool('Excalidraw', 'excalidraw.com', 'Rychlé náčrty a diagramy v prohlížeči.', pinned=True), tool('ffmpeg', 'ffmpeg.org', 'Převod a střih videa z příkazové řádky.', 'winget install ffmpeg', True)]))
    + card('s12', 'To sort', 1, '<div class="r"><div class="badge" style="background:#636e72">R</div><div class="t"><div>Raycast</div><span>raycast.com · Spouštěč aplikací a příkazů</span></div><div class="in" style="width:150px;color:#8a8c91">Category…</div></div>')
    + card('s12', '✳️ Claude skills', 14, tg([tool('superpowers', 'github.com', 'Brainstorming, plány a TDD pro Claude Code.', '/plugin install superpowers'), tool('frontend-design', 'github.com', 'Návrh rozhraní, které nevypadá jako šablona.', '/plugin install frontend-design'), tool('ponytail', 'github.com', 'Nejmenší změna, která úkol vyřeší.', '/plugin install ponytail'), tool('watch', 'github.com', 'Sleduje videa a odpovídá na otázky.', '/plugin install watch')]), '+ Add')
    + '</div>',
    num(4, 196, 168) + num(5, 980, 324))

# ---------------------------------------------------------------- INTERESTING (proposal)
int_phone = phone(
    '<div style="display:flex;align-items:center;gap:8px"><div class="bp">‹ Home</div><img class="pic" style="width:40px;height:40px" src="' + PIC + 'INTERESTING.webp"><div><h1 style="font-size:24px">Interesting</h1><div class="sub">14 notes · 3 groups</div></div></div>'
    '<div style="display:flex;gap:8px;margin-top:10px"><div class="search">Search notes…</div><div class="btn pri">+ New</div></div>'
    '<div class="card"><div class="ch"><b>Groups</b><i>3</i></div><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">'
    + ''.join(f'<div style="background:#fff;border-radius:12px;padding:8px;border:1px solid #0000000f"><b style="font-size:13px">{g}</b><div style="font-size:11px;color:#8a8c91">{n} notes</div></div>' for g, n in [('Věda', 5), ('Historie', 4), ('Videa', 3)])
    + '</div></div><div class="card"><div class="ch"><b>All notes</b><i>14</i></div>'
    + ''.join(f'<div class="r" style="align-items:flex-start"><div class="photo" style="{grad(t)};width:56px;height:56px;padding:0;flex:none"></div><div class="t"><div>{t}</div><span>{tags}</span><span>{d}</span></div></div>'
              for t, tags, d in [('Proč spíme v cyklech', '#věda #spánek', '16 Dec'), ('Jak vznikla čeština', '#historie #jazyk', '12 Dec'), ('Webb: první snímky', '#věda #vesmír', '5 Dec'), ('Kutná Hora a kostnice', '#historie', '28 Nov')])
    + '</div>',
    num(6, 330, 148))

B = page('Stage 7 drafts: Travel, Tools, Interesting',
         'Travel draws its own map of Czechia: no map service, so it works offline too. Pins come from each place’s GPS; green = visited, orange = want to go. Tools collects your PC tools by category. Interesting is new: obsidian_glass had no page for it, so this one is my proposal.',
         f'<div class="row"><div class="col"><h3>Travel on the PC (Best rated and Recently visited sit below, as on the other pages)</h3>{travel_pc}</div><div class="col"><h3>A place on the iPhone</h3>{place_phone}</div></div>'
         f'<div class="row"><div class="col"><h3>Tools on the PC</h3>{tools_pc}</div><div class="col"><h3>Interesting on the iPhone (proposal)</h3>{int_phone}</div></div>'
         + legend(['Regions: one tile each with a visited bar. A region opens its own page with only its places, and the map zooms to them.',
                   'The map: Czechia outline, 10 cities, your places as pins. Tap a pin to open the place.',
                   'A place: type, Want to go | Visited (Visited writes today), stars, GPS with a Mapy.cz button, link, short note, photo; Why go and Notes from the trip.',
                   'Search and category chips. Pinned tools first, then tools without a category ("To sort", pick one), then a card per category.',
                   'A tool card: letter badge, name, web address, pin star, one line about it, the install command (tap Copy) and Open. A tool opens as a plain note.',
                   'Interesting: free notes (articles, videos, ideas) with tags, a cover and an optional group. Groups replace the sub-folders you had in the vault.'],
                  '<b>Your call on Interesting:</b> is "free notes with tags and optional groups" what you want, or should it be something else (for example web links with a short note)? Everything else follows obsidian_glass.'))
(HERE / 'stage7-travel-tools.html').write_text(B, encoding='utf-8')
print('ok')
