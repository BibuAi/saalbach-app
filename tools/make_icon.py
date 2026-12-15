#!/usr/bin/env python3
"""App-Icon im weißen Saalbach-Stil: rote Bergsilhouette, Radar-Bögen, anthrazite Höhenlinien."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / "assets" / "images"
RED = (226, 35, 26, 255)
INK = (28, 29, 31, 255)
S = 1024


def mark(size, bg, rings=True):
    k = 4  # Supersampling
    W = size * k
    im = Image.new("RGBA", (W, W), bg)
    d = ImageDraw.Draw(im)
    u = W / 1024
    cx, cy = 512 * u, 560 * u
    if rings:  # Radar-/Höhenlinien-Ringe
        for i, r in enumerate((170, 260, 350, 440)):
            g = 214 + i * 10
            d.ellipse([cx - r * u, cy - r * u, cx + r * u, cy + r * u], outline=(g, g, g + 2, 255), width=int(6 * u))
    # Zwei Gipfel: anthrazit hinten, rot vorne – klare Flächen
    d.polygon([(250 * u, 720 * u), (430 * u, 440 * u), (610 * u, 720 * u)], fill=INK)
    d.polygon([(380 * u, 720 * u), (600 * u, 330 * u), (820 * u, 720 * u)], fill=RED)
    # Radar-Punkt am Gipfel
    r = 30 * u
    d.ellipse([600 * u - r, 250 * u - r, 600 * u + r, 250 * u + r], fill=INK)
    return im.resize((size, size), Image.LANCZOS)


def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    icon = mark(S, (255, 255, 255, 255)).convert("RGB")
    icon.save(ROOT / "icon.png")
    splash = mark(512, (255, 255, 255, 0), rings=False)
    splash.save(ROOT / "splash-icon.png")
    icon.resize((48, 48), Image.LANCZOS).save(ROOT / "favicon.png")
    print("ok")


if __name__ == "__main__":
    main()
