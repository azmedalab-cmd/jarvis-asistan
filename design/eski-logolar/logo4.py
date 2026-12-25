"""Logo 3'ün iki yumuşak bakışlı hâli: python logo4.py
-> logo-3-yumusak-1.svg, -2.svg, küçükleri ve logo-3-yumusak.png (aynı gözle ana ekran da içinde)"""
import pathlib, subprocess
from logo2 import KOYU, LAV, cift, gecis, koy, svg
from logo3 import AK, LIF, dur
here = pathlib.Path(__file__).parent

TARZ = {
 1: dict(ic=[-326,36,-200,-118,-70,-146,36,-138,152,-124,248,-74,356,-66,288,50,140,132,0,134,-126,136,-236,106,-326,36],
         ust=[-336,42,-208,-126,-70,-154,36,-146,154,-132,250,-80,372,-70,252,-54,152,-114,36,-130,-70,-138,-198,-112,-336,42],
         kivrim=[-250,-66,-142,-188,14,-206,134,-174,228,-148,310,-114,414,-118,306,-100,224,-136,132,-164,14,-197,-138,-179,-250,-66],
         alt=[-262,88,-180,140,-90,150,6,147,150,140,284,62,352,-46,300,74,152,156,6,158,-92,159,-186,148,-262,88],
         bebek=72, isik=(-36,-42,22,17), isik2=(33,34,7,.75), lif=.6, isin=.8, golge=.6, uc=5, yuva="#2A1262", halka="#241050",
         ak=("#7A50E0","#5230B2","#2A1864"), altin=("#FFEFC4","#FBCB68","#D28F36","#6E3A34"),
         kas="M20 2C84 72 180 88 238 116Q249 121 256 121V160Q248 160 238 150C186 104 58 112 20 2Z", tepe="M257 96C194 90 88 62 20 2", gy=280, olcek=.56),
 2: dict(ic=[-318,26,-206,-112,-80,-146,30,-142,146,-136,262,-74,344,-44,280,60,138,122,4,122,-122,122,-228,94,-318,26],
         ust=[-328,32,-214,-120,-80,-156,30,-152,150,-146,270,-82,360,-44,262,-54,146,-122,30,-134,-80,-138,-202,-106,-328,32],
         kivrim=[-244,-76,-150,-186,-4,-212,116,-190,220,-170,308,-116,400,-92,306,-102,214,-158,114,-180,-4,-202,-146,-176,-244,-76],
         alt=[-254,78,-176,126,-90,136,8,135,148,132,276,66,342,-26,292,76,150,146,8,147,-92,147,-182,136,-254,78],
         bebek=82, isik=(-38,-44,30,24), isik2=(36,38,11,.85), lif=.32, isin=.6, golge=.38, uc=9, yuva="#3A1C86", halka="#3B1C7E",
         ak=("#9A78F2","#7048D6","#3D2292"), altin=("#FFF3CF","#FFD27A","#EBA648","#A55F36"),
         kas="M20 2C82 66 176 76 232 102Q246 108 256 108V146Q242 146 230 136C178 96 62 108 20 2Z", tepe="M257 86C194 80 88 56 20 2", gy=276, olcek=.57)}

def yol(p): return f"M{p[0]} {p[1]}" + "".join("C" + " ".join(map(str, p[i:i+6])) for i in range(2, len(p), 6)) + "Z"
def egri(p): return "".join("C" + " ".join(map(str, p[i:i+6])) for i in range(0, len(p), 6))
def defs(t):
    a, y = t["ak"], t["altin"]
    return (gecis("g", "#8A5CF8", "#5230BC") + f'<clipPath id="ic"><path d="{yol(t["ic"])}"/></clipPath>'
      + '<radialGradient id="ak" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="330">' + dur((.31, a[0], 1), (.62, a[1], 1), (1, a[2], 1)) + '</radialGradient>'
      + '<radialGradient id="altin" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="128">' + dur((.42, y[0], 1), (.62, y[1], 1), (.84, y[2], 1), (1, y[3], 1)) + '</radialGradient>'
      + f'<radialGradient id="bebek" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="{t["bebek"]}">' + dur((.86, "#140A2C", 1), (1, "#140A2C", 0)) + '</radialGradient>'
      + '<linearGradient id="golge" gradientUnits="userSpaceOnUse" x1="0" y1="-146" x2="0" y2="-26">' + dur((0, "#1A0B40", t["golge"]), (1, "#1A0B40", 0)) + '</linearGradient>'
      + '<linearGradient id="kapak" gradientUnits="userSpaceOnUse" x1="-330" y1="0" x2="370" y2="0">' + dur((0, "#8A62F0", 1), (.45, "#E4DBFF", 1), (1, "#A684FF", 1)) + '</linearGradient>')
