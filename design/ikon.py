"""Seçilen logodan (1) bütün simge boylarını üretir: python ikon.py -> ikon/"""
import pathlib, re, subprocess, os
from PIL import Image
here = pathlib.Path(__file__).parent.resolve()
out = here / "ikon"; out.mkdir(exist_ok=True)
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
body = lambda f: re.search(r"</title>(.*)</svg>", (here / f).read_text(encoding="utf8"), re.S)[1]
def svg(name, art, scale, radius):
    k = 512 * (1 - scale) / 2
    text = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Velmor</title>
<defs><linearGradient id="zemin" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#3D2191"/><stop offset="1" stop-color="#1A0D3F"/></linearGradient></defs>
<rect width="512" height="512" rx="{radius}" fill="url(#zemin)"/><g transform="translate({k:.1f} {k:.1f}) scale({scale})">{body(art)}</g></svg>'''
    (out / f"{name}.svg").write_text(text, encoding="utf8")
    page = out / "_.html"; page.write_text(f'<style>body{{margin:0}}svg{{display:block;width:1024px;height:1024px}}</style>{text}', encoding="utf8")
    png = out / "_.png"
    subprocess.run([EDGE, "--headless=new", f"--user-data-dir={os.environ['TEMP']}\\velmor-cek", "--no-first-run", "--hide-scrollbars", "--force-device-scale-factor=1",
                    "--window-size=1024,1024", "--default-background-color=00000000", f"--screenshot={png}", page.as_uri()], check=True, stderr=subprocess.DEVNULL)
    image = Image.open(png).convert("RGBA"); image.load(); page.unlink(); png.unlink()
    return image
big = svg("simge", "logo-1.svg", 0.88, 118)
small = svg("simge-kucuk", "logo-1-kucuk.svg", 0.94, 96)
full = svg("simge-dolu", "logo-1.svg", 0.84, 0)        # iPhone köşeyi kendisi keser
mask = svg("simge-maske", "logo-1.svg", 0.68, 0)       # Android: önemli yer ortadaki dairede kalır
sized = {n: (small if n <= 32 else big).resize((n, n), Image.LANCZOS) for n in (16, 20, 24, 32, 40, 48, 64, 128, 192, 256, 512)}
for n, im in sized.items(): im.save(out / f"icon-{n}.png")
full.convert("RGB").resize((180, 180), Image.LANCZOS).save(out / "icon-180.png")
mask.convert("RGB").resize((512, 512), Image.LANCZOS).save(out / "maskable-512.png")
ico = [sized[n] for n in (256, 128, 64, 48, 40, 32, 24, 20, 16)]
ico[0].save(out / "icon.ico", sizes=[i.size for i in ico], append_images=ico[1:])
# Denetim resmi: gerçek boylar ve 16-32 pikselin büyütülmüşü
sheet = Image.new("RGB", (1180, 640), "#1a1030"); sheet.paste("#EDEAF5", (0, 320, 1180, 640))
for y in (20, 340):
    x = 20
    for n in (192, 128, 64, 48, 32, 24, 16): sheet.paste(sized[n], (x, y), sized[n]); x += n + 16
    for n in (32, 24, 16): z = sized[n].resize((n * 8, n * 8), 0) if n < 24 else sized[n].resize((n * 5, n * 5), 0); sheet.paste(z, (x, y), z); x += z.width + 16
sheet.paste(full.resize((90, 90)), (20, 222)); sheet.paste(mask.resize((90, 90)), (130, 222))
sheet.save(here / "simgeler.png")
