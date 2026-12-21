#!/usr/bin/env python3
"""Build every app icon file from the one Chore Legends store icon (Dec 21, 2026).

Source: tools/art/icon-src/chore-legends-icon.png (the shield, broom and sword icon from the
Google Play listing, 512 px; swap in a larger original any time and rerun).
Output (app/assets):
  icon.png                       1024 px, iOS / App Store icon (no transparency)
  android-icon-background.png    512 px, the blue-to-green backdrop of the icon
  android-icon-foreground.png    512 px, the emblem cut out, inside Android's safe zone
  android-icon-monochrome.png    512 px, white silhouette for Android themed icons
  splash-icon.png                1024 px, the emblem cut out for the splash screen
  favicon.png                    48 px

The cut-out uses rembg (free, runs locally): pip install "rembg[cpu]".
Usage: python3 tools/art/build_app_icon.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "tools" / "art" / "icon-src" / "chore-legends-icon.png"
OUT = ROOT / "app" / "assets"


def gradient(size: int, top: tuple, bottom: tuple) -> Image.Image:
    im = Image.new("RGB", (size, size))
    px = im.load()
    for y in range(size):
        t = y / (size - 1)
        c = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        for x in range(size):
            px[x, y] = c
    return im


def main() -> None:
    from rembg import new_session, remove

    src = Image.open(SRC).convert("RGB")
    src.resize((1024, 1024), Image.LANCZOS).save(OUT / "icon.png")
    src.resize((48, 48), Image.LANCZOS).save(OUT / "favicon.png")

    # Backdrop colours sampled from the icon's own top and bottom edges.
    w, h = src.size
    top = src.getpixel((w // 2, 4))
    bottom = src.getpixel((w // 2, h - 5))
    gradient(512, top, bottom).convert("RGBA").save(OUT / "android-icon-background.png")

    # Emblem cut out of the backdrop, trimmed.
    cut = remove(src.resize((1024, 1024), Image.LANCZOS), session=new_session("isnet-general-use"))
    alpha = cut.getchannel("A").point(lambda v: 0 if v < 24 else v)
    # Fill see-through patches inside the emblem (the cut-out can thin the shield's middle):
    # anything not reachable from the border through empty pixels becomes solid.
    from PIL import ImageChops, ImageDraw

    outside = alpha.point(lambda v: 255 if v < 128 else 0)
    ImageDraw.floodfill(outside, (0, 0), 128)
    inside = outside.point(lambda v: 0 if v == 128 else 255)
    alpha = ImageChops.lighter(alpha, inside)
    cut.putalpha(alpha)
    # Solid pixels take the original colours, so a filled patch shows the real shield.
    orig = src.resize((1024, 1024), Image.LANCZOS).convert("RGBA")
    orig.putalpha(alpha)
    cut = orig
    cut = cut.crop(alpha.getbbox())

    def place(canvas: int, share: float) -> Image.Image:
        side = round(canvas * share)
        scale = side / max(cut.size)
        em = cut.resize((max(1, round(cut.width * scale)), max(1, round(cut.height * scale))), Image.LANCZOS)
        out = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
        out.paste(em, ((canvas - em.width) // 2, (canvas - em.height) // 2), em)
        return out

    # Android masks adaptive icons to the middle 66%: keep the emblem inside about 60%.
    fg = place(512, 0.60)
    fg.save(OUT / "android-icon-foreground.png")
    mono = Image.new("RGBA", fg.size, (255, 255, 255, 0))
    mono.putalpha(fg.getchannel("A"))
    mono.save(OUT / "android-icon-monochrome.png")
    place(1024, 0.92).save(OUT / "splash-icon.png")
    print("icons written to", OUT)


if __name__ == "__main__":
    main()
