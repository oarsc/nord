#!/usr/bin/env python3
"""Generate the Nord brand assets from source/nord-icono.svg.

Prerequisites (Linux development environment):
  - python3
  - gcc, pkg-config and the pango/cairo development headers (pangocairo)
  - woff2_decompress (woff2-tools)
  - rsvg-convert (librsvg)
  - magick (ImageMagick 7), only for the preview sheets

The "Nord" lettering uses the repository's bundled Inter variable font (OFL),
decompressed from libs/ui/fonts and converted to outlines by source/textpath.c,
so the delivered SVG files do not depend on an installed font.
"""

from __future__ import annotations

import hashlib
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent  # branding/nord
REPO = ROOT.parents[1]
SOURCE_ICON = ROOT / "source" / "nord-icono.svg"
TEXTPATH_C = ROOT / "source" / "textpath.c"
INTER_WOFF2 = REPO / "libs" / "ui" / "fonts" / "e4af272ccee01ff0-s.p.woff2"

WORDMARK_TEXT = "Nord"
FONT_FAMILY = "Inter"
FONT_WEIGHT = 700
FONT_VARIATIONS = "wght=700"
FONT_SIZE_PX = 476.0

# Layout mirrors the replaced Floorp wordmark canvas (2540x777): 777 px tall
# canvas, icon 735 px tall starting at y=21, text cap height ~346 px with its
# baseline at 561.62, same icon/text gap (279 px) and a 42 px right margin.
CANVAS_HEIGHT = 777
ICON_HEIGHT = 735.0
ICON_TOP = 21.0
ICON_LEFT = 42.0
TEXT_BASELINE = 561.62
ICON_TEXT_GAP = 279.0
RIGHT_MARGIN = 42.0

TEXT_COLOR_FOR_DARK_BACKGROUNDS = "#f4f9fd"
TEXT_COLOR_FOR_LIGHT_BACKGROUNDS = "#2e3944"

PNG_SIZES = (16, 22, 24, 32, 48, 64, 128, 192, 256, 512)
ICO_SIZES = (16, 24, 32, 48, 64, 128, 256)
# Matches the entry set of the existing stub installer icon.icns.
ICNS_ENTRIES = (
    ("icp4", 16),
    ("ic11", 32),
    ("icp5", 32),
    ("ic12", 64),
    ("ic07", 128),
    ("ic13", 256),
    ("ic08", 256),
    ("ic14", 512),
    ("ic09", 512),
    ("ic10", 1024),
)
# Mirrors static/installers/stub-win64-installer/src-tauri/icons/.
TAURI_PNG_ICONS = (
    ("32x32.png", 32),
    ("128x128.png", 128),
    ("128x128@2x.png", 256),
    ("icon.png", 512),
    ("Square30x30Logo.png", 30),
    ("Square44x44Logo.png", 44),
    ("Square71x71Logo.png", 71),
    ("Square89x89Logo.png", 89),
    ("Square107x107Logo.png", 107),
    ("Square142x142Logo.png", 142),
    ("Square150x150Logo.png", 150),
    ("Square284x284Logo.png", 284),
    ("Square310x310Logo.png", 310),
    ("StoreLogo.png", 50),
)


def run(
    cmd: list[str],
    *,
    env: dict[str, str] | None = None,
    cwd: Path | None = None,
    capture: bool = False,
) -> str | None:
    result = subprocess.run(
        cmd,
        env=env,
        cwd=cwd,
        check=True,
        text=True,
        stdout=subprocess.PIPE if capture else None,
    )
    return result.stdout if capture else None


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parse_polygons(svg_text: str) -> list[str]:
    polygons = re.findall(r"<polygon[^>]*/>", svg_text)
    if len(polygons) != 7:
        raise ValueError(f"expected 7 polygons in source icon, found {len(polygons)}")
    return polygons


def polygon_points(polygons: list[str]) -> list[tuple[float, float]]:
    points: list[tuple[float, float]] = []
    for polygon in polygons:
        match = re.search(r'points="([^"]+)"', polygon)
        if not match:
            raise ValueError(f"polygon without points: {polygon}")
        for pair in match.group(1).split():
            x, y = pair.split(",")
            points.append((float(x), float(y)))
    return points


