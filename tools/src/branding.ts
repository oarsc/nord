// SPDX-License-Identifier: MPL-2.0

import * as path from "@std/path";
import {
  BIN_DIR,
  BRANDING,
  PATHS,
  resolveMachArtifactDistDir,
} from "./defines.ts";
import { exists, Logger } from "./utils.ts";
import {
  LINUX_PROFILE_LAUNCHER_MARKER,
  linuxProfileLauncherScript,
  NORD_LINUX_WINDOW_IDENTITY,
} from "./profile_location.ts";

const logger = new Logger("branding-nord");

export const NORD_GECKO_ASSETS_DIR = path.join(
  PATHS.root,
  "branding",
  "nord",
  "gecko",
);

export const NORD_LOCALE_OVERRIDES_DIR = path.join(
  PATHS.root,
  "branding",
  "nord",
  "locales",
);

/** Locale-override files live under `browser/nord-l10n/<locale>/` (resource://app/nord-l10n/). */
export const NORD_L10N_OVERRIDES_RELATIVE = path.join("browser", "nord-l10n");

export const NORD_CONTENT_BRANDING_RELATIVE = path.join(
  "browser",
  "chrome",
  "browser",
  "content",
  "branding",
);

/**
 * Source file under `branding/nord/gecko/` -> target filename in the
 * Runtime's `chrome://branding/content/` directory. Legacy Floorp-specific
 * filenames stay in the artifact because Runtime CSS references them.
 */
export const NORD_CONTENT_ASSETS: ReadonlyArray<readonly [string, string]> = [
  ["about-logo.png", "about-logo.png"],
  ["about-logo@2x.png", "about-logo@2x.png"],
  ["about-logo-private.png", "about-logo-private.png"],
  ["about-logo-private@2x.png", "about-logo-private@2x.png"],
  ["about-logo.svg", "about-logo.svg"],
  ["about.png", "about.png"],
  ["about-wordmark.svg", "about-wordmark.svg"],
  ["firefox-wordmark.svg", "firefox-wordmark.svg"],
  ["icon16.png", "icon16.png"],
  ["icon32.png", "icon32.png"],
  ["icon48.png", "icon48.png"],
  ["icon64.png", "icon64.png"],
  ["icon128.png", "icon128.png"],
  ["background.png", "floorp-background.png"],
  ["pb-toolbar-icon.ico", "floorp-pb-toolbar-icon.ico"],
];

export interface NordBrandNames {
  shorterName: string;
  shortName: string;
  fullName: string;
  productName: string;
  vendorName: string;
  remotingName: string;
  profileName: string;
}

export const NORD_STABLE_BRAND_NAMES: NordBrandNames = {
  shorterName: "Nord",
  shortName: "Nord",
  fullName: "Nord",
  productName: "Nord",
  vendorName: "Nord",
  remotingName: "nord",
  profileName: "Nord",
};

export const NORD_DAYLIGHT_BRAND_NAMES: NordBrandNames = {
  shorterName: "Nord",
  shortName: "Nord Daylight",
  fullName: "Nord Daylight",
  productName: "Nord",
  vendorName: "Nord",
  remotingName: "nord-daylight",
  profileName: "Nord-Daylight",
};

export interface NordBrandTexts {
  properties: string;
  dtd: string;
  ftl: string;
}

export function buildNordBrandTexts(names: NordBrandNames): NordBrandTexts {
  return {
    properties: [
      `brandShorterName=${names.shorterName}`,
      `brandShortName=${names.shortName}`,
      `brandFullName=${names.fullName}`,
      `vendorShortName=${names.vendorName}`,
      "",
    ].join("\n"),
    dtd:
      `<!-- This Source Code Form is subject to the terms of the Mozilla Public
   - License, v. 2.0. If a copy of the MPL was not distributed with this
   - file, You can obtain one at http://mozilla.org/MPL/2.0/. -->

<!ENTITY  brandShortName        "${names.shortName}">
`,
    ftl: `-brand-shorter-name = ${names.shorterName}
-brand-short-name = ${names.shortName}
-brand-shortcut-name = ${names.shortName}
-brand-full-name = ${names.fullName}
-brand-product-name = ${names.productName}
-vendor-short-name = ${names.vendorName}
trademarkInfo = ${names.fullName} is an independent fork of Floorp Browser and is not affiliated with Ablaze.
`,
  };
}

