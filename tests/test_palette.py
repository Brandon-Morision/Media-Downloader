"""
tests/test_palette.py
Unit tests for album art palette extraction and legibility rules.
Asserts:
- background lightness <= 25%
- accent lightness >= 55%
- contrast ratio of text (#ffffff) over background >= 4.5:1
- Handles solid red, warm photo-like gradient, near-white, near-black, and grayscale.
"""

import unittest
from PIL import Image, ImageDraw
import colorsys
import re

from palette_extractor import (
    extract_palette_from_pil,
    hex_to_rgb,
    contrast_ratio,
    relative_luminance,
)

HEX_COLOR_REGEX = re.compile(r"^#[0-9a-fA-F]{6}$")

class TestAlbumArtPalette(unittest.TestCase):

    def _assert_palette_conformance(self, palette: dict, name: str):
        # 1. Structural validity
        for key in ("dominant", "accent", "secondary", "background", "text"):
            self.assertIn(key, palette, f"[{name}] Missing key '{key}' in palette")
            self.assertTrue(
                HEX_COLOR_REGEX.match(palette[key]),
                f"[{name}] Color '{key}' is not valid 6-digit hex: {palette[key]}"
            )

        # 2. Background tone lightness <= 25% (0.25)
        bg_rgb = hex_to_rgb(palette["background"])
        _, bg_l, _ = colorsys.rgb_to_hls(bg_rgb[0] / 255.0, bg_rgb[1] / 255.0, bg_rgb[2] / 255.0)
        self.assertLessEqual(
            bg_l, 0.25,
            f"[{name}] Background lightness {bg_l:.3f} exceeds 0.25 (25%)"
        )

        # 3. Accent lightness >= 55% (0.55)
        acc_rgb = hex_to_rgb(palette["accent"])
        _, acc_l, _ = colorsys.rgb_to_hls(acc_rgb[0] / 255.0, acc_rgb[1] / 255.0, acc_rgb[2] / 255.0)
        self.assertGreaterEqual(
            acc_l, 0.549,  # float tolerance
            f"[{name}] Accent lightness {acc_l:.3f} is less than 0.55 (55%)"
        )

        # 4. Text over background contrast >= 4.5:1 (WCAG 2.1 AA)
        text_rgb = hex_to_rgb(palette["text"])
        cr = contrast_ratio(text_rgb, bg_rgb)
        self.assertGreaterEqual(
            cr, 4.5,
            f"[{name}] Text over background contrast ratio {cr:.2f}:1 is less than 4.5:1"
        )

    def test_solid_red_image(self):
        img = Image.new("RGB", (128, 128), "#ff0000")
        p = extract_palette_from_pil(img)
        self._assert_palette_conformance(p, "Solid Red")

    def test_warm_photo_gradient_image(self):
        img = Image.new("RGB", (128, 128))
        draw = ImageDraw.Draw(img)
        for y in range(128):
            r = int(255 - y * 1.2)
            g = int(60 + y * 0.8)
            b = int(10 + y * 1.8)
            draw.line([(0, y), (128, y)], fill=(r, g, b))
        p = extract_palette_from_pil(img)
        self._assert_palette_conformance(p, "Warm Gradient")

    def test_near_white_image(self):
        img = Image.new("RGB", (128, 128), "#fdfdfd")
        p = extract_palette_from_pil(img)
        self._assert_palette_conformance(p, "Near-white")

    def test_near_black_image(self):
        img = Image.new("RGB", (128, 128), "#08080a")
        p = extract_palette_from_pil(img)
        self._assert_palette_conformance(p, "Near-black")

    def test_grayscale_image(self):
        img = Image.new("RGB", (128, 128), "#808080")
        p = extract_palette_from_pil(img)
        self._assert_palette_conformance(p, "Grayscale")

if __name__ == "__main__":
    unittest.main()