def build_text_path(tmp: Path) -> tuple[str, float, tuple[float, float, float, float]]:
    cflags = run(["pkg-config", "--cflags", "--libs", "pangocairo"], capture=True)
    assert cflags is not None
    textpath_bin = tmp / "textpath"
    run(["gcc", "-O2", str(TEXTPATH_C), "-o", str(textpath_bin), *cflags.split()])

    fonts_dir = tmp / "fonts"
    fonts_dir.mkdir()
    shutil.copyfile(INTER_WOFF2, fonts_dir / "inter.woff2")
    run(["woff2_decompress", "inter.woff2"], cwd=fonts_dir)
    ttf = fonts_dir / "inter.ttf"
    if not ttf.exists():
        raise RuntimeError(f"woff2_decompress did not produce {ttf}")

    font_conf = tmp / "fonts.conf"
    font_conf.write_text(
        '<?xml version="1.0"?>\n'
        '<!DOCTYPE fontconfig SYSTEM "fonts.dtd">\n'
        "<fontconfig>\n"
        f"  <dir>{fonts_dir}</dir>\n"
        f"  <cachedir>{tmp / 'fc-cache'}</cachedir>\n"
        "</fontconfig>\n",
        encoding="utf-8",
    )
    env = dict(os.environ) | {"FONTCONFIG_FILE": str(font_conf)}
    run(["fc-cache", "-f"], env=env)
    result = subprocess.run(
        [
            str(textpath_bin),
            WORDMARK_TEXT,
            FONT_FAMILY,
            str(FONT_WEIGHT),
            str(FONT_SIZE_PX),
            FONT_VARIATIONS,
        ],
        env=env,
        check=True,
        text=True,
        capture_output=True,
    )

    path_d = result.stdout.strip()
    baseline: float | None = None
    ink: tuple[float, float, float, float] | None = None
    for line in result.stderr.splitlines():
        if line.startswith("BASELINE "):
            baseline = float(line.split()[1])
        elif line.startswith("INK "):
            values = [float(value) for value in line.split()[1:5]]
            ink = (values[0], values[1], values[2], values[3])
    if baseline is None or ink is None:
        raise RuntimeError(f"unexpected textpath output: {result.stderr!r}")
    return path_d, baseline, ink


def build_wordmark_svg(
    polygons: list[str],
    canvas_width: int,
    icon_transform: str,
    text_transform: str,
    text_path: str,
    *,
    text_fill: str,
) -> str:
    icon_block = "\n".join("    " + polygon for polygon in polygons)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{canvas_width}" '
        f'height="{CANVAS_HEIGHT}" viewBox="0 0 {canvas_width} {CANVAS_HEIGHT}">\n'
        f'  <g transform="{icon_transform}">\n'
        f"{icon_block}\n"
        "  </g>\n"
        f'  <path transform="{text_transform}" fill="{text_fill}" d="{text_path}"/>\n'
        "</svg>\n"
    )


def render_png(svg_path: Path, output_path: Path, size: int) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    run(
        [
            "rsvg-convert",
            "-w",
            str(size),
            "-h",
            str(size),
            "-o",
            str(output_path),
            str(svg_path),
        ]
    )


def write_ico(path: Path, images: list[tuple[int, bytes]]) -> None:
    images = sorted(images, key=lambda item: item[0])
    header = struct.pack("<HHH", 0, 1, len(images))
    entries = b""
    data = b""
    offset = 6 + 16 * len(images)
    for size, png in images:
        dimension = 0 if size >= 256 else size
        entries += struct.pack(
            "<BBBBHHII", dimension, dimension, 0, 0, 1, 32, len(png), offset
        )
        data += png
        offset += len(png)
    path.write_bytes(header + entries + data)


def write_icns(path: Path, entries: list[tuple[str, bytes]]) -> None:
    body = b"".join(
        entry_type.encode("ascii") + struct.pack(">I", len(png) + 8) + png
        for entry_type, png in entries
    )
    path.write_bytes(b"icns" + struct.pack(">I", len(body) + 8) + body)


