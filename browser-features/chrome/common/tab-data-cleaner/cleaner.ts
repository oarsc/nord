// SPDX-License-Identifier: MPL-2.0

import type {
  CleanerDeps,
  ClearResult,
  CookieLike,
  ForgetRangeKey,
  ForgetResult,
  PageTarget,
} from "./types.ts";
import { FORGET_RANGES } from "./types.ts";

interface PageBrowserLike {
  contentPrincipal?: unknown;
  currentURI?: { spec?: string };
  browsingContext?: {
    originAttributes?: Record<string, unknown>;
  };
}

interface PlacesUtilsModule {
  PlacesUtils: {
    history: {
      removeByFilter(filter: {
        host: string;
        beginDate: Date;
        endDate: Date;
      }): Promise<unknown>;
    };
  };
}

interface TabCloserWindow {
  gBrowser?: {
    tabs: XULElement[];
    addTab(url: string, options?: Record<string, unknown>): XULElement;
    removeTab(tab: XULElement, options?: { animate?: boolean }): void;
  };
  BrowserCommands?: { openTab(options?: Record<string, unknown>): void };
}

let cachedPlacesUtils: PlacesUtilsModule["PlacesUtils"] | null = null;

function getPlacesUtils(): PlacesUtilsModule["PlacesUtils"] {
  if (cachedPlacesUtils) return cachedPlacesUtils;
  const module = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs",
  ) as unknown as PlacesUtilsModule;
  cachedPlacesUtils = module.PlacesUtils;
  return cachedPlacesUtils;
}

export function createDefaultCleanerDeps(): CleanerDeps {
  return {
    flags: {
      CLEAR_COOKIES: Services.clearData.CLEAR_COOKIES ?? 0,
      CLEAR_DOM_STORAGES: Services.clearData.CLEAR_DOM_STORAGES ?? 0,
      CLEAR_ALL_CACHES: Services.clearData.CLEAR_ALL_CACHES ?? 0,
    },
    deleteDataFromPrincipal(principal, flags, onDone) {
      const callback =
        ((failedFlags: number) =>
          onDone(failedFlags)) as unknown as nsIClearDataCallback;
      Services.clearData.deleteDataFromPrincipal(
        principal,
        true,
        flags,
        callback,
      );
    },
    listCookies() {
      const manager = Services.cookies;
      const cookies = Array.from(manager.cookies ?? []);
      const sessionCookies = Array.from(manager.sessionCookies ?? []);
      return [...cookies, ...sessionCookies] as unknown as CookieLike[];
    },
    removeCookie(cookie) {
      Services.cookies.remove(
        cookie.host,
        cookie.name,
        cookie.path,
        cookie.originAttributes,
      );
    },
    async removeHistoryByHost(filter) {
      await getPlacesUtils().history.removeByFilter(filter);
    },
    now: () => Date.now(),
  };
}

export function resolvePageTarget(
  browser: PageBrowserLike | null | undefined,
): PageTarget | null {
  const principal = browser?.contentPrincipal as
    | nsIPrincipal
    | null
    | undefined;
  if (!principal || typeof principal.schemeIs !== "function") return null;
  if (!principal.schemeIs("http") && !principal.schemeIs("https")) return null;

  const host = principal.host;
  if (!host) return null;

  const url = principal.spec || principal.URI?.spec ||
    browser?.currentURI?.spec || `${principal.scheme}://${host}/`;
  const originAttributes = {
    ...(principal.originAttributes ??
      browser?.browsingContext?.originAttributes ?? {}),
  };

  return {
    url,
    host,
    baseDomain: principal.baseDomain || host,
    principal,
    originAttributes,
  };
}

function originAttributesMatch(
  cookieAttributes: Record<string, unknown> | undefined,
  pageAttributes: Record<string, unknown> | undefined,
): boolean {
  const cookie = cookieAttributes ?? {};
  const page = pageAttributes ?? {};
  if ((Number(cookie.userContextId ?? 0)) !== Number(page.userContextId ?? 0)) {
    return false;
  }
  if (
    Number(cookie.privateBrowsingId ?? 0) !==
      Number(page.privateBrowsingId ?? 0)
  ) {
    return false;
  }
  const partitionKey = cookie.partitionKey as
    | { baseDomain?: string }
    | undefined;
  const pageBaseDomain = page.partitionKey &&
      typeof page.partitionKey === "object"
    ? (page.partitionKey as { baseDomain?: string }).baseDomain
    : undefined;
  if (
    partitionKey?.baseDomain && pageBaseDomain &&
    partitionKey.baseDomain !== pageBaseDomain
  ) {
    return false;
  }
  return true;
}

