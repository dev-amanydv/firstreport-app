# Builds the logos in assets/images from assets/first-icon-red.png and the Figtree font in scripts/fonts:
#   splash-logo(-dark).png  "FirstReport" + tagline (splash screen, launch animation)
#   logo-plain.png          "FirstReport", light only (share picture, quiz cover)
#   wordmark(-dark).png     the same, light and dark (category strip)
#   notification-icon.png   the F alone, white (Android draws notification icons in one colour)
# Run from apps/mobile:  uv run --with pillow --with numpy python scripts/build-logos.py assets assets/images
# "First" is the logo's own drawing, lifted off its red as an anti-aliased mask. "Report" is Figtree, slanted to match.
# Sizes and positions below are pixels of the source artwork.
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np

SRC = Path(sys.argv[1]); OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
FONT = str(Path(__file__).parent / "fonts/Figtree.ttf")
BOX = (170, 500, 1050, 750)  # around the name in the source: left, top, right, bottom
CAP_TOP, BASELINE = 527, 736  # the F's top and foot
SLANT, WEIGHT = 0.185, 790
GAP, TRACKING = 17, -5  # between "First" and "Report" where they come closest; between the letters of "Report"
STEM = 440  # the F's foot, where the tagline starts

W, H, PAD = 2000, 480, 60
base = BASELINE - BOX[1] + PAD

def figtree(cap, weight):
    font = ImageFont.truetype(FONT, 400); font.set_variation_by_axes([weight])
    font = ImageFont.truetype(FONT, 400 * cap / -font.getbbox("R", anchor="ls")[1]); font.set_variation_by_axes([weight])
    return font

def spaced(text, font, x, y, tracking):
    layer = Image.new("L", (W, H)); draw = ImageDraw.Draw(layer)
    for c in text:
        draw.text((x, y), c, font=font, fill=255, anchor="ls")
        x += font.getlength(c) + tracking
    return layer

# Green runs from about 59 (red) to 255 (white), so it says how white a pixel is.
green = np.asarray(Image.open(SRC / "first-icon-red.png").convert("RGB")).astype(float)[BOX[1]:BOX[3], BOX[0]:BOX[2], 1]
first = np.zeros((H, W))
first[PAD:PAD + green.shape[0], PAD:PAD + green.shape[1]] = np.clip((green - 80) / 160, 0, 1)

# "Report" is set away from "First", then moved left until their nearest edges are GAP apart.
start = 1000
layer = spaced("Report", figtree(BASELINE - CAP_TOP, WEIGHT), start, base, TRACKING)
layer = layer.transform(layer.size, Image.AFFINE, (1, SLANT, -SLANT * base, 0, 1, 0), Image.BICUBIC)
report = np.asarray(layer) / 255
near = [np.nonzero(r > 0.5)[0].min() - np.nonzero(f > 0.5)[0].max()
        for f, r in zip(first, report) if (f > 0.5).any() and (r > 0.5).any()]
report = np.roll(report, GAP - min(near), axis=1)

# The tagline runs from the F's foot to the end of the name, clear of the p's tail.
left = STEM - BOX[0] + PAD
right = np.nonzero((report > 0.5).any(axis=0))[0].max() + 1
tail = np.nonzero((report > 0.5).any(axis=1))[0].max() + 1
TAGLINE, TAG_CAP = "NEWS IN 60 WORDS", 58
small = figtree(TAG_CAP, 600)
a, z = small.getbbox(TAGLINE[0], anchor="ls"), small.getbbox(TAGLINE[-1], anchor="ls")
natural = sum(small.getlength(c) for c in TAGLINE[:-1]) + z[2] - a[0]
tag = np.asarray(spaced(TAGLINE, small, left - a[0], tail + 28 + TAG_CAP, (right - left - natural) / (len(TAGLINE) - 1))) / 255

def paint(colours, tagline):
    parts = [first, report] + ([tag] if tagline else [])
    alpha = np.max(parts, axis=0)
    rgb = np.array(colours[:len(parts)], dtype=float)[np.argmax(parts, axis=0)]
    ys, xs = np.nonzero(alpha > 0.02)
    image = Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype(np.uint8), "RGBA")
    return image.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))

hex_ = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
LIGHT = [hex_("#C43D2F"), hex_("#13191C"), hex_("#6A727B")]  # First, Report, tagline
DARK = [hex_("#E8604F"), hex_("#FEFCF7"), hex_("#A3ACB4")]
for name, colours, tagline in (("splash-logo", LIGHT, True), ("splash-logo-dark", DARK, True), ("logo-plain", LIGHT, False),
                               ("wordmark", LIGHT, False), ("wordmark-dark", DARK, False)):
    # About four times the size shown, enough for any phone. Much larger, and Android's quick shrinking leaves jagged edges.
    width = 1040 if tagline else 520
    image = paint(colours, tagline)
    image = image.resize((width, round(width * image.height / image.width)), Image.LANCZOS); image.save(OUT / f"{name}.png"); print(name, *image.size)

# The F alone, for small places: its lines are half as long, so the letter itself can be larger. The same points as
# MarkIcon in src/components/icons.tsx; change both together.
MARK = [(355, 548), (471, 527), (613, 527), (607, 565), (513, 565), (505, 613), (586, 613), (580, 651), (499, 651), (484, 736),
        (440, 736), (346, 715), (446, 692), (448, 680), (320, 660), (455, 637), (457, 623), (321, 603), (464, 583), (466, 569)]
size, over = 96, 8
k = size * over * 22 / 24 / (613 - 320)  # 22 of the icon's 24 dp
icon = Image.new("L", (size * over, size * over))
ImageDraw.Draw(icon).polygon([(size * over / 2 + (x - 466.5) * k, size * over / 2 + (y - 631.5) * k) for x, y in MARK], fill=255)
mask = icon.resize((size, size), Image.LANCZOS)
white = Image.new("RGBA", (size, size), (255, 255, 255, 0)); white.putalpha(mask)
white.save(OUT / "notification-icon.png")
