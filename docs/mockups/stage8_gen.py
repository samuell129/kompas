# Builds the Stage 8 drafts (stage8-money-hub.html, stage8-money-details.html). Run: python stage8_gen.py
# Reuses the look of the Stage 7 drafts: their CSS and helpers come from stage7_gen.py (up to its page()).
import pathlib

HERE = pathlib.Path(__file__).parent
src = (HERE / 'stage7_gen.py').read_text(encoding='utf-8')
exec(src[: src.index('\n\n', src.index('def page')) + 1])

CSS2 = '''
.pc.tall{height:1290px}
.money{font-variant-numeric:tabular-nums}
.big{font-size:32px;font-weight:700;letter-spacing:-.5px}.gain{color:#1e9e4a;font-weight:600;font-size:13px}.loss{color:#d93025;font-weight:600}
.pill{font-size:11px;color:#55575c;background:#0000000a;border-radius:9px;padding:2px 8px;font-weight:600}
.stack{display:flex;height:12px;border-radius:6px;overflow:hidden;margin:10px 0 8px}
.leg{display:flex;gap:12px;font-size:12px;color:#55575c;flex-wrap:wrap}.leg i{display:inline-block;width:9px;height:9px;border-radius:5px;margin-right:5px}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0 10px}.kpis div{background:#0000000a;border-radius:12px;padding:7px 10px}
.kpis b{display:block;font-size:17px}.kpis span{font-size:11px;color:#55575c}
.k4{grid-template-columns:repeat(4,1fr)}
.chart{display:flex;align-items:flex-end;gap:7px;height:120px;border-bottom:1px solid #0000001a;padding:0 4px;position:relative}
.chart .m{flex:1;display:flex;gap:2px;align-items:flex-end;height:100%}.chart .m div{flex:1;border-radius:3px 3px 0 0}
.months{display:flex;gap:7px;padding:3px 4px 0;font-size:10px;color:#8a8c91}.months span{flex:1;text-align:center}
.tk{font-size:11px;font-weight:700;border-radius:6px;padding:3px 0;width:42px;text-align:center;color:#fff;flex:none}
.prog{height:7px;border-radius:4px;background:#0000000f;overflow:hidden;margin-top:4px}.prog div{height:100%;border-radius:4px;background:#30d158}
.bl{display:flex;align-items:center;gap:8px;font-size:12px;padding:4px 0}.bl .d{width:9px;height:9px;border-radius:5px;flex:none}
.bl .n{width:78px}.bl .tr{flex:1;height:8px;border-radius:4px;background:#0000000f;overflow:hidden}.bl .tr div{height:100%;border-radius:4px}
.bl small{width:86px;text-align:right;color:#55575c}
.donut{width:118px;height:118px;border-radius:59px;display:grid;place-items:center;flex:none}
.donut div{width:78px;height:78px;border-radius:39px;background:#fff;display:grid;place-items:center;text-align:center;font-size:11px;color:#55575c;line-height:1.2}
.donut b{display:block;font-size:14px;color:#1d1d1f}
.ic{width:28px;height:28px;border-radius:14px;color:#fff;font-weight:700;font-size:12px;display:grid;place-items:center;flex:none}
.sel{font-size:11px;border:1px solid #0000001a;border-radius:8px;padding:2px 6px;color:#55575c;background:#fff;white-space:nowrap}
.amt{font-weight:600;white-space:nowrap}.amt.pos{color:#1e9e4a}
.late{color:#d93025}
.tbl{width:100%;border-collapse:collapse;font-size:12px}.tbl th{text-align:left;color:#8a8c91;font-weight:600;padding:5px 6px;border-bottom:1px solid #0000001a}
.tbl td{padding:6px;border-bottom:1px solid #0000000d}.tbl .rt{text-align:right}.tbl tfoot td{font-weight:700;border-bottom:0}
.tag{font-size:10px;font-weight:700;border-radius:6px;padding:1px 6px}.tag.b{background:#e5f0ff;color:#0a64d6}.tag.s{background:#ffe9e7;color:#c5221f}
.dpills{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}.dpills div{font-size:12px;font-weight:600;border-radius:14px;padding:4px 11px;background:#fffc;border:1px solid #0001}
.dpills .on{background:#1d1d1f;color:#fff}
.mnav{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px}.mnav span{color:#1a73e8;font-size:18px}
.dlg{position:absolute;inset:0;background:#0006;display:grid;place-items:center}
.dlg .box{width:520px;background:#fbfaf8;border-radius:20px;padding:18px;box-shadow:0 20px 60px #0005}
.dlg h2{font-size:19px}.dlg p{font-size:13px;color:#55575c;margin:4px 0 10px}
.dsel{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px}.dsel .in{justify-content:space-between}.dsel .in:after{content:"▾";color:#8a8c91}
.prev{font-size:11px;margin-top:10px}.prev td{padding:4px 5px}
'''
CSS_ALL = CSS + CSS2

