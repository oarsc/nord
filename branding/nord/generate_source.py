#!/usr/bin/env python3
"""Generate the Firefox source branding trees from the Floorp Runtime base.

The generated trees live under ``static/gecko/branding/`` and keep the existing
directory names (``floorp-official`` and ``floorp-daylight``) because the
packaging workflow and Runtime patches select them by those names. Their
visible product identity, executable name, installer metadata and icons are
Nord.

Usage:
  python3 branding/nord/generate_source.py --base <runtime/.github/assets/branding>
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
DEFAULT_OUTPUT = REPO / "static" / "gecko" / "branding"
NORD = "Nord"
NORD_DAYLIGHT = "Nord Daylight"


def run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def render_svg(svg: str, *, width: int, height: int, out: Path) -> None:
    with tempfile.TemporaryDirectory(prefix="nord-source-brand-") as tmp:
        svg_path = Path(tmp) / "input.svg"
        svg_path.write_text(svg, encoding="utf-8")
        run(
            [
                "rsvg-convert",
                "-w",
                str(width),
                "-h",
                str(height),
                "-o",
                str(out),
                str(svg_path),
            ]
        )


def write_bmp(png: Path, out: Path, *, flop: bool = False) -> None:
    args = ["magick", str(png)]
    if flop:
        args.append("-flop")
    args.extend([f"BMP3:{out}"])
    run(args)


def brand_texts(name: str, daylight: bool) -> dict[str, str]:
    short_name = NORD_DAYLIGHT if daylight else NORD
    return {
        "properties": "\n".join(
            [
                f"brandShorterName={NORD}",
                f"brandShortName={short_name}",
                f"brandFullName={short_name}",
                f"vendorShortName={NORD}",
                "",
            ]
        ),
        "dtd": (
            "<!-- This Source Code Form is subject to the terms of the Mozilla Public\n"
            "   - License, v. 2.0. If a copy of the MPL was not distributed with this\n"
            "   - file, You can obtain one at http://mozilla.org/MPL/2.0/. -->\n\n"
            f'<!ENTITY  brandShortName        "{short_name}">\n'
        ),
        "ftl": (
            f"-brand-shorter-name = {NORD}\n"
            f"-brand-short-name = {short_name}\n"
            f"-brand-shortcut-name = {short_name}\n"
            f"-brand-full-name = {short_name}\n"
            f"-brand-product-name = {NORD}\n"
            f"-vendor-short-name = {NORD}\n"
            f"trademarkInfo = {short_name} is an independent fork of Floorp Browser and is not affiliated with Ablaze.\n"
        ),
    }


def polygons(source_svg: str) -> str:
    items = re.findall(r"<polygon[^>]*/>", source_svg)
    if not items:
        raise RuntimeError("no icon polygons found in source SVG")
    return "\n".join(items)


def make_background_svg(polygon_block: str, width: int, height: int) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}">\n'
        "  <defs>\n"
        '    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">\n'
        '      <stop offset="0" stop-color="#0a1520"/>\n'
        '      <stop offset="0.55" stop-color="#132536"/>\n'
        '      <stop offset="1" stop-color="#0d1a27"/>\n'
        "    </linearGradient>\n"
        '    <radialGradient id="glow" cx="0.76" cy="0.35" r="0.7">\n'
        '      <stop offset="0" stop-color="#57a0ce" stop-opacity="0.28"/>\n'
        '      <stop offset="1" stop-color="#57a0ce" stop-opacity="0"/>\n'
        "    </radialGradient>\n"
        "  </defs>\n"
        f'  <rect width="{width}" height="{height}" fill="url(#bg)"/>\n'
        f'  <rect width="{width}" height="{height}" fill="url(#glow)"/>\n'
        f'  <g opacity="0.14" transform="translate({width * 0.45:.1f} {-height * 0.25:.1f}) '
        f'scale({min(width, height) / 380:.3f})">\n'
        f"{polygon_block}\n"
        "  </g>\n"
        f'  <g opacity="0.07" transform="translate({-width * 0.12:.1f} {height * 0.55:.1f}) '
        f'scale({min(width, height) / 520:.3f})">\n'
        f"{polygon_block}\n"
        "  </g>\n"
        "</svg>\n"
    )


def make_watermark_svg(polygon_block: str) -> str:
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314" '
        'viewBox="0 0 164 314">\n'
        "  <defs>\n"
        '    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">\n'
        '      <stop offset="0" stop-color="#0a1520"/>\n'
        '      <stop offset="1" stop-color="#17293a"/>\n'
        "    </linearGradient>\n"
        "  </defs>\n"
        '  <rect width="164" height="314" fill="url(#bg)"/>\n'
        '  <g opacity="0.22" transform="translate(18 34) scale(0.36)">\n'
        f"{polygon_block}\n"
        "  </g>\n"
        "</svg>\n"
    )


def copy_src(src: Path, dest: Path) -> None:
    if src.resolve() == dest.resolve():
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dest)


def build_flavor(base: Path, output: Path, daylight: bool) -> None:
    name = NORD_DAYLIGHT if daylight else NORD
    base_flavor = base / ("floorp-daylight" if daylight else "floorp-official")
    dest = output / ("floorp-daylight" if daylight else "floorp-official")
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(base_flavor, dest, symlinks=True)

    app_ico = ROOT / "app" / "icon.ico"
    app_icns = ROOT / "app" / "icon.icns"
    app_png = ROOT / "app" / "icon.png"
    gecko = ROOT / "gecko"
    favicon = ROOT / "favicon" / "favicon.svg"

    # Product naming and installer metadata.
    profile_name = name.replace(" ", "-")
    (dest / "configure.sh").write_text(
        "# This Source Code Form is subject to the terms of the Mozilla Public\n"
        "# License, v. 2.0. If a copy of the MPL was not distributed with this\n"
        "# file, You can obtain one at http://mozilla.org/MPL/2.0/.\n\n"
        f'MOZ_APP_DISPLAYNAME="{name}"\n'
        f"MOZ_MACBUNDLE_ID={'FloorpDaylight' if daylight else 'Floorp'}\n"
        'MOZ_APP_NAME="nord"\n'
        f'MOZ_APP_VENDOR="{NORD}"\n'
        f'MOZ_APP_PROFILE="{profile_name}"\n'
        f'MOZ_APP_REMOTINGNAME="{"nord-daylight" if daylight else "nord"}"\n',
        encoding="utf-8",
    )

    nsi_path = dest / "branding.nsi"
    nsi = nsi_path.read_text(encoding="utf-8")
    nsi = re.sub(
        r'^!define BrandFullNameInternal ".*"$',
        f'!define BrandFullNameInternal "{name}"',
        nsi,
        flags=re.M,
    )
    nsi = re.sub(
        r'^!define BrandFullName\s+".*"$',
        f'!define BrandFullName         "{name}"',
        nsi,
        flags=re.M,
    )
    nsi = re.sub(
        r'^!define CompanyName\s+".*"$',
        f'!define CompanyName           "{NORD}"',
        nsi,
        flags=re.M,
    )
    nsi = re.sub(
        r'^!define BrandUninstallPublisher ".*"$',
        f'!define BrandUninstallPublisher "{NORD}"',
        nsi,
        flags=re.M,
    )
    nsi = nsi.replace(
        "floorp-win64.installer.exe",
        "nord-windows-x86_64.installer.exe",
    )
    nsi_path.write_text(nsi, encoding="utf-8")

    locale = dest / "locales" / "en-US"
    locale.mkdir(parents=True, exist_ok=True)
    texts = brand_texts(name, daylight)
    (locale / "brand.properties").write_text(texts["properties"], encoding="utf-8")
    (locale / "brand.dtd").write_text(texts["dtd"], encoding="utf-8")
    (locale / "brand.ftl").write_text(texts["ftl"], encoding="utf-8")

    # Runtime content assets.
    content = dest / "content"
    content.mkdir(parents=True, exist_ok=True)
    for src, dst in (
        ("about-logo.png", "about-logo.png"),
        ("about-logo@2x.png", "about-logo@2x.png"),
        ("about-logo-private.png", "about-logo-private.png"),
        ("about-logo-private@2x.png", "about-logo-private@2x.png"),
        ("about-logo.svg", "about-logo.svg"),
        ("about.png", "about.png"),
        ("about-wordmark.svg", "about-wordmark.svg"),
        ("about-wordmark.svg", "firefox-wordmark-white.svg"),
        ("firefox-wordmark.svg", "firefox-wordmark.svg"),
        ("background.png", "floorp-background.png"),
        ("pb-toolbar-icon.ico", "floorp-pb-toolbar-icon.ico"),
        ("icon16.png", "icon16.png"),
        ("icon32.png", "icon32.png"),
        ("icon48.png", "icon48.png"),
        ("icon64.png", "icon64.png"),
        ("icon128.png", "icon128.png"),
    ):
        copy_src(gecko / src, content / dst)

    css_path = content / "aboutDialog.css"
    css = css_path.read_text(encoding="utf-8")
    css = re.sub(
        r"background-color:\s*#[0-9a-fA-F]+;",
        "background-color: #0f1a26;",
        css,
        count=1,
    )
    css_path.write_text(css, encoding="utf-8")

    # Application/window icons.
    for filename, size in (
        ("default16.png", 16),
        ("default22.png", 22),
        ("default24.png", 24),
        ("default32.png", 32),
        ("default48.png", 48),
        ("default64.png", 64),
        ("default128.png", 128),
        ("default256.png", 256),
    ):
        render_svg(favicon.read_text(encoding="utf-8"), width=size, height=size, out=dest / filename)
    for filename in ("firefox.ico", "firefox64.ico", "pbmode.ico"):
        copy_src(app_ico, dest / filename)
    copy_src(app_icns, dest / "firefox.icns")
    copy_src(app_icns, dest / "disk.icns")

    # Windows tiles and macOS installer artwork.
    for filename, size in (
        ("VisualElements_150.png", 150),
        ("PrivateBrowsing_150.png", 150),
        ("VisualElements_70.png", 70),
        ("PrivateBrowsing_70.png", 70),
    ):
        render_svg(favicon.read_text(encoding="utf-8"), width=size, height=size, out=dest / filename)

    polygon_block = polygons((ROOT / "source" / "nord-icono.svg").read_text(encoding="utf-8"))
    render_svg(
        make_background_svg(polygon_block, 1152, 768),
        width=1152,
        height=768,
        out=dest / "background.png",
    )

    bgstub_png = dest / "_bgstub.png"
    render_svg(
        make_background_svg(polygon_block, 1344, 822),
        width=1344,
        height=822,
        out=bgstub_png,
    )
    (dest / "stubinstaller").mkdir(parents=True, exist_ok=True)
    run(
        [
            "magick",
            str(bgstub_png),
            "-quality",
            "88",
            str(dest / "stubinstaller" / "bgstub.jpg"),
        ]
    )
    bgstub_png.unlink()

    with tempfile.TemporaryDirectory(prefix="nord-source-brand-") as tmp_name:
        tmp = Path(tmp_name)
        wordmark_png = tmp / "wordmark.png"
        run(
            [
                "rsvg-convert",
                "-h",
                "37",
                "-o",
                str(wordmark_png),
                str(ROOT / "logos" / "Nord_Logo_B_Light.svg"),
            ]
        )
        header_png = tmp / "header.png"
        run(
            [
                "magick",
                "-size",
                "150x57",
                "xc:white",
                str(wordmark_png),
                "-gravity",
                "center",
                "-composite",
                str(header_png),
            ]
        )
        write_bmp(header_png, dest / "wizHeader.bmp")
        write_bmp(header_png, dest / "wizHeaderRTL.bmp", flop=True)

    watermark_png = dest / "_watermark.png"
    render_svg(
        make_watermark_svg(polygon_block),
        width=164,
        height=314,
        out=watermark_png,
    )
    write_bmp(watermark_png, dest / "wizWatermark.bmp")
    watermark_png.unlink()

    # Update MSIX tiles with the new icon.
    msix = dest / "msix" / "Assets"
    if msix.is_dir():
        msix_sizes = {
            "Document44x44.png": 44,
            "LargeTile.scale-200.png": 620,
            "SmallTile.scale-200.png": 142,
            "Square150x150Logo.scale-200.png": 300,
            "Square44x44Logo.altform-lightunplated_targetsize-256.png": 256,
            "Square44x44Logo.altform-unplated_targetsize-256.png": 256,
            "Square44x44Logo.scale-200.png": 88,
            "Square44x44Logo.targetsize-256.png": 256,
            "StoreLogo.scale-200.png": 100,
        }
        for path in msix.iterdir():
            if path.suffix.lower() != ".png":
                continue
            if path.name == "Wide310x150Logo.scale-200.png":
                tile = path.with_suffix(".tmp.png")
                run(
                    [
                        "magick",
                        "-size",
                        "620x300",
                        "xc:none",
                        "(",
                        str(app_png),
                        "-resize",
                        "240x240",
                        ")",
                        "-gravity",
                        "center",
                        "-composite",
                        str(tile),
                    ]
                )
                tile.replace(path)
                continue
            size = msix_sizes.get(path.name)
            if size is not None:
                render_svg(
                    favicon.read_text(encoding="utf-8"),
                    width=size,
                    height=size,
                    out=path,
                )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    for tool in ("rsvg-convert", "magick"):
        if shutil.which(tool) is None:
            raise SystemExit(f"missing required tool: {tool}")
    output = args.output
    output.mkdir(parents=True, exist_ok=True)
    build_flavor(args.base, output, daylight=False)
    build_flavor(args.base, output, daylight=True)
    print(f"Generated source branding under {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
