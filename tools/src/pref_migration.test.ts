// SPDX-License-Identifier: MPL-2.0

import { assert, assertEquals } from "@std/assert";
import {
  migrateLegacyPrefs,
  type PrefServiceLike,
} from "../../browser-features/modules/modules/pref-migration.sys.mts";

const PREF_STRING = 32;
const PREF_INT = 64;
const PREF_BOOL = 128;

class FakePrefs implements PrefServiceLike {
  readonly #values = new Map<
    string,
    { type: number; value: boolean | number | string }
  >();

  setBoolPref(name: string, value: boolean): void {
    this.#values.set(name, { type: PREF_BOOL, value });
  }

  setIntPref(name: string, value: number): void {
    this.#values.set(name, { type: PREF_INT, value });
  }

  setStringPref(name: string, value: string): void {
    this.#values.set(name, { type: PREF_STRING, value });
  }

  setFloatPref(name: string, value: number): void {
    this.#values.set(name, { type: 1, value });
  }

  getChildList(prefix: string): string[] {
    return [...this.#values.keys()].filter((name) => name.startsWith(prefix));
  }

  prefHasUserValue(name: string): boolean {
    return this.#values.has(name);
  }

  getPrefType(name: string): number {
    return this.#values.get(name)?.type ?? 0;
  }

  getBoolPref(name: string): boolean {
    return this.#values.get(name)?.value as boolean;
  }

  getIntPref(name: string): number {
    return this.#values.get(name)?.value as number;
  }

  getStringPref(name: string): string {
    return this.#values.get(name)?.value as string;
  }

  getFloatPref(name: string): number {
    return this.#values.get(name)?.value as number;
  }

  clearUserPref(name: string): void {
    this.#values.delete(name);
  }
}

Deno.test("migrates legacy floorp.* user prefs to nord.* and clears the old namespace", () => {
  const prefs = new FakePrefs();
  prefs.setBoolPref("floorp.workspaces.enabled", true);
  prefs.setIntPref("floorp.browser.tabs.openNewTabPosition", 2);
  prefs.setStringPref("floorp.design.configs", '{"layout":"vertical"}');
  prefs.setFloatPref("floorp.test.float", 1.5);
  prefs.setBoolPref("extensions.floorp.debug", true);
  prefs.setBoolPref("unrelated.pref", true);

  assertEquals(migrateLegacyPrefs(prefs), 5);

  assertEquals(prefs.getBoolPref("nord.workspaces.enabled"), true);
  assertEquals(prefs.getIntPref("nord.browser.tabs.openNewTabPosition"), 2);
  assertEquals(
    prefs.getStringPref("nord.design.configs"),
    '{"layout":"vertical"}',
  );
  assertEquals(prefs.getBoolPref("extensions.nord.debug"), true);
  assertEquals(prefs.getBoolPref("unrelated.pref"), true);

  for (
    const oldName of [
      "floorp.workspaces.enabled",
      "floorp.browser.tabs.openNewTabPosition",
      "floorp.design.configs",
      "floorp.test.float",
      "extensions.floorp.debug",
    ]
  ) {
    assert(!prefs.prefHasUserValue(oldName), `${oldName} should be cleared`);
  }

  assertEquals(migrateLegacyPrefs(prefs), 0);
});

Deno.test("does not overwrite an existing nord.* user value during migration", () => {
  const prefs = new FakePrefs();
  prefs.setStringPref("floorp.experiments.disabled", '["legacy"]');
  prefs.setStringPref("nord.experiments.disabled", '["current"]');

  assertEquals(migrateLegacyPrefs(prefs), 1);
  assertEquals(
    prefs.getStringPref("nord.experiments.disabled"),
    '["current"]',
  );
  assert(!prefs.prefHasUserValue("floorp.experiments.disabled"));
});