CAT = {'Bydlení': '#0A84FF', 'Jídlo': '#30D158', 'Doprava': '#FF9F0A', 'Děti': '#FF375F', 'Zdraví': '#64D2FF',
       'Zábava': '#BF5AF2', 'Nákupy': '#FFD60A', 'Předplatné': '#5E5CE6', 'Dovolená': '#AC8E68', 'Ostatní': '#8E8E93', 'Příjem': '#34C759'}


def kc(n, dec=0):
    s = f'{abs(n):,.{dec}f}'.replace(',', ' ').replace('.', ',')
    return ('−' if n < 0 else '') + s + ' Kč'


def mhead(sub, buttons):
    b = ''.join(f'<div class="btn {"pri" if i == len(buttons) - 1 else "sec"}">{x}</div>' for i, x in enumerate(buttons))
    return (f'<div class="head"><div class="bp">‹ Collections</div><img class="pic" src="{PIC}MONEY.webp"><div><h1>Money</h1>'
            f'<div class="sub">{sub}</div></div><div class="hb">{b}</div></div>')


def donut(parts, centre, size=''):
    acc, segs = 0, []
    total = sum(v for _, v in parts)
    for c, v in parts:
        a = acc / total * 360
        acc += v
        segs.append(f'{CAT[c]} {a:.1f}deg {acc / total * 360:.1f}deg')
    return f'<div class="donut" style="background:conic-gradient({",".join(segs)});{size}"><div>{centre}</div></div>'


# ------------------------------------------------------------------ data (made up)
SPEND = [('Bydlení', 18400), ('Jídlo', 11250), ('Děti', 4800), ('Doprava', 3900), ('Předplatné', 1460), ('Zdraví', 980), ('Ostatní', 2210)]
spent = sum(v for _, v in SPEND)
MONTHS = 'L Ú B D K Č Č S Z Ř L P'.split()
INC = [68, 70, 69, 74, 70, 71, 95, 70, 72, 71, 73, 76]
EXP = [52, 49, 61, 55, 58, 50, 77, 66, 54, 51, 57, 43]


def chart():
    mx = 100
    cols = ''.join(f'<div class="m"><div style="height:{i / mx * 100:.0f}%;background:#34c759"></div><div style="height:{e / mx * 100:.0f}%;background:#ff6b5e"></div></div>' for i, e in zip(INC, EXP))
    return f'<div class="chart">{cols}</div><div class="months">' + ''.join(f'<span>{m}</span>' for m in MONTHS) + '</div>'


def hold(tk, color, name, line, value, gain):
    cls = 'gain' if gain.startswith('+') else 'loss'
    return (f'<div class="r"><div class="tk" style="background:{color}">{tk}</div><div class="t"><div>{name}</div><span>{line}</span></div>'
            f'<div style="text-align:right"><div class="amt">{value}</div><small class="{cls}">{gain}</small></div></div>')


def bl(cat, spent_, limit):
    over = spent_ > limit
    w = min(100, spent_ / limit * 100)
    col = '#d93025' if over else CAT[cat]
    return (f'<div class="bl"><span class="d" style="background:{CAT[cat]}"></span><span class="n">{cat}</span><div class="tr"><div style="width:{w:.0f}%;background:{col}"></div></div>'
            f'<small class="{"late" if over else ""}">{spent_ / 1000:.1f} / {limit / 1000:.0f} tis.</small></div>')


def tx(payee, date, cat, amount):
    c = CAT[cat]
    cls = 'pos' if amount > 0 else ''
    sign = '+' if amount > 0 else ''
    return (f'<div class="r"><div class="ic" style="background:{c}">{payee[0]}</div><div class="t"><div>{payee}</div><span>{date}</span></div>'
            f'<span class="sel">{cat} ▾</span><span class="amt {cls}">{sign}{kc(amount, 2)}</span></div>')


