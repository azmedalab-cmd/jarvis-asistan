"""Simgeleri kullanılacakları yerde ve yeni gözlü ana ekranı gösterir: python son.py -> logo-son.png"""
import pathlib, subprocess
here = pathlib.Path(__file__).parent
bos = lambda b, n, r=.23: "".join(f'<i style="width:{b}px;height:{b}px;border-radius:{b*r:.0f}px"></i>' for _ in range(n))
im = lambda n, b, s="": f'<img src="ikon/{n}" width="{b}" height="{b}" style="{s}">'
def cubuk(cls): return f'<div class="cubuk {cls}"><div class="orta">{bos(32, 2)}<span class="acik-uyg">{im("icon-32.png", 32)}</span>{bos(32, 3)}</div><div class="tepsi">{im("icon-16.png", 16)}{bos(16, 2, .5)}<span>21:40</span></div></div>'
satir = lambda x: f'<div class="satir">{x}</div>'
uyg = lambda x, ad="": f'<div class="uyg">{x}<span>{ad or "&nbsp;"}</span></div>'
tel = satir(uyg(bos(92, 1)) * 3) + satir(uyg(im("icon-180.png", 92, "border-radius:21px"), "Velmor") + uyg(bos(92, 1)) + uyg(im("maskable-512.png", 92, "border-radius:50%"), "Velmor")) + satir(uyg(bos(92, 1)) * 3)
(here / "_son.html").write_text(f"""<!doctype html><html lang="tr"><meta charset="utf-8"><style>
body{{margin:0;width:2000px;height:1240px;background:#0B0816;color:#F1ECFF;font:16px "Segoe UI Variable Text","Segoe UI",sans-serif;display:grid;grid-template-columns:1190px 1fr;gap:40px;padding:40px;box-sizing:border-box}}
i{{display:block;background:rgb(255 255 255/.13);flex:none}}img{{display:block;flex:none}}.sol,.sag{{display:grid;gap:34px;align-content:start}}h2{{margin:0 0 12px;font-size:20px;font-weight:500;color:#CFC4F0}}
.ekran{{width:1190px;border-radius:20px;outline:1px solid #2c2050}}
.masa{{position:relative;height:330px;border-radius:20px;overflow:hidden;background:linear-gradient(135deg,#23405f,#54697f 55%,#8c8a86)}}.ikonlar{{display:flex;gap:44px;padding:34px 38px}}.uyg{{display:grid;justify-items:center;gap:9px;text-shadow:0 1px 3px #0008}}
.cubuk{{height:48px;display:flex;align-items:center;justify-content:center;position:relative;background:#1D1B22;border-radius:12px}}.masa .cubuk{{position:absolute;left:0;right:0;bottom:0;border-radius:0;background:rgb(24 24 30/.94)}}.orta{{display:flex;gap:14px;align-items:center}}.acik-uyg{{padding:4px;border-radius:8px;background:rgb(255 255 255/.12);box-shadow:0 5px 0 -3px #A68BFF}}
.tepsi{{position:absolute;right:20px;display:flex;gap:12px;align-items:center;font-size:13px}}.isikli{{background:#EEF0F5;color:#222}}.isikli i{{background:rgb(0 0 0/.13)}}.isikli .acik-uyg{{background:#fff}}
.telefon{{height:560px;box-sizing:border-box;padding:54px 40px;border-radius:52px;border:10px solid #1f1c29;background:linear-gradient(170deg,#38295f,#7a4f73 60%,#c08a70);display:grid;align-content:start;gap:34px;width:470px;justify-self:center}}.satir{{display:flex;justify-content:space-between}}
.logo{{display:flex;align-items:center;gap:34px;justify-content:center}}.boylar{{display:flex;align-items:flex-end;gap:26px}}.boylar div{{display:grid;justify-items:center;gap:10px;font-size:14px;color:#BDB0E2}}</style>
<div class="sol"><div><h2>Yeni gözlü ana ekran</h2><img class="ekran" src="ana-ekran.png" width="1190"></div>
<div><h2>Logo ve gerçek boylarıyla simgeler</h2><div class="logo"><img src="isaret-1.svg" width="250" height="250"><div class="boylar">{"".join(f'<div>{im(f"icon-{n}.png", n)}{n}</div>' for n in (192, 128, 64, 48, 32, 24, 16))}</div></div></div></div>
<div class="sag"><div><h2>Masaüstü ve görev çubuğu</h2><div class="masa"><div class="ikonlar">{uyg(im("icon-64.png", 64), "Velmor")}{uyg(bos(64, 1, .14))}{uyg(bos(64, 1, .14))}</div>{cubuk("")}</div></div>
<div><h2>Açık renkli görev çubuğu</h2>{cubuk("isikli")}</div><div><h2>Telefon (solda iPhone, sağda Android)</h2><div class="telefon">{tel}</div></div></div>""", encoding="utf8")
subprocess.run(["sh", "cek.sh", "_son", "2000", "1240", "", "logo-son"], cwd=here, check=True)
for p in here.glob("_son*"): p.unlink()
