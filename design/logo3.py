"""Seçilen logo: V kaşlı, takım elbiseli arma ve ana ekrandaki gözün aynısı.
python logo3.py -> logo-3-goz.svg, logo-3-goz-kucuk.svg, logo-3-goz.html"""
import json, math, pathlib, re
from logo2 import KOYU, LAV, cift, gecis, koy, svg
here = pathlib.Path(__file__).parent

# ---- Göz: yollar ana-ekran.html'den okunur, lifler oradaki sayı üreteciyle çizilir ----
kaynak = (here / "ana-ekran.html").read_text(encoding="utf8")
def bicim(ad):
    """Kapağın açık hâli; gözbebeğinin ortası (0, 0)."""
    p = json.loads(re.search(rf"\b{ad}:\[(\[[-\d,]+\])", kaynak[kaynak.index("const BICIM="):])[1])
    return f"M{p[0]} {p[1]}" + "".join("C" + " ".join(map(str, p[i:i+6])) for i in range(2, len(p), 6)) + "Z"
tohum = 77
def rnd():
    global tohum
    tohum = (tohum * 1664525 + 1013904223) % 2**32
    return tohum / 2**32
def lifler():
    """Göz akındaki ışınlar ve irisin lifleri; benzer saydamlıklar tek yolda toplanır."""
    R, ak, iris = 128, {}, {}
    n = lambda *v: " ".join(f"{x:.1f}" for x in v)
    for _ in range(150):
        a = rnd() * math.tau; r1 = R * (1.04 + rnd() * .1); r2 = r1 + 30 + rnd() * 130; o = .05 + rnd() * .13; w = .8 + rnd()
        k = (round(o * 25) / 25, round(w * 2) / 2); ak[k] = ak.get(k, "") + f"M{n(math.cos(a)*r1, math.sin(a)*r1)}L{n(math.cos(a)*r2, math.sin(a)*r2)}"
    for _ in range(620):
        a = rnd() * math.tau; e = (rnd() - .5) * .09; r1 = 34 + rnd() * 42; r2 = R * (.7 + rnd() * .29)
        renk, o = ("#461E28", .12 + rnd() * .32) if rnd() < .52 else ("#FFECB4", .1 + rnd() * .4)
        w = .6 + rnd() * 1.3; m = (r1 + r2) / 2; k = (renk, round(o * 10) / 10, round(w * 2) / 2)
        iris[k] = iris.get(k, "") + f"M{n(math.cos(a)*r1, math.sin(a)*r1)}Q{n(math.cos(a+e)*m, math.sin(a+e)*m, math.cos(a)*r2, math.sin(a)*r2)}"
    return ("".join(f'<path stroke="#B9A4F5" stroke-opacity="{o:.2f}" stroke-width="{w}" d="{d}"/>' for (o, w), d in ak.items()),
            "".join(f'<path stroke="{r}" stroke-opacity="{o:.1f}" stroke-width="{w}" d="{d}"/>' for (r, o, w), d in iris.items()))
AK, LIF = lifler()
def dur(*s): return "".join(f'<stop offset="{o}" stop-color="{c}"' + (f' stop-opacity="{a}"' if a != 1 else "") + "/>" for o, c, a in s)
DEFS = (gecis("g", "#8152F5", "#4A27B0")
  + f'<clipPath id="ic"><path d="{bicim("ic")}"/></clipPath><clipPath id="yuvar"><circle r="122"/></clipPath><filter id="bulanik" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="5"/></filter>'
  + '<radialGradient id="ak" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="330">' + dur((.31, "#6B40D6", 1), (.62, "#43249A", 1), (1, "#1D1046", 1)) + '</radialGradient>'
  + '<radialGradient id="altin" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="128">' + dur((.3125, "#FFE9B4", 1), (.519, "#F2C566", 1), (.78, "#B87A2A", 1), (1, "#3B1E3F", 1)) + '</radialGradient>'
  + '<radialGradient id="bebek" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="62">' + dur((.887, "#0B0518", 1), (1, "#0B0518", 0)) + '</radialGradient>'
  + '<linearGradient id="golge" gradientUnits="userSpaceOnUse" x1="0" y1="-138" x2="0" y2="-18">' + dur((0, "#0C051E", .82), (1, "#0C051E", 0)) + '</linearGradient>'
  + '<linearGradient id="kapak" gradientUnits="userSpaceOnUse" x1="-330" y1="0" x2="370" y2="0">' + dur((0, "#6A3FD8", 1), (.45, "#D9CDFF", 1), (1, "#8B5CF6", 1)) + '</linearGradient>')
GOZ = (f'<g clip-path="url(#ic)"><rect x="-360" y="-230" width="800" height="460" fill="url(#ak)"/><g fill="none">{AK}</g>'
  f'<circle r="137" fill="#150A2E"/><circle r="128" fill="url(#altin)"/><g fill="none">{LIF}</g><circle r="62" fill="url(#bebek)"/>'
  '<g clip-path="url(#yuvar)"><path fill="none" stroke="#D6BEFF" stroke-opacity=".3" stroke-width="11" stroke-linecap="round" filter="url(#bulanik)" d="M-77.7 -43.3A92 92 0 0 1 0 -86"/></g>'
  '<ellipse cx="-34" cy="-40" rx="14" ry="10" transform="rotate(-40.1 -34 -40)" fill="#fff"/><circle cx="30" cy="31" r="4" fill="#fff" fill-opacity=".55"/>'
  '<rect x="-360" y="-138" width="800" height="120" fill="url(#golge)"/></g>')
