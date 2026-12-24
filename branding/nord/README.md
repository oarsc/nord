# Nord brand assets

Generated brand assets for the Floorp → Nord rebranding, produced from
[`source/nord-icono.svg`](source/nord-icono.svg) (the white icon variant
supplied in `/home/oar/Downloads/nord-icono-white2.svg`, SHA-256
`da94ef03f56cf44998fb7f136f71992ba954e5e8822546aaaa3162c4b2c6c8a0`).

This folder is the single source for the logo, favicon, icon set and installer
icons. Nothing here is wired into the application or Runtime yet; later phases
replace the existing Floorp assets and patch the Runtime using these files.

## Design

The source asset is an icon only (no text). The horizontal lockup adds the
word **Nord** in the repository's bundled Inter variable font (OFL; see
`libs/ui/fonts/provenance.json`), weight 700, converted to outlines by
[`source/textpath.c`](source/textpath.c). The delivered SVGs therefore do not
depend on an installed font.

Layout mirrors the replaced Floorp wordmark (`2540×777` canvas):

| Property | Value |
| --- | --- |
| Canvas | `2200×777` (`aspect ≈ 2.831`) |
| Icon box | 735 px tall, visible x `42..802.1`, y `21..756` (source bounds scaled uniformly) |
| Text | Inter `wght=700`, 476 px, ink x `1081.1..2158.1`, baseline y `561.62` |
| Icon/text gap | 279 px (same as Floorp) |
| Margins | top/bottom 21 px, left/right 42 px |
| Text color on dark backgrounds | `#f4f9fd` |
| Text color on light backgrounds | `#2e3944` |
| Icon colors | unchanged from the source SVG |

"Naming": `Nord_Logo_B_Dark.svg` is the variant for **dark backgrounds**
(light text), `Nord_Logo_B_Light.svg` is for **light backgrounds** (dark
text), mirroring the existing `Floorp_Logo_B_{Dark,Light}.svg` naming.

The source icon is used as-is for favicons, app icons, `.ico` and `.icns`
(no background plate or corner mask; its transparent corners are part of the
asset).

## Outputs

| Path | Contents | Destination |
| --- | --- | --- |
| `logos/Nord_Logo_B_Dark.svg` | Horizontal lockup, light text for dark backgrounds | `libs/ui/assets/Nord_Logo_B_Dark.svg` |
| `logos/Nord_Logo_B_Light.svg` | Horizontal lockup, dark text for light backgrounds | `libs/ui/assets/Nord_Logo_B_Light.svg` |
| `favicon/favicon.svg` | Icon favicon (`viewBox 0 0 360 360`) | newtab/settings favicons and `public/favicon.svg` of notes, profile-manager and stub installer |
| `gecko/icon{16,22,24,32,48,64,128,192,256,512}.png` | Icon PNG set, transparent background | `chrome://branding/content/` (Runtime uses 16/32/48/64/128) |
| `gecko/about-logo.png` / `about-logo@2x.png` | 192 / 384 px | `chrome://branding/content/` |
| `gecko/about-logo-private.png` / `about-logo-private@2x.png` | 192 / 384 px | `chrome://branding/content/` |
| `gecko/about-logo.svg` | Square icon SVG (`viewBox 0 0 360 360`) | `chrome://branding/content/about-logo.svg` |
| `gecko/about.png` | 300×236 about card | `chrome://branding/content/about.png` |
| `gecko/about-wordmark.svg` | Text-only "Nord" (`1099×490`), `fill="context-fill #f4f9fd"` for `-moz-context-properties: fill` | `chrome://branding/content/about-wordmark.svg` |
| `gecko/firefox-wordmark.svg` | Text-only "Nord" (`1099×490`), `fill="context-fill #2e3944"` | `chrome://branding/content/firefox-wordmark.svg` |
| `gecko/background.png` | 1280×640 about-dialog background | `chrome://branding/content/floorp-background.png` (runtime filename) |
| `gecko/pb-toolbar-icon.ico` | Multi-size icon | `chrome://branding/content/floorp-pb-toolbar-icon.ico` (runtime filename) |
| `app/icon.ico` | Multi-size Windows icon: 16/24/32/48/64/128/256 | Windows app icon (Runtime) |
| `app/icon.icns` | macOS icon: `icp4`, `ic11`, `icp5`, `ic12`, `ic07`, `ic13`, `ic08`, `ic14`, `ic09`, `ic10` | macOS app icon (Runtime) |
| `app/icon.png` | 1024 px icon | `static/installers/stub-win64-installer/src/assets/installer.png` |
| `app/tauri/*` | `icon.ico`, `icon.icns`, `icon.png` (512), `32x32.png`, `128x128.png`, `128x128@2x.png`, `Square*Logo.png`, `StoreLogo.png` | `static/installers/stub-win64-installer/src-tauri/icons/` |
| `previews/wordmark-{dark,light}.png` | Lockup on representative backgrounds | review only |
| `previews/icon-sizes-{light,dark}.png` | 16/32/64/128 px icon preview | review only |
| `SHA256SUMS` | SHA-256 of every generated file | integrity check |