export const NORD_STABLE_BRAND_TEXTS = buildNordBrandTexts(
  NORD_STABLE_BRAND_NAMES,
);

export const NORD_DAYLIGHT_BRAND_TEXTS = buildNordBrandTexts(
  NORD_DAYLIGHT_BRAND_NAMES,
);

const BRAND_TEXT_PATHS: ReadonlyArray<
  readonly [keyof NordBrandTexts, string]
> = [
  [
    "properties",
    path.join(
      "browser",
      "chrome",
      "en-US",
      "locale",
      "branding",
      "brand.properties",
    ),
  ],
  [
    "dtd",
    path.join("browser", "chrome", "en-US", "locale", "branding", "brand.dtd"),
  ],
  [
    "ftl",
    path.join("browser", "localization", "en-US", "branding", "brand.ftl"),
  ],
];

function updateToolkitBrandings(root: string): void {
  const brandingsPath = path.join(
    root,
    "localization",
    "en-US",
    "toolkit",
    "branding",
    "brandings.ftl",
  );
  if (!exists(brandingsPath)) return;
  const content = Deno.readTextFileSync(brandingsPath);
  const updated = content.replace(
    /^-firefoxlabs-brand-name\s*=.*$/m,
    "-firefoxlabs-brand-name = Nord Labs",
  );
  if (updated !== content) Deno.writeTextFileSync(brandingsPath, updated);
}

async function copyLocaleOverrides(
  root: string,
  texts: NordBrandTexts,
): Promise<void> {
  if (!exists(NORD_LOCALE_OVERRIDES_DIR)) return;

  const targetRoot = path.join(root, NORD_L10N_OVERRIDES_RELATIVE);
  const copyTree = async (sourceDir: string, targetDir: string) => {
    await Deno.mkdir(targetDir, { recursive: true });
    for await (const entry of Deno.readDir(sourceDir)) {
      const source = path.join(sourceDir, entry.name);
      const target = path.join(targetDir, entry.name);
      if (entry.isDirectory) {
        await copyTree(source, target);
      } else if (entry.isFile) {
        await Deno.copyFile(source, target);
      }
    }
  };

  for await (const localeEntry of Deno.readDir(NORD_LOCALE_OVERRIDES_DIR)) {
    if (
      !localeEntry.isDirectory ||
      !/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/.test(localeEntry.name)
    ) {
      continue;
    }
    const targetLocaleDir = path.join(targetRoot, localeEntry.name);
    try {
      await Deno.remove(targetLocaleDir, { recursive: true });
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) throw error;
    }
    await copyTree(
      path.join(NORD_LOCALE_OVERRIDES_DIR, localeEntry.name),
      targetLocaleDir,
    );
    const brandFtlPath = path.join(
      targetLocaleDir,
      "branding",
      "brand.ftl",
    );
    await Deno.mkdir(path.dirname(brandFtlPath), { recursive: true });
    await Deno.writeTextFile(brandFtlPath, texts.ftl);
  }
}

function updateUpdaterStrings(root: string, names: NordBrandNames): void {
  const updaterIni = path.join(root, "updater.ini");
  if (!exists(updaterIni)) return;
  const content = Deno.readTextFileSync(updaterIni);
  const updated = content
    .replace(/^Title=.*$/m, `Title=${names.shortName} Update`)
    .replace(
      /^Info=.*$/m,
      `Info=${names.shortName} is installing your updates and will start in a few moments…`,
    );
  if (updated !== content) Deno.writeTextFileSync(updaterIni, updated);
}

