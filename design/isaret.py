"""Velmor işareti, sade ve geometrik dört seçenek: python isaret.py
-> isaret-1..4.svg, -beyaz, -kucuk ve logolar-3.png"""
import math, pathlib, re, subprocess
here = pathlib.Path(__file__).parent
ALTIN = "#F2C566"
def n(v): return f"{v:.2f}".rstrip("0").rstrip(".")
def nokta(r, a, cx=256, cy=256): t = math.radians(a); return cx + r * math.cos(t), cy + r * math.sin(t)
def yay(r, a, b, w, cx=256, cy=256):
    """a'dan b'ye (derece, saat yönü) düz uçlu yay."""
    x, y = nokta(r, a, cx, cy); X, Y = nokta(r, b, cx, cy)
    return f'<path fill="none" stroke="RENK" stroke-width="{n(w)}" d="M{n(x)} {n(y)}A{n(r)} {n(r)} 0 {int(b-a > 180)} 1 {n(X)} {n(Y)}"/>'
def ayna(d): return f'<path fill="RENK" d="{d}"/><path fill="RENK2" transform="matrix(-1 0 0 1 512 0)" d="{d}"/>'
def cekirdek(cy, r, k=1):
    """Altın halka: göz. Küçük boyda dolu nokta, yoksa ortası kapanıp bulanır."""
    if k > 1: return f'<circle cx="256" cy="{n(cy)}" r="{n(r*1.12)}" fill="ALTIN"/>'
    return f'<circle cx="256" cy="{n(cy)}" r="{n(r*.71)}" fill="none" stroke="ALTIN" stroke-width="{n(r*.58)}"/>'
def kesisim(R, cy, tepe, yari):
    """Tepesi (256, tepe) olan V'nin kolu ile (256, cy) merkezli çemberin üstteki kesişimi: x uzaklığı ve y."""
    m = math.tan(math.radians(yari)); lo, hi = cy - R, tepe
    for _ in range(60):
        y = (lo + hi) / 2
        if math.hypot((tepe - y) * m, y - cy) > R and y < cy: lo = y
        else: hi = y
    return (tepe - hi) * m, hi
def dilim(R, r, cy, tepe, yari):
    """Üstü V kollarına paralel kesilmiş halka parçası."""
    (x1, y1), (x2, y2) = kesisim(R, cy, tepe, yari), kesisim(r, cy, tepe, yari)
    return (f'<path fill="RENK" d="M{n(256+x1)} {n(y1)}A{n(R)} {n(R)} 0 1 1 {n(256-x1)} {n(y1)}L{n(256-x2)} {n(y2)}A{n(r)} {n(r)} 0 1 0 {n(256+x2)} {n(y2)}Z"/>')

def bir(k=1):
    """Uçlara doğru incelen V, halkayı üstte açar ve dibinde keser; çekirdek çatalda."""
    if k > 1: return ayna("M20 24L256 500V356L62 24Z") + yay(208, -18, 70, 38, cy=270) + yay(208, 110, 198, 38, cy=270) + cekirdek(196, 60, k)
    return (ayna("M34 20L256 496V392Z") + yay(210, -29, 77, 24, cy=262) + yay(210, 103, 209, 24, cy=262) + cekirdek(208, 50))

def iki(k=1):
    """İki keskin kanat, çekirdeğin çevresinde yuvarlak oyulmuş."""
    b, cy, R = 11 if k == 1 else 0, 226, 88 if k == 1 else 96
    y = cy + math.sqrt(R * R - b * b); x2, y2 = nokta(R, 218, 256, cy)
    return ayna(f"M20 44L{n(256-b)} 484V{n(y)}A{R} {R} 0 0 1 {n(x2)} {n(y2)}Z") + cekirdek(cy, 56 if k == 1 else 62, k)
def uc(k=1):
    """İç içe iki kalın halka aynı V doğrularıyla kesilir; V, aradaki boşluktur. Küçük boyda tek halka."""
    c = 246
    if k > 1: return dilim(240, 128, c, 394, 33) + cekirdek(c, 72, k)
    return dilim(238, 176, c, 392, 31) + dilim(162, 100, c, 392, 31) + cekirdek(c, 62, k)
