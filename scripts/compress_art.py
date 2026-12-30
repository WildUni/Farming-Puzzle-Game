"""Makes the .webp copies of the big images that the game ships.

The PNGs stay in the repo as source art; the game loads the .webp next to each (render/art.ts and
Boot.ts). Run it again after changing one of these PNGs:

    python scripts/compress_art.py      (needs Pillow: pip install pillow)
"""

from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).parent.parent / "src" / "assets"
LOADING = "PlotRush/Plot-Rush-Menu-Assets/loadingscreen"
FILES = [
    "PlotRush v2/Plot-Rush-01-Loading-Fresh-Art/bg-farm.png",
    "PlotRush v2/Plot-Rush-01-Loading-Fresh-Art/logo-emblem.png",
    "PlotRush v2/Plot-Rush-04-In-Run-Play-Fresh-Art/bg-board.png",
    "PlotRush-CartoonArt/Plot-Rush-Section-4-Cartoon-Assets/bg-run-farm.png",
    "PlotRush/Plot-Rush-Menu-Assets/background/bg-farm-landscape.png",
    f"{LOADING}/plot-rush-background.png",
    f"{LOADING}/plot-rush-title.png",
    f"{LOADING}/plot-rush-plot.png",
    f"{LOADING}/Empty Wooden Bar, Full Green Fill.png",
]

for name in FILES:
    png = ASSETS / name
    webp = png.with_suffix(".webp")
    # Same size in pixels, since the code measures positions in some of them.
    Image.open(png).save(webp, quality=90, method=6)
    print(f"{png.stat().st_size // 1024:5} KB -> {webp.stat().st_size // 1024:4} KB  {name}")
