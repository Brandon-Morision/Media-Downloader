"""
palette_extractor.py
Extracts legible, harmonious color palettes from album art using PIL.
Ensures WCAG 2.1 contrast rules:
- Dark background tone lightness <= 25% (target ~8-14%)
- Accent lightness >= 55%
- Text over background contrast ratio >= 4.5:1 (typical 15:1 to 19:1)
- Handles near-white, near-black, and grayscale artwork with graceful fallbacks.
"""

import colorsys
import os
import hashlib
from typing import Dict, Tuple, Union, Optional
from PIL import Image

_PALETTE_CACHE: Dict[str, dict] = {}

def rgb_to_hex(r: int, g: int, b: int) -> str:
    return f"#{r:02x}{g:02x}{b:02x}"

def hex_to_rgb(hex_str: str) -> Tuple[int, int, int]:
    clean = hex_str.lstrip("#")
    if len(clean) == 3:
        clean = "".join(c * 2 for c in clean)
    return int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16)

def relative_luminance(r: int, g: int, b: int) -> float:
    def channel(c: int) -> float:
        v = c / 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

def contrast_ratio(rgb1: Tuple[int, int, int], rgb2: Tuple[int, int, int]) -> float:
    y1 = relative_luminance(*rgb1)
    y2 = relative_luminance(*rgb2)
    l1, l2 = max(y1, y2), min(y1, y2)
    return (l1 + 0.05) / (l2 + 0.05)

def fallback_palette(accent_hex: str = "#38bdf8") -> dict:
    fb_rgb = hex_to_rgb(accent_hex)
    h, l, s = colorsys.rgb_to_hls(fb_rgb[0] / 255.0, fb_rgb[1] / 255.0, fb_rgb[2] / 255.0)
    acc_l = max(0.55, min(0.75, l if s > 0.1 else 0.65))
    acc_rgb = tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(h, acc_l, max(s, 0.5)))
    sec_h = (h + 0.083) % 1.0
    sec_rgb = tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(sec_h, 0.58, max(s * 0.8, 0.4)))
    bg_rgb = tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(h, 0.08, min(s * 0.3, 0.2)))
    cr = contrast_ratio((255, 255, 255), bg_rgb)
    return {
        "dominant": "#1e293b",
        "accent": rgb_to_hex(*acc_rgb),
        "secondary": rgb_to_hex(*sec_rgb),
        "background": rgb_to_hex(*bg_rgb),
        "text": "#ffffff",
        "contrast_ratio": round(cr, 2),
        "bg_lightness": 0.08,
        "accent_lightness": round(acc_l, 3),
    }