## Regenerate

```sh
python3 branding/nord/generate.py
(cd branding/nord && sha256sum -c SHA256SUMS)
```

Requirements (Linux): `python3`, `gcc`, `pkg-config` with `pangocairo`
development headers, `woff2_decompress`, `rsvg-convert`, and optionally
`magick` (ImageMagick 7) for the preview images. The generator compiles
`source/textpath.c` and decompresses `libs/ui/fonts/e4af272ccee01ff0-s.p.woff2`
(Inter Latin subset) into a temporary directory; no system font is required.

## Runtime application

`tools/src/initializer.ts` extracts the Floorp-built Runtime base under its
original `floorp` layout while validating it, then transforms the generated
tree to the product layout: `_dist/bin/nord`, `nord-bin` (Linux), `nord.exe`
(Windows), `Nord.app` (macOS) with `Contents/MacOS/nord`. Existing internal
bundle identifiers remain compatible (`app.floorp.Floorp` /
`app.floorp.FloorpDaylight`).

`tools/src/branding.ts` applies this resource-level branding to the unpacked
artifact: `feles-build dev/test/stage` run it after initialization and
`feles-build build --phase after-mach` runs it for the packaging workflow. It
can also be invoked directly:

```sh
deno run -A tools/src/branding.ts [--root <runtime-root>]
```

It copies the `gecko/` assets into `chrome://branding/content/` (mapping
`background.png` to `floorp-background.png` and `pb-toolbar-icon.ico` to
`floorp-pb-toolbar-icon.ico`), writes the en-US `brand.properties`,
`brand.dtd` and `brand.ftl` files, updates `updater.ini`, and sets
`[App] Name=Nord` in `application.ini`.

The Floorp Runtime Fluent transform rewrites literal `Firefox` to `Floorp` and
`Mozilla` to `Ablaze` in formatted text. For `en-GB`, the Mozilla language pack
therefore still rendered `Floorp` even with Nord's `en-US` files. `locales/en-GB/`
holds the affected Fluent resources with visible literal `Firefox` values
replaced by `Nord`; `branding.ts` copies them to `browser/nord-l10n/en-GB/` and
generates that locale's `brand.ftl`. `NordLocaleOverrides.sys.mts` registers
this directory as a shadow source after the active `en-GB` language pack, inside
its metasource, so the overrides win without mutating the signed language pack.

## Firefox source branding

`branding/nord/generate_source.py` builds the source branding trees under
`static/gecko/branding/floorp-official` and `floorp-daylight` from the Runtime
base branding directory and these Nord assets. Their `configure.sh` sets
`MOZ_APP_DISPLAYNAME`/`MOZ_APP_NAME`/`MOZ_APP_VENDOR`/`MOZ_APP_PROFILE`/
`MOZ_APP_REMOTINGNAME` to Nord while preserving the existing macOS bundle
identifiers. `MOZ_APP_PROFILE` makes new builds store profiles under Nord's
user data directory (`~/.config/nord` on Linux, `~/.config/nord-daylight` for
Daylight). The packaging workflow uses these trees to produce generated Nord
executable, app bundle, installer, package and release asset names; the
downloaded Floorp Runtime archives and their internal `floorp-*` input names
remain unchanged.

The locked Floorp Runtime still has `Floorp` compiled into its application
data, which the source branding cannot change. `tools/src/branding.ts` therefore
installs a small Linux launcher at `<runtime>/nord` (in front of `nord-bin`)
for development artifacts that sets `MOZ_APP_DATA` and `MOZ_LOCAL_APP_DATA` to
`~/.config/nord` and `~/.cache/nord` when unset. Dev browser launches apply the
same defaults directly through `tools/src/profile_location.ts`.

```sh
python3 branding/nord/generate_source.py \
  --base /path/to/Floorp-Runtime/.github/assets/branding
```

## Pending decision

`static/gecko/custom-app-icons/` currently ships 30 color variants
(`floorp-*.png`, 1024×1024) for the Windows browser-icon picker. Regenerate
them with the Nord glyph or reduce the set — still pending.
