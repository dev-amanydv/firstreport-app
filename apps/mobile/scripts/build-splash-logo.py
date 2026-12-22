# Builds the logos in assets/images from assets/first-report-logo-light.png:
#   splash-logo(-dark).png  pages + name + tagline (splash screen, launch animation)
#   logo-plain.png          pages + name, light only (share picture, quiz cover)
#   wordmark(-dark).png     the name alone (category strip)
# Run from apps/mobile:  uv run --with pillow --with numpy python scripts/build-splash-logo.py assets assets/images
# Each pixel is split into one flat ink (dark or red) plus coverage, so the logo
# can sit on any background and be recoloured for dark mode with the same edges.
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np

SRC = Path(sys.argv[1]); OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
# The artwork's old tagline, in source pixels: erased here and set again below. The panels to its left reach as low.
TAGLINE_TOP, TAGLINE_LEFT = 462, 740

im = np.asarray(Image.open(SRC / "first-report-logo-light.png").convert("RGB")).astype(float)
bg = np.median(im[:60].reshape(-1, 3), axis=0)
ink = {"dark": np.array([19, 25, 28.0]), "red": np.array([200, 57, 37.0])}

def coverage(pixels, colour):
    c = colour - bg
    a = np.clip(((pixels - bg) @ c) / (c @ c), 0, 1)
    residual = np.linalg.norm(pixels - (bg + a[..., None] * c), axis=-1)
    return a, residual

# Dark or red, whichever explains the pixel better.
(a_dark, r_dark), (a_red, r_red) = coverage(im, ink["dark"]), coverage(im, ink["red"])
red = r_red < r_dark
alpha = np.where(red, a_red, a_dark)
label = red.astype(int)  # 0 dark, 1 red, 2 tagline
alpha[TAGLINE_TOP:, TAGLINE_LEFT:] = 0
alpha = np.clip((alpha - 0.06) / 0.88, 0, 1)

ys, xs = np.nonzero(alpha > 0.02)
pad = 8
box = (slice(ys.min() - pad, ys.max() + 1 + pad), slice(xs.min() - pad, xs.max() + 1 + pad))
alpha, label = alpha[box], label[box]
print("logo", alpha.shape[1], "x", alpha.shape[0])

H, W = alpha.shape
# The name: everything right of the pages. Its left and right edges also set the tagline's width.
name_x = np.nonzero((alpha[:, 390:] > 0.5).any(axis=0))[0] + 390
name_y = np.nonzero((alpha[:, 390:] > 0.5).any(axis=1))[0]
LEFT, RIGHT = name_x.min(), name_x.max() + 1

# The tagline, in capitals 44 px high, spaced to the width of the name and standing level with the pages' feet.
TAGLINE, CAP_HEIGHT, BASELINE = "NEWS IN 60 WORDS", 44, 342
font = ImageFont.truetype(str(Path(__file__).parent / "fonts/Figtree.ttf"), 100)
font.set_variation_by_axes([600])
font_size = 100 * CAP_HEIGHT / -font.getbbox("N", anchor="ls")[1]
font = ImageFont.truetype(str(Path(__file__).parent / "fonts/Figtree.ttf"), font_size)
font.set_variation_by_axes([600])
first, last = font.getbbox(TAGLINE[0], anchor="ls"), font.getbbox(TAGLINE[-1], anchor="ls")
natural = sum(font.getlength(c) for c in TAGLINE[:-1]) + last[2] - first[0]
tracking = (RIGHT - LEFT - natural) / (len(TAGLINE) - 1)
line = Image.new("L", (W, H))
x = LEFT - first[0]
for c in TAGLINE:
    ImageDraw.Draw(line).text((x, BASELINE), c, font=font, fill=255, anchor="ls")
    x += font.getlength(c) + tracking
tag_alpha = np.asarray(line) / 255

def paint(colours, tagline):
    rgb = np.array(colours[:2], dtype=float)[label]
    a = alpha
    if tagline:
        rgb = np.where((tag_alpha > 0)[..., None], np.array(colours[2], dtype=float), rgb)
        a = np.maximum(alpha, tag_alpha)
    return Image.fromarray(np.dstack([rgb, a * 255]).round().astype(np.uint8), "RGBA")

hex_ = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
LIGHT = [hex_("#13191C"), hex_("#C43D2F"), hex_("#6A727B")]
DARK = [hex_("#FEFCF7"), hex_("#E8604F"), hex_("#A3ACB4")]
name = (LEFT, name_y.min(), RIGHT, name_y.max() + 1)
paint(LIGHT, True).save(OUT / "splash-logo.png")
paint(DARK, True).save(OUT / "splash-logo-dark.png")
paint(LIGHT, False).save(OUT / "logo-plain.png")
paint(LIGHT, False).crop(name).save(OUT / "wordmark.png")
paint(DARK, False).crop(name).save(OUT / "wordmark-dark.png")
print("name", name, "tagline tracking", round(tracking, 1))
