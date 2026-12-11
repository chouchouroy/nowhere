"""Prepare local release plates from the text-only illustration exports."""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "slice/assets"

# Hand-placed correspondences, source painting -> destination photo, normalized.
# Favor the red roof and slide. A low-strength, broad warp retains straight
# structures and doesn't try to force unlike details into pixel correspondence.
MARKS = [
    ((0, 0), (0, 0)), ((.5, 0), (.5, 0)), ((1, 0), (1, 0)),
    ((0, .6), (0, .57)), ((1, .63), (1, .64)),
    ((0, 1), (0, 1)), ((.5, 1), (.5, 1)), ((1, 1), (1, 1)),
    ((.499, .157), (.504, .170)), ((.401, .269), (.429, .216)),
    ((.598, .269), (.564, .232)), ((.423, .35), (.430, .301)),
    ((.505, .411), (.516, .423)), ((.571, .400), (.589, .399)),
    ((.744, .700), (.719, .629)), ((.336, .678), (.311, .643)),
    ((.136, .411), (.139, .413)), ((.303, .418), (.297, .399)),
    ((.118, .649), (.139, .570)), ((.492, .891), (.594, .866)),
    ((.947, .651), (.973, .659)), ((.909, .573), (.919, .601)),
    ((.741, .230), (.751, .278)), ((.968, .326), (.950, .368)),
    ((.153, .222), (.178, .226)), ((.293, .239), (.307, .284)),
]


def register(paint, size):
    source, dest = np.asarray(MARKS).transpose(1, 0, 2)
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xx /= w - 1
    yy /= h - 1
    u = np.zeros_like(xx)
    v = np.zeros_like(yy)
    total = np.zeros_like(xx) + .25
    for (x, y), (du, dv) in zip(dest, source - dest):
        weight = np.exp(-((xx-x)**2+(yy-y)**2) / .028)
        total += weight
        u += weight * np.clip(du, -.065, .065)
        v += weight * np.clip(dv, -.065, .065)
    sx = (xx + .74*u/total * np.minimum(1, 12*np.minimum(xx, 1-xx))) * (paint.width - 1)
    sy = (yy + .74*v/total * np.minimum(1, 12*np.minimum(yy, 1-yy))) * (paint.height - 1)
    pixels = np.asarray(paint.convert("RGB"), dtype=np.float32)
    sx, sy = sx.clip(0, paint.width - 1), sy.clip(0, paint.height - 1)
    x0, y0 = sx.astype(int), sy.astype(int)
    x1, y1 = np.minimum(x0 + 1, paint.width - 1), np.minimum(y0 + 1, paint.height - 1)
    u, v = (sx - x0)[..., None], (sy - y0)[..., None]
    result = ((1-v) * ((1-u)*pixels[y0, x0]+u*pixels[y0, x1])
              + v * ((1-u)*pixels[y1, x0]+u*pixels[y1, x1])).round().astype("uint8")
    return Image.fromarray(result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exports", type=Path, help="directory containing 013b-*.jpg illustration exports")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    photo = Path(__file__).resolve().parents[4] / "web/evidence/011/photos/playground.jpg"
    # Keep the existing display-copy bitstream, including its whole uncropped frame.
    (OUT / "playground.jpg").write_bytes(photo.read_bytes())
    with Image.open(photo) as original, Image.open(args.exports / "013b-playground-paint.jpg") as paint:
        register(paint, original.size).save(OUT / "memory.webp", quality=89, method=6)
    for name in ("reverse", "studio", "table", "hall"):
        with Image.open(args.exports / f"013b-{name}.jpg") as art:
            ImageOps.exif_transpose(art).convert("RGB").save(OUT / f"{name}.webp", quality=86, method=6)


if __name__ == "__main__":
    main()
