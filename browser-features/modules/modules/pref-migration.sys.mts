// SPDX-License-Identifier: MPL-2.0

declare const Services: { prefs: PrefServiceLike };

export interface PrefServiceLike {
  getChildList(prefix: string): string[];
  prefHasUserValue(name: string): boolean;
  getPrefType(name: string): number;
  getBoolPref(name: string): boolean;
  getIntPref(name: string): number;
  getStringPref(name: string): string;
  getFloatPref(name: string): number;
  setBoolPref(name: string, value: boolean): void;
  setIntPref(name: string, value: number): void;
  setStringPref(name: string, value: string): void;
  setFloatPref(name: string, value: number): void;
  clearUserPref(name: string): void;
}

const LEGACY_PREFIX = "floorp.";
const NORD_PREFIX = "nord.";

const PREF_FLOAT = 1;
const PREF_STRING = 32;
const PREF_INT = 64;
const PREF_BOOL = 128;

/** Prefs that contain a legacy `floorp.` segment but do not start with it. */
const EXPLICIT_MIGRATIONS: ReadonlyArray<readonly [string, string]> = [
  ["extensions.floorp.debug", "extensions.nord.debug"],
];

function copyUserPref(
  prefs: PrefServiceLike,
  oldName: string,
  newName: string,
): boolean {
  if (!prefs.prefHasUserValue(oldName)) return false;
  try {
    if (!prefs.prefHasUserValue(newName)) {
      const type = prefs.getPrefType(oldName);
      if (type === PREF_BOOL) {
        prefs.setBoolPref(newName, prefs.getBoolPref(oldName));
      } else if (type === PREF_INT) {
        prefs.setIntPref(newName, prefs.getIntPref(oldName));
      } else if (type === PREF_STRING) {
        prefs.setStringPref(newName, prefs.getStringPref(oldName));
      } else if (type === PREF_FLOAT) {
        prefs.setFloatPref(newName, prefs.getFloatPref(oldName));
      } else {
        return false;
      }
    }
    prefs.clearUserPref(oldName);
    return true;
  } catch (error) {
    console.error(`[pref-migration] Failed to migrate ${oldName}:`, error);
    return false;
  }
}

/**
 * Copy legacy `floorp.*` user preferences to `nord.*` and clear the old user
 * entries. Defaults live under the new namespace, so only user-set values are
 * migrated and an existing `nord.*` user value is never overwritten.
 */
export function migrateLegacyPrefs(prefs: PrefServiceLike): number {
  let migrated = 0;
  try {
    for (const oldName of prefs.getChildList(LEGACY_PREFIX)) {
      if (!oldName.startsWith(LEGACY_PREFIX)) continue;
      const newName = NORD_PREFIX + oldName.slice(LEGACY_PREFIX.length);
      if (copyUserPref(prefs, oldName, newName)) migrated += 1;
    }
    for (const [oldName, newName] of EXPLICIT_MIGRATIONS) {
      if (copyUserPref(prefs, oldName, newName)) migrated += 1;
    }
  } catch (error) {
    console.error("[pref-migration] Failed to enumerate legacy prefs:", error);
  }
  return migrated;
}

export function migrateLegacyFloorpPrefs(): number {
  return migrateLegacyPrefs(Services.prefs);
}
