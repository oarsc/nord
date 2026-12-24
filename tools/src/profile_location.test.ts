// SPDX-License-Identifier: MPL-2.0

import { assert, assertEquals, assertThrows } from "@std/assert";
import * as path from "@std/path";
import {
  LINUX_PROFILE_LAUNCHER_MARKER,
  linuxProfileLauncherScript,
  linuxUserDataEnvironment,
  linuxWindowIdentityArgs,
} from "./profile_location.ts";

Deno.test("Linux launches default to Nord XDG data and cache directories", () => {
  assertEquals(
    linuxUserDataEnvironment({ HOME: "/home/oar" }, "linux"),
    {
      MOZ_APP_DATA: "/home/oar/.config/nord",
      MOZ_LOCAL_APP_DATA: "/home/oar/.cache/nord",
    },
  );
  assertEquals(
    linuxUserDataEnvironment(
      {
        HOME: "/home/oar",
        XDG_CONFIG_HOME: "/data/config",
        XDG_CACHE_HOME: "/data/cache",
      },
      "linux",
    ),
    {
      MOZ_APP_DATA: "/data/config/nord",
      MOZ_LOCAL_APP_DATA: "/data/cache/nord",
    },
  );
});

Deno.test("Linux profile defaults preserve explicit overrides and ignore relative XDG paths", () => {
  assertEquals(
    linuxUserDataEnvironment(
      {
        HOME: "/home/oar",
        MOZ_APP_DATA: "/custom/data",
        MOZ_LOCAL_APP_DATA: "/custom/cache",
        XDG_CONFIG_HOME: "relative/config",
        XDG_CACHE_HOME: "relative/cache",
      },
      "linux",
    ),
    {},
  );
  assertEquals(
    linuxUserDataEnvironment(
      { HOME: "/home/oar", XDG_CONFIG_HOME: "relative/config" },
      "linux",
    ),
    {
      MOZ_APP_DATA: "/home/oar/.config/nord",
      MOZ_LOCAL_APP_DATA: "/home/oar/.cache/nord",
    },
  );
  assertEquals(linuxUserDataEnvironment({}, "linux"), {});
  assertEquals(linuxUserDataEnvironment({ HOME: "/home/oar" }, "windows"), {});
});

Deno.test("Linux window identity flags cover both Wayland and X11 app names", () => {
  assertEquals(linuxWindowIdentityArgs(), [
    "--name",
    "nord",
    "--class",
    "nord",
  ]);
  assertEquals(linuxWindowIdentityArgs("nord-daylight"), [
    "--name",
    "nord-daylight",
    "--class",
    "nord-daylight",
  ]);
  assertThrows(
    () => linuxWindowIdentityArgs("nord; rm -rf /"),
    Error,
    "Invalid Linux window identity",
  );
});

Deno.test("the Linux profile launcher redirects the locked Runtime executable with the Nord window identity", () => {
  const script = linuxProfileLauncherScript();
  assert(script.startsWith(`#!/bin/sh\n${LINUX_PROFILE_LAUNCHER_MARKER}\n`));
  assert(script.includes('MOZ_APP_DATA="$config_home/nord"'));
  assert(script.includes('MOZ_LOCAL_APP_DATA="$cache_home/nord"'));
  assert(
    script.includes('exec "$dir/nord-bin" --name nord --class nord "$@"'),
  );
  assert(
    linuxProfileLauncherScript("nord-daylight").includes(
      'exec "$dir/nord-bin" --name nord-daylight --class nord-daylight "$@"',
    ),
  );
});

Deno.test("the Linux profile launcher applies defaults before explicit user identity overrides", async () => {
  if (Deno.build.os === "windows") return;
  const root = await Deno.makeTempDir();
  try {
    const launcherPath = path.join(root, "nord");
    const binaryPath = path.join(root, "nord-bin");
    const home = path.join(root, "home");
    await Deno.writeTextFile(
      binaryPath,
      `#!/bin/sh
printf '%s\\n' "$@"
printf 'MOZ_APP_DATA=%s\\n' "\${MOZ_APP_DATA:-}"
`,
    );
    await Deno.chmod(binaryPath, 0o755);
    await Deno.writeTextFile(launcherPath, linuxProfileLauncherScript());
    await Deno.chmod(launcherPath, 0o755);

    const output = await new Deno.Command(launcherPath, {
      args: [
        "--profile",
        "/tmp/profile",
        "--name",
        "floorp-pwa",
        "--class",
        "floorp-pwa",
      ],
      clearEnv: true,
      env: {
        HOME: home,
        PATH: "/usr/bin:/bin",
      },
    }).output();
    assertEquals(output.success, true);
    const lines = new TextDecoder().decode(output.stdout).trimEnd().split("\n");
    assertEquals(lines, [
      "--name",
      "nord",
      "--class",
      "nord",
      "--profile",
      "/tmp/profile",
      "--name",
      "floorp-pwa",
      "--class",
      "floorp-pwa",
      `MOZ_APP_DATA=${home}/.config/nord`,
    ]);
  } finally {
    await Deno.remove(root, { recursive: true });
  }
});
