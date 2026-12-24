// SPDX-License-Identifier: MPL-2.0
// @colocated-env browser

import {
  assert,
  assertEquals,
  runTests,
  type TestCase,
} from "../../../test/utils/test_harness.ts";
import {
  clearPageDataWithoutCookies,
  closeTabOnly,
  cookieMatchesPage,
  forgetPageActivity,
  resolvePageTarget,
} from "../cleaner.ts";
import { TabDataCleanerController } from "../controller.ts";
import type { CleanerDeps, CookieLike, PageTarget } from "../types.ts";
import { FORGET_RANGES } from "../types.ts";

const FIXED_NOW_MS = 1_700_000_000_000;
const FLAGS = {
  CLEAR_COOKIES: 1,
  CLEAR_DOM_STORAGES: 262784,
  CLEAR_ALL_CACHES: 12648462,
};

function makeTarget(
  host = "www.example.com",
  originAttributes: Record<string, unknown> = {},
): PageTarget {
  const principal = {
    schemeIs: (scheme: string) => scheme === "https",
    host,
    baseDomain: "example.com",
    spec: `https://${host}/page`,
    URI: { spec: `https://${host}/page` },
    originAttributes,
  } as unknown as nsIPrincipal;
  return {
    url: `https://${host}/page`,
    host,
    baseDomain: "example.com",
    principal,
    originAttributes,
  };
}

function makeCookie(
  overrides: Partial<CookieLike> & Pick<CookieLike, "name">,
): CookieLike {
  return {
    host: "www.example.com",
    path: "/",
    originAttributes: {},
    creationTime: FIXED_NOW_MS * 1000,
    lastAccessed: FIXED_NOW_MS * 1000,
    ...overrides,
  };
}

function createDeps(
  cookies: CookieLike[],
  overrides: Partial<CleanerDeps> = {},
) {
  const calls = {
    deletePrincipal: [] as Array<{
      principal: nsIPrincipal;
      flags: number;
      isUserRequest: boolean;
    }>,
    removedCookies: [] as CookieLike[],
    historyFilters: [] as Array<{
      host: string;
      beginDate: Date;
      endDate: Date;
    }>,
    failedFlags: 0,
  };
  const deps: CleanerDeps = {
    flags: FLAGS,
    deleteDataFromPrincipal(principal, flags, onDone) {
      calls.deletePrincipal.push({ principal, flags, isUserRequest: true });
      onDone(calls.failedFlags);
    },
    listCookies: () => cookies,
    removeCookie(cookie) {
      calls.removedCookies.push(cookie);
    },
    removeHistoryByHost(filter) {
      calls.historyFilters.push(filter);
      return Promise.resolve();
    },
    now: () => FIXED_NOW_MS,
    ...overrides,
  };
  return { deps, calls };
}

function testResolvePageTargetRejectsUnsupportedPages(): void {
  const aboutPrincipal = {
    schemeIs: (scheme: string) => scheme === "about",
    host: "",
    baseDomain: "",
    spec: "about:blank",
    originAttributes: {},
  } as unknown as nsIPrincipal;

  assertEquals(
    resolvePageTarget({ contentPrincipal: aboutPrincipal }),
    null,
    "about: pages must not be resolved as cleanable targets",
  );
  assertEquals(
    resolvePageTarget({ contentPrincipal: null }),
    null,
    "missing principals must not be resolved",
  );

  const target = resolvePageTarget({
    contentPrincipal: makeTarget().principal,
    browsingContext: { originAttributes: { userContextId: 3 } },
  });
  assert(target !== null, "https pages should resolve to a target");
  assertEquals(target.host, "www.example.com", "target should keep the host");
  assertEquals(
    target.baseDomain,
    "example.com",
    "target should keep the base domain",
  );
  assertEquals(
    target.url,
    "https://www.example.com/page",
    "target should show the full page URL",
  );
}