export interface BrandingRunOptions {
  /** Runtime root that contains `browser/` and `application.ini`. */
  root?: string;
  /** Resolve the packaging workflow's `obj-artifact-build-output/dist` tree. */
  isCI?: boolean;
}

async function resolveCiRoot(): Promise<string> {
  const distDir = resolveMachArtifactDistDir() ?? path.join(
    path.resolve(PATHS.root, ".."),
    "obj-artifact-build-output",
    "dist",
  );
  if (Deno.env.get("CANON_PLATFORM") === "macOS-x86_64") {
    try {
      const candidates = [
        distDir,
        path.join(distDir, "nord"),
        path.join(distDir, "noraneko"),
        path.join(distDir, "floorp"),
      ];
      for (const candidateDir of candidates) {
        try {
          for await (const entry of Deno.readDir(candidateDir)) {
            if (entry.isDirectory && entry.name.endsWith(".app")) {
              const root = path.join(
                candidateDir,
                entry.name,
                "Contents",
                "Resources",
              );
              logger.info(`Resolved macOS Runtime root: ${root}`);
              return root;
            }
          }
        } catch {
          // try next candidate directory
        }
      }
    } catch (error) {
      logger.warn(
        `Could not inspect ${distDir} for a macOS app bundle: ${
          error instanceof Error ? error.message : error
        }`,
      );
    }
  }
  return path.join(distDir, "bin");
}

function isDaylightRuntime(root: string): boolean {
  const candidates = [
    path.join(
      root,
      "browser",
      "localization",
      "en-US",
      "branding",
      "brand.ftl",
    ),
    path.join(root, "application.ini"),
  ];
  for (const candidate of candidates) {
    if (!exists(candidate)) continue;
    try {
      if (/daylight/i.test(Deno.readTextFileSync(candidate))) return true;
    } catch {
      // A missing or unreadable file just skips this hint.
    }
  }
  return false;
}

function updateApplicationIdentity(
  root: string,
  names: NordBrandNames,
): boolean {
  const applicationIni = path.join(root, "application.ini");
  if (!exists(applicationIni)) return false;

  const content = Deno.readTextFileSync(applicationIni);
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  let inAppSection = false;
  let changed = false;
  const lines = content.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      inAppSection = trimmed === "[App]";
      return line;
    }
    if (!inAppSection) return line;
    const replacements: Array<[RegExp, string]> = [
      [/^Name\s*=/, `Name=${names.shortName}`],
      [/^Vendor\s*=/, `Vendor=${names.vendorName}`],
      [/^RemotingName\s*=/, `RemotingName=${names.remotingName}`],
      [/^Profile\s*=/, `Profile=${names.profileName}`],
    ];
    for (const [pattern, updated] of replacements) {
      if (pattern.test(line)) {
        if (line !== updated) changed = true;
        return updated;
      }
    }
    return line;
  });
  if (changed) {
    Deno.writeTextFileSync(applicationIni, lines.join(newline));
  }
  return true;
}

/**
 * Install a Linux launcher in front of the Floorp-built Runtime executable so
 * the existing compiled `Floorp` application identity still stores profiles in
 * ~/.config/nord and reports Nord's window/app identity to Wayland (app_id) and
 * X11 (WM_CLASS). Newly built Runtime binaries already carry the Nord identity
 * and do not need this compatibility shim.
 */