# ------------------------------------------------------------------ A: the hub
wealth = card('s4', 'Total wealth', '', f'<div class="big money">1 284 650 Kč</div><div class="gain">▲ 96 420 Kč · +11,8 % on investments <span class="pill">prices 08:30</span></div>'
              '<div class="stack"><div style="width:52%;background:#0A84FF"></div><div style="width:14%;background:#FF9F0A"></div><div style="width:34%;background:#30D158"></div></div>'
              '<div class="leg"><span><i style="background:#0A84FF"></i>Stocks 668 300</span><span><i style="background:#FF9F0A"></i>Crypto 179 850</span><span><i style="background:#30D158"></i>Children 436 500</span></div>', '›')
cash = card('s8', 'Cashflow', '', '<div class="seg" style="width:220px;margin:0 0 8px"><div class="on">This month</div><div>12 months</div></div>'
            '<div class="kpis"><div><b class="money">76 120 Kč</b><span>Income</span></div><div><b class="money">43 000 Kč</b><span>Expenses</span></div><div><b class="money gain" style="font-size:17px">+33 120 Kč</b><span>Saved</span></div></div>' + chart(), '›')
stocks = card('s4', 'Stocks', '668 300 Kč', hold('VWCE', '#0A84FF', 'Vanguard FTSE All-World', '42 × 3 118 Kč · +0,4 % today', '130 956 Kč', '+18,2 %')
              + hold('CEZ', '#1f6fd6', 'ČEZ', '120 × 1 004 Kč · −0,8 % today', '120 480 Kč', '+6,1 %') + hold('AAPL', '#55575c', 'Apple', '20 × 5 410 Kč · +1,2 % today', '108 200 Kč', '+24,9 %')
              + '<div class="r"><small>+ 4 more</small></div><div class="btn sec" style="width:max-content;margin-top:4px">Add trade</div>', '›')
crypto = card('s4', 'Crypto', '179 850 Kč', hold('BTC', '#FF9F0A', 'Bitcoin', '0,071 × 2 120 400 Kč · +2,1 % 24 h', '150 548 Kč', '+31,0 %')
              + hold('ETH', '#5E5CE6', 'Ethereum', '0,38 × 77 110 Kč · −1,4 % 24 h', '29 302 Kč', '−4,2 %') + '<div class="btn sec" style="width:max-content;margin-top:8px">Add trade</div>', '›')
kids = card('s4', 'Children’s savings', '436 500 Kč',
            ''.join(f'<div class="r"><div class="ic" style="background:#30d158">{n[0]}</div><div class="t"><div>{n}</div><span>{a} · {m} a month</span><div class="prog"><div style="width:{p}%"></div></div>'
                    f'<span>{p} % · goal in about {g}</span></div><small>{b}<br>of {goal}</small></div>'
                    for n, a, m, b, goal, p, g in [('Adam', 'Stavební spoření', '1 500 Kč', '248 000', '400 000', 62, '8 years'), ('Ema', 'Podílový fond', '1 000 Kč', '188 500', '300 000', 63, '9 years')]), '›')
budget = card('s4', 'Budget', 'December', '<div class="seg" style="margin:0 0 8px"><div class="on">Month</div><div>Year</div></div>'
              '<div style="font-size:13px;margin-bottom:4px"><b>43 000</b> of 52 000 Kč</div><div class="prog"><div style="width:83%;background:#0A84FF"></div></div><div style="height:8px"></div>'
              + bl('Bydlení', 18400, 19000) + bl('Jídlo', 11250, 10000) + bl('Děti', 4800, 6000) + bl('Doprava', 3900, 5000) + bl('Předplatné', 1460, 1500), '›')
spending = card('s4', 'Spending', 'December', '<div style="display:flex;gap:14px;align-items:center">' + donut(SPEND, f'<span><b>{spent / 1000:.0f} tis.</b>spent</span>')
                + '<div style="flex:1">' + ''.join(f'<div class="bl"><span class="d" style="background:{CAT[c]}"></span><span class="n" style="flex:1">{c}</span><small style="width:auto">{v / spent * 100:.0f} %</small></div>' for c, v in SPEND[:6]) + '</div></div>', 'Rules')
