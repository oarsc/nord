// SPDX-License-Identifier: MPL-2.0

import { createSignal } from "solid-js";
import {
  clearPageDataWithoutCookies,
  closeTabOnly,
  createDefaultCleanerDeps,
  forgetPageActivity,
  resolvePageTarget,
} from "./cleaner.ts";
import type {
  CleanerDeps,
  DialogStatus,
  ForgetRangeKey,
  PageTarget,
} from "./types.ts";

interface BrowserWithPrincipal {
  contentPrincipal?: unknown;
  currentURI?: { spec?: string };
  browsingContext?: {
    originAttributes?: Record<string, unknown>;
  };
}

interface ControllerWindow extends Window {
  gBrowser?: {
    tabs: XULElement[];
    selectedTab?: XULElement;
    getBrowserForTab(tab: XULElement): unknown;
    addTab(url: string, options?: Record<string, unknown>): XULElement;
    removeTab(tab: XULElement, options?: { animate?: boolean }): void;
  };
  TabContextMenu?: { contextTab?: XULElement | null };
  BrowserCommands?: { openTab(options?: Record<string, unknown>): void };
}

export const TAB_DATA_CLEANER_STATUS_KEYS = {
  idle: "",
  working: "tabDataCleaner.dialog.status.working",
  dataDeleted: "tabDataCleaner.dialog.status.dataDeleted",
  partialError: "tabDataCleaner.dialog.status.partialError",
  forgot: "tabDataCleaner.dialog.status.forgetDone",
  error: "tabDataCleaner.dialog.status.error",
} as const;

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export class TabDataCleanerController {
  readonly #open = createSignal(false);
  readonly #busy = createSignal(false);
  readonly #target = createSignal<PageTarget | null>(null);
  readonly #tab = createSignal<XULElement | null>(null);
  readonly #status = createSignal<DialogStatus>({
    kind: "idle",
    key: TAB_DATA_CLEANER_STATUS_KEYS.idle,
  });

  readonly #win: ControllerWindow;
  readonly #depsFactory: () => CleanerDeps;
  #contextTab: XULElement | null = null;

  public readonly isOpen = this.#open[0];
  public readonly busy = this.#busy[0];
  public readonly target = this.#target[0];
  public readonly tab = this.#tab[0];
  public readonly status = this.#status[0];

  constructor(
    win: Window = window,
    depsFactory: () => CleanerDeps = createDefaultCleanerDeps,
  ) {
    this.#win = win as ControllerWindow;
    this.#depsFactory = depsFactory;
  }

  public captureContextTab(tab: XULElement | null | undefined): void {
    if (tab) this.#contextTab = tab;
  }

  public openFromContextMenu(): void {
    const contextTab = this.#win.TabContextMenu?.contextTab ??
      globalThis.TabContextMenu?.contextTab ??
      this.#contextTab ??
      this.#win.gBrowser?.selectedTab ??
      null;
    this.openForTab(contextTab);
  }

  public openForTab(tab: XULElement | null): void {
    this.#tab[1](tab);
    this.#target[1](this.resolveTarget(tab));
    this.#busy[1](false);
    this.#status[1]({
      kind: "idle",
      key: TAB_DATA_CLEANER_STATUS_KEYS.idle,
    });
    this.#open[1](true);
  }

  public close(): void {
    if (this.#busy[0]()) return;
    this.#open[1](false);
    this.#status[1]({
      kind: "idle",
      key: TAB_DATA_CLEANER_STATUS_KEYS.idle,
    });
  }

  public async clearDataWithoutCookies(): Promise<void> {
    const target = this.#target[0]();
    if (!target) return;
    await this.runAction(async () => {
      const result = await clearPageDataWithoutCookies(
        target,
        this.#depsFactory(),
      );
      if (result.failedFlags !== 0) {
        return {
          kind: "error",
          key: TAB_DATA_CLEANER_STATUS_KEYS.partialError,
        };
      }
      return {
        kind: "success",
        key: TAB_DATA_CLEANER_STATUS_KEYS.dataDeleted,
      };
    });
  }

  public async forget(range: ForgetRangeKey): Promise<void> {
    const target = this.#target[0]();
    const tab = this.#tab[0]();
    if (!target) return;
    await this.runAction(async () => {
      await forgetPageActivity(target, range, this.#depsFactory());
      this.#open[1](false);
      if (tab) {
        closeTabOnly(this.#win, tab);
      }
      return {
        kind: "success",
        key: TAB_DATA_CLEANER_STATUS_KEYS.forgot,
      };
    });
  }

  private resolveTarget(tab: XULElement | null): PageTarget | null {
    if (!tab || !this.#win.gBrowser) return null;
    try {
      const browser = this.#win.gBrowser.getBrowserForTab(tab) as
        | BrowserWithPrincipal
        | undefined;
      return resolvePageTarget(browser);
    } catch (error) {
      console.error("[TabDataCleaner] Failed to resolve page target", error);
      return null;
    }
  }

  private async runAction(
    action: () => DialogStatus | Promise<DialogStatus>,
  ): Promise<void> {
    if (this.#busy[0]()) return;
    this.#busy[1](true);
    this.#status[1]({
      kind: "working",
      key: TAB_DATA_CLEANER_STATUS_KEYS.working,
    });
    try {
      this.#status[1](await action());
    } catch (error) {
      console.error("[TabDataCleaner] Action failed", error);
      this.#status[1]({
        kind: "error",
        key: TAB_DATA_CLEANER_STATUS_KEYS.error,
        params: { error: errorMessage(error) },
      });
    } finally {
      this.#busy[1](false);
    }
  }
}