KAPAK = f'<path fill="#9E74FF" fill-opacity=".95" d="{bicim("kivrim")}"/><path fill="url(#kapak)" d="{bicim("ust")}"/><path fill="#C4B2FA" fill-opacity=".9" d="{bicim("alt")}"/>'
# Koyu yuva: mor göz akı mor gövdede kaybolmasın.
YUVA = '<path fill="#0E0622" d="M-354 51C-294 -50 -190 -216 20 -221C156 -192 246 -140 438 -148C414 -96 390 -70 370 -44C316 94 162 184 6 187C-96 189 -200 177 -274 109C-300 88 -330 68 -354 51Z"/>'

OLCEK, GY = .565, 262
logo = svg("Velmor", (
  cift('<path fill="url(#g)" d="M257 90C194 84 88 60 20 2C-4 80 -8 170 24 250C14 250 6 246 0 240C20 350 120 452 256 510Z"/>')
  + '<path fill="#F4EFFF" d="M62 280L426 298L450 280L256 461Z"/><path fill="' + KOYU + '" d="M228 350H284L306 414L256 460L206 414Z"/>'
  + cift(f'<path fill="{LAV}" d="M62 280L256 460V502L88 386L118 368L54 330Z"/>')
  + f'<g transform="translate(256 {GY}) scale({OLCEK})">{YUVA}{GOZ}{KAPAK}</g>'
  + cift(f'<path fill="{LAV}" d="M20 2C76 72 196 78 256 128V210L227 152C172 104 52 100 20 2Z"/>')), DEFS)
# 16-32 piksel: badem kapak, altın iris ve iki V kalır, çizgiler kalın.
kucuk = svg("Velmor, 16-32 piksel", (
  cift('<path fill="#8455F8" d="M257 84C190 76 80 50 10 0C-14 110 0 250 30 330C70 420 160 474 257 512Z"/><path fill="#E6DEFF" d="M20 318L256 446V512C150 470 60 420 20 318Z"/>')
  + f'<g transform="translate(247 276) scale(.72)"><path fill="#12082B" stroke="#12082B" stroke-width="56" stroke-linejoin="round" d="{bicim("ic")}"/>'
  + f'<g clip-path="url(#ic)"><rect x="-360" y="-230" width="800" height="460" fill="#2A1568"/><circle r="150" fill="#12082B"/><circle r="134" fill="#FFCF70"/><circle r="58" fill="#12082B"/></g>'
  + f'<path fill="#C3AEFF" stroke="#C3AEFF" stroke-width="16" stroke-linejoin="round" d="{bicim("ust")}"/></g>'
  + cift('<path fill="#E6DEFF" d="M10 0C80 76 196 76 256 118V214L214 158C160 122 40 116 10 0Z"/>')), f'<clipPath id="ic"><path d="{bicim("ic")}"/></clipPath>')
def simge(boy):
    return f'<span class="simge" style="width:{boy}px;height:{boy}px;border-radius:{boy*.23:.1f}px">{koy(logo if boy > 32 else kucuk, round(boy * (.8 if boy > 32 else .88)))}</span>'
if __name__ == "__main__":
    (here / "logo-3-goz.svg").write_text(logo, encoding="utf8"); (here / "logo-3-goz-kucuk.svg").write_text(kucuk, encoding="utf8")
    k = "".join(simge(b) for b in (128, 64, 48, 32, 24, 16))
    (here / "logo-3-goz.html").write_text(f"""<!doctype html><html lang="tr"><meta charset="utf-8"><title>Velmor logosu, ana ekrandaki gözle</title><style>
body{{margin:0;width:1920px;height:1080px;background:#05020B;color:#CFC4F0;font:22px/1.3 "Segoe UI Variable Text","Segoe UI",sans-serif;display:grid;grid-template-rows:760px 1fr}}
.ust{{display:grid;grid-template-columns:1fr 1fr;align-items:center;justify-items:center}}.ust>div{{display:grid;justify-items:center;gap:26px}}svg{{display:block}}
.ekran{{width:820px;height:440px;background:url(ana-ekran.png) -340px -76px;box-shadow:inset 0 0 26px 14px #05020B}}.yer{{height:600px;display:grid;place-items:center}}
.alt{{display:grid;grid-template-columns:1fr 1fr 340px;gap:36px;padding:0 60px 60px}}.serit{{display:flex;align-items:center;justify-content:center;gap:28px;border-radius:24px;background:#1A1230}}.acik{{background:#F3F0FA}}.tek{{display:grid;place-items:center;border-radius:24px}}
.simge{{display:inline-grid;place-items:center;flex:none;background:linear-gradient(160deg,#2A1760,#120928)}}</style>
<div class="ust"><div><div class="yer"><div class="ekran"></div></div>Ana ekrandaki göz</div><div><div class="yer">{koy(logo, 600)}</div>Yeni logo</div></div>
<div class="alt"><div class="serit">{k}</div><div class="serit acik">{k}</div><div class="tek acik">{koy(logo, 210)}</div></div>""", encoding="utf8")
