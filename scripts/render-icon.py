#!/usr/bin/env python3
"""Draw Keen's app icon: paper tile, ink K, vermilion underline."""

import struct
import zlib
from pathlib import Path

SIZE = 1024
RADIUS = 220


def in_round_rect(x: int, y: int) -> bool:
    inset = 48
    left, top = inset, inset
    right, bottom = SIZE - inset - 1, SIZE - inset - 1
    if x < left or y < top or x > right or y > bottom:
        return False
    cx = min(max(x, left + RADIUS), right - RADIUS)
    cy = min(max(y, top + RADIUS), bottom - RADIUS)
    return (x - cx) ** 2 + (y - cy) ** 2 <= RADIUS**2


def dist_to_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    dx, dy = bx - ax, by - ay
    length = dx * dx + dy * dy
    if length == 0:
        return ((px - ax) ** 2 + (py - ay) ** 2) ** 0.5
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length))
    qx, qy = ax + t * dx, ay + t * dy
    return ((px - qx) ** 2 + (py - qy) ** 2) ** 0.5


def pixel(x: int, y: int) -> tuple[int, int, int, int]:
    if not in_round_rect(x, y):
        return (0, 0, 0, 0)
    paper = (243, 240, 232, 255)
    ink = (29, 26, 22, 255)
    mark = (196, 85, 42, 255)
    if 300 <= x <= 392 and 250 <= y <= 760:
        return ink
    if dist_to_segment(x, y, 392, 500, 748, 268) <= 48:
        return ink
    if dist_to_segment(x, y, 392, 500, 748, 742) <= 48:
        return ink
    if 300 <= x <= 760 and 812 <= y <= 858:
        return mark
    return paper


def write_png(path: Path) -> None:
    raw = bytearray()
    for y in range(SIZE):
        raw.append(0)
        for x in range(SIZE):
            raw.extend(pixel(x, y))
    compressed = zlib.compress(bytes(raw), 9)

    def chunk(tag: bytes, data: bytes) -> bytes:
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", compressed)
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[1] / "src-tauri" / "icons" / "source.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    write_png(out)
    print(out)
