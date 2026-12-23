// SPDX-License-Identifier: MPL-2.0

import { assert, assertEquals } from "@std/assert";
import * as path from "@std/path";
import { PATHS } from "./defines.ts";
import { run } from "./branding.ts";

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
    await Deno.writeTextFile(
      path.join(root, "application.ini"),
      "[App]\r\nName=Floorp\r\nVendor=Ablaze\r\nRemotingName=floorp\r\nProfile=Floorp\r\nVersion=162.0.1\r\n",
    );

    await run({ root });

    assertEquals(
      await Deno.readTextFile(path.join(root, "application.ini")),
      "[App]\r\nName=Nord\r\nVendor=Nord\r\nRemotingName=nord\r\nProfile=Floorp\r\nVersion=162.0.1\r\n",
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
      "[App]\r\nName=Nord\r\nVendor=Nord\r\nRemotingName=nord\r\nProfile=Floorp\r\nVersion=162.0.1\r\n",
    );
  } finally {
    await Deno.remove(root, { recursive: true });
  }
});