def goz(t):
    """Logoda da ana ekranda da kullanılan göz."""
    x, y, rx, ry = t["isik"]; x2, y2, r2, o2 = t["isik2"]
    cizgi = lambda renk, ad: f'<path fill="{renk}" stroke="{renk}" stroke-width="{t["uc"]}" stroke-linejoin="round" d="{yol(t[ad])}"/>'
    return (f'<g clip-path="url(#ic)"><rect x="-360" y="-230" width="800" height="460" fill="url(#ak)"/><g fill="none" opacity="{t["isin"]}">{AK}</g>'
      f'<circle r="137" fill="{t["halka"]}"/><circle r="128" fill="url(#altin)"/><g fill="none" opacity="{t["lif"]}">{LIF.replace("#461E28", "#9A5320")}</g><circle r="{t["bebek"]}" fill="url(#bebek)"/>'
      f'<rect x="-360" y="-146" width="800" height="120" fill="url(#golge)"/>'
      f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" transform="rotate(-40 {x} {y})" fill="#fff"/><circle cx="{x2}" cy="{y2}" r="{r2}" fill="#fff" fill-opacity="{o2}"/></g>'
      + cizgi("#A680FF", "kivrim") + cizgi("url(#kapak)", "ust") + cizgi("#CDBEFC", "alt"))
def yuva(t):
    i, k, a = t["ic"], t["kivrim"], t["alt"]
    return f'<path fill="{t["yuva"]}" stroke="{t["yuva"]}" stroke-width="22" stroke-linejoin="round" d="M{i[0]} {i[1]}L{k[0]} {k[1]}{egri(k[2:14])}L{a[12]} {a[13]}{egri(a[14:])}Z"/>'
def logo(t):
    return svg("Velmor", '<g transform="translate(256 256) scale(.975) translate(-256 -256)">'
      + cift(f'<path fill="url(#g)" stroke="url(#g)" stroke-width="8" stroke-linejoin="round" d="{t["tepe"]}C-4 80 -8 170 24 250C14 250 6 246 0 240C20 350 120 452 256 510Z"/>')
      + '<path fill="#F4EFFF" d="M92 327L300 330L440 294L446 306L256 462Z"/><path fill="' + KOYU + '" d="M228 340H284L307 420L256 461L205 420Z"/>'
      + cift(f'<path fill="{LAV}" stroke="{LAV}" stroke-width="5" stroke-linejoin="round" d="M66 306L256 462V502L90 394L120 376L58 344Z"/>')
      + f'<g transform="translate(256 {t["gy"]}) scale({t["olcek"]})">{yuva(t)}{goz(t)}</g>'
      + cift(f'<path fill="{LAV}" stroke="{LAV}" stroke-width="6" stroke-linejoin="round" d="{t["kas"]}"/>') + "</g>", defs(t))
