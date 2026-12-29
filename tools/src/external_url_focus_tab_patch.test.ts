// SPDX-License-Identifier: MPL-2.0

import { assert, assertEquals } from "@std/assert";

const SOURCE_PATCH = new URL(
  "../../.github/patches/floorp-runtime/common/workspace-external-containers.patch",
  import.meta.url,
);
const LOCAL_PATCH = new URL(
  "../patches/workspace-external-containers.patch",
  import.meta.url,
);

type Browser = {
  currentURI: { displaySpec: string };
  browsingContext: { id: number };
};
type Tab = {
  closing: boolean;
  linkedBrowser: Browser;
  getAttribute(name: string): string | null;
};
type WorkspaceFuncs = {
  getSelectedWorkspaceID(): string;
  changeWorkspace(id: string): void;
};
type Win = {
  closed: boolean;
  private: boolean;
  tabs: Tab[];
  calls: string[];
  focusCount: number;
  selectedWorkspaceId: string;
  gBrowser: {
    tabs: Tab[];
    selectedTab: Tab | null;
  };
  workspacesFuncs: WorkspaceFuncs;
  focus(): void;
};
type Helpers = {
  findExistingTabForExternalURI(
    win: Win | null,
    targetURL: string,
    isPrivate: boolean,
  ): { window: Win; tab: Tab; browser: Browser } | null;
  focusExistingTabForExternalURI(
    win: Win | null,
    targetURL: string,
    isPrivate: boolean,
    focus?: boolean,
  ): Browser | null;
};

function makeTab(
  url: string,
  id: number,
  workspaceId: string | null = null,
  options: { closing?: boolean; currentURIError?: boolean } = {},
): Tab {
  const browser: Browser = {
    currentURI: { displaySpec: url },
    browsingContext: { id },
  };
  if (options.currentURIError) {
    Object.defineProperty(browser, "currentURI", {
      get() {
        throw new Error("browser is being destroyed");
      },
    });
  }
  const attrs = new Map<string, string>();
  if (workspaceId) attrs.set("floorpWorkspaceId", workspaceId);
  return {
    closing: options.closing ?? false,
    linkedBrowser: browser,
    getAttribute(name: string) {
      return attrs.get(name) ?? null;
    },
  };
}

function makeWindow(options: {
  tabs?: Tab[];
  private?: boolean;
  selectedWorkspaceId?: string;
  changeWorkspaceError?: Error;
  selectedWorkspaceError?: Error;
} = {}): Win {
  const tabs = options.tabs ?? [];
  const calls: string[] = [];
  let selectedTab: Tab | null = tabs[0] ?? null;
  const win = {
    closed: false,
    private: options.private ?? false,
    tabs,
    calls,
    focusCount: 0,
    selectedWorkspaceId: options.selectedWorkspaceId ?? "ws-a",
    gBrowser: {
      tabs,
      get selectedTab() {
        return selectedTab;
      },
      set selectedTab(tab: Tab | null) {
        selectedTab = tab;
        calls.push(`select:${tab?.linkedBrowser.browsingContext.id ?? "none"}`);
      },
    },
    workspacesFuncs: {
      getSelectedWorkspaceID() {
        if (options.selectedWorkspaceError) {
          throw options.selectedWorkspaceError;
        }
        return win.selectedWorkspaceId;
      },
      changeWorkspace(id: string) {
        calls.push(`workspace:${id}`);
        if (options.changeWorkspaceError) {
          throw options.changeWorkspaceError;
        }
        win.selectedWorkspaceId = id;
      },
    },
    focus() {
      win.focusCount++;
      calls.push("focus");
    },
  };
  return win;
}