planned = card('s4', 'Planned expenses', '23 900 Kč', ''.join(
    f'<div class="r"><div class="tick"></div><div class="t"><div>{w}</div><span class="{"late" if late else ""}">{d} · {c}</span></div><small class="amt">{kc(a)}</small></div>'
    for w, d, c, a, late in [('Pojištění auta', '12 Dec · overdue', 'Doprava', 6400, 1), ('Vánoční dárky', '20 Dec', 'Nákupy', 8000, 0), ('Kroužek Adam', '2 Jan', 'Děti', 2500, 0), ('Zubař', '9 Jan', 'Zdraví', 1500, 0), ('Dovolená záloha', '15 Jan', 'Dovolená', 5500, 0)]), '›')
txs = card('s8', 'Transactions', '412', tx('Albert Hypermarket', '16 Dec', 'Jídlo', -1284.5) + tx('Výplata', '15 Dec', 'Příjem', 68400) + tx('ČEZ Prodej', '15 Dec', 'Bydlení', -2100)
           + tx('Netflix', '14 Dec', 'Předplatné', -329) + tx('Shell', '13 Dec', 'Doprava', -1450) + tx('Školka Sluníčko', '12 Dec', 'Děti', -1200), 'All 412 ›')
notes = card('s4', 'Notes', '3 · 1 open task', row('Hypotéka – refinancování', 'money · 2 Dec', '') + row('Plán na rok 2027', 'money · 28 Nov', '') + row('Smlouvy a pojistky', 'money · 3 Oct', ''))
hub_pc = pc(mhead('Good morning · <b>9 000 Kč</b> left to spend in December after planned bills', ['Import bank CSV', 'Update prices', 'New note'])
            + f'<div class="grid money">{wealth}{cash}{stocks}{crypto}{kids}{budget}{spending}{planned}{txs}{notes}</div>',
            num(1, 205, 24) + num(2, 200, 108) + num(3, 490, 108) + num(4, 200, 418) + num(5, 775, 418) + num(6, 200, 692) + num(7, 487, 692) + num(8, 775, 692) + num(9, 200, 988) + num(10, 775, 988)).replace('class="pc wall"', 'class="pc wall tall"')

hub_phone = phone('<div class="head"><div class="bp">‹</div><img class="pic" src="' + PIC + 'MONEY.webp" style="width:44px;height:44px"><div><h1 style="font-size:26px">Money</h1></div></div>'
                  '<div class="sub" style="margin-top:6px"><b>9 000 Kč</b> left to spend in December after planned bills</div>'
                  '<div style="display:flex;gap:6px;margin-top:8px"><div class="btn sec">Import CSV</div><div class="btn sec">Prices</div><div class="btn pri">New note</div></div>'
                  + wealth.replace('s4', '') + spending.replace('s4', '') + budget.replace('s4', ''), num(11, 330, 150))

A = page('Stage 8 drafts: Money, the page',
         'Money follows obsidian_glass’s Money page, without the Business card (no iDoklad, offers or orders). Everything in Kč. All numbers here are made up; Kompas starts empty and you fill it by importing bank statements and adding trades.',
         f'<div class="row"><div class="col"><h3>Money on the PC</h3>{hub_pc}</div><div class="col"><h3>Money on the iPhone (the cards stack in the same order)</h3>{hub_phone}</div></div>'
         + legend(['Header: what is left to spend this month after the bills still planned. Import bank CSV, Update prices, New note.',
                   'Total wealth: stocks + crypto at today’s prices + children’s savings, the gain on investments, and the split.',
                   'Cashflow: this month or 12 months; income, expenses, saved; green and red bars per month.',
                   'Stocks and Crypto: biggest holdings with today’s price and your gain; Add trade. Prices: Yahoo Finance and CoinGecko through the helper.',
                   'Children’s savings: one row per child with the goal and when it is reached at the monthly deposit.',
                   'Budget: spent against the limit per category, red when over; month or year.',
                   'Spending: this month’s expenses by category (the 11 categories and colours you had).',
                   'Planned expenses: bills still to pay, tick when paid; overdue in red.',
                   'Transactions: the newest payments; change a category right in the row.',
                   'Notes: your other money notes (contracts, plans) and the count of open money tasks.',
                   'On the iPhone every card takes the whole width; each card’s title opens its own page.'],
                  '<b>Before the price cards are built:</b> the helper (your Cloudflare Worker) gets a new prices route. I write it; you deploy it from helper/ as before. I first check that Yahoo Finance still answers a Worker.'))
