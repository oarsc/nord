/* -*- indent-tabs-mode: nil; js-indent-level: 2 -*-
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { rpc } from "@/lib/rpc/rpc.ts";

export interface AboutConfigOption {
  id: string;
  pref: string;
  defaultValue: boolean;
  titleKey: string;
  descriptionKey?: string;
}

export interface AboutConfigGroup {
  id: string;
  titleKey: string;
  descriptionKey: string;
  options: readonly AboutConfigOption[];
}

/**
 * Boolean preferences added in the recent feature commits. Keep the defaults
 * in sync with static/gecko/pref/override.ini.
 */
export const ABOUT_CONFIG_GROUPS: readonly AboutConfigGroup[] = [
  {
    id: "tabs",
    titleKey: "aboutConfig.groups.tabs.title",
    descriptionKey: "aboutConfig.groups.tabs.description",
    options: [
      {
        id: "about-config-tab-close-button",
        pref: "browser.tabs.closeButton",
        defaultValue: false,
        titleKey: "aboutConfig.options.closeButton.title",
        descriptionKey: "aboutConfig.options.closeButton.description",
      },
    ],
  },
  {
    id: "tab-context-menu",
    titleKey: "aboutConfig.groups.tabContextMenu.title",
    descriptionKey: "aboutConfig.groups.tabContextMenu.description",
    options: [
      {
        id: "about-config-tab-menu-ai-chatbox",
        pref: "browser.tabs.menu.ai-chatbox",
        defaultValue: true,
        titleKey: "aboutConfig.options.menu.aiChatbox.title",
      },
      {
        id: "about-config-tab-menu-bookmark-tab",
        pref: "browser.tabs.menu.bookmark-tab",
        defaultValue: true,
        titleKey: "aboutConfig.options.menu.bookmarkTab.title",
      },
      {
        id: "about-config-tab-menu-open-tab-in-external-browser",
        pref: "browser.tabs.menu.open-tab-in-external-browser",
        defaultValue: true,
        titleKey: "aboutConfig.options.menu.openTabInExternalBrowser.title",
      },
      {
        id: "about-config-tab-menu-select-all-tabs",
        pref: "browser.tabs.menu.select-all-tabs",
        defaultValue: true,
        titleKey: "aboutConfig.options.menu.selectAllTabs.title",
      },
      {
        id: "about-config-tab-menu-share",
        pref: "browser.tabs.menu.share",
        defaultValue: true,
        titleKey: "aboutConfig.options.menu.share.title",
      },
      {
        id: "about-config-tab-menu-duplicate-tab",
        pref: "browser.tabs.menu.duplicate-tab",
        defaultValue: true,
        titleKey: "aboutConfig.options.menu.duplicateTab.title",
      },
      {
        id: "about-config-tab-menu-new-tab-to-right",
        pref: "browser.tabs.menu.new-tab-to-right",
        defaultValue: true,
        titleKey: "aboutConfig.options.menu.newTabToRight.title",
      },
    ],
  },
  {
    id: "external-links",
    titleKey: "aboutConfig.groups.externalLinks.title",
    descriptionKey: "aboutConfig.groups.externalLinks.description",
    options: [
      {
        id: "about-config-external-url-focus-existing-tab",
        pref: "nord.browser.externalUrlFocusExistingTab.enabled",
        defaultValue: true,
        titleKey: "aboutConfig.options.externalUrlFocusExistingTab.title",
        descriptionKey:
          "aboutConfig.options.externalUrlFocusExistingTab.description",
      },
    ],
  },
];

export const ABOUT_CONFIG_OPTIONS: readonly AboutConfigOption[] =
  ABOUT_CONFIG_GROUPS.flatMap((group) => group.options);

export type AboutConfigValues = Record<string, boolean>;

/** Builds the value map from the documented override.ini defaults. */
export function getDefaultAboutConfigValues(): AboutConfigValues {
  const values: AboutConfigValues = {};
  for (const option of ABOUT_CONFIG_OPTIONS) {
    values[option.pref] = option.defaultValue;
  }
  return values;
}

/** Applies live boolean values over the defaults, ignoring missing entries. */
export function normalizeAboutConfigValues(
  raw: Record<string, boolean | null | undefined>,
): AboutConfigValues {
  const values = getDefaultAboutConfigValues();
  for (const option of ABOUT_CONFIG_OPTIONS) {
    const value = raw[option.pref];
    if (typeof value === "boolean") {
      values[option.pref] = value;
    }
  }
  return values;
}

/** Loads each preference independently so one read failure keeps the rest. */
export async function getAboutConfigValues(): Promise<AboutConfigValues> {
  const entries = await Promise.all(
    ABOUT_CONFIG_OPTIONS.map(async (option) => {
      try {
        return [option.pref, await rpc.getBoolPref(option.pref)] as const;
      } catch (error) {
        console.error(
          `[AboutConfig] Failed to read ${option.pref}:`,
          error,
        );
        return [option.pref, null] as const;
      }
    }),
  );
  return normalizeAboutConfigValues(Object.fromEntries(entries));
}

export async function saveAboutConfigValue(
  pref: string,
  value: boolean,
): Promise<void> {
  await rpc.setBoolPref(pref, value);
}
