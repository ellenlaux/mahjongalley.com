# The link-preview cards for the article pages (1200x630, assets/og/<page>.png):
# the page's title in the site's display font, a line under it, and the
# page's own art (tiles, trinkets, the app icon) on the card's golden
# background (Ellen 2026-12-11: every page its own card, not the general one).
#
# Each card is an HTML page drawn with the site's fonts and art, then
# rendered to PNG by headless Chrome. Run from the repo root on a Mac with
# Google Chrome (or set CHROME to its path):
#   python3 scripts/gen-og-pages.py            # every card
#   python3 scripts/gen-og-pages.py jokers     # one card
# Then point the page's og:image and twitter:image at assets/og/<page>.png
# and bump its ?v=. The home page keeps assets/og-card.png (gen-og-card.mjs);
# The Daily's cards come from gen-og-daily-assets.mjs.
import sys, os, subprocess, tempfile
SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = tempfile.mkdtemp(prefix="og-pages-")
ONLY = set(sys.argv[1:])
A = lambda p: "file://" + os.path.join(SITE, p)
wordmark = open(os.path.join(SITE, "assets/Mahjong-Alley.svg")).read()
wordmark = wordmark.replace('<svg ', '<svg class="wm" ', 1)

def tile(name, extra=""):
    return f'<img class="tile {extra}" src="{A("assets/tiles/" + name + ".svg")}" alt="" />'

def rack(*tiles, cls=""):
    return f'<div class="rack {cls}"><div class="row">{"".join(tiles)}</div><div class="bar"></div></div>'

CSS = f"""
@font-face {{ font-family: 'Barro'; src: url('{A("assets/fonts/TAYBarro.otf")}'); }}
@font-face {{ font-family: 'Inter'; src: url('{A("assets/fonts/Inter-SemiBold.ttf")}'); font-weight: 600; }}
@font-face {{ font-family: 'Inter'; src: url('{A("assets/fonts/Inter-Bold.ttf")}'); font-weight: 700; }}
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
html, body {{ width: 1200px; height: 630px; overflow: hidden; }}
body {{ background: #FBE5AC; color: #1A1A2E; font-family: 'Inter', sans-serif; }}
.card {{ display: flex; height: 630px; padding: 0 72px 0 80px; align-items: center; gap: 40px; }}
.words {{ flex: 0 0 560px; display: flex; flex-direction: column; }}
.wm {{ display: block; height: 40px; width: 191px; align-self: flex-start; color: #1A1A2E; }}
h1 {{ font-family: 'Barro', sans-serif; font-weight: 400; font-size: 84px; line-height: 0.98; margin-top: 40px; letter-spacing: 0.5px; }}
.sub {{ font-size: 31px; font-weight: 600; line-height: 1.3; color: #4E5366; margin-top: 26px; }}
.art {{ flex: 1; height: 100%; display: flex; align-items: center; justify-content: center; position: relative; }}
/* A wide card: the words on top, a whole rack across the bottom (How to
   play's 14-tile hand). */
.card.stack {{ flex-direction: column; align-items: stretch; justify-content: center; gap: 0; }}
.card.stack .words {{ flex: none; }}
.card.stack h1 {{ margin-top: 26px; }}
.card.stack .sub {{ margin-top: 16px; }}
.card.stack .art {{ flex: none; height: auto; margin-top: 40px; justify-content: flex-start; margin-left: -18px; }}
.hand .row {{ gap: 7px; }}
.hand .tile {{ width: 62px; }}
.hand .gap {{ width: 6px; flex: none; }}
.rack {{ display: flex; flex-direction: column; align-items: center; }}
.rack .row {{ display: flex; gap: 10px; align-items: flex-end; position: relative; z-index: 1; padding: 0 18px; }}
.rack .bar {{ height: 30px; width: 100%; margin-top: -18px; background: #A99CF2; border-radius: 15px; }}
.rack + .rack {{ margin-top: 34px; }}
.tile {{ display: block; width: 96px; height: auto; }}
.big .tile {{ width: 136px; }}
.trink {{ display: block; height: 136px; width: auto; max-width: 150px; object-fit: contain; }}
.arrow {{ font-family: 'Inter'; font-weight: 700; color: #1A1A2E; }}
.pass {{ display: flex; flex-direction: column; align-items: center; gap: 14px; }}
.pass .lab {{ font-size: 28px; font-weight: 700; }}
.pass .arrow {{ font-size: 48px; line-height: 1; }}
.pass .tile {{ width: 118px; }}
.panel {{ background: #F2E8D5; border-radius: 24px; padding: 26px 30px; width: 100%; }}
.panel .r {{ display: flex; align-items: center; gap: 16px; font-size: 26px; font-weight: 600; height: 54px; border-top: 2px solid rgba(26,26,46,0.10); }}
.panel .r:first-child {{ border-top: 0; }}
.dot {{ width: 16px; height: 16px; border-radius: 50%; background: #FB79B9; flex: none; }}
.icon {{ width: 300px; height: 300px; border-radius: 66px; box-shadow: 0 18px 40px rgba(26,26,46,0.18); }}
.phone {{ width: 300px; height: 560px; border-radius: 44px; border: 10px solid #1A1A2E; overflow: hidden; margin-top: 140px; background: #E8E8DA; }}
.phone img {{ width: 100%; display: block; margin-top: -150px; }}
.pile {{ height: 600px; width: auto; margin-top: 60px; transform: rotate(-4deg); }}
"""