(HERE / 'stage8-money-hub.html').write_text(A.replace(CSS, CSS_ALL), encoding='utf-8')

# ------------------------------------------------------------------ B: detail pages
dp = '<div class="dpills">' + ''.join(f'<div class="{"on" if x == "Transactions" else ""}">{x}</div>' for x in ['Wealth', 'Cashflow', 'Stocks', 'Crypto', 'Children', 'Budget', 'Planned', 'Transactions']) + '</div>'
tx_table = ('<table class="tbl"><thead><tr><th>Category</th><th class="rt">Spent</th><th class="rt">Share</th><th class="rt">Last month</th></tr></thead><tbody>'
            + ''.join(f'<tr><td><span class="d" style="display:inline-block;width:9px;height:9px;border-radius:5px;background:{CAT[c]};margin-right:6px"></span>{c}</td><td class="rt">{kc(-v)}</td><td class="rt">{v / spent * 100:.0f} %</td><td class="rt">{kc(-v * f)}</td></tr>'
                      for (c, v), f in zip(SPEND, [1, 0.94, 1.1, 1.3, 1, 0.6, 1.2])) + '</tbody></table>')
payees = ''.join(row(p, f'{n} payments', kc(-a)) for p, n, a in [('Albert', 9, 6120), ('ČEZ Prodej', 1, 2100), ('Lidl', 5, 2890), ('Shell', 3, 3900), ('Školka Sluníčko', 1, 1200)])
pay = (tx('Albert Hypermarket', '16 Dec · Platba kartou', 'Jídlo', -1284.5) + tx('Výplata', '15 Dec · Mzda 12/2026', 'Příjem', 68400) + tx('ČEZ Prodej', '15 Dec · Záloha', 'Bydlení', -2100)
       + tx('Netflix', '14 Dec', 'Předplatné', -329) + tx('Shell', '13 Dec', 'Doprava', -1450) + tx('Neznámý obchodník', '12 Dec', 'Ostatní', -540)
       + '<div class="r"><small style="color:#1a73e8;font-weight:600">Show 64 more</small></div>')
trans_pc = pc('<div class="head"><div class="bp">‹ Money</div><div><h1>Transactions</h1><div class="sub">Every payment from your bank statements</div></div><div class="hb"><div class="btn sec">Category rules</div><div class="btn pri">Import bank CSV</div></div></div>'
              + dp + '<div style="display:flex;gap:10px;align-items:center;margin-top:12px"><div class="mnav"><span>‹</span>December 2026<span>›</span></div><div class="search" style="flex:1">Search payee or message</div>'
              '<div class="sel" style="font-size:13px;padding:6px 10px">All categories ▾</div><div class="seg" style="width:160px;margin:0"><div class="on">One month</div><div>All</div></div></div>'
              '<div class="kpis k4 money" style="margin-top:12px"><div><b>76 120 Kč</b><span>Income</span></div><div><b>43 000 Kč</b><span>Expenses</span></div><div><b class="gain" style="font-size:17px">+33 120 Kč</b><span>Balance</span></div><div><b>−8 %</b><span>Spending vs last month</span></div></div>'
              '<div class="grid money" style="margin-top:0">'
              + card('s8', 'Spending by category', '', f'<div style="display:flex;gap:16px;align-items:flex-start">{donut(SPEND, f"<span><b>{spent / 1000:.0f} tis.</b>spent</span>", "width:150px;height:150px")}<div style="flex:1">{tx_table}</div></div>')
              + card('s4', 'Where the money went', '', payees) + card('s12', 'Payments', '70', pay) + '</div>',
              num(1, 205, 85) + num(2, 205, 125) + num(3, 545, 245) + num(4, 205, 535))

