// SPDX-License-Identifier: MPL-2.0

import { assert, assertEquals } from "@std/assert";
import {
  LINUX_PROFILE_LAUNCHER_MARKER,
  linuxProfileLauncherScript,
  linuxUserDataEnvironment,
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

Deno.test("the Linux profile launcher redirects the locked Runtime executable", () => {
  const script = linuxProfileLauncherScript();
  assert(script.startsWith(`#!/bin/sh\n${LINUX_PROFILE_LAUNCHER_MARKER}\n`));
  assert(script.includes('MOZ_APP_DATA="$config_home/nord"'));
  assert(script.includes('MOZ_LOCAL_APP_DATA="$cache_home/nord"'));
  assert(script.includes('exec "$dir/nord-bin" "$@"'));
});
