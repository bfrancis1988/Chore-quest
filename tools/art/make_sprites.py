#!/usr/bin/env python3
"""Cut monster and boss portraits out of their painted scenes into transparent battle sprites.

Uses rembg (free, runs locally; first run downloads the isnet-general-use model from GitHub):
  pip install "rembg[cpu]"
Inputs:  the Drive "Monster art" folder (monster_*.png, mini_*.png) and the "Map art" folder (boss_*.png)
Output:  a "Monster sprites" folder with the same names, transparent PNG, trimmed and centered on a square.
Then run build_monster_art.py with the sprites folder as its second argument.

Usage: python3 tools/art/make_sprites.py "<Monster art>" "<Map art>" "<Monster sprites>"
"""
import sys
from pathlib import Path

from PIL import Image
from rembg import new_session, remove

SIZE = 768  # work size; the app build shrinks further


def cut(session, src: Path, dest: Path) -> tuple[int, int]:
    im = Image.open(src).convert("RGB").resize((512, 512), Image.LANCZOS)
    out = remove(im, session=session)
    # Clean faint halo pixels so the sprite edge is crisp.
    a = out.getchannel("A").point(lambda v: 0 if v < 24 else v)
    out.putalpha(a)
    box = a.getbbox() or (0, 0, 512, 512)
    out = out.crop(box)
    side = max(out.size)
    pad = int(side * 0.06)
    canvas = Image.new("RGBA", (side + 2 * pad, side + 2 * pad), (0, 0, 0, 0))
    # Feet on the floor: center horizontally, sit at the bottom.
    canvas.paste(out, ((canvas.width - out.width) // 2, canvas.height - pad - out.height), out)
    canvas.resize((SIZE, SIZE), Image.LANCZOS).save(dest)
    covered = sum(1 for v in a.getdata() if v > 128) * 100 // (512 * 512)
    return covered, side


def main() -> None:
    art, maps, out = (Path(p) for p in sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    session = new_session("isnet-general-use")
    sources = sorted(p for p in art.glob("*.png") if p.stem.startswith(("monster_", "mini_")))
    sources += sorted(maps.glob("boss_*.png"))
    for src in sources:
        dest = out / f"{src.stem}.png"
        if dest.exists():
            continue
        covered, side = cut(session, src, dest)
        print(f"{src.stem}: {covered}% of the frame kept")


if __name__ == "__main__":
    main()
