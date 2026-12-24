// SPDX-License-Identifier: MPL-2.0
// @colocated-env browser

import {
  normalizeTabContextMenuSeparators,
  TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE,
  TAB_CONTEXT_MENU_OPTION_RULES,
  TAB_CONTEXT_MENU_PREFS,
  TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE,
} from "../index.ts";
import {
  assert,
  assertEquals,
  runTests,
  type TestCase,
} from "../../../../test/utils/test_harness.ts";

interface NativeTabContextMenu {
  updateContextMenu(popup: Element): void;
}

const nativeTabContextMenu = globalThis
  .TabContextMenu as unknown as NativeTabContextMenu;

function snapshotPref(name: string) {
  return {
    hadUserValue: Services.prefs.prefHasUserValue(name),
    value: Services.prefs.getBoolPref(name, true),
  };
}

function restorePref(
  name: string,
  snapshot: ReturnType<typeof snapshotPref>,
): void {
  if (snapshot.hadUserValue) {
    Services.prefs.setBoolPref(name, snapshot.value);
  } else {
    Services.prefs.clearUserPref(name);
  }
}

async function waitFor(
  condition: () => boolean,
  message: string,
): Promise<void> {
  for (let i = 0; i < 100; i++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert(condition(), message);
}

function optionTargets(menu: Element): Element[] {
  const targets: Element[] = [];
  for (const rule of TAB_CONTEXT_MENU_OPTION_RULES) {
    for (const selector of rule.selectors) {
      const matches = Array.from(menu.querySelectorAll(selector));
      assert(
        matches.length > 0,
        `expected at least one tab menu option for ${selector}`,
      );
      targets.push(...matches);
    }
  }
  return targets;
}

async function testPreferenceTogglesOptionsLive(): Promise<void> {
  const prefs = Object.values(TAB_CONTEXT_MENU_PREFS);
  const originalPrefs = new Map(
    prefs.map((pref) => [pref, snapshotPref(pref)]),
  );
  const menu = document.getElementById("tabContextMenu");
  assert(menu, "tab context menu must exist");
  try {
    for (const pref of prefs) Services.prefs.setBoolPref(pref, false);
    nativeTabContextMenu.updateContextMenu(menu);
    await waitFor(
      () => menu.querySelector(".share-tab-url-item") !== null,
      "Firefox must create the dynamic share item for the tab menu",
    );
    await waitFor(
      () => document.getElementById("context_openInExternalBrowser") !== null,
      "Nord must inject the external-browser tab menu item",
    );

    const targets = optionTargets(menu);
    for (const target of targets) {
      assertEquals(
        target.getAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE),
        "true",
        "disabled preference must mark the option hidden",
      );
      const computed = getComputedStyle(target);
      assert(computed, "option must expose computed styles");
      assertEquals(
        computed.display,
        "none",
        "disabled preference must remove the option from the menu",
      );
    }

    Services.prefs.setBoolPref(TAB_CONTEXT_MENU_PREFS.aiChatbox, true);
    const askChat = menu.querySelector("#context_askChat");
    const bookmark = menu.querySelector("#context_bookmarkTab");
    assert(askChat && bookmark, "expected AI chat and bookmark items");
    await waitFor(
      () => !askChat.hasAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE),
      "enabling the AI chatbox preference must restore its option live",
    );
    assertEquals(
      bookmark.getAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE),
      "true",
      "changing one preference must not reveal other options",
    );

    for (const pref of prefs) Services.prefs.setBoolPref(pref, true);
    await waitFor(
      () =>
        targets.every((target) =>
          !target.hasAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE)
        ),
      "enabling every preference must clear the option hidden markers",
    );
    const openNewTab = menu.querySelector("#context_openANewTab");
    assert(openNewTab, "expected New Tab to Right item");
    const openNewTabComputed = getComputedStyle(openNewTab);
    assert(openNewTabComputed, "New Tab to Right must expose computed styles");
    assert(
      openNewTabComputed.display !== "none",
      "enabled preference must make the native option visible again",
    );

    for (const pref of prefs) Services.prefs.setBoolPref(pref, false);
    await waitFor(
      () =>
        targets.every((target) =>
          target.getAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE) ===
            "true"
        ),
      "disabling every preference must hide the options again",
    );
  } finally {
    if (menu) menu.dispatchEvent(new Event("popuphidden"));
    for (const [pref, snapshot] of originalPrefs) restorePref(pref, snapshot);
  }
}

function testRemovedOptionsCollapseSeparators(): void {
  const popup = document.createXULElement("menupopup");
  const addItem = (id: string, optionHidden = false) => {
    const item = document.createXULElement("menuitem");
    item.id = id;
    if (optionHidden) {
      item.setAttribute(TAB_CONTEXT_MENU_OPTION_HIDDEN_ATTRIBUTE, "true");
    }
    popup.appendChild(item);
    return item;
  };
  const addSeparator = (id: string) => {
    const separator = document.createXULElement("menuseparator");
    separator.id = id;
    popup.appendChild(separator);
    return separator;
  };

  const leading = addSeparator("test-leading");
  addItem("test-reload");
  const betweenGroups = addSeparator("test-between-groups");
  addItem("context_openANewTab", true);
  const betweenRemovedAndVisible = addSeparator("test-consecutive");
  addItem("test-close");
  const trailing = addSeparator("test-trailing");
  addItem("context_bookmarkTab", true);

  normalizeTabContextMenuSeparators(popup);
  assertEquals(
    leading.getAttribute(TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE),
    "true",
    "leading separator must hide when the first item is removed",
  );
  assertEquals(
    betweenGroups.getAttribute(TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE),
    null,
    "separator between visible groups must remain",
  );
  assertEquals(
    betweenRemovedAndVisible.getAttribute(
      TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE,
    ),
    "true",
    "consecutive separator must hide when an option between them is removed",
  );
  assertEquals(
    trailing.getAttribute(TAB_CONTEXT_MENU_SEPARATOR_HIDDEN_ATTRIBUTE),
    "true",
    "trailing separator must hide when the last item is removed",
  );
}

export async function runAllTests(): Promise<void> {
  const tests: TestCase[] = [
    {
      name: "about:config toggles hide and restore tab menu options live",
      fn: testPreferenceTogglesOptionsLive,
    },
    {
      name: "removing tab menu options collapses redundant separators",
      fn: testRemovedOptionsCollapseSeparators,
    },
  ];
  await runTests("tabContextMenuCleanup.test.ts", tests);
}
