"""Seçilen logodan (isaret-1.svg) bütün simge boylarını üretir: python ikon.py -> ikon/
Büyük çizim olduğu gibi kullanılır. 48 piksel ve altı için üç kalın çizim vardır; orada altın göz
büyür ve çatala iner, yoksa V kollarını açmış insana benziyor."""
import pathlib, re, subprocess, os
from PIL import Image
here = pathlib.Path(__file__).parent.resolve()
out = here / "ikon"; out.mkdir(exist_ok=True)
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
GECIS = '<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="480"><stop stop-color="{}"/><stop offset="1" stop-color="{}"/></linearGradient>'
def kalin(uc, dip, halka, cy, r, delik, aci):
    """uc: kolun uçtaki eni, dip: çatalın yüksekliği, halka: yay kalınlığı, aci: yayın başı ve sonu."""
    import math
    def yay(a, b):
        p = [(256 + 208 * math.cos(math.radians(t)), 266 + 208 * math.sin(math.radians(t))) for t in (a, b)]
        return f'<path fill="none" stroke="url(#g)" stroke-width="{halka}" d="M{p[0][0]:.1f} {p[0][1]:.1f}A208 208 0 0 1 {p[1][0]:.1f} {p[1][1]:.1f}"/>'
    goz = f'<circle cx="256" cy="{cy}" r="{(r + delik) / 2}" fill="none" stroke="#FFCF70" stroke-width="{r - delik}"/>' if delik else f'<circle cx="256" cy="{cy}" r="{r}" fill="#FFCF70"/>'
    return (f'<path fill="url(#g)" d="M22 18H{22 + uc}L256 {dip}L{490 - uc} 18H490L256 502Z"/>' + yay(aci[0], aci[1]) + yay(180 - aci[1], 180 - aci[0]) + goz)
buyuk = (re.search(r"</defs>(.*)</svg>", (here / "isaret-1.svg").read_text(encoding="utf8"), re.S)[1], GECIS.format("#BBA6FF", "#6A3FE8"))
parlak = GECIS.format("#CDBEFF", "#7B50F5")
orta = (kalin(24, 388, 32, 214, 62, 25, (-25, 75)), parlak)
kucuk = (kalin(36, 384, 38, 212, 70, 27, (-21, 71)), parlak)
mini = (kalin(50, 372, 40, 206, 72, 0, (-8, 56)), parlak)
def svg(name, art, scale, radius):
    k = 512 * (1 - scale) / 2
    text = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Velmor</title>
<defs><linearGradient id="zemin" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#2D1A68"/><stop offset="1" stop-color="#100723"/></linearGradient>{art[1]}</defs>
<rect width="512" height="512" rx="{radius}" fill="url(#zemin)"/><g transform="translate({k:.1f} {k:.1f}) scale({scale})">{art[0]}</g></svg>'''
    (out / f"{name}.svg").write_text(text, encoding="utf8")
    page = out / "_.html"; page.write_text(f'<style>body{{margin:0}}svg{{display:block;width:1024px;height:1024px}}</style>{text}', encoding="utf8")
    png = out / "_.png"
    subprocess.run([EDGE, "--headless=new", f"--user-data-dir={os.environ['TEMP']}\\velmor-cek", "--no-first-run", "--hide-scrollbars", "--force-device-scale-factor=1",
                    "--window-size=1024,1024", "--default-background-color=00000000", f"--screenshot={png}", page.as_uri()], check=True, stderr=subprocess.DEVNULL)
    image = Image.open(png).convert("RGBA"); image.load(); page.unlink(); png.unlink()
    return image
big = svg("simge", buyuk, 0.74, 118)
mid = svg("simge-orta", orta, 0.8, 112)
small = svg("simge-kucuk", kucuk, 0.86, 104)
tiny = svg("simge-mini", mini, 0.9, 96)
full = svg("simge-dolu", buyuk, 0.72, 0)        # iPhone köşeyi kendisi keser
mask = svg("simge-maske", buyuk, 0.6, 0)        # Android: önemli yer ortadaki dairede kalır
def sec(n): return tiny if n <= 20 else small if n <= 32 else mid if n <= 48 else big
sized = {n: sec(n).resize((n, n), Image.LANCZOS) for n in (16, 20, 24, 32, 40, 48, 64, 128, 192, 256, 512)}
for n, im in sized.items(): im.save(out / f"icon-{n}.png")
full.convert("RGB").resize((180, 180), Image.LANCZOS).save(out / "icon-180.png")
mask.convert("RGB").resize((512, 512), Image.LANCZOS).save(out / "maskable-512.png")
ico = [sized[n] for n in (256, 128, 64, 48, 40, 32, 24, 20, 16)]
ico[0].save(out / "icon.ico", sizes=[i.size for i in ico], append_images=ico[1:])
# Denetim resmi: gerçek boylar ve 16-32 pikselin büyütülmüşü
sheet = Image.new("RGB", (1180, 640), "#1a1030"); sheet.paste("#EDEAF5", (0, 320, 1180, 640))
for y in (20, 340):
    x = 20
    for n in (128, 64, 48, 40, 32, 24, 20, 16): sheet.paste(sized[n], (x, y), sized[n]); x += n + 16
    for n in (48, 32, 24, 16): z = sized[n].resize((n * 5, n * 5) if n < 40 else (n * 4, n * 4), 0); sheet.paste(z, (x, y), z); x += z.width + 16
sheet.paste(full.resize((90, 90)), (20, 222)); sheet.paste(mask.resize((90, 90)), (130, 222))
sheet.save(here / "simgeler.png")
