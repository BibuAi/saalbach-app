"""Erzeugt das App-Icon (1024x1024) und Store-Grafiken."""
import math, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
S = 1024

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def icon():
    img = Image.new("RGB", (S, S))
    px = img.load()
    top, mid, bot = (6, 14, 44), (22, 70, 150), (70, 30, 120)
    for y in range(S):
        for x in range(S):
            t = y / S
            c = lerp(top, mid, t / 0.6) if t < 0.6 else lerp(mid, bot, (t - 0.6) / 0.4)
            # radialer Glanz oben rechts
            d = math.hypot(x - S * 0.72, y - S * 0.28) / S
            g = max(0.0, 0.35 - d) * 1.4
            px[x, y] = tuple(min(255, int(v + 255 * g * w)) for v, w in zip(c, (0.35, 0.6, 1.0)))
    draw = ImageDraw.Draw(img, "RGBA")
    # Radar-Ringe
    cx, cy = S * 0.5, S * 0.56
    for r, a in [(430, 40), (330, 55), (230, 70)]:
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(140, 210, 255, a), width=6)
    # Berge
    back = [(0, 760), (180, 520), (300, 610), (470, 330), (640, 560), (760, 450), (1024, 700), (1024, 1024), (0, 1024)]
    draw.polygon(back, fill=(20, 40, 90, 255))
    front = [(0, 860), (220, 600), (380, 720), (560, 470), (760, 720), (900, 620), (1024, 760), (1024, 1024), (0, 1024)]
    draw.polygon(front, fill=(232, 242, 255, 255))
    # Schattenseite
    draw.polygon([(560, 470), (760, 720), (900, 620), (1024, 760), (1024, 1024), (600, 1024)], fill=(170, 195, 235, 255))
    draw.polygon([(560, 470), (520, 560), (600, 540), (640, 600), (700, 640)], fill=(255, 255, 255, 255))
    # Leuchtende Spur
    trail = [(560, 480), (520, 560), (600, 620), (500, 700), (580, 780), (470, 870), (540, 960)]
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.line(trail, fill=(255, 120, 20, 255), width=46, joint="curve")
    glow = glow.filter(ImageFilter.GaussianBlur(22))
    img.paste(glow, (0, 0), glow)
    draw = ImageDraw.Draw(img, "RGBA")
    draw.line(trail, fill=(255, 140, 30, 255), width=22, joint="curve")
    draw.line(trail, fill=(255, 220, 160, 255), width=8, joint="curve")
    # Punkt (Position)
    draw.ellipse([520, 920, 560, 960], fill=(255, 255, 255, 255))
    draw.ellipse([490, 890, 590, 990], outline=(255, 160, 60, 200), width=8)
    return img

if __name__ == "__main__":
    im = icon()
    im.save(ROOT / "App/Resources/Assets.xcassets/AppIcon.appiconset/icon.png")
    im.resize((512, 512), Image.LANCZOS).save(ROOT / "altstore/icon.png")
    print("ok")
