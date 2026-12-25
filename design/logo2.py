"""Baykuş, V, takım elbise ve altın göz: python logo2.py -> logo-b1..b3.svg, logo-b1..b3-kucuk.svg, logolar-2.html"""
import math, pathlib, random, re
here = pathlib.Path(__file__).parent
KOYU, MOR, LAV, ALTIN = "#1A0C3B", "#6A3FE0", "#D9CDFF", "#F2C566"

def goz(x, y, r, bebek=.42, isik=True, lif=56):
    """Ana ekrandaki altın irisli göz: koyu halka, lifli iris, gözbebeği, yansıma."""
    z = random.Random(7); a = b = ""
    for i in range(lif):
        t = (i + z.random() * .5) / lif * math.tau; r1 = r * (bebek + .05 + z.random() * .12); r2 = r * (.72 + z.random() * .2); w = .028 + z.random() * .02
        p = f"M{x+math.cos(t-w)*r1:.1f} {y+math.sin(t-w)*r1:.1f}L{x+math.cos(t)*r2:.1f} {y+math.sin(t)*r2:.1f}L{x+math.cos(t+w)*r1:.1f} {y+math.sin(t+w)*r1:.1f}Z"
        if i % 2: a += p
        else: b += p
    s = f'<circle cx="{x}" cy="{y}" r="{r*1.12:.1f}" fill="#12082B"/><circle cx="{x}" cy="{y}" r="{r}" fill="url(#iris)"/>'
    if lif: s += f'<path fill="#FFF0C4" fill-opacity=".75" d="{a}"/><path fill="#8A4F1C" fill-opacity=".6" d="{b}"/>'
    s += f'<circle cx="{x}" cy="{y}" r="{r*bebek:.1f}" fill="#0D0620"/>'
    if isik: s += f'<ellipse cx="{x-r*.36:.1f}" cy="{y-r*.12:.1f}" rx="{r*.13:.1f}" ry="{r*.095:.1f}" transform="rotate(-40 {x-r*.36:.1f} {y-r*.12:.1f})" fill="#fff"/>'
    return s
IRIS = '<radialGradient id="iris"><stop offset=".3" stop-color="#FFDf94"/><stop offset=".62" stop-color="#F2C566"/><stop offset="1" stop-color="#B9772B"/></radialGradient>'
def cift(s): return s + f'<g transform="matrix(-1 0 0 1 512 0)">{s}</g>'
def svg(ad, govde, defs=IRIS): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n<title>{ad}</title>\n<defs>{defs}</defs>\n{govde}\n</svg>\n'
def gecis(id, a, b): return f'<linearGradient id="{id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'

G = gecis("g", "#8152F5", "#4A27B0") + gecis("c", "#5631C2", "#3B1D94")
# 1: baş ve yaka. Kaş V'si gagaya iner, yaka V'si onu aynen yineler.
b1 = (cift('<path fill="url(#c)" d="M150 296C112 318 62 336 40 366C24 394 16 446 14 500H257V400Z"/>')
  + '<path fill="#F4EFFF" d="M136 284H376L256 500Z"/><path fill="'+KOYU+'" d="M232 356H280L298 424L256 500L214 424Z"/>'
  + cift(f'<path fill="{LAV}" d="M138 286L256 500H206L74 384L116 366L94 326Z"/>')
  + cift('<path fill="url(#g)" d="M257 104C214 96 142 82 78 14C62 92 58 168 82 226C104 280 170 322 257 372Z"/>')
  + goz(162, 204, 58) + goz(350, 204, 58)
  + cift(f'<path fill="{LAV}" d="M78 14C120 92 206 116 256 190V336L226 262C204 176 116 150 78 14Z"/>'))
# 2: gövde büyük V biçiminde ceket; kanatlar V'nin kolları, baş çatalına oturur.
b2 = ('<path fill="#F4EFFF" d="M176 190H336L256 470Z"/><path fill="'+KOYU+'" d="M238 262H274L284 366L256 440L228 366Z"/>'
  + cift('<path fill="url(#g)" d="M4 112C70 116 128 140 174 182L256 440V506C222 484 188 452 158 416L176 396L140 392C112 354 86 312 64 268L86 252L48 234C28 194 12 152 4 112Z"/>'
         f'<path fill="{LAV}" d="M174 182L256 440V486L160 340L190 326L128 236Z"/>')
  + cift('<path fill="url(#g)" d="M257 46C226 42 186 32 150 4C134 48 128 98 140 138C156 188 206 222 257 262Z"/>')
  + goz(199, 128, 39, lif=36) + goz(313, 128, 39, lif=36)
  + cift(f'<path fill="{LAV}" d="M150 4C176 54 226 64 256 106V214L236 162C220 104 166 86 150 4Z"/>'))
# 3: arma. Tek büyük göz baykuşun yüzüdür; üstünde V kaş ve gaga, altında V yaka.
b3 = (cift('<path fill="url(#g)" d="M257 106C200 100 110 78 44 10C24 84 30 170 62 238C44 232 28 224 14 212C28 330 120 440 256 508Z"/>')
  + '<path fill="#F4EFFF" d="M143 330H369L256 460Z"/><path fill="'+KOYU+'" d="M234 372H278L293 416L256 458L219 416Z"/>'
  + cift(f'<path fill="{LAV}" d="M84 262L256 458V500L104 372L132 352L74 318Z"/>')
  + goz(256, 250, 118, lif=84, bebek=.4)
  + cift(f'<path fill="{LAV}" d="M44 10C98 98 196 96 256 150V238L220 186C172 136 72 128 44 10Z"/>'))