def main() -> int:
    if not SOURCE_ICON.exists():
        print(f"missing source icon: {SOURCE_ICON}", file=sys.stderr)
        return 1
    if not INTER_WOFF2.exists():
        print(f"missing Inter font subset: {INTER_WOFF2}", file=sys.stderr)
        return 1
    for tool in ("gcc", "pkg-config", "woff2_decompress", "rsvg-convert"):
        if shutil.which(tool) is None:
            print(f"missing required tool: {tool}", file=sys.stderr)
            return 1

    source_text = SOURCE_ICON.read_text(encoding="utf-8")
    polygons = parse_polygons(source_text)
    points = polygon_points(polygons)
    min_x = min(x for x, _ in points)
    max_x = max(x for x, _ in points)
    min_y = min(y for _, y in points)
    max_y = max(y for _, y in points)
    visible_width = max_x - min_x
    visible_height = max_y - min_y
    icon_scale = ICON_HEIGHT / visible_height
    icon_translate_x = ICON_LEFT - min_x * icon_scale
    icon_translate_y = ICON_TOP - min_y * icon_scale
    icon_transform = (
        f"translate({icon_translate_x:.3f} {icon_translate_y:.3f}) "
        f"scale({icon_scale:.6f})"
    )
    icon_right = ICON_LEFT + visible_width * icon_scale

    for directory in ("logos", "favicon", "gecko", "app/tauri", "previews"):
        (ROOT / directory).mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="nord-branding-") as tmp_name:
        tmp = Path(tmp_name)
        text_path, baseline, (ink_x, ink_y, ink_w, ink_h) = build_text_path(tmp)
        print(
            f"text ink: x={ink_x:.1f} y={ink_y:.1f} w={ink_w:.1f} h={ink_h:.1f} "
            f"baseline={baseline:.1f}"
        )

        text_left = icon_right + ICON_TEXT_GAP
        text_translate_x = text_left - ink_x
        text_translate_y = TEXT_BASELINE - baseline
        text_transform = f"translate({text_translate_x:.2f} {text_translate_y:.2f})"
        canvas_width = int(round(text_left + ink_w + RIGHT_MARGIN))
        print(
            f"canvas: {canvas_width}x{CANVAS_HEIGHT} "
            f"(icon x {ICON_LEFT:.1f}..{icon_right:.1f}, "
            f"text x {text_left:.1f}..{text_left + ink_w:.1f})"
        )

        wordmark_for_dark = build_wordmark_svg(
            polygons,
            canvas_width,
            icon_transform,
            text_transform,
            text_path,
            text_fill=TEXT_COLOR_FOR_DARK_BACKGROUNDS,
        )
        wordmark_for_light = build_wordmark_svg(
            polygons,
            canvas_width,
            icon_transform,
            text_transform,
            text_path,
            text_fill=TEXT_COLOR_FOR_LIGHT_BACKGROUNDS,
        )
        (ROOT / "logos" / "Nord_Logo_B_Dark.svg").write_text(
            wordmark_for_dark, encoding="utf-8"
        )
        (ROOT / "logos" / "Nord_Logo_B_Light.svg").write_text(
            wordmark_for_light, encoding="utf-8"
        )

        # Text-only wordmark for chrome surfaces. Both replace the runtime's
        # Floorp text wordmarks and keep Gecko's context-fill fallback syntax:
        #   - about-wordmark.svg sits on the dark about dialog.
        #   - firefox-wordmark.svg sits next to about-logo.png on the new tab
        #     page and private browsing surfaces, so the icon is not duplicated.
        text_only_width = int(round(ink_w + 2 * 11))
        text_wordmark_height = 490
        text_only_transform = (
            f"translate({11 - ink_x:.2f} "
            f"{(text_wordmark_height - ink_h) / 2 - ink_y:.2f})"
        )

        def text_only_wordmark(fill: str) -> str:
            return (
                f'<svg xmlns="http://www.w3.org/2000/svg" width="{text_only_width}" '
                f'height="{text_wordmark_height}" '
                f'viewBox="0 0 {text_only_width} {text_wordmark_height}">\n'
                f'  <path transform="{text_only_transform}" '
                f'fill="{fill}" d="{text_path}"/>\n'
                "</svg>\n"
            )

        (ROOT / "gecko" / "about-wordmark.svg").write_text(
            text_only_wordmark(
                f"context-fill {TEXT_COLOR_FOR_DARK_BACKGROUNDS}"
            ),
            encoding="utf-8",
        )
        (ROOT / "gecko" / "firefox-wordmark.svg").write_text(
            text_only_wordmark(
                f"context-fill {TEXT_COLOR_FOR_LIGHT_BACKGROUNDS}"
            ),
            encoding="utf-8",
        )

        favicon = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" '
            'viewBox="0 0 360 360" role="img" aria-label="Nord">\n'
            "  <title>Nord</title>\n"
            + "\n".join(f"  {polygon}" for polygon in polygons)
            + "\n</svg>\n"
        )
        favicon_path = ROOT / "favicon" / "favicon.svg"
        favicon_path.write_text(favicon, encoding="utf-8")

        about_logo_svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360" '
            'role="img" aria-label="Nord">\n'
            "  <title>Nord</title>\n"
            + "\n".join(f"  {polygon}" for polygon in polygons)
            + "\n</svg>\n"
        )
        (ROOT / "gecko" / "about-logo.svg").write_text(
            about_logo_svg, encoding="utf-8"
        )

        rendered: dict[int, Path] = {}

        def get_icon_png(size: int) -> Path:
            if size not in rendered:
                png_path = tmp / f"icon-{size}.png"
                render_png(favicon_path, png_path, size)
                rendered[size] = png_path
            return rendered[size]

        for size in PNG_SIZES:
            render_png(favicon_path, ROOT / "gecko" / f"icon{size}.png", size)
        # Matches the dimensions of the Runtime's Floorp branding files.
        render_png(favicon_path, ROOT / "gecko" / "about-logo.png", 192)
        render_png(favicon_path, ROOT / "gecko" / "about-logo@2x.png", 384)
        render_png(favicon_path, ROOT / "gecko" / "about-logo-private.png", 192)
        render_png(
            favicon_path, ROOT / "gecko" / "about-logo-private@2x.png", 384
        )

        polygon_block = "\n".join(polygons)
        about_card_svg = tmp / "about-card.svg"
        about_card_svg.write_text(
            '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="236" '
            'viewBox="0 0 300 236">\n'
            "  <defs>\n"
            '    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">\n'
            '      <stop offset="0" stop-color="#0d1824"/>\n'
            '      <stop offset="0.6" stop-color="#17293a"/>\n'
            '      <stop offset="1" stop-color="#0d1a27"/>\n'
            "    </linearGradient>\n"
            "  </defs>\n"
            '  <rect width="300" height="236" fill="url(#bg)"/>\n'
            '  <g opacity="0.16" transform="translate(178 -52) scale(0.82)">\n'
            f"{polygon_block}\n"
            "  </g>\n"
            f'  <svg x="20" y="72" width="260" height="{260 * CANVAS_HEIGHT / canvas_width:.2f}" '
            f'viewBox="0 0 {canvas_width} {CANVAS_HEIGHT}">\n'
            f'    <g transform="{icon_transform}">\n'
            + "\n".join(f"      {polygon}" for polygon in polygons)
            + "\n    </g>\n"
            f'    <path transform="{text_transform}" '
            f'fill="{TEXT_COLOR_FOR_DARK_BACKGROUNDS}" d="{text_path}"/>\n'
            "  </svg>\n"
            "</svg>\n",
            encoding="utf-8",
        )
        run(
            [
                "rsvg-convert",
                "-w",
                "300",
                "-h",
                "236",
                "-o",
                str(ROOT / "gecko" / "about.png"),
                str(about_card_svg),
            ]
        )

        background_svg = tmp / "background.svg"
        background_svg.write_text(
            '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="640" '
            'viewBox="0 0 1280 640">\n'
            "  <defs>\n"
            '    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">\n'
            '      <stop offset="0" stop-color="#0a1520"/>\n'
            '      <stop offset="0.55" stop-color="#132536"/>\n'
            '      <stop offset="1" stop-color="#0d1a27"/>\n'
            "    </linearGradient>\n"
            '    <radialGradient id="glow" cx="0.74" cy="0.4" r="0.65">\n'
            '      <stop offset="0" stop-color="#57a0ce" stop-opacity="0.32"/>\n'
            '      <stop offset="1" stop-color="#57a0ce" stop-opacity="0"/>\n'
            "    </radialGradient>\n"
            "  </defs>\n"
            '  <rect width="1280" height="640" fill="url(#bg)"/>\n'
            '  <rect width="1280" height="640" fill="url(#glow)"/>\n'
            '  <g opacity="0.16" transform="translate(620 -170) scale(2.6)">\n'
            f"{polygon_block}\n"
            "  </g>\n"
            '  <g opacity="0.09" transform="translate(-260 300) scale(1.5)">\n'
            f"{polygon_block}\n"
            "  </g>\n"
            "</svg>\n",
            encoding="utf-8",
        )
        run(
            [
                "rsvg-convert",
                "-w",
                "1280",
                "-h",
                "640",
                "-o",
                str(ROOT / "gecko" / "background.png"),
                str(background_svg),
            ]
        )

        ico_images = [(size, get_icon_png(size).read_bytes()) for size in ICO_SIZES]
        icns_entries = [
            (entry_type, get_icon_png(size).read_bytes())
            for entry_type, size in ICNS_ENTRIES
        ]
        write_ico(ROOT / "app" / "icon.ico", ico_images)
        write_icns(ROOT / "app" / "icon.icns", icns_entries)
        render_png(favicon_path, ROOT / "app" / "icon.png", 1024)
        shutil.copyfile(
            ROOT / "app" / "icon.ico", ROOT / "gecko" / "pb-toolbar-icon.ico"
        )

        for filename, size in TAURI_PNG_ICONS:
            render_png(favicon_path, ROOT / "app" / "tauri" / filename, size)
        write_ico(ROOT / "app" / "tauri" / "icon.ico", ico_images)
        write_icns(ROOT / "app" / "tauri" / "icon.icns", icns_entries)

        magick = shutil.which("magick") or shutil.which("convert")
        if magick:
            dark_png = tmp / "wordmark-dark.png"
            light_png = tmp / "wordmark-light.png"
            run(
                [
                    "rsvg-convert",
                    "-w",
                    "800",
                    "-o",
                    str(dark_png),
                    str(ROOT / "logos" / "Nord_Logo_B_Dark.svg"),
                ]
            )
            run(
                [
                    "rsvg-convert",
                    "-w",
                    "800",
                    "-o",
                    str(light_png),
                    str(ROOT / "logos" / "Nord_Logo_B_Light.svg"),
                ]
            )
            run(
                [
                    magick,
                    str(dark_png),
                    "-background",
                    "#1c1b22",
                    "-flatten",
                    str(ROOT / "previews" / "wordmark-dark.png"),
                ]
            )
            run(
                [
                    magick,
                    str(light_png),
                    "-background",
                    "#ffffff",
                    "-flatten",
                    str(ROOT / "previews" / "wordmark-light.png"),
                ]
            )
            icon_sizes = [16, 32, 64, 128]
            for background, suffix in (("#ffffff", "light"), ("#1c1b22", "dark")):
                tiles = []
                for size in icon_sizes:
                    tile = tmp / f"tile-{suffix}-{size}.png"
                    run(
                        [
                            magick,
                            str(get_icon_png(size)),
                            "-background",
                            background,
                            "-flatten",
                            str(tile),
                        ]
                    )
                    tiles.append(str(tile))
                run(
                    [
                        magick,
                        "montage",
                        *tiles,
                        "-tile",
                        "4x1",
                        "-geometry",
                        "+12+12",
                        "-background",
                        background,
                        str(ROOT / "previews" / f"icon-sizes-{suffix}.png"),
                    ]
                )
        else:
            print("magick not found; skipping preview images", file=sys.stderr)

    generated = sorted(
        path
        for path in ROOT.rglob("*")
        if path.is_file()
        and path.name not in {"README.md", "generate.py", "generate_source.py", "SHA256SUMS"}
        and "source" not in path.relative_to(ROOT).parts
        and "__pycache__" not in path.relative_to(ROOT).parts
        and path.suffix != ".pyc"
    )
    checksums = [f"{sha256(path)}  {path.relative_to(ROOT).as_posix()}" for path in generated]
    (ROOT / "SHA256SUMS").write_text("\n".join(checksums) + "\n", encoding="utf-8")
    print(f"generated {len(generated)} files")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