async function loadHelpers() {
  const patch = await Deno.readTextFile(SOURCE_PATCH);
  const extract = (name: string) => {
    const match = patch.match(
      new RegExp(`^\\+export function ${name}\\([\\s\\S]*?^\\+\\}\\n`, "m"),
    );
    assert(match, `the Runtime patch exports ${name}`);
    return match[0].replace(/^\+/gm, "").replace("export ", "");
  };
  const source = `${extract("findExistingTabForExternalURI")}
${extract("focusExistingTabForExternalURI")}
return { findExistingTabForExternalURI, focusExistingTabForExternalURI };`;
  const orderedWindows: Win[] = [];
  const errors: unknown[][] = [];
  const helpers = new Function(
    "BrowserWindowTracker",
    "PrivateBrowsingUtils",
    "console",
    source,
  )(
    { orderedWindows },
    { isWindowPrivate: (win: Win) => win.private },
    { error: (...args: unknown[]) => errors.push(args) },
  ) as Helpers;
  return { ...helpers, orderedWindows, errors };
}

Deno.test("external URL focus selects an exact existing tab and its workspace", async () => {
  const { focusExistingTabForExternalURI, orderedWindows } =
    await loadHelpers();
  const url = "https://example.com/page?q=1#part";
  const current = makeTab("https://example.com/other", 1, "ws-a");
  const target = makeTab(url, 2, "ws-b");
  const win = makeWindow({
    tabs: [current, target],
    selectedWorkspaceId: "ws-a",
  });
  orderedWindows.push(win);

  const browser = focusExistingTabForExternalURI(win, url, false);

  assertEquals(browser, target.linkedBrowser);
  assertEquals(win.gBrowser.selectedTab, target);
  assertEquals(win.selectedWorkspaceId, "ws-b");
  assertEquals(win.focusCount, 1);
  assertEquals(win.calls, ["workspace:ws-b", "select:2", "focus"]);
});

Deno.test("the selected workspace duplicate wins over another workspace match", async () => {
  const { focusExistingTabForExternalURI, orderedWindows } =
    await loadHelpers();
  const url = "https://example.com/duplicate";
  const otherWorkspace = makeTab(url, 1, "ws-b");
  const selectedWorkspace = makeTab(url, 2, "ws-a");
  const win = makeWindow({
    tabs: [otherWorkspace, selectedWorkspace],
    selectedWorkspaceId: "ws-a",
  });
  orderedWindows.push(win);

  const browser = focusExistingTabForExternalURI(win, url, false);

  assertEquals(browser, selectedWorkspace.linkedBrowser);
  assertEquals(win.gBrowser.selectedTab, selectedWorkspace);
  assertEquals(win.calls, ["select:2", "focus"]);
});

Deno.test("background external opens reuse a match without changing focus", async () => {
  const { focusExistingTabForExternalURI, orderedWindows } =
    await loadHelpers();
  const url = "https://example.com/background";
  const selected = makeTab("https://example.com/selected", 1, "ws-a");
  const target = makeTab(url, 2, "ws-b");
  const win = makeWindow({ tabs: [selected, target] });
  orderedWindows.push(win);

  const browser = focusExistingTabForExternalURI(win, url, false, false);

  assertEquals(browser, target.linkedBrowser);
  assertEquals(win.gBrowser.selectedTab, selected);
  assertEquals(win.selectedWorkspaceId, "ws-a");
  assertEquals(win.focusCount, 0);
  assertEquals(win.calls, []);
});

Deno.test("external URL matching respects private windows and search order", async () => {
  const { focusExistingTabForExternalURI, orderedWindows } =
    await loadHelpers();
  const url = "https://example.com/private-parity";
  const normalMatch = makeTab(url, 1, "ws-a");
  const privateMatch = makeTab(url, 2, "ws-a");
  const preferred = makeWindow({ tabs: [makeTab("about:blank", 9)] });
  const privateWindow = makeWindow({ tabs: [privateMatch], private: true });
  const normalWindow = makeWindow({ tabs: [normalMatch] });
  orderedWindows.push(privateWindow, normalWindow);

  assertEquals(
    focusExistingTabForExternalURI(preferred, url, false),
    normalMatch.linkedBrowser,
  );
  assertEquals(normalWindow.focusCount, 1);
  assertEquals(privateWindow.focusCount, 0);

  assertEquals(
    focusExistingTabForExternalURI(preferred, url, true),
    privateMatch.linkedBrowser,
  );
  assertEquals(privateWindow.focusCount, 1);
});