imp = ('<div class="dlg"><div class="box"><h2>Import 70 rows</h2><p>Check which columns hold what. Rows already imported are skipped.</p><div class="dsel">'
       + ''.join(f'<div><div class="lbl">{l}</div><div class="in">{v}</div></div>' for l, v in [('Date', 'Datum zaúčtování'), ('Amount', 'Částka'), ('Payee or counterparty (optional)', 'Název protiúčtu'), ('Message or note (optional)', 'Zpráva pro příjemce')])
       + '</div><table class="tbl prev"><thead><tr><th>Date</th><th class="rt">Amount</th><th>Payee</th><th>Message</th></tr></thead><tbody>'
       '<tr><td>16.12.2026</td><td class="rt">−1 284,50</td><td>Albert Hypermarket</td><td>Platba kartou</td></tr><tr><td>15.12.2026</td><td class="rt">68 400,00</td><td>Firma s.r.o.</td><td>Mzda 12/2026</td></tr>'
       '<tr><td>15.12.2026</td><td class="rt">−2 100,00</td><td>ČEZ Prodej</td><td>Záloha</td></tr></tbody></table>'
       '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><div class="btn sec">Cancel</div><div class="btn pri">Import</div></div></div></div>')
import_pc = pc('<div class="head"><div class="bp">‹ Money</div><div><h1>Cashflow</h1></div></div>' + imp, num(5, 345, 120))

holdings = ('<table class="tbl"><thead><tr><th>Holding</th><th class="rt">Pieces</th><th class="rt">Price</th><th class="rt">Today</th><th class="rt">Value</th><th class="rt">Paid</th><th class="rt">Gain</th><th class="rt">Share</th></tr></thead><tbody>'
            + ''.join(f'<tr><td><b>{n}</b><br><small style="color:#8a8c91">{s}</small></td><td class="rt">{q}</td><td class="rt">{p}</td><td class="rt {"gain" if t[0] == "+" else "loss"}">{t}</td><td class="rt">{v}</td><td class="rt">{pd}</td><td class="rt {"gain" if g[0] == "+" else "loss"}">{g}</td><td class="rt">{sh}</td></tr>'
                      for n, s, q, p, t, v, pd, g, sh in [('Vanguard FTSE All-World', 'VWCE.DE', 42, '124,60 €', '+0,4 %', '130 956', '110 790', '+18,2 %', '20 %'),
                                                          ('ČEZ', 'CEZ.PR', 120, '1 004 Kč', '−0,8 %', '120 480', '113 560', '+6,1 %', '18 %'),
                                                          ('Apple', 'AAPL', 20, '231,20 $', '+1,2 %', '108 200', '86 630', '+24,9 %', '16 %')])
            + '</tbody><tfoot><tr><td>Total</td><td></td><td></td><td></td><td class="rt">668 300</td><td class="rt">596 100</td><td class="rt gain">+12,1 %</td><td></td></tr></tfoot></table>'
            '<div style="font-size:11px;color:#8a8c91;margin-top:6px">Prices from Yahoo Finance, 08:30. “Paid” is the average cost of what you still hold, fees included.</div>')
trades = ('<table class="tbl"><thead><tr><th>Trade</th><th>Date</th><th class="rt">Pieces</th><th class="rt">Price each</th><th class="rt">Total</th></tr></thead><tbody>'
          '<tr><td><span class="tag b">Buy</span> Vanguard FTSE All-World</td><td>2 Dec 2026</td><td class="rt">6</td><td class="rt">3 090 Kč</td><td class="rt">−18 540 Kč</td></tr>'
          '<tr><td><span class="tag s">Sell</span> Microsoft</td><td>14 Nov 2026</td><td class="rt">5</td><td class="rt">10 120 Kč</td><td class="rt gain">+50 600 Kč</td></tr>'
          '<tr><td><span class="tag b">Buy</span> ČEZ</td><td>opening</td><td class="rt">120</td><td class="rt">946 Kč</td><td class="rt">−113 560 Kč</td></tr></tbody></table>')