B = [svg("Velmor 1: takım elbiseli baykuş, baş ve yaka", b1, IRIS + G),
     svg("Velmor 2: gövdesi V olan baykuş", b2, IRIS + G),
     svg("Velmor 3: tek gözlü baykuş arması", b3, IRIS + G)]
# Küçük çizimler (16-32 piksel): yalnızca altın göz ve V kalır, çizgiler kalın.
def nokta(x, y, r, b): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="#FFCF70"/><circle cx="{x}" cy="{y}" r="{b}" fill="#12082B"/>'
k1 = (cift('<path fill="#7B4CF2" d="M257 120C190 110 90 80 16 8C-8 130 0 260 44 340C96 420 176 470 257 508Z"/>') + nokta(132, 272, 92, 40) + nokta(380, 272, 92, 40)
  + cift('<path fill="#E6DEFF" d="M16 8C80 110 190 130 256 214V452L206 330C170 220 60 180 16 8Z"/>'))
k2 = (cift('<path fill="#7B4CF2" d="M0 176C70 180 128 210 160 262L256 400V512C120 440 24 320 0 176Z"/><path fill="#E6DEFF" d="M112 214L256 420V512L88 300Z"/>') + nokta(152, 112, 94, 40) + nokta(360, 112, 94, 40)
  + cift('<path fill="#E6DEFF" d="M56 0C110 40 206 44 256 104V290L212 200C186 120 90 90 56 0Z"/>'))
k3 = (cift('<path fill="#7B4CF2" d="M257 90C190 80 90 60 20 0C-10 110 0 230 30 320C70 410 160 470 257 512Z"/><path fill="#E6DEFF" d="M30 290L256 440V512C150 470 66 410 30 290Z"/>') + '<circle cx="256" cy="262" r="176" fill="#12082B"/>' + nokta(256, 262, 156, 62)
  + cift('<path fill="#E6DEFF" d="M20 0C90 80 200 70 256 130V262L206 190C150 130 50 130 20 0Z"/>'))
K = [svg(f"Velmor {i+1}, 16-32 piksel", k, "") for i, k in enumerate((k1, k2, k3))]
sira = 0
def koy(s, boy):
    """Sayfada kimlikler çakışmasın."""
    global sira; sira += 1
    s = re.sub(r"<title>.*?</title>", "", s); s = re.sub(r'(id="|url\(#)(\w+)', lambda m: f"{m[1]}{m[2]}_{sira}", s)
    return s.replace("<svg ", f'<svg width="{boy}" height="{boy}" ', 1)
if __name__ == "__main__":
    for i in range(3):
        (here / f"logo-b{i+1}.svg").write_text(B[i], encoding="utf8"); (here / f"logo-b{i+1}-kucuk.svg").write_text(K[i], encoding="utf8")
    ORAN = (.86, .84, .82)
    def simge(i, boy):
        """Koyu mor uygulama simgesi. 1'in ceketi simgenin altına oturur."""
        buyuk = boy > 32; ic = round(boy * (ORAN[i] if buyuk else .8))
        alt = f"align-content:end;padding-bottom:0;--in:{-ic*12/512:.1f}px" if i == 0 and buyuk else ""
        return f'<span class="simge" style="width:{boy}px;height:{boy}px;border-radius:{boy*.23:.1f}px;{alt}">{koy(B[i] if buyuk else K[i], ic)}</span>'
    def sutun(i):
        k = "".join(simge(i, b) for b in (48, 32, 24, 16))
        return (f'<section><div class="ust">{koy(B[i], 420)}</div><div class="sira">{simge(i, 150)}<div class="kucuk"><div class="serit">{k}</div><div class="serit acik">{k}</div></div>'
                f'<div class="acik tek">{koy(B[i], 126)}</div></div><b>{i+1}</b></section>')
    (here / "logolar-2.html").write_text("""<!doctype html><html lang="tr"><meta charset="utf-8"><title>Velmor logoları, ikinci tur</title><style>
body{margin:0;width:1920px;height:1000px;background:#07040F;color:#F1ECFF;display:grid;grid-template-columns:repeat(3,1fr)}
section{display:grid;justify-items:center;align-content:center;gap:52px}section+section{border-left:1px solid #241a3f}
svg{display:block}.sira{display:flex;gap:18px;align-items:center}.simge svg{margin-bottom:var(--in,0)}.simge{display:inline-grid;place-items:center;align-content:center;justify-content:center;overflow:hidden;flex:none;background:linear-gradient(160deg,#2A1760,#120928)}
.kucuk{display:grid;gap:12px}.serit{display:flex;align-items:center;gap:14px;padding:10px 14px;border-radius:14px;background:#1a1230}.serit.acik,.acik{background:#F3F0FA}.tek{display:grid;place-items:center;width:150px;height:150px;border-radius:14px}
b{font:400 72px/1 "Sitka Display",Georgia,serif}</style>""" + "".join(map(sutun, range(3))), encoding="utf8")
