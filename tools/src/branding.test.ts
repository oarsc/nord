// SPDX-License-Identifier: MPL-2.0

import { assert, assertEquals } from "@std/assert";
import * as path from "@std/path";
import { PATHS } from "./defines.ts";
import { ensureLinuxProfileLauncher, run } from "./branding.ts";

Deno.test("branding applies the Nord identity to an unpacked Runtime tree", async () => {
  const root = await Deno.makeTempDir();
  try {
    const contentDir = path.join(
      root,
      "browser/chrome/browser/content/branding",
    );
    const propertiesDir = path.join(
      root,
      "browser/chrome/en-US/locale/branding",
    );
    const ftlDir = path.join(root, "browser/localization/en-US/branding");
    await Deno.mkdir(contentDir, { recursive: true });
    await Deno.mkdir(propertiesDir, { recursive: true });
    await Deno.mkdir(ftlDir, { recursive: true });
    const brandingsPath = path.join(
      root,
      "localization/en-US/toolkit/branding/brandings.ftl",
    );
    await Deno.mkdir(path.dirname(brandingsPath), { recursive: true });
    await Deno.writeTextFile(
      brandingsPath,
      "-firefoxlabs-brand-name = Floorp Labs\n",
    );
    await Deno.writeTextFile(
      path.join(root, "application.ini"),
      "[App]\r\nName=Floorp\r\nVendor=Ablaze\r\nRemotingName=floorp\r\nProfile=Floorp\r\nVersion=162.0.1\r\n",
    );

    await run({ root });

    const localeOverrideRoot = path.join(root, "browser/nord-l10n/en-GB");
    assertEquals(
      await Deno.readTextFile(
        path.join(localeOverrideRoot, "branding/brand.ftl"),
      ),
      "-brand-shorter-name = Nord\n-brand-short-name = Nord\n-brand-shortcut-name = Nord\n-brand-full-name = Nord\n-brand-product-name = Nord\n-vendor-short-name = Nord\ntrademarkInfo = Nord is an independent fork of Floorp Browser and is not affiliated with Ablaze.\n",
    );
    assert(
      (await Deno.readTextFile(
        path.join(localeOverrideRoot, "toolkit/branding/brandings.ftl"),
      )).includes("-firefoxlabs-brand-name = Nord Labs"),
    );
    assert(
      (await Deno.readTextFile(
        path.join(localeOverrideRoot, "devtools/client/application.ftl"),
      )).includes("manifest-loaded-devtools-error = Nord DevTools error"),
    );

    assertEquals(
      await Deno.readTextFile(path.join(root, "application.ini")),
      "[App]\r\nName=Nord\r\nVendor=Nord\r\nRemotingName=nord\r\nProfile=Nord\r\nVersion=162.0.1\r\n",
    );
    assert(
      (await Deno.readTextFile(path.join(propertiesDir, "brand.properties")))
        .includes("brandShortName=Nord"),
    );
    assert(
      (await Deno.readTextFile(path.join(propertiesDir, "brand.dtd"))).includes(
        '"Nord"',
      ),
    );
    assert(
      (await Deno.readTextFile(path.join(ftlDir, "brand.ftl"))).includes(
        "-brand-full-name = Nord",
      ),
    );
    assertEquals(
      await Deno.readTextFile(brandingsPath),
      "-firefoxlabs-brand-name = Nord Labs\n",
    );
    assertEquals(
      await Deno.readFile(path.join(contentDir, "about-logo.png")),
      await Deno.readFile(
        path.join(PATHS.root, "branding/nord/gecko/about-logo.png"),
      ),
    );
    assert(
      (await Deno.stat(path.join(contentDir, "floorp-background.png"))).isFile,
    );
    assert(
      (await Deno.stat(path.join(contentDir, "floorp-pb-toolbar-icon.ico")))
        .isFile,
    );
    assertEquals(
      await Deno.readTextFile(path.join(contentDir, "about-wordmark.svg")),
      await Deno.readTextFile(
        path.join(PATHS.root, "branding/nord/gecko/about-wordmark.svg"),
      ),
    );

    await run({ root });
    assertEquals(
      await Deno.readTextFile(path.join(root, "application.ini")),
      "[App]\r\nName=Nord\r\nVendor=Nord\r\nRemotingName=nord\r\nProfile=Nord\r\nVersion=162.0.1\r\n",
    );
  } finally {
    await Deno.remove(root, { recursive: true });
  }
});

Deno.test("branding installs and refreshes the Linux profile launcher once", async () => {
  const root = await Deno.makeTempDir();
  try {
    if (Deno.build.os !== "linux") return;
    const launcher = path.join(root, "nord");
    await Deno.writeFile(launcher, new Uint8Array([0x7f, 0x45, 0x4c, 0x46]));
    await Deno.writeTextFile(path.join(root, "nord-bin"), "binary");

    assertEquals(ensureLinuxProfileLauncher(root), true);
    const script = await Deno.readTextFile(launcher);
    assert(script.includes("MOZ_APP_DATA"));
    assert(
      script.includes('exec "$dir/nord-bin" --name nord --class nord "$@"'),
    );
    assertEquals((await Deno.stat(launcher)).mode! & 0o777, 0o755);
    assertEquals(ensureLinuxProfileLauncher(root), false);
  } finally {
    await Deno.remove(root, { recursive: true });
  }
});
