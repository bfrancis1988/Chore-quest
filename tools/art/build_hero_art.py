#!/usr/bin/env python3
"""Build the app's hero portraits from Brad's original art.

Source: the "Character images/Base images" folder in Drive
(G:/My Drive/AI_Products/Apps/Chore legends/Character images/Base images).
Output: app/assets/heroes/{class}_{gender}_{stage}.webp, 768 px square, WebP q80.
Stage 0 = base look, 1 = armored, 2 = fully equipped (see heroArtStage in app/src/lib/heroArt.ts).

Usage: python3 tools/art/build_hero_art.py "<source folder>"
"""
import sys
from pathlib import Path

from PIL import Image

SIZE = 768
QUALITY = 80

# Source file names as they are in Drive (several are misnamed; mapped by what each image shows).
SOURCES = {
    "knight_boy": ["warrior_boy.png.png", "warrior_boy_armored.png.jpg", "warrior_boy_fullyequiped.png.png"],
    "knight_girl": ["warrior_girl.png.png", "warrior_girl_armored.png.jpg", "warrior_girl_fullyequiped.png.png"],
    "mage_boy": ["mage_boy.png.png", "mage_boy_armored.png.jpg", "mage_boy_fullyequiped.png.png"],
    "mage_girl": ["mage_girl.png.png", "mage_girl_armored.png.jpg", "mage_girl-fullyequiped.png.png"],
    # ranger_boy.png.jpg is the armored look.
    "ranger_boy": ["ranger_boy.png.png", "ranger_boy.png.jpg", "ranger_boy_fullyequiped.png.png"],
    "ranger_girl": ["ranger_girl.png.png", "ranger_girl_armored.png.jpg", "ranger_girl_fullyequiped.png.png"],
    "rogue_boy": ["rogue_boy.png.png", "rogue_boy_armored.png.jpg", "rogue_boy_fullyequiped.png.png"],
    "rogue_girl": ["rogue_girl.png.png", "rogue_girl_armored.png.jpg", "rogue_girl_equipped.png.png"],
    "healer_boy": ["healer_boy.png.png", "healer_boy-armored.png.jpg", "healer_boy_fully equiped.png.png"],
    # healer_boy-fullyequiped.png.png is the healer girl (curly hair, gold helm); 1.x showed it for girls too.
    "healer_girl": ["healer_girl.png.png", "healer_girl_armored.png.jpg", "healer_boy-fullyequiped.png.png"],
}


def main() -> None:
    src = Path(sys.argv[1])
    out = Path(__file__).resolve().parents[2] / "app" / "assets" / "heroes"
    out.mkdir(parents=True, exist_ok=True)
    total = 0
    for key, files in SOURCES.items():
        for stage, name in enumerate(files):
            im = Image.open(src / name).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
            dest = out / f"{key}_{stage}.webp"
            im.save(dest, "WEBP", quality=QUALITY, method=4)
            total += dest.stat().st_size
            print(f"{dest.name:22s} {dest.stat().st_size // 1024:4d} KB  <- {name}")
    print(f"{len(SOURCES) * 3} images, {total / 1024 / 1024:.1f} MB total")


if __name__ == "__main__":
    main()