def dort(k=1):
    """İki V: altta yaka, üstte kaş; ince iki kesik onları ayırır. Uçlar kulaktır."""
    w, ara, m = 34 * k, 13 if k == 1 else 0, .5
    t = .52; sn = t / math.hypot(1, t)
    alt, ust = 484, 152                      # V'lerin dış tepeleri
    ic = alt - w / sn; ay = ic - ara / sn     # yakanın iç kenarı ve kesiğin öbür yanı
    def kes(tepe, yv): x = (tepe - yv) * t / (1 - m * t); return x, yv - m * x
    (x1, y1), (x2, y2) = kes(alt, ust), kes(ic, ust)
    kv = ust + w * math.hypot(1, m)
    (x3, y3), (x4, y4) = kes(ay, ust), kes(ay, kv)
    return (f'<path fill="RENK" d="M{n(256-x1)} {n(y1)}L256 {alt}L{n(256+x1)} {n(y1)}L{n(256+x2)} {n(y2)}L256 {n(ic)}L{n(256-x2)} {n(y2)}Z"/>'
      f'<path fill="RENK" d="M{n(256-x3)} {n(y3)}L256 {ust}L{n(256+x3)} {n(y3)}L{n(256+x4)} {n(y4)}L256 {n(kv)}L{n(256-x4)} {n(y4)}Z"/>' + cekirdek(276, 42, k))
F = [bir, iki, uc, dort]
GECIS = '<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="480"><stop stop-color="#BBA6FF"/><stop offset="1" stop-color="#6A3FE8"/></linearGradient></defs>'
def svg(g, renk="url(#g)", renk2=None, altin=ALTIN):
    s = g.replace("RENK2", renk2 or renk).replace("RENK", renk).replace("ALTIN", altin)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{GECIS if "url(#g)" in s else ""}{s}</svg>'
def beyaz(g): return svg(g, "#fff", altin="#fff")
sira = 0
def koy(s, b):
    global sira; sira += 1
    return s.replace('id="g"', f'id="g{sira}"').replace("url(#g)", f"url(#g{sira})").replace("<svg ", f'<svg width="{b}" height="{b}" ', 1)
if __name__ == "__main__":
    for i, f in enumerate(F, 1):
        for ek, govde in (("", svg(f())), ("-beyaz", beyaz(f())), ("-kucuk", svg(f(1.2)))): (here / f"isaret-{i}{ek}.svg").write_text(govde, encoding="utf8")
    def simge(f, b):
        return f'<span class="simge" style="width:{b}px;height:{b}px;border-radius:{b*.23:.1f}px">{koy(svg(f(1.2 if b <= 32 else 1)), round(b * (.86 if b <= 32 else .74)))}</span>'
    def sutun(i, f):
        k = "".join(simge(f, b) for b in (48, 32, 16))
        return (f'<section><b>{i}</b><div class="buyuk">{koy(svg(f()), 400)}</div><div class="sira">{simge(f, 132)}<div class="iki"><div class="serit">{k}</div><div class="serit acik">{k}</div></div></div>'
                f'<div class="sira"><div class="duz">{koy(beyaz(f()), 104)}</div><div class="duz acik">{koy(svg(f()), 104)}</div></div><div class="ad">{koy(svg(f()), 76)}<span>Velmor</span></div></section>')
    (here / "_isaret.html").write_text("""<!doctype html><html lang="tr"><meta charset="utf-8"><style>
body{margin:0;width:2000px;height:1100px;background:#07040F;color:#F1ECFF;display:grid;grid-template-columns:repeat(4,1fr);font-family:"Segoe UI Variable Display","Segoe UI",sans-serif}
section{display:grid;justify-items:center;align-content:center;gap:34px;position:relative}section+section{border-left:1px solid #221838}svg{display:block}
b{position:absolute;left:34px;top:26px;font-size:60px;font-weight:300;line-height:1}.buyuk{margin-top:36px}.sira{display:flex;gap:20px;align-items:center}.iki{display:grid;gap:12px}
.serit{display:flex;align-items:center;gap:18px;padding:6px 18px;border-radius:16px;background:#1A1230}.acik.acik{background:#F3F0FA}.duz{display:grid;place-items:center;width:156px;height:140px;border-radius:20px;background:#2B1A5E}
.simge{display:inline-grid;place-items:center;flex:none;background:linear-gradient(160deg,#27165A,#100723)}.ad{display:flex;align-items:center;gap:20px;font-size:66px;font-weight:600;letter-spacing:-.01em;line-height:1}.ad span{margin-top:-8px}</style>""" + "".join(sutun(i, f) for i, f in enumerate(F, 1)), encoding="utf8")
    subprocess.run(["sh", "cek.sh", "_isaret", "2000", "1100", "", "logolar-3"], cwd=here, check=True)
    for p in here.glob("_*.*"): p.unlink()