Deno.test("external URL matching is exact and skips unavailable tabs", async () => {
  const { findExistingTabForExternalURI, orderedWindows } = await loadHelpers();
  const url = "https://example.com/exact?q=1#one";
  const differentQuery = makeTab("https://example.com/exact?q=2#one", 1);
  const differentFragment = makeTab("https://example.com/exact?q=1#two", 2);
  const closing = makeTab(url, 3, null, { closing: true });
  const unavailable = makeTab(url, 4, null, { currentURIError: true });
  const exact = makeTab(url, 5);
  const win = makeWindow({
    tabs: [differentQuery, differentFragment, closing, unavailable, exact],
  });
  orderedWindows.push(win);

  assertEquals(
    findExistingTabForExternalURI(win, url, false)?.browser,
    exact.linkedBrowser,
  );
  assertEquals(findExistingTabForExternalURI(win, "", false), null);
  assertEquals(
    findExistingTabForExternalURI(win, "https://example.com/missing", false),
    null,
  );
  exact.closing = true;
  assertEquals(findExistingTabForExternalURI(win, url, false), null);
});

Deno.test("workspace failures do not prevent focusing the matching tab", async () => {
  const { focusExistingTabForExternalURI, orderedWindows, errors } =
    await loadHelpers();
  const url = "https://example.com/workspace-error";
  const target = makeTab(url, 2, "ws-b");
  const win = makeWindow({
    tabs: [makeTab("https://example.com/current", 1, "ws-a"), target],
    selectedWorkspaceId: "ws-a",
    changeWorkspaceError: new Error("workspace switch failed"),
  });
  orderedWindows.push(win);

  const browser = focusExistingTabForExternalURI(win, url, false);

  assertEquals(browser, target.linkedBrowser);
  assertEquals(win.gBrowser.selectedTab, target);
  assertEquals(win.focusCount, 1);
  assertEquals(errors.length, 1);
});

Deno.test("the Runtime hook covers only external non-blank opens and preserves background mode", async () => {
  const source = await Deno.readTextFile(SOURCE_PATCH);
  const local = await Deno.readTextFile(LOCAL_PATCH);
  const prefDefaults = await Deno.readTextFile(
    new URL("../../static/gecko/pref/override.ini", import.meta.url),
  );
  assert(
    prefDefaults.includes(
      "nord.browser.externalUrlFocusExistingTab.enabled = true",
    ),
    "the about:config flag is visible and enabled by default",
  );
  for (const patch of [source, local]) {
    assert(
      patch.includes(
        '+      isExternal &&\n+      aURI &&\n+      aURI.spec != "about:blank" &&',
      ),
      "about:blank keeps its location-bar new-tab path",
    );
    assert(
      patch.includes(
        '+        "nord.browser.externalUrlFocusExistingTab.enabled",\n+        true\n+      )',
      ),
      "the behavior is gated by the about:config boolean preference",
    );
    assert(
      patch.includes(
        "+      const existingBrowser = focusExistingTabForExternalURI(",
      ),
      "external opens check for an existing tab before normal window/tab logic",
    );
    assert(
      patch.includes(
        "+        (aWhere != Ci.nsIBrowserDOMWindow.OPEN_NEWTAB_FOREGROUND &&",
      ),
      "foreground new-tab requests stay foreground",
    );
    assert(
      patch.includes(
        "+          aWhere != Ci.nsIBrowserDOMWindow.OPEN_NEWWINDOW &&",
      ),
      "new-window requests do not inherit the background-tab preference",
    );
    assert(
      patch.includes(
        "+      if (existingBrowser) {\n+        return existingBrowser.browsingContext;\n+      }",
      ),
      "a match returns the existing browsing context instead of creating a tab",
    );
  }
});
