"""İki koyuluğu yan yana koyar: python koyuluk.py -> koyuluk.png"""
import subprocess, pathlib
from PIL import Image, ImageDraw, ImageFont
here = pathlib.Path(__file__).parent
o = Image.new("RGB", (2940, 1030), "#3a3a40"); d = ImageDraw.Draw(o); f = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 84)
for i in (1, 2):
    subprocess.run(["sh", "cek.sh", "ana-ekran", "1440", "900", f"?koyu={i}", f"_k{i}"], cwd=here, check=True)
    p = here / f"_k{i}.png"; im = Image.open(p).convert("RGB"); p.unlink()
    x = 20 + (i - 1) * 1460; o.paste(im, (x, 20)); d.text((x + 720, 922), str(i), font=f, fill="#fff", anchor="ma")
o.save(here / "koyuluk.png")
