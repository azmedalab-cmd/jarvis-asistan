"""Logo 3, yuvarlak ve sıcak gözle, üstünde V boşluğu: python logo5.py
-> logo-3-yuvarlak-1.svg, -2.svg, küçükleri ve logo-3-yuvarlak.png"""
import pathlib, subprocess
from logo2 import KOYU, LAV, cift, gecis, koy, svg
from logo3 import LIF, dur
from logo4 import TARZ as YUMUSAK
here = pathlib.Path(__file__).parent
Y = YUMUSAK[2]
# 1: kaş yukarıda, arada açık V boşluğu. 2: V, gözün tepesinden oyulur (çentik).
TARZ = {1: dict(gy=274, olcek=.77, bebek=80, tepe="M257 92C194 86 88 60 20 2",
                kas="M20 2C78 62 172 82 236 114Q247 119 256 119V150Q245 150 234 142C182 104 62 112 20 2Z",
                yuz="M257 186C236 184 220 166 184 152C150 139 118 134 90 122C72 118 64 128 64 146C62 230 84 310 130 350C170 390 220 410 257 420Z", centik=""),
        2: dict(gy=264, olcek=.83, bebek=72, tepe="M257 82C194 76 88 54 20 2",
                kas="M20 2C80 60 176 74 236 104Q247 109 256 109V172Q250 172 246 166L220 134C174 98 62 106 20 2Z",
                yuz="M257 214L214 158C198 148 182 144 166 146C116 152 90 206 94 268C100 340 176 410 257 420Z", centik="M-78 -180L0 -86L78 -180Z")}
def defs(t):
    return (gecis("g", "#8A5CF8", "#5230BC") + gecis("yuz", "#A17DFF", "#7A52E8")
      + '<radialGradient id="altin" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="128">' + dur((.42, "#FFF3CF", 1), (.64, "#FFD27A", 1), (.86, "#EBA648", 1), (1, "#B26A38", 1)) + '</radialGradient>'
      + f'<radialGradient id="bebek" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="{t["bebek"]}">' + dur((.87, "#140A2C", 1), (1, "#140A2C", 0)) + '</radialGradient>'
      + (f'<mask id="oyuk" maskUnits="userSpaceOnUse" x="-180" y="-180" width="360" height="360"><rect x="-180" y="-180" width="360" height="360" fill="#fff"/><path fill="#000" stroke="#000" stroke-width="14" stroke-linejoin="round" d="{t["centik"]}"/></mask>' if t["centik"] else ""))
def goz(t):
    x, y, rx, ry = Y["isik"]; x2, y2, r2, o2 = Y["isik2"]
    s = (f'<circle r="140" fill="{Y["yuva"]}"/><circle r="128" fill="url(#altin)"/><g fill="none" opacity="{Y["lif"]}">{LIF.replace("#461E28", "#9A5320")}</g><circle r="{t["bebek"]}" fill="url(#bebek)"/>'
      f'<ellipse cx="{x}" cy="{y+8}" rx="{rx}" ry="{ry}" transform="rotate(-40 {x} {y+8})" fill="#fff"/><circle cx="{x2}" cy="{y2}" r="{r2}" fill="#fff" fill-opacity="{o2}"/>')
    return f'<g mask="url(#oyuk)">{s}</g>' if t["centik"] else s
def logo(t):
    return svg("Velmor", '<g transform="translate(256 256) scale(.975) translate(-256 -256)">'
      + cift(f'<path fill="url(#g)" stroke="url(#g)" stroke-width="8" stroke-linejoin="round" d="{t["tepe"]}C-4 80 -2 172 30 246C20 246 10 242 4 236C22 350 120 452 256 510Z"/>')
      + cift(f'<path fill="url(#yuz)" d="{t["yuz"]}"/>')
      + '<path fill="#F4EFFF" d="M168 340H344L256 460Z"/><path fill="' + KOYU + '" d="M238 366H274L289 415L256 459L223 415Z"/>'
      + cift(f'<path fill="{LAV}" stroke="{LAV}" stroke-width="5" stroke-linejoin="round" d="M76 262L168 342L256 460V500L96 384L126 364L62 326Z"/>')
      + f'<g transform="translate(256 {t["gy"]}) scale({t["olcek"]})">{goz(t)}</g>'
      + cift(f'<path fill="{LAV}" stroke="{LAV}" stroke-width="6" stroke-linejoin="round" d="{t["kas"]}"/>') + "</g>", defs(t))
