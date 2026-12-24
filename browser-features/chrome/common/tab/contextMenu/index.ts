/* -*- indent-tabs-mode: nil; js-indent-level: 2 -*-
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { onCleanup } from "solid-js";
import { isNativelyHidden } from "#features-chrome/common/context-menu/separator-policy.ts";
import style from "./style.css?inline";

export const TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE =
  "data-nord-tab-context-option-hidden";
export const TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE =
  "data-nord-tab-context-separator-hidden";

export const TAB_CONTEXT_MENU_PREFS = {
  aiChatbox: "browser.tabs.menu.ai-chatbox",
  bookmarkTab: "browser.tabs.menu.bookmark-tab",
  openTabInExternalBrowser: "browser.tabs.menu.open-tab-in-external-browser",
  selectAllTabs: "browser.tabs.menu.select-all-tabs",
  share: "browser.tabs.menu.share",
  duplicateTab: "browser.tabs.menu.duplicate-tab",
  newTabToRight: "browser.tabs.menu.new-tab-to-right",
} as const;

interface TabContextMenuOptionRule {
  pref: string;
  selectors: readonly string[];
}

export const TAB_CONTEXT_MENU_OPTION_RULES:
  readonly TabContextMenuOptionRule[] = [
    {
      pref: TAB_CONTEXT_MENU_PREFS.aiChatbox,
      selectors: ["#context_askChat"],
    },
    {
      pref: TAB_CONTEXT_MENU_PREFS.bookmarkTab,
      selectors: ["#context_bookmarkTab", "#context_bookmarkSelectedTabs"],
    },
    {
      pref: TAB_CONTEXT_MENU_PREFS.openTabInExternalBrowser,
      selectors: ["#context_openInExternalBrowser"],
    },
    {
      pref: TAB_CONTEXT_MENU_PREFS.selectAllTabs,
      selectors: ["#context_selectAllTabs"],
    },
    {
      pref: TAB_CONTEXT_MENU_PREFS.share,
      selectors: [".share-tab-url-item"],
    },
    {
      pref: TAB_CONTEXT_MENU_PREFS.duplicateTab,
      selectors: ["#context_duplicateTab", "#context_duplicateTabs"],
    },
    {
      pref: TAB_CONTEXT_MENU_PREFS.newTabToRight,
      selectors: ["#context_openANewTab"],
    },
  ];

function normalizePopupSeparators(popup: Element): void {
  for (const child of Array.from(popup.children)) {
    if (child.localName === "menuseparator") {
      child.removeAttribute(TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE);
    }
  }

  let hasVisibleItem = false;
  let lastVisibleSeparator: Element | null = null;

  for (const child of Array.from(popup.children)) {
    if (child.localName === "menuseparator") {
      if (isNativelyHidden(child)) continue;
      if (!hasVisibleItem) {
        child.setAttribute(TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE, "true");
      } else {
        lastVisibleSeparator = child;
        hasVisibleItem = false;
      }
      continue;
    }

    if (
      child.hasAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE) ||
      isNativelyHidden(child)
    ) {
      continue;
    }
    hasVisibleItem = true;
    lastVisibleSeparator = null;
  }

  if (!hasVisibleItem && lastVisibleSeparator) {
    lastVisibleSeparator.setAttribute(
      TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE,
      "true",
    );
  }
}

/** Hide separators that become leading, duplicate, or trailing after removals. */
export function normalizeTabContextMenuSeparators(root: Element): void {
  normalizePopupSeparators(root);
  for (const popup of Array.from(root.querySelectorAll("menupopup"))) {
    normalizePopupSeparators(popup);
  }
}

export class TabContextMenuCleanup {
  private readonly styleElement = document.createElement("style");
  private readonly observer = new MutationObserver(() => {
    this.applyPreferences();
    this.normalize();
  });
  private readonly handlePrefChange = () => {
    this.applyPreferences();
    this.normalize();
  };
  private menu: Element | null = null;
  private readonly handlePopupEvent = (event: Event) => {
    if (event.target !== this.menu) return;
    this.applyPreferences();
    this.normalize();
  };

  constructor() {
    this.styleElement.setAttribute(
      "data-nord-feature",
      "tab-context-menu-cleanup",
    );
    this.styleElement.textContent = style;
    document.head?.appendChild(this.styleElement);
    this.attach();
    for (const pref of Object.values(TAB_CONTEXT_MENU_PREFS)) {
      Services.prefs.addObserver(pref, this.handlePrefChange);
    }
    onCleanup(() => this.destroy());
  }

  private attach(): void {
    const menu = document.getElementById("tabContextMenu");
    if (!menu) {
      console.warn(
        "[TabContextMenuCleanup] #tabContextMenu not found; menu options will not be updated.",
      );
      return;
    }

    this.menu = menu;
    menu.addEventListener("popupshowing", this.handlePopupEvent);
    menu.addEventListener("popupshown", this.handlePopupEvent);
    this.observer.observe(menu, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "collapsed"],
    });
    this.applyPreferences();
    this.normalize();
  }

  private applyPreferences(): void {
    if (!this.menu) return;
    for (const rule of TAB_CONTEXT_MENU_OPTION_RULES) {
      const show = Services.prefs.getBoolPref(rule.pref, true);
      for (const selector of rule.selectors) {
        for (
          const item of Array.from(
            this.menu.querySelectorAll(selector),
          )
        ) {
          if (show) {
            item.removeAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE);
          } else {
            item.setAttribute(
              TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE,
              "true",
            );
          }
        }
      }
    }
  }

  private normalize(): void {
    if (!this.menu) return;
    normalizeTabContextMenuSeparators(this.menu);
  }

  private destroy(): void {
    for (const pref of Object.values(TAB_CONTEXT_MENU_PREFS)) {
      Services.prefs.removeObserver(pref, this.handlePrefChange);
    }
    this.observer.disconnect();
    if (this.menu) {
      this.menu.removeEventListener("popupshowing", this.handlePopupEvent);
      this.menu.removeEventListener("popupshown", this.handlePopupEvent);
      for (
        const item of Array.from(
          this.menu.querySelectorAll(
            `[${TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE}], [${TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE}]`,
          ),
        )
      ) {
        item.removeAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE);
        item.removeAttribute(TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE);
      }
      this.menu = null;
    }
    this.styleElement.remove();
  }
}
