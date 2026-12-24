// SPDX-License-Identifier: MPL-2.0

import { assert, assertEquals, assertThrows } from "@std/assert";
import { planLinuxChannelPackage } from "./linux_channel_package.ts";

const buildId = "20261208175451";

function applicationIni(profile: string, remote: string) {
  return [
    "; Runtime packaging data",
    "[App]",
    "Name=Nord",
    "Vendor=Nord",
    `BuildID=${buildId}`,
    `Profile=${profile}`,
    `RemotingName=${remote}`,
    "[Gecko]",
    "MinVersion=162.0",
  ].join("\r\n");
}

Deno.test("the deployed Stable package stays on its existing DEB path and entry points", () => {
  const stable = planLinuxChannelPackage(
    "stable",
    applicationIni("Nord", "nord"),
    buildId,
  );
  assertEquals(stable.packageName, "nord");
  assertEquals(stable.installDirectory, "/usr/lib/nord");
  assertEquals(stable.command, "/usr/bin/nord");
  assertEquals(stable.debLauncher, "/usr/lib/nord/firefox");
  assertEquals(stable.desktopId, "nord.desktop");
  assertEquals(stable.desktopIconName, "nord");
  assertEquals(stable.wmClass, "nord");
  assertEquals(stable.dbusInterface, "org.mozilla.nord");
  assertEquals(stable.files, []);
});

Deno.test("each snapshot binds one package, installer directory, desktop entry, icon and D-Bus name", () => {
  for (
    const [flavor, label] of [["daylight", "Daylight"], [
      "starlight",
      "Starlight",
    ]]
  ) {
    const slug = `nord-${flavor}`;
    const profile = `Nord-${label}`;
    const plan = planLinuxChannelPackage(
      flavor,
      applicationIni(profile, slug),
      buildId,
    );
    assertEquals(plan.packageName, slug);
    assertEquals(plan.installDirectory, `/usr/lib/${slug}`);
    assertEquals(plan.command, `/usr/bin/${slug}`);
    assertEquals(plan.debLauncher, `/usr/lib/${slug}/firefox`);
    assertEquals(plan.runtimeExecutable, `/usr/lib/${slug}/nord`);
    assertEquals(plan.desktopId, `${slug}.desktop`);
    assertEquals(plan.desktopIconName, slug);
    assertEquals(plan.wmClass, slug);
    assertEquals(plan.runtimeProfile, profile);
    assertEquals(plan.dbusInterface, `org.mozilla.nord_${flavor}`);
    assertEquals(plan.dbusObjectPath, `/org/mozilla/nord_${flavor}/Remote`);
    assertEquals(plan.files.map(({ path }) => path), [
      "templates/nord.desktop",
      "runtime/firefox",
      `runtime/${slug}`,
      "templates/postinst.in",
      "templates/prerm.in",
    ]);

    const [desktop, debLauncher, tarLauncher] = plan.files;
    for (const script of plan.files.slice(3)) {
      assertEquals(script.content, "#!/bin/sh -e\nexit 0\n");
      assertEquals(script.mode, 0o755);
    }
    assertEquals(desktop.mode, 0o644);
    assertEquals(debLauncher.mode, 0o755);
    assertEquals(tarLauncher.mode, 0o755);
    assert(desktop.content.includes(`Name=Nord ${label}\n`));
    assert(desktop.content.includes(`Exec=/usr/bin/${slug} %u\n`));
    assert(
      desktop.content.includes(`Exec=/usr/bin/${slug} --private-window %u\n`),
    );
    assert(desktop.content.includes("DBusActivatable=false\n"));
    assert(desktop.content.includes(`StartupWMClass=${slug}\n`));
    assert(
      debLauncher.content.includes(`MOZ_DBUS_APP_NAME=nord_${flavor}\n`),
    );
    assert(debLauncher.content.includes('exec "${target%/*}/nord" "$@"'));
    const mime = desktop.content.split("\n").find((line) =>
      line.startsWith("MimeType=")
    )?.slice("MimeType=".length).split(";");
    for (
      const type of [
        "image/svg+xml",
        "image/webp",
        "application/json",
        "audio/ogg",
        "video/webm",
      ]
    ) {
      assert(mime?.includes(type));
    }
    assert(
      debLauncher.content.includes(
        `export MOZ_APP_LAUNCHER=/usr/bin/${slug}\n`,
      ),
    );
    assert(tarLauncher.content.includes('export MOZ_APP_LAUNCHER="$target"'));
  }
});

Deno.test("wrong or ambiguous Runtime identity is rejected before rendering any overlay", () => {
  const stableIni = applicationIni("Nord", "nord");
  const daylightIni = applicationIni("Nord-Daylight", "nord-daylight");
  assertThrows(
    () => planLinuxChannelPackage("beta", stableIni, buildId),
    Error,
    "flavor",
  );
  assertThrows(
    () => planLinuxChannelPackage("daylight", stableIni, buildId),
    Error,
    "Profile",
  );
  assertThrows(
    () => planLinuxChannelPackage("starlight", daylightIni, buildId),
    Error,
    "Profile",
  );
  assertThrows(
    () =>
      planLinuxChannelPackage(
        "daylight",
        daylightIni.replace(
          "RemotingName=nord-daylight",
          "RemotingName=nord",
        ),
        buildId,
      ),
    Error,
    "RemotingName",
  );
  assertThrows(
    () => planLinuxChannelPackage("daylight", daylightIni, "20261209175451"),
    Error,
    "BuildID",
  );
  assertThrows(
    () =>
      planLinuxChannelPackage(
        "daylight",
        daylightIni.replace("Name=Nord", "Name=Nord\nName=Another"),
        buildId,
      ),
    Error,
    "Duplicate",
  );
});