function testCookieMatchesPageScopesHostAndOriginAttributes(): void {
  const target = makeTarget("www.example.com", {
    userContextId: 2,
    privateBrowsingId: 0,
  });

  assert(
    cookieMatchesPage(makeCookie({ name: "host" }), target),
    "host-only cookies for the page should match",
  );
  assert(
    cookieMatchesPage(
      makeCookie({ name: "domain", host: ".example.com" }),
      target,
    ),
    "parent-domain cookies for the page should match",
  );
  assert(
    !cookieMatchesPage(
      makeCookie({ name: "other", host: "other.example.com" }),
      target,
    ),
    "other subdomain cookies must not match",
  );
  assert(
    !cookieMatchesPage(
      makeCookie({
        name: "container",
        originAttributes: { userContextId: 7 },
      }),
      target,
    ),
    "cookies from another container must not match",
  );
  assert(
    !cookieMatchesPage(
      makeCookie({
        name: "private",
        originAttributes: { userContextId: 2, privateBrowsingId: 1 },
      }),
      target,
    ),
    "private cookies from the same container must not match",
  );
  assert(
    !cookieMatchesPage(
      makeCookie({
        name: "partitioned",
        originAttributes: {
          userContextId: 2,
          partitionKey: { baseDomain: "other.test" },
        },
      }),
      target,
    ),
    "cookies partitioned under another top-level site must not match",
  );
}

async function testClearPageDataWithoutCookiesKeepsCookies(): Promise<void> {
  const target = makeTarget();
  const { deps, calls } = createDeps([]);

  const result = await clearPageDataWithoutCookies(target, deps);

  assertEquals(result.failedFlags, 0, "successful clearing reports no failure");
  assertEquals(calls.deletePrincipal.length, 1, "one principal clear is sent");
  assertEquals(
    calls.deletePrincipal[0].principal,
    target.principal,
    "the page principal is cleared",
  );
  assertEquals(
    calls.deletePrincipal[0].isUserRequest,
    true,
    "clearing is a user request",
  );
  const flags = calls.deletePrincipal[0].flags;
  assertEquals(
    flags & FLAGS.CLEAR_COOKIES,
    0,
    "cookie flag must not be present",
  );
  assertEquals(
    flags & FLAGS.CLEAR_DOM_STORAGES,
    FLAGS.CLEAR_DOM_STORAGES,
    "site storage flag should be present",
  );
  assertEquals(
    flags & FLAGS.CLEAR_ALL_CACHES,
    FLAGS.CLEAR_ALL_CACHES,
    "cache flag should be present",
  );
}

async function testClearPageDataReportsFailedFlags(): Promise<void> {
  const target = makeTarget();
  const { deps, calls } = createDeps([]);
  calls.failedFlags = FLAGS.CLEAR_ALL_CACHES;
  const result = await clearPageDataWithoutCookies(target, deps);
  assertEquals(
    result.failedFlags,
    FLAGS.CLEAR_ALL_CACHES,
    "failed flags should be propagated to the caller",
  );
}

async function testForgetPageActivityScopesCookiesAndHistory(): Promise<void> {
  const target = makeTarget();
  const nowMicros = FIXED_NOW_MS * 1000;
  const recent = makeCookie({
    name: "recent",
    creationTime: nowMicros - 60 * 1000 * 1000,
  });
  const recentDomain = makeCookie({
    name: "recentDomain",
    host: ".example.com",
    creationTime: nowMicros - 2 * 60 * 1000 * 1000,
  });
  const old = makeCookie({
    name: "old",
    creationTime: nowMicros - 10 * 60 * 1000 * 1000,
  });
  const otherSite = makeCookie({
    name: "other",
    host: "other.test",
    creationTime: nowMicros,
  });
  const { deps, calls } = createDeps([recent, recentDomain, old, otherSite]);

  const result = await forgetPageActivity(target, "fiveMinutes", deps);

  assertEquals(
    result.removedCookies,
    2,
    "only recent page cookies are removed",
  );
  assert(calls.removedCookies.includes(recent), "recent cookie is removed");
  assert(
    calls.removedCookies.includes(recentDomain),
    "recent domain cookie is removed",
  );
  assert(!calls.removedCookies.includes(old), "older cookie remains");
  assert(
    !calls.removedCookies.includes(otherSite),
    "other site cookie remains",
  );
  assertEquals(
    calls.historyFilters.length,
    1,
    "history clearing receives one host filter",
  );
  assertEquals(
    calls.historyFilters[0].host,
    "www.example.com",
    "history filter targets the page host",
  );
  assertEquals(
    calls.historyFilters[0].beginDate.getTime(),
    FIXED_NOW_MS - FORGET_RANGES.fiveMinutes,
    "history range starts at the selected timespan",
  );
  assertEquals(
    calls.historyFilters[0].endDate.getTime(),
    FIXED_NOW_MS,
    "history range ends now",
  );
}