export function ensureLinuxProfileLauncher(
  root: string,
  windowIdentity: string = NORD_LINUX_WINDOW_IDENTITY,
): boolean {
  if (Deno.build.os !== "linux") return false;

  const launcherPath = path.join(root, BRANDING.base_name);
  const binaryPath = path.join(root, `${BRANDING.base_name}-bin`);
  if (!exists(launcherPath) || !exists(binaryPath)) return false;

  const launcherInfo = Deno.lstatSync(launcherPath);
  const binaryInfo = Deno.lstatSync(binaryPath);
  if (
    !launcherInfo.isFile || launcherInfo.isSymlink ||
    !binaryInfo.isFile || binaryInfo.isSymlink
  ) {
    return false;
  }

  const current = Deno.readFileSync(launcherPath);
  const isElf = current.length >= 4 &&
    current[0] === 0x7f && current[1] === 0x45 &&
    current[2] === 0x4c && current[3] === 0x46;
  const script = linuxProfileLauncherScript(windowIdentity);
  if (!isElf) {
    const text = new TextDecoder().decode(current);
    if (!text.includes(LINUX_PROFILE_LAUNCHER_MARKER)) return false;
    if (text === script) return false;
  }

  Deno.writeTextFileSync(launcherPath, script);
  Deno.chmodSync(launcherPath, 0o755);
  return true;
}

/**
 * Apply the Nord branding layer to an unpacked Runtime artifact.
 *
 * This covers the resource-level identity that does not require a rebuilt
 * native Runtime: brand strings (properties/dtd/ftl), branding images and
 * wordmarks, the about-dialog background, updater strings and the `[App]`
 * identity fields in application.ini. Generated folder/executable/app-bundle
 * names are renamed by the initializer after extracting the Floorp Runtime
 * base, and Linux development artifacts get a launcher that redirects the
 * locked Runtime's user data directory to ~/.config/nord.
 */
export async function run(options: BrandingRunOptions = {}): Promise<void> {
  const root = options.root ??
    (options.isCI ? await resolveCiRoot() : BIN_DIR);

  if (!exists(NORD_GECKO_ASSETS_DIR)) {
    throw new Error(`Missing Nord branding assets: ${NORD_GECKO_ASSETS_DIR}`);
  }

  const contentDir = path.join(root, NORD_CONTENT_BRANDING_RELATIVE);
  if (!exists(contentDir)) {
    throw new Error(`Runtime branding directory not found: ${contentDir}`);
  }

  let copied = 0;
  for (const [sourceName, targetName] of NORD_CONTENT_ASSETS) {
    const source = path.join(NORD_GECKO_ASSETS_DIR, sourceName);
    if (!exists(source)) {
      throw new Error(`Missing Nord branding asset: ${source}`);
    }
    Deno.copyFileSync(source, path.join(contentDir, targetName));
    copied += 1;
  }

  const daylight = isDaylightRuntime(root);
  const names = daylight ? NORD_DAYLIGHT_BRAND_NAMES : NORD_STABLE_BRAND_NAMES;
  const texts = daylight ? NORD_DAYLIGHT_BRAND_TEXTS : NORD_STABLE_BRAND_TEXTS;
  for (const [key, relativePath] of BRAND_TEXT_PATHS) {
    const target = path.join(root, relativePath);
    Deno.mkdirSync(path.dirname(target), { recursive: true });
    Deno.writeTextFileSync(target, texts[key]);
  }

  if (!updateApplicationIdentity(root, names)) {
    logger.warn(
      `application.ini not found under ${root}; skipped display name update`,
    );
  }
  updateUpdaterStrings(root, names);
  updateToolkitBrandings(root);
  await copyLocaleOverrides(root, texts);
  if (!options.isCI && ensureLinuxProfileLauncher(root, names.remotingName)) {
    logger.info(`Installed Nord profile directory launcher in ${root}`);
  }

  logger.success(
    `Applied ${names.fullName} branding to ${root} (${copied} assets)`,
  );
}

function parseCliArgs(args: string[]): BrandingRunOptions {
  const options: BrandingRunOptions = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--root") {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("--root requires a directory");
      }
      options.root = value;
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: deno run -A tools/src/branding.ts [--root <runtime-root>]",
      );
      Deno.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

if (import.meta.main) {
  await run(parseCliArgs([...Deno.args]));
}