stocks_pc = pc('<div class="head"><div class="bp">‹ Money</div><div><h1>Stocks</h1><div class="sub">Shares and ETFs, in Kč at today’s prices</div></div><div class="hb"><div class="btn sec">Update prices</div><div class="btn sec">Edit trades</div><div class="btn pri">Add trade</div></div></div>'
               + dp.replace('class="on"', '').replace('<div class="">Stocks', '<div class="on">Stocks')
               + '<div class="kpis k4 money" style="margin-top:12px"><div><b>668 300 Kč</b><span>Value</span></div><div><b>596 100 Kč</b><span>Paid for what you hold</span></div><div><b class="gain" style="font-size:17px">+72 200 Kč</b><span>Gain (not sold)</span></div><div><b class="gain" style="font-size:17px">+12 400 Kč</b><span>Gain on sales</span></div></div>'
               '<div class="grid money" style="margin-top:0">' + card('s12', 'Holdings', '7', holdings) + card('s12', 'Trades', '18', trades) + '</div>',
               num(6, 742, 4) + num(7, 205, 230) + num(8, 205, 520))

add_phone = phone('<div class="card" style="margin-top:30px"><div class="ch"><b style="font-size:18px">Add trade</b></div><div class="seg"><div class="on">Buy</div><div>Sell</div></div>'
                  + ''.join(f'<div class="lbl">{l}</div><div class="in">{v}</div>' for l, v in [('Date', '17. 12. 2026'), ('Symbol (as on Yahoo Finance)', 'VWCE.DE'), ('Name (optional)', 'Vanguard FTSE All-World'), ('Pieces', '6'), ('Total in Kč, fees included', '18 540'), ('Note', '')])
                  + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><div class="btn sec">Cancel</div><div class="btn pri">Save</div></div></div>'
                  '<div class="card"><div class="ch"><b>Adam</b><i>62 %</i></div><div class="big money" style="font-size:24px">248 000 Kč</div><div class="prog"><div style="width:62%"></div></div>'
                  '<div class="sub" style="margin:6px 0">of 400 000 Kč · 1 500 Kč a month · goal in about Feb 2035</div>'
                  '<table class="tbl"><thead><tr><th>In</th><th class="rt">Balance</th></tr></thead><tbody><tr><td>1 year</td><td class="rt">266 000 Kč</td></tr><tr><td>3 years</td><td class="rt">302 000 Kč</td></tr><tr><td>5 years</td><td class="rt">338 000 Kč</td></tr><tr><td>10 years</td><td class="rt">428 000 Kč</td></tr></tbody></table></div>',
                  num(9, 330, 60) + num(10, 330, 600))

B = page('Stage 8 drafts: Money, the detail pages',
         'Each card on the Money page opens a page of its own with the full tables. A row of pills jumps between them. Made-up numbers.',
         f'<div class="row"><div class="col"><h3>Transactions on the PC</h3>{trans_pc}</div><div class="col"><h3>Add trade, and a child’s savings, on the iPhone</h3>{add_phone}</div></div>'
         f'<div class="row"><div class="col"><h3>Stocks on the PC (Crypto is the same with CoinGecko coins)</h3>{stocks_pc}</div></div>'
         f'<div class="row"><div class="col"><h3>Bank CSV import (any Czech bank), from Cashflow or Transactions</h3>{import_pc.replace('class="pc wall"', 'class="pc wall" style="height:640px"')}</div></div>'
         + legend(['Pills jump between Wealth, Cashflow, Stocks, Crypto, Children, Budget, Planned and Transactions.',
                   'Month arrows, search, a category filter, and One month | All; four totals.',
                   'Spending by category: the ring, a table against last month, and the payees the money went to most.',
                   'Payments: change a category in the row; with Category rules you teach it once (for example “albert” → Jídlo).',
                   'Import: Kompas guesses the columns (date, amount, payee, message) for any Czech bank, also old Windows-1250 files; you confirm. Rows already imported are skipped, so importing the same statement twice adds nothing.',
                   'Update prices, Edit trades (a table you edit), Add trade.',
                   'Holdings: price, today’s change, value, what you paid and your gain, from your trades (fees included, so no exchange rates needed).',
                   'Trades, newest first; selling more than you hold asks first.',
                   'Add trade: buy or sell, symbol, pieces and the total you paid in Kč.',
                   'A child: balance, goal, the month the goal is reached, and 1, 3, 5 and 10 years ahead (deposits only, no interest).'],
                  '<b>Your call:</b> anything from obsidian_glass’s Money you want left out, or anything new? Otherwise I build it as drawn, in three parts: transactions with the CSV import, budget and planned; then stocks, crypto and prices; then wealth and children.'))
(HERE / 'stage8-money-details.html').write_text(B.replace(CSS, CSS_ALL), encoding='utf-8')
print('ok')