export function cookieMatchesPage(
  cookie: CookieLike,
  target: PageTarget,
): boolean {
  if (
    !originAttributesMatch(cookie.originAttributes, target.originAttributes)
  ) {
    return false;
  }
  const rawHost = cookie.host || cookie.rawHost || "";
  const cookieHost = rawHost.replace(/^\./, "").toLowerCase();
  const pageHost = target.host.toLowerCase();
  if (!cookieHost || !pageHost) return false;
  return pageHost === cookieHost || pageHost.endsWith(`.${cookieHost}`);
}

function cookieKey(cookie: CookieLike): string {
  let attributes = "";
  try {
    attributes = JSON.stringify(cookie.originAttributes ?? {});
  } catch {
    attributes = "";
  }
  return [
    cookie.host || cookie.rawHost || "",
    cookie.name,
    cookie.path,
    attributes,
  ].join("\u0001");
}

function matchingCookies(
  deps: CleanerDeps,
  target: PageTarget,
): CookieLike[] {
  const seen = new Set<string>();
  const result: CookieLike[] = [];
  for (const cookie of deps.listCookies()) {
    if (!cookie || !cookieMatchesPage(cookie, target)) continue;
    const key = cookieKey(cookie);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cookie);
  }
  return result;
}

function removeMatchingCookies(
  deps: CleanerDeps,
  cookies: readonly CookieLike[],
): number {
  const errors: string[] = [];
  let removed = 0;
  for (const cookie of cookies) {
    try {
      deps.removeCookie(cookie);
      removed++;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (errors.length > 0) {
    throw new Error(errors.join("; "));
  }
  return removed;
}

function requestDeleteDataFromPrincipal(
  deps: CleanerDeps,
  principal: nsIPrincipal,
  flags: number,
): Promise<number> {
  return new Promise((resolve) => {
    deps.deleteDataFromPrincipal(principal, flags, (failedFlags) => {
      resolve(failedFlags);
    });
  });
}

export async function clearPageDataWithoutCookies(
  target: PageTarget,
  deps: CleanerDeps,
): Promise<ClearResult> {
  const baseFlags = deps.flags.CLEAR_DOM_STORAGES |
    deps.flags.CLEAR_ALL_CACHES;
  // Keep cookies untouched even if a platform flag combination changes.
  const flags = (baseFlags & ~deps.flags.CLEAR_COOKIES) >>> 0;
  const failedFlags = await requestDeleteDataFromPrincipal(
    deps,
    target.principal,
    flags,
  );
  return { failedFlags, removedCount: 0 };
}

export async function forgetPageActivity(
  target: PageTarget,
  range: ForgetRangeKey,
  deps: CleanerDeps,
): Promise<ForgetResult> {
  const rangeMs = FORGET_RANGES[range];
  const nowMs = deps.now();
  const fromMs = rangeMs === 0 ? 0 : nowMs - rangeMs;
  const fromMicros = fromMs * 1000;

  const cookies = matchingCookies(deps, target).filter((cookie) => {
    const creationTime = Number(cookie.creationTime ?? 0);
    return creationTime >= fromMicros;
  });
  const removedCookies = removeMatchingCookies(deps, cookies);

  await deps.removeHistoryByHost({
    host: target.host,
    beginDate: new Date(fromMs),
    endDate: new Date(nowMs),
  });

  return { removedCookies };
}

export function closeTabOnly(
  win: TabCloserWindow | null | undefined,
  tab: XULElement | null | undefined,
): boolean {
  if (!win?.gBrowser || !tab) return false;
  const tabs = Array.from(win.gBrowser.tabs ?? []);
  if (!tabs.includes(tab)) return false;

  if (tabs.length === 1) {
    const browserCommands = win.BrowserCommands ??
      (globalThis as unknown as {
        BrowserCommands?: TabCloserWindow["BrowserCommands"];
      })
        .BrowserCommands;
    if (browserCommands && typeof browserCommands.openTab === "function") {
      browserCommands.openTab();
    } else {
      win.gBrowser.addTab("about:newtab", {
        triggeringPrincipal: Services.scriptSecurityManager
          .getSystemPrincipal(),
        inBackground: false,
      });
    }
  }

  win.gBrowser.removeTab(tab);
  return true;
}