def extract_palette_from_pil(img: Image.Image, fallback_accent: str = "#38bdf8") -> dict:
    """Extract a 4-color harmonious, contrast-guaranteed palette from a PIL image."""
    try:
        rgb_img = img.convert("RGB")
        small = rgb_img.resize((64, 64), Image.Resampling.BOX)
        colors = small.getcolors(maxcolors=4096)
        if not colors:
            return fallback_palette(fallback_accent)
    except Exception:
        return fallback_palette(fallback_accent)

    colors.sort(key=lambda c: c[0], reverse=True)
    total_pixels = 64 * 64

    candidates = []
    for count, (r, g, b) in colors:
        h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        candidates.append({"count": count, "rgb": (r, g, b), "h": h, "l": l, "s": s})

    dom = candidates[0]
    dom_rgb = dom["rgb"]
    dom_h, dom_l, dom_s = dom["h"], dom["l"], dom["s"]

    # Saturated accent candidate
    acc_candidates = [c for c in candidates if c["count"] >= total_pixels * 0.01 and c["s"] > 0.15]
    if acc_candidates:
        acc_candidates.sort(key=lambda c: c["s"] * 1.5 - abs(c["l"] - 0.60), reverse=True)
        best_acc = acc_candidates[0]
        acc_h = best_acc["h"]
        acc_s = max(best_acc["s"], 0.45)
        acc_l = max(0.55, min(0.78, best_acc["l"]))
        if acc_l < 0.55:
            acc_l = 0.58
    else:
        # Grayscale / monochromatic art: use fallback accent hue or subtle tint
        fb_rgb = hex_to_rgb(fallback_accent)
        fb_h, _, fb_s = colorsys.rgb_to_hls(fb_rgb[0] / 255.0, fb_rgb[1] / 255.0, fb_rgb[2] / 255.0)
        acc_h = dom_h if dom_s > 0.05 else fb_h
        acc_s = max(dom_s, 0.45)
        acc_l = 0.62

    accent_rgb = tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(acc_h, acc_l, acc_s))

    # Secondary color candidate
    sec_candidates = [c for c in candidates if c["count"] >= total_pixels * 0.01 and abs(c["h"] - acc_h) > 0.08 and c["s"] > 0.12]
    if sec_candidates:
        best_sec = sec_candidates[0]
        sec_h = best_sec["h"]
        sec_s = max(0.35, best_sec["s"])
        sec_l = max(0.48, min(0.70, best_sec["l"]))
    else:
        sec_h = (acc_h + 0.083) % 1.0
        sec_s = max(0.35, acc_s * 0.8)
        sec_l = max(0.48, min(0.68, acc_l * 0.9))
    secondary_rgb = tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(sec_h, sec_l, sec_s))

    # Background tone: clamped lightness <= 25% (target 8% - 14%)
    bg_h = dom_h if dom_s > 0.05 else acc_h
    bg_s = min(0.30, dom_s * 0.4)
    bg_l = max(0.06, min(0.14, dom_l * 0.25))
    background_rgb = tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(bg_h, bg_l, bg_s))

    # Assert and clamp contrast of white text over background >= 4.5:1
    white_text = (255, 255, 255)
    cr = contrast_ratio(white_text, background_rgb)
    while cr < 4.5 and bg_l > 0.02:
        bg_l -= 0.02
        background_rgb = tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(bg_h, bg_l, bg_s))
        cr = contrast_ratio(white_text, background_rgb)

    return {
        "dominant": rgb_to_hex(*dom_rgb),
        "accent": rgb_to_hex(*accent_rgb),
        "secondary": rgb_to_hex(*secondary_rgb),
        "background": rgb_to_hex(*background_rgb),
        "text": "#ffffff",
        "contrast_ratio": round(cr, 2),
        "bg_lightness": round(bg_l, 3),
        "accent_lightness": round(acc_l, 3),
    }

def get_palette_for_media_file(file_path: str, fallback_accent: str = "#38bdf8") -> dict:
    """Resolve an audio/image file path, extract artwork if needed, and return the palette with caching."""
    if not file_path:
        return fallback_palette(fallback_accent)

    norm_path = os.path.abspath(os.path.expanduser(file_path))
    if not os.path.isfile(norm_path):
        return fallback_palette(fallback_accent)

    try:
        mtime = int(os.path.getmtime(norm_path))
    except OSError:
        mtime = 0

    cache_key = hashlib.sha1(f"{norm_path}:{mtime}:{fallback_accent}".encode("utf-8")).hexdigest()
    if cache_key in _PALETTE_CACHE:
        return _PALETTE_CACHE[cache_key]

    target_image_path = norm_path
    ext = os.path.splitext(norm_path)[1].lower()

    # If audio file, extract embedded artwork
    if ext in (".mp3", ".m4a", ".flac", ".ogg", ".opus", ".wav", ".aac", ".wma"):
        try:
            from media_downloader import extract_embedded_art
            art_path = extract_embedded_art(norm_path)
            if art_path and os.path.isfile(art_path):
                target_image_path = art_path
            else:
                res = fallback_palette(fallback_accent)
                _PALETTE_CACHE[cache_key] = res
                return res
        except Exception:
            res = fallback_palette(fallback_accent)
            _PALETTE_CACHE[cache_key] = res
            return res

    try:
        with Image.open(target_image_path) as im:
            palette = extract_palette_from_pil(im, fallback_accent)
            _PALETTE_CACHE[cache_key] = palette
            return palette
    except Exception:
        res = fallback_palette(fallback_accent)
        _PALETTE_CACHE[cache_key] = res
        return res
