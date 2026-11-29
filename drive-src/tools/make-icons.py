"""Draws the app icons (original art: a neon road at night with a car's tail lights).
Run: python3 tools/make-icons.py  (needs Pillow). Writes public/icons/*.png."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
S = 1024


def art():
    img = Image.new("RGB", (S, S))
    d = ImageDraw.Draw(img)
    for y in range(S):
        t = y / S
        d.line([(0, y), (S, y)], fill=(int(12 + 110 * t), int(8 + 30 * t), int(48 + 110 * t)))
    # Skyline.
    for x, w, h in [(60, 120, 420), (200, 90, 560), (310, 140, 360), (600, 110, 500), (730, 160, 610), (900, 100, 400)]:
        d.rectangle([x, 620 - h, x + w, 620], fill=(30, 18, 70))
        for wy in range(620 - h + 20, 610, 36):
            for wx in range(x + 14, x + w - 14, 28):
                if (wx * 7 + wy * 3) % 5 < 2:
                    d.rectangle([wx, wy, wx + 12, wy + 16], fill=(255, 214, 150))
    # Road.
    d.polygon([(S / 2 - 60, 620), (S / 2 + 60, 620), (S, S), (0, S)], fill=(40, 28, 70))
    for k in range(5):
        y0 = 640 + k * 75
        d.rectangle([S / 2 - 6 - k * 2, y0, S / 2 + 6 + k * 2, y0 + 30 + k * 6], fill=(220, 210, 240))
    # Neon glow line + tail lights.
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.line([(0, 622), (S, 622)], fill=(255, 63, 180, 255), width=14)
    g.rounded_rectangle([300, 800, 724, 860], radius=24, fill=(255, 90, 30, 255))
    blur = glow.filter(ImageFilter.GaussianBlur(26))
    img = img.convert("RGBA")
    img.alpha_composite(blur)
    img.alpha_composite(blur)
    img.alpha_composite(glow)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([250, 760, 774, 940], radius=60, outline=(235, 236, 248, 255), width=22)
    return img.convert("RGB")


a = art()
for size, name in [(192, "icon-192.png"), (512, "icon-512.png"), (512, "icon-maskable-512.png"), (180, "apple-touch-icon.png")]:
    a.resize((size, size), Image.LANCZOS).save(OUT / name)
print("icons written")