def kucuk(t):
    """16-32 piksel: yuvarlak altın göz, ışık noktası, V boşluğu ve V yaka."""
    b = t["bebek"] - 4
    g = f'<circle r="172" fill="{Y["yuva"]}"/><circle r="146" fill="#FFC861"/><circle r="{b}" fill="#140A2C"/><circle cx="-38" cy="-36" r="32" fill="#fff"/>'
    if t["centik"]: g += '<path fill="#8455F8" d="M-104 -186L0 -66L104 -186Z"/>'
    kas = "M12 6C80 76 176 84 256 128V178L214 154C156 122 40 116 12 6Z" if not t["centik"] else "M12 6C80 72 176 78 256 116V206L206 146C156 112 40 110 12 6Z"
    return svg("Velmor, 16-32 piksel", (
      cift('<path fill="#8455F8" stroke="#8455F8" stroke-width="10" stroke-linejoin="round" d="M257 98C190 92 84 62 12 6C-4 110 0 250 30 330C70 420 160 474 257 507Z"/><path fill="#E6DEFF" d="M18 316L256 450V512C150 474 60 416 18 316Z"/>')
      + f'<g transform="translate(256 302) scale({.8 if t["centik"] else .76})">{g}</g>'
      + cift(f'<path fill="#E6DEFF" stroke="#E6DEFF" stroke-width="12" stroke-linejoin="round" d="{kas}"/>')), "")
if __name__ == "__main__":
    for n, t in TARZ.items():
        (here / f"logo-3-yuvarlak-{n}.svg").write_text(logo(t), encoding="utf8"); (here / f"logo-3-yuvarlak-{n}-kucuk.svg").write_text(kucuk(t), encoding="utf8")
    def simge(t, b): return f'<span class="simge" style="width:{b}px;height:{b}px;border-radius:{b*.23:.1f}px">{koy(logo(t) if b > 32 else kucuk(t), round(b * (.8 if b > 32 else .88)))}</span>'
    def sutun(n, t):
        k = "".join(simge(t, b) for b in (128, 64, 48, 32, 24, 16))
        return f'<section><div>{koy(logo(t), 640)}</div><div class="serit">{k}</div><div class="iki"><div class="serit acik">{k}</div><div class="acik tek">{koy(logo(t), 140)}</div></div><b>{n}</b></section>'
    (here / "_yuvarlak.html").write_text("""<!doctype html><html lang="tr"><meta charset="utf-8"><style>
body{margin:0;width:1800px;height:1260px;background:#05020B;color:#F1ECFF;display:grid;grid-template-columns:1fr 1fr}
section{display:grid;justify-items:center;align-content:center;gap:24px}section+section{border-left:1px solid #241a3f}svg{display:block}
b{font:400 84px/1 "Sitka Display",Georgia,serif}.iki{display:flex;gap:20px}.serit{display:flex;align-items:center;gap:22px;padding:16px 26px;border-radius:24px;background:#1A1230}.acik{background:#F3F0FA}.tek{display:grid;place-items:center;width:160px;border-radius:24px}
.simge{display:inline-grid;place-items:center;flex:none;background:linear-gradient(160deg,#2A1760,#120928)}</style>""" + "".join(sutun(n, t) for n, t in TARZ.items()), encoding="utf8")
    subprocess.run(["sh", "cek.sh", "_yuvarlak", "1800", "1260", "", "logo-3-yuvarlak"], cwd=here, check=True)
    for p in here.glob("_*.*"): p.unlink()
