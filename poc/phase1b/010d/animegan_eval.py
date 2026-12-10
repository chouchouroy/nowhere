"""Non-commercial local eval of the official AnimeGANv2 Shinkai ONNX.

The weight stays in web/.cache and is not a product dependency.
Official license: academic and non-academic research, teaching, and
publications are allowed. Commercial use needs the author's letter.
"""
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

WEIGHT = Path("web/.cache/010d/weights/Shinkai_53.onnx")
SOURCE = Path("web/.cache/010d/out")
DEST = Path("web/.cache/010d/anime")


def to_32s(side):
    return max(256, side - side % 32)


def main():
    if not WEIGHT.exists():
        raise SystemExit(f"missing weight {WEIGHT}")
    DEST.mkdir(parents=True, exist_ok=True)
    session = ort.InferenceSession(str(WEIGHT), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name
    files = sorted(SOURCE.glob("*-display.jpg"))
    if not files:
        raise SystemExit("no display copies")
    for path in files:
        image = Image.open(path).convert("RGB")
        width, height = image.size
        resized = image.resize((to_32s(width), to_32s(height)), Image.Resampling.LANCZOS)
        array = np.asarray(resized).astype(np.float32) / 127.5 - 1
        array = np.expand_dims(array, 0)
        output = session.run(None, {input_name: array})[0]
        output = np.clip((np.squeeze(output) + 1) / 2 * 255, 0, 255).astype(np.uint8)
        result = Image.fromarray(output).resize((width, height), Image.Resampling.LANCZOS)
        result.save(DEST / f"{path.name.replace('-display', '-anime')}", quality=85)
        print(path.name, result.size)
    print(f"wrote {len(files)}")


if __name__ == "__main__":
    sys.exit(main())
