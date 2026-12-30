#!/usr/bin/env python3
"""Generate multi-resolution Windows .ico from public/pwa-512x512.png."""

from pathlib import Path
from PIL import Image


def main() -> None:
    src = Path("public/pwa-512x512.png")
    out_dir = Path("desktop-windows/build")
    out_dir.mkdir(parents=True, exist_ok=True)
    dst = out_dir / "icon.ico"

    img = Image.open(src).convert("RGBA")
    img.save(
        dst,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"Generated Windows icon at {dst} ({dst.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
