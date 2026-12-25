"""Logoları tek resimde gösterir: python build.py -> logolar.html"""
import re, pathlib
here = pathlib.Path(__file__).parent
marks = [(here / f"logo-{i}.svg").read_text(encoding="utf8") for i in (1, 2, 3)]
small = [(here / f"logo-{i}-kucuk.svg").read_text(encoding="utf8") for i in (1, 2, 3)]
def mark(i, size, tag=""):
    s = re.sub(r"<title>.*?</title>", "", (small if size <= 24 else marks)[i])
    # Aynı renk geçişi kimliği sayfada bir kez geçsin
    s = re.sub(r'(id="|url\(#)(l\d\w)', lambda m: f"{m[1]}{m[2]}{tag}{size}", s)
    return s.replace("<svg ", f'<svg width="{size}" height="{size}" ', 1)
def tile(i, size, cls=""):
    inner = 14 if size == 16 else round(size * (0.86, 0.76, 0.86)[i])
    # Ceket simgenin altına oturur, havada durmaz.
    if i == 2: cls += " sit"
    return f'<span class="tile {cls}" style="width:{size}px;height:{size}px;border-radius:{size*0.23:.1f}px">{mark(i, inner, cls.replace(" ", "") or "t")}</span>'
cols = "".join(f'''<section><div class="big">{mark(i, 330)}</div><div class="row">{tile(i, 128)}
<div class="small"><div class="bar">{tile(i, 48, "a")}{tile(i, 32, "a")}{tile(i, 16, "a")}</div><div class="bar light">{tile(i, 48, "b")}{tile(i, 32, "b")}{tile(i, 16, "b")}</div></div></div><b>{i + 1}</b></section>''' for i in range(3))
(here / "logolar.html").write_text(f'''<!doctype html><meta charset="utf-8"><style>
body{{margin:0;width:1680px;height:900px;background:#0E0A1A;color:#F1ECFF;display:grid;grid-template-columns:repeat(3,1fr)}}
section{{display:grid;justify-items:center;align-content:center;gap:52px}} section+section{{border-left:1px solid #2a2144}}
svg{{display:block}} .row{{display:flex;gap:28px;align-items:center}} .tile{{display:grid;place-items:center;flex:none;background:linear-gradient(160deg,#2B1960,#150C2E)}}
.tile{{overflow:hidden}} .sit{{align-items:end}} .sit svg{{margin-bottom:-6%}} .small{{display:grid;gap:10px}} .bar{{display:flex;align-items:center;gap:16px;padding:8px 14px;border-radius:12px;background:#1b1430}} .light{{background:#EDEAF5}}
b{{font:400 72px/1 "Sitka Display",Georgia,serif}}</style>{cols}''', encoding="utf8")
