// SPDX-License-Identifier: MPL-2.0
// @colocated-env browser

import enUS from "../../../src/lib/i18n/locales/en-US.json" with {
  type: "json",
};
import {
  assert,
  assertEquals,
  runTests,
  type TestCase,
} from "../../../../chrome/test/utils/test_harness.ts";
import {
  ABOUT_CONFIG_GROUPS,
  ABOUT_CONFIG_OPTIONS,
  getDefaultAboutConfigValues,
  normalizeAboutConfigValues,
} from "../../../src/app/about-config/dataManager.ts";

function resolveKey(source: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>(
    (value, segment) =>
      (value as Record<string, unknown> | undefined)?.[segment],
    source,
  );
}

const tests: TestCase[] = [
  {
    name: "about:config options match the recently added override prefs",
    fn: () => {
      const expectedDefaults: Record<string, boolean> = {
        "browser.tabs.closeButton": false,
        "browser.tabs.menu.ai-chatbox": true,
        "browser.tabs.menu.bookmark-tab": true,
        "browser.tabs.menu.open-tab-in-external-browser": true,
        "browser.tabs.menu.select-all-tabs": true,
        "browser.tabs.menu.share": true,
        "browser.tabs.menu.duplicate-tab": true,
        "browser.tabs.menu.new-tab-to-right": true,
        "nord.browser.externalUrlFocusExistingTab.enabled": true,
      };
      const actual = Object.fromEntries(
        ABOUT_CONFIG_OPTIONS.map((
          option,
        ) => [option.pref, option.defaultValue]),
      );
      assertEquals(
        Object.keys(actual).sort().join(","),
        Object.keys(expectedDefaults).sort().join(","),
        "preference list",
      );
      for (const [pref, defaultValue] of Object.entries(expectedDefaults)) {
        assertEquals(
          actual[pref],
          defaultValue,
          `${pref} default`,
        );
      }
      assertEquals(
        new Set(ABOUT_CONFIG_OPTIONS.map((option) => option.id)).size,
        ABOUT_CONFIG_OPTIONS.length,
        "option IDs are unique",
      );
      assertEquals(
        new Set(ABOUT_CONFIG_OPTIONS.map((option) => option.pref)).size,
        ABOUT_CONFIG_OPTIONS.length,
        "preference names are unique",
      );
      assert(ABOUT_CONFIG_GROUPS.length > 0, "groups exist");
    },
  },
  {
    name: "about:config values preserve live booleans over defaults",
    fn: () => {
      const values = normalizeAboutConfigValues({
        "browser.tabs.closeButton": true,
        "browser.tabs.menu.share": false,
        "browser.tabs.menu.duplicate-tab": null,
        "nord.browser.externalUrlFocusExistingTab.enabled": undefined,
      });
      assertEquals(values["browser.tabs.closeButton"], true, "live true");
      assertEquals(values["browser.tabs.menu.share"], false, "live false");
      assertEquals(
        values["browser.tabs.menu.duplicate-tab"],
        true,
        "null keeps default",
      );
      assertEquals(
        values["nord.browser.externalUrlFocusExistingTab.enabled"],
        true,
        "missing keeps default",
      );
      assertEquals(
        getDefaultAboutConfigValues()["browser.tabs.closeButton"],
        false,
        "default map",
      );
    },
  },
  {
    name: "about:config page strings exist in en-US",
    fn: () => {
      const keys = [
        "pages.aboutConfig",
        "aboutConfig.title",
        "aboutConfig.description",
        "aboutConfig.openAboutConfig",
        "aboutConfig.saveFailed",
        ...ABOUT_CONFIG_GROUPS.flatMap((group) => [
          group.titleKey,
          group.descriptionKey,
          ...group.options.flatMap((option) => [
            option.titleKey,
            ...(option.descriptionKey ? [option.descriptionKey] : []),
          ]),
        ]),
      ];
      for (const key of keys) {
        const value = resolveKey(enUS, key);
        assert(
          typeof value === "string" && value.trim().length > 0,
          `Missing en-US string: ${key}`,
        );
      }
    },
  },
];

export async function runAllTests(): Promise<void> {
  await runTests("aboutConfig.test.ts", tests);
}