async function testForgetPageActivityUsesSelectedRange(): Promise<void> {
  const target = makeTarget();
  const nowMicros = FIXED_NOW_MS * 1000;
  const thirtyMinutesAgo = makeCookie({
    name: "thirtyMinutesAgo",
    creationTime: nowMicros - 30 * 60 * 1000 * 1000,
  });
  const twoHoursAgo = makeCookie({
    name: "twoHoursAgo",
    creationTime: nowMicros - 3 * 60 * 60 * 1000 * 1000,
  });
  const { deps, calls } = createDeps([thirtyMinutesAgo, twoHoursAgo]);

  const twoHours = await forgetPageActivity(target, "twoHours", deps);
  assertEquals(
    twoHours.removedCookies,
    1,
    "two-hour range removes only the 30-minute-old cookie",
  );
  assert(
    calls.historyFilters[0].beginDate.getTime() ===
      FIXED_NOW_MS - FORGET_RANGES.twoHours,
    "two-hour history range is used",
  );

  const another = createDeps([thirtyMinutesAgo, twoHoursAgo]);
  const day = await forgetPageActivity(target, "twentyFourHours", another.deps);
  assertEquals(
    day.removedCookies,
    2,
    "24-hour range removes both cookies",
  );

  const threeDaysAgo = makeCookie({
    name: "threeDaysAgo",
    creationTime: nowMicros - 3 * 24 * 60 * 60 * 1000 * 1000,
  });
  const allTimeDeps = createDeps([thirtyMinutesAgo, twoHoursAgo, threeDaysAgo]);
  const allTime = await forgetPageActivity(
    target,
    "allTime",
    allTimeDeps.deps,
  );
  assertEquals(
    allTime.removedCookies,
    3,
    "all-time range removes every matching page cookie",
  );
  assertEquals(
    allTimeDeps.calls.historyFilters[0].beginDate.getTime(),
    0,
    "all-time history range starts at the epoch",
  );
}

function testCloseTabOnlyPreservesOtherTabs(): void {
  const calls = { openTab: 0, removed: [] as unknown[] };
  const tab = {} as XULElement;
  const other = {} as XULElement;
  const win = {
    gBrowser: {
      tabs: [tab, other],
      addTab: () => {
        throw new Error("addTab should not be called");
      },
      removeTab: (removed: XULElement) => {
        calls.removed.push(removed);
      },
    },
    BrowserCommands: {
      openTab: () => {
        calls.openTab++;
      },
    },
  };
  const closed = closeTabOnly(
    win as unknown as Parameters<typeof closeTabOnly>[0],
    tab,
  );
  assertEquals(closed, true, "existing tab should close");
  assertEquals(calls.openTab, 0, "new tab is not opened when others remain");
  assertEquals(calls.removed.length, 1, "only the target tab is removed");
  assert(calls.removed[0] === tab, "the requested tab is removed");
}

function testCloseTabOnlyKeepsBrowserOpenOnLastTab(): void {
  const calls = { openTab: 0, removed: [] as unknown[] };
  const tab = {} as XULElement;
  const win = {
    gBrowser: {
      tabs: [tab],
      addTab: () => {
        throw new Error("addTab fallback should not be called");
      },
      removeTab: (removed: XULElement) => {
        calls.removed.push(removed);
      },
    },
    BrowserCommands: {
      openTab: () => {
        calls.openTab++;
      },
    },
  };
  const closed = closeTabOnly(
    win as unknown as Parameters<typeof closeTabOnly>[0],
    tab,
  );
  assertEquals(closed, true, "last tab should close");
  assertEquals(
    calls.openTab,
    1,
    "a fresh tab opens before closing the last one",
  );
  assertEquals(calls.removed.length, 1, "target tab is removed");
  assert(calls.removed[0] === tab, "the requested tab is removed");
}

function testCloseTabOnlyIgnoresMissingTab(): void {
  const calls = { removed: 0 };
  const win = {
    gBrowser: {
      tabs: [{} as XULElement],
      addTab: () => {
        throw new Error("addTab should not be called");
      },
      removeTab: () => {
        calls.removed++;
      },
    },
  };
  const closed = closeTabOnly(
    win as unknown as Parameters<typeof closeTabOnly>[0],
    {} as XULElement,
  );
  assertEquals(closed, false, "unknown tab is not removed");
  assertEquals(calls.removed, 0, "no removal is attempted");
}

