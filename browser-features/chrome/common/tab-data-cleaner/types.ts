// SPDX-License-Identifier: MPL-2.0

export interface PageTarget {
  url: string;
  host: string;
  baseDomain: string;
  principal: nsIPrincipal;
  originAttributes: Record<string, unknown>;
}

export interface CookieLike {
  name: string;
  host: string;
  rawHost?: string;
  path: string;
  originAttributes: Record<string, unknown>;
  creationTime?: number;
  lastAccessed?: number;
  isSession?: boolean;
  isPartitioned?: boolean;
}

export interface ClearDataFlagsLike {
  CLEAR_COOKIES: number;
  CLEAR_DOM_STORAGES: number;
  CLEAR_ALL_CACHES: number;
}

export interface HistoryFilter {
  host: string;
  beginDate: Date;
  endDate: Date;
}

export interface CleanerDeps {
  flags: ClearDataFlagsLike;
  deleteDataFromPrincipal(
    principal: nsIPrincipal,
    flags: number,
    onDone: (failedFlags: number) => void,
  ): void;
  listCookies(): CookieLike[];
  removeCookie(cookie: CookieLike): void;
  removeHistoryByHost(filter: HistoryFilter): Promise<void>;
  now(): number;
}

export interface ClearResult {
  failedFlags: number;
  removedCount: number;
}

export interface ForgetResult {
  removedCookies: number;
}

export const FORGET_RANGES = {
  fiveMinutes: 5 * 60 * 1000,
  twoHours: 2 * 60 * 60 * 1000,
  twentyFourHours: 24 * 60 * 60 * 1000,
  allTime: 0,
} as const;

export type ForgetRangeKey = keyof typeof FORGET_RANGES;

export const FORGET_RANGE_KEYS: readonly ForgetRangeKey[] = [
  "fiveMinutes",
  "twoHours",
  "twentyFourHours",
  "allTime",
];

export interface DialogStatus {
  kind: "idle" | "working" | "success" | "error";
  key: string;
  params?: Record<string, string>;
}
