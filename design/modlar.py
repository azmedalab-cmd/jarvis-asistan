"""Dört modu ayrı ayrı ve tek resimde gösterir: python modlar.py -> mod-*.png, modlar.png"""
import subprocess, pathlib
from PIL import Image, ImageDraw, ImageFont
here = pathlib.Path(__file__).parent
o = Image.new("RGB", (2300, 1640), "#26242c"); d = ImageDraw.Draw(o); f = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 44)
for i, (mod, ad) in enumerate((("oyun", "Oyun"), ("film", "Film"), ("developer", "Developer"), ("yemek", "Yemek"))):
    subprocess.run(["sh", "cek.sh", "ana-ekran", "1440", "900", f"?mod={mod}", f"mod-{mod}"], cwd=here, check=True)
    im = Image.open(here / f"mod-{mod}.png").convert("RGB").resize((1120, 700), Image.LANCZOS)
    x, y = 20 + i % 2 * 1140, 20 + i // 2 * 810
    o.paste(im, (x, y)); d.text((x + 560, y + 716), ad, font=f, fill="#fff", anchor="ma")
o.save(here / "modlar.png")