CARDS = []

def page(slug, title, sub, art, cls=""):
    CARDS.append(slug)
    if ONLY and slug not in ONLY:
        return
    doc = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head>
<body><div class="card {cls}"><div class="words">{wordmark}<h1>{title}</h1><p class="sub">{sub}</p></div>
<div class="art">{art}</div></div></body></html>"""
    open(os.path.join(OUT, slug + ".html"), "w").write(doc)

T = lambda n: f'<img class="trink" src="{A("assets/trinkets/holiday26_" + n + ".svg")}" alt="" />'

page("learn", "Learn American Mahjong", "Plain-language guides, from your first game on.",
     f'<img class="pile" src="{A("assets/invite-pile.png")}" alt="" />')
# A whole hand of 14: two flowers, then 1s, 2s and 3s in three suits, two
# of the kongs held with a joker, each hugged by its tiles (Ellen 2026-12-11).
GAP = '<span class="gap"></span>'
page("how-to-play", "How to play American Mahjong", "The tiles, the card, a turn, and Mahjong.",
     rack(tile("flower_1"), tile("flower_2"), GAP,
          tile("dot_1"), tile("joker_4"), tile("dot_1"), tile("dot_1"), GAP,
          tile("bam_2"), tile("bam_2"), tile("bam_2"), tile("bam_2"), GAP,
          tile("crak_3"), tile("joker_1"), tile("crak_3"), tile("crak_3"), cls="hand"),
     cls="stack")
page("charleston", "The Charleston, pass by pass", "Three tiles at a time: right, over, left.",
     '<div style="display:flex;gap:22px">' +
     ''.join(f'<div class="pass"><span class="lab">{l}</span><span class="arrow">{a}</span>{tile(t)}</div>'
             for l, a, t in [("Right", "→", "dot_3"), ("Over", "↑", "bam_6"), ("Left", "←", "crak_2")]) + '</div>')
page("jokers", "Joker rules", "Where a joker can go, and how the swap works.",
     rack(tile("dot_7"), tile("joker_4"), tile("dot_7"), cls="big"))
page("blanks", "Playing with blanks", "House Rules: trade a blank for a tile in the discards.",
     '<div style="display:flex;align-items:center;gap:26px" class="big">' + tile("blank") +
     '<span class="arrow" style="font-size:64px">⇄</span>' + tile("dot_7") + '</div>')
page("play-with-friends", "Play with friends", "Host a table, send a link, play hand after hand.",
     f'<div class="phone"><img src="{A("assets/home/shot-host-friends.jpg")}" alt="" /></div>')
page("trinkets", "Trinkets", "Keepsakes for your rack, the way players bring them to the table.",
     '<div>' + f'<div class="rack"><div class="row">{T("snow_globe")}{T("nutcracker")}{T("hot_cocoa")}</div><div class="bar"></div></div>' +
     f'<div class="rack"><div class="row">{T("gingerbread")}{T("candy_cane")}{T("cake")}</div><div class="bar"></div></div>' + '</div>')
page("faq", "Questions and answers", "Price, devices, rules, and playing with friends.",
     f'<img class="icon" src="{A("assets/press/app-icon.png")}" alt="" />')
page("american-mahjong-apps", "American Mahjong apps compared", "Ten apps, side by side, for 2026.",
     '<div class="panel">' + ''.join(f'<div class="r"><span class="dot"></span>{x}</div>' for x in
     ["Cost", "Platforms", "Solo vs computer", "Online with friends", "Async play", "Lessons", "Blanks"]) + '</div>')
page("about", "About Mahjong Alley", "Made by a small independent studio in Phoenix, Arizona.",
     f'<img class="icon" style="width:340px;height:340px;border-radius:76px" src="{A("assets/press/app-icon.png")}" alt="" />')
page("release-notes", "Release notes", "What's new in each version, newest first.",
     '<div class="panel">' + ''.join(f'<div class="r" style="justify-content:space-between"><span>{d}</span><span style="font-size:30px">{s}</span></div>'
     for d, s in [("December 2026", "–"), ("November 2026", "+"), ("October 2026", "+"), ("September 2026", "+")]) + '</div>')

CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
os.makedirs(os.path.join(SITE, "assets/og"), exist_ok=True)
profile = tempfile.mkdtemp(prefix="og-chrome-")
for slug in CARDS:
    if ONLY and slug not in ONLY:
        continue
    out = os.path.join(SITE, "assets/og", slug + ".png")
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                    "--disable-extensions", "--user-data-dir=" + profile, "--allow-file-access-from-files",
                    "--window-size=1200,630", "--virtual-time-budget=3000", "--screenshot=" + out,
                    "file://" + os.path.join(OUT, slug + ".html")],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # A photo-heavy card (the tile pile) comes out over 300 KB, and WhatsApp
    # drops a preview image that big: bring it down to 256 colours.
    if os.path.getsize(out) > 200_000:
        tmp = out + ".q.png"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", out, "-vf",
                        "split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a",
                        tmp], check=True)
        os.replace(tmp, out)
    print("wrote assets/og/" + slug + ".png")