async function testControllerForgetClosesOnlyContextTab(): Promise<void> {
  const target = makeTarget();
  const tab = {} as XULElement;
  const otherTab = {} as XULElement;
  const browser = { contentPrincipal: target.principal };
  const calls = { removed: [] as XULElement[], openTab: 0 };
  const win = {
    gBrowser: {
      tabs: [tab, otherTab],
      selectedTab: otherTab,
      getBrowserForTab: (requested: XULElement) =>
        requested === tab ? browser : {},
      addTab: () => {
        throw new Error("addTab should not be called");
      },
      removeTab: (removed: XULElement) => {
        calls.removed.push(removed);
      },
    },
    TabContextMenu: { contextTab: tab },
    BrowserCommands: {
      openTab: () => {
        calls.openTab++;
      },
    },
  };
  const { deps, calls: depsCalls } = createDeps([
    makeCookie({ name: "recent" }),
  ]);
  const controller = new TabDataCleanerController(
    win as unknown as Window,
    () => deps,
  );

  controller.openFromContextMenu();
  assertEquals(controller.isOpen(), true, "dialog opens for the context tab");
  assert(controller.target() !== null, "target resolves for the context tab");
  assertEquals(
    controller.target()?.host,
    "www.example.com",
    "context tab page is shown",
  );

  await controller.forget("fiveMinutes");

  assertEquals(controller.isOpen(), false, "dialog closes after forget");
  assertEquals(
    depsCalls.historyFilters.length,
    1,
    "history clearing ran for the page",
  );
  assertEquals(calls.removed.length, 1, "only one tab is closed");
  assert(calls.removed[0] === tab, "context tab is closed, not selected tab");
  assertEquals(calls.openTab, 0, "browser stays open with other tabs");
}

async function testControllerActionsUpdateStatus(): Promise<void> {
  const target = makeTarget();
  const tab = {} as XULElement;
  const win = {
    gBrowser: {
      tabs: [tab],
      selectedTab: tab,
      getBrowserForTab: () => ({ contentPrincipal: target.principal }),
      addTab: () => {
        throw new Error("addTab should not be called");
      },
      removeTab: () => {},
    },
    TabContextMenu: { contextTab: tab },
    BrowserCommands: { openTab: () => {} },
  };
  const { deps, calls } = createDeps([]);
  const controller = new TabDataCleanerController(
    win as unknown as Window,
    () => deps,
  );
  controller.openForTab(tab);

  await controller.clearDataWithoutCookies();
  assertEquals(
    controller.status().kind,
    "success",
    "page data action succeeds",
  );
  assertEquals(calls.deletePrincipal.length, 1, "principal data was cleared");
  assertEquals(controller.isOpen(), true, "dialog stays open after clearing");
}

const tests: TestCase[] = [
  {
    name: "resolve page target rejects unsupported pages",
    fn: testResolvePageTargetRejectsUnsupportedPages,
  },
  {
    name: "cookie matching scopes host and origin attributes",
    fn: testCookieMatchesPageScopesHostAndOriginAttributes,
  },
  {
    name: "clear page data without cookies keeps cookies",
    fn: testClearPageDataWithoutCookiesKeepsCookies,
  },
  {
    name: "clear page data reports failed flags",
    fn: testClearPageDataReportsFailedFlags,
  },
  {
    name: "forget page activity scopes cookies and history",
    fn: testForgetPageActivityScopesCookiesAndHistory,
  },
  {
    name: "forget page activity uses selected range",
    fn: testForgetPageActivityUsesSelectedRange,
  },
  {
    name: "close tab only preserves other tabs",
    fn: testCloseTabOnlyPreservesOtherTabs,
  },
  {
    name: "close tab only keeps browser open on last tab",
    fn: testCloseTabOnlyKeepsBrowserOpenOnLastTab,
  },
  {
    name: "close tab only ignores missing tab",
    fn: testCloseTabOnlyIgnoresMissingTab,
  },
  {
    name: "controller forget closes only context tab",
    fn: testControllerForgetClosesOnlyContextTab,
  },
  {
    name: "controller actions update status",
    fn: testControllerActionsUpdateStatus,
  },
];

export async function runAllTests(): Promise<void> {
  await runTests("tabDataCleaner.test.ts", tests);
}
