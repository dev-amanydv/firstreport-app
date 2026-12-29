# Builds the app icons in assets/images, and the Play Store icon, from assets/first-icon-red.png.
# Run from apps/mobile:  uv run --with pillow --with numpy python scripts/build-icons.py assets assets/images
# The white "First" is pulled out as an anti-aliased alpha mask and placed on flat, full-bleed red: phones and the
# Play Store round the corners themselves, so the source's own corners and white margin are left out.
import sys
from pathlib import Path
from PIL import Image
import numpy as np

SRC = Path(sys.argv[1]); OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
STORE = SRC / "store"; STORE.mkdir(exist_ok=True)
RED = (188, 59, 44)  # the source's average red, #BC3B2C; app.json's adaptive backgroundColor is the same
TILE = (125, 126, 1130, 1129)  # the red square in the source: left, top, right, bottom
BAND = (480, 780)  # the rows that hold the name, clear of the rounded corners

im = np.asarray(Image.open(SRC / "first-icon-red.png").convert("RGB")).astype(float)
left, top, right, bottom = TILE
band = im[BAND[0]:BAND[1], left + 4:right - 4]
# Green runs from about 59 (red) to 255 (white), so it says how white a pixel is. The ends are cut to drop the texture.
alpha = np.clip((band[..., 1] - 80) / (240 - 80), 0, 1)
ys, xs = np.nonzero(alpha > 0.05)
alpha = alpha[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
H, W = alpha.shape
# Where the source puts the name: its share of the square's width, and how far its middle is from the square's.
SHARE = W / (right - left)
SHIFT_X = ((xs.min() + xs.max() + 1) / 2 + left + 4 - (left + right) / 2) / W
SHIFT_Y = ((ys.min() + ys.max() + 1) / 2 + BAND[0] - (top + bottom) / 2) / W
print(f"name {W} x {H}, {SHARE:.1%} of the width, shift {SHIFT_X:+.3f} {SHIFT_Y:+.3f} of its own width")

mask = Image.fromarray((alpha * 255).round().astype(np.uint8), "L")

def place(size, share, bg=None):
    w = round(size * share); h = round(w * H / W)
    canvas = Image.new("RGBA", (size, size), (*bg, 255) if bg else (255, 255, 255, 0))
    at = (round((size - w) / 2 + SHIFT_X * w), round((size - h) / 2 + SHIFT_Y * w))
    canvas.paste((255, 255, 255, 255), (*at, at[0] + w, at[1] + h), mask.resize((w, h), Image.LANCZOS))
    return canvas

place(1024, SHARE, RED).convert("RGB").save(OUT / "icon.png")
place(1024, SHARE, RED).convert("RGB").save(OUT / "icon-dark.png")  # the same red in iOS dark mode
# iOS tints this one itself, from a grey image on black. It must not be transparent: Expo fills that with white.
place(1024, SHARE, (0, 0, 0)).convert("L").convert("RGB").save(OUT / "icon-tinted.png")
# Android shows at most the inner 72/108 of the adaptive foreground, often as a circle; the name stays inside the 66/108
# that is never cut.
ADAPTIVE = 0.56
place(1024, ADAPTIVE).save(OUT / "adaptive-icon.png")
place(1024, ADAPTIVE).save(OUT / "adaptive-monochrome.png")
place(512, SHARE, RED).convert("RGB").save(STORE / "play-icon.png")
