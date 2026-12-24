// SPDX-License-Identifier: MPL-2.0
// @colocated-env browser

import { createRoot } from "solid-js";
import { TAB_CLOSE_BUTTON_PREF, TabCloseButton } from "../index.ts";
import {
  assert,
  assertEquals,
  runTests,
  type TestCase,
} from "../../../../test/utils/test_harness.ts";

type TestBrowserWindow = Window & {
  gBrowser: GBrowser;
  goDoCommand?: (command: string) => void;
};

const browserWindow = window as TestBrowserWindow;

function snapshotPref(name: string) {
  return {
    hadUserValue: Services.prefs.prefHasUserValue(name),
    value: Services.prefs.getBoolPref(name, false),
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

function createTab() {
  return browserWindow.gBrowser.addTrustedTab("about:blank", {
    skipAnimation: true,
  });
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

function closeButtonDisplay(tab: Element): string {
  const button = tab.querySelector(".tab-close-button");
  assert(button, "tab must have a close button");
  const computed = getComputedStyle(button);
  assert(computed, "close button must have computed styles");
  return computed.display;
}

async function testPrefHidesCloseButtonLive(): Promise<void> {
  const originalPref = snapshotPref(TAB_CLOSE_BUTTON_PREF);
  let dispose: (() => void) | undefined;
  const tab = createTab();
  try {
    Services.prefs.setBoolPref(TAB_CLOSE_BUTTON_PREF, false);
    createRoot((cleanup) => {
      dispose = cleanup;
      new TabCloseButton();
    });
    await waitFor(
      () => closeButtonDisplay(tab) !== "none",
      "close button must be visible while the preference is disabled",
    );

    Services.prefs.setBoolPref(TAB_CLOSE_BUTTON_PREF, true);
    await waitFor(
      () => closeButtonDisplay(tab) === "none",
      "enabling browser.tabs.closeButton must hide the tab close button",
    );

    Services.prefs.setBoolPref(TAB_CLOSE_BUTTON_PREF, false);
    await waitFor(
      () => closeButtonDisplay(tab) !== "none",
      "disabling browser.tabs.closeButton must restore the close button",
    );
  } finally {
    dispose?.();
    if (tab.isConnected) {
      browserWindow.gBrowser.removeTab(tab, { animate: false });
    }
    restorePref(TAB_CLOSE_BUTTON_PREF, originalPref);
  }
}

async function testMiddleClickClosesTabWithoutCloseButton(): Promise<void> {
  const originalPref = snapshotPref(TAB_CLOSE_BUTTON_PREF);
  let dispose: (() => void) | undefined;
  const tab = createTab();
  try {
    Services.prefs.setBoolPref(TAB_CLOSE_BUTTON_PREF, true);
    createRoot((cleanup) => {
      dispose = cleanup;
      new TabCloseButton();
    });
    await waitFor(
      () => closeButtonDisplay(tab) === "none",
      "close button must be hidden before middle-clicking the tab",
    );

    tab.dispatchEvent(
      new MouseEvent("auxclick", {
        button: 1,
        bubbles: true,
        cancelable: true,
      }),
    );
    await waitFor(
      () => !tab.isConnected,
      "middle-click must still close a tab whose close button is hidden",
    );
  } finally {
    dispose?.();
    if (tab.isConnected) {
      browserWindow.gBrowser.removeTab(tab, { animate: false });
    }
    restorePref(TAB_CLOSE_BUTTON_PREF, originalPref);
  }
}

async function testCloseCommandClosesTabWithoutCloseButton(): Promise<void> {
  const originalPref = snapshotPref(TAB_CLOSE_BUTTON_PREF);
  let dispose: (() => void) | undefined;
  const originalSelected = browserWindow.gBrowser.selectedTab;
  const tab = createTab();
  try {
    browserWindow.gBrowser.selectedTab = tab;
    Services.prefs.setBoolPref(TAB_CLOSE_BUTTON_PREF, true);
    createRoot((cleanup) => {
      dispose = cleanup;
      new TabCloseButton();
    });
    await waitFor(
      () => closeButtonDisplay(tab) === "none",
      "close button must be hidden before invoking the close command",
    );

    assert(
      typeof browserWindow.goDoCommand === "function",
      "the browser window must expose goDoCommand",
    );
    browserWindow.goDoCommand("cmd_close");
    await waitFor(
      () => !tab.isConnected,
      "the close-tab command must still close a tab whose close button is hidden",
    );
    assertEquals(
      browserWindow.gBrowser.selectedTab,
      originalSelected,
      "closing the selected tab selects the previous tab",
    );
  } finally {
    dispose?.();
    if (tab.isConnected) {
      browserWindow.gBrowser.removeTab(tab, { animate: false });
    }
    browserWindow.gBrowser.selectedTab = originalSelected;
    restorePref(TAB_CLOSE_BUTTON_PREF, originalPref);
  }
}

export async function runAllTests(): Promise<void> {
  const tests: TestCase[] = [
    {
      name: "preference hides and restores the tab close button live",
      fn: testPrefHidesCloseButtonLive,
    },
    {
      name: "middle-click closes a tab without a close button",
      fn: testMiddleClickClosesTabWithoutCloseButton,
    },
    {
      name: "close-tab command closes a tab without a close button",
      fn: testCloseCommandClosesTabWithoutCloseButton,
    },
  ];
  await runTests("tabCloseButton.test.ts", tests);
}