def kucuk(t):
    """16-32 piksel: badem kapak, büyük gözbebeği, ışık noktası ve iki V."""
    cizgi = f'<path fill="#D6C8FF" stroke="#D6C8FF" stroke-width="16" stroke-linejoin="round" d="{yol(t["ust"])}"/>'
    return svg("Velmor, 16-32 piksel", (
      cift(f'<path fill="#8455F8" stroke="#8455F8" stroke-width="10" stroke-linejoin="round" d="{t["tepe"]}C-4 110 0 250 30 330C70 420 160 474 257 507Z"/><path fill="#E6DEFF" d="M22 336L256 450V512C150 474 64 424 22 336Z"/>')
      + f'<g transform="translate(249 290) scale(.71)"><path fill="{t["yuva"]}" stroke="{t["yuva"]}" stroke-width="46" stroke-linejoin="round" d="{yol(t["ic"])}"/>'
      + f'<g clip-path="url(#ic)"><rect x="-360" y="-230" width="800" height="460" fill="{t["ak"][2]}"/><circle r="152" fill="{t["yuva"]}"/><circle r="138" fill="#FFC861"/><circle r="{t["bebek"] - 6}" fill="#140A2C"/><circle cx="-38" cy="-40" r="30" fill="#fff"/></g>{cizgi}</g>'
      + cift(f'<path fill="#E6DEFF" stroke="#E6DEFF" stroke-width="16" stroke-linejoin="round" d="{t["kas"]}"/>')), f'<clipPath id="ic"><path d="{yol(t["ic"])}"/></clipPath>')
def ekran(n, t):
    """ana-ekran.html'in bu gözle kopyası; asıl dosyaya dokunulmaz, kopya resimden sonra silinir."""
    h = (here / "ana-ekran.html").read_text(encoding="utf8")
    s = f'<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;left:0;top:0;width:800px;height:460px;stroke:none;overflow:visible" width="800" height="460" viewBox="-360 -230 800 460"><defs>{defs(t)}</defs>{goz(t)}</svg>'
    assert h.count('<div id="yazilar">') == 1 and h.count("</style>") == 1
    h = h.replace("</style>", "#goz-ic,#goz-cizgi{display:none}</style>").replace('<div id="yazilar">', f'<div style="position:absolute;left:360px;top:82px">{s}</div><div id="yazilar">')
    (here / f"_ekran{n}.html").write_text(h, encoding="utf8")
if __name__ == "__main__":
    for n, t in TARZ.items():
        (here / f"logo-3-yumusak-{n}.svg").write_text(logo(t), encoding="utf8"); (here / f"logo-3-yumusak-{n}-kucuk.svg").write_text(kucuk(t), encoding="utf8"); ekran(n, t)
        subprocess.run(["sh", "cek.sh", f"_ekran{n}", "1440", "900"], cwd=here, check=True)
    def simge(t, b): return f'<span class="simge" style="width:{b}px;height:{b}px;border-radius:{b*.23:.1f}px">{koy(logo(t) if b > 32 else kucuk(t), round(b * (.8 if b > 32 else .88)))}</span>'
    def sutun(n, t):
        k = "".join(simge(t, b) for b in (96, 48, 32, 24, 16))
        return f'<section><b>{n}</b><div class="logo">{koy(logo(t), 560)}</div><div class="iki"><div class="serit">{k}</div><div class="serit acik">{k}</div></div><img src="_ekran{n}.png" width="800" height="500"></section>'
    (here / "_yumusak.html").write_text("""<!doctype html><html lang="tr"><meta charset="utf-8"><style>
body{margin:0;width:1800px;height:1380px;background:#05020B;color:#F1ECFF;display:grid;grid-template-columns:1fr 1fr}
section{display:grid;justify-items:center;align-content:center;gap:26px;position:relative}section+section{border-left:1px solid #241a3f}svg,img{display:block}
b{position:absolute;left:50px;top:40px;font:400 84px/1 "Sitka Display",Georgia,serif}img{border-radius:18px;outline:1px solid #2c2050}
.iki{display:flex;gap:20px}.serit{display:flex;align-items:center;gap:18px;padding:16px 22px;border-radius:20px;background:#1A1230}.acik{background:#F3F0FA}
.simge{display:inline-grid;place-items:center;flex:none;background:linear-gradient(160deg,#2A1760,#120928)}</style>""" + "".join(sutun(n, t) for n, t in TARZ.items()), encoding="utf8")
    subprocess.run(["sh", "cek.sh", "_yumusak", "1800", "1380", "", "logo-3-yumusak"], cwd=here, check=True)
    for p in here.glob("_*.*"): p.unlink()
