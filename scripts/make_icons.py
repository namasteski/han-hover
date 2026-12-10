#!/usr/bin/env python3
"""Draw simple toolbar icons with the character 漢."""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc"
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "src/icons")
OUT.mkdir(parents=True, exist_ok=True)


def icon(size: int) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    margin = max(1, size // 16)
    radius = max(2, size // 6)
    draw.rounded_rectangle(
        (margin, margin, size - margin - 1, size - margin - 1),
        radius=radius,
        fill=(27, 58, 75, 255),
    )
    font_size = int(size * 0.62)
    font = ImageFont.truetype(FONT, font_size)
    text = "漢"
    box = draw.textbbox((0, 0), text, font=font)
    width = box[2] - box[0]
    height = box[3] - box[1]
    x = (size - width) / 2 - box[0]
    y = (size - height) / 2 - box[1] - size * 0.02
    draw.text((x, y), text, font=font, fill=(255, 248, 236, 255))
    return image


for size in (16, 32, 48, 128):
    icon(size).save(OUT / f"icon{size}.png")
