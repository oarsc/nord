// SPDX-License-Identifier: MPL-2.0

import { createSignal, onCleanup, onMount, Show } from "solid-js";
import i18next from "i18next";
import { addI18nObserver } from "#i18n/config-browser-chrome.ts";
import type { TabDataCleanerController } from "./controller.ts";
import { FORGET_RANGE_KEYS, type ForgetRangeKey } from "./types.ts";

const translate = i18next.t as unknown as (
  key: string,
  options?: Record<string, string>,
) => string;

const FORGET_LABEL_KEYS: Record<ForgetRangeKey, string> = {
  fiveMinutes: "tabDataCleaner.dialog.forget.fiveMinutes",
  twoHours: "tabDataCleaner.dialog.forget.twoHours",
  twentyFourHours: "tabDataCleaner.dialog.forget.twentyFourHours",
  allTime: "tabDataCleaner.dialog.forget.allTime",
};

export function TabDataCleanerDialog(props: {
  controller: TabDataCleanerController;
}) {
  const controller = props.controller;
  const [revision, setRevision] = createSignal(0);

  addI18nObserver(() => {
    setRevision((value) => value + 1);
  });

  const t = (key: string, options?: Record<string, string>): string => {
    revision();
    return translate(key, options);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!controller.isOpen() || controller.busy()) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      controller.close();
    }
  };

  onMount(() => {
    globalThis.addEventListener("keydown", handleKeyDown, true);
  });
  onCleanup(() => {
    globalThis.removeEventListener("keydown", handleKeyDown, true);
  });

  const handleBackdropClick = (event: MouseEvent) => {
    if (event.target !== event.currentTarget) return;
    if (!controller.busy()) controller.close();
  };

  return (
    <Show when={controller.isOpen()}>
      <div
        id="tab-data-cleaner-overlay"
        class="tab-data-cleaner-overlay"
        data-visible="true"
        onClick={handleBackdropClick}
      >
        <div
          id="tab-data-cleaner-dialog"
          class="tab-data-cleaner-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tab-data-cleaner-title"
        >
          <header class="tab-data-cleaner-header">
            <h2 id="tab-data-cleaner-title">
              {t("tabDataCleaner.dialog.title")}
            </h2>
            <Show
              when={controller.target()}
              fallback={
                <p class="tab-data-cleaner-url">
                  {t("tabDataCleaner.dialog.unsupportedPage")}
                </p>
              }
            >
              {(target) => (
                <p
                  class="tab-data-cleaner-url"
                  title={target().url}
                  data-host={target().host}
                >
                  {target().url}
                </p>
              )}
            </Show>
          </header>

          <div class="tab-data-cleaner-body">
            <section class="tab-data-cleaner-section">
              <h3>{t("tabDataCleaner.dialog.pageData.heading")}</h3>
              <p>{t("tabDataCleaner.dialog.pageData.description")}</p>
              <button
                id="tab-data-cleaner-clear-data"
                type="button"
                class="tab-data-cleaner-button"
                disabled={(controller.busy() || !controller.target())
                  ? true
                  : undefined}
                onClick={() => {
                  void controller.clearDataWithoutCookies();
                }}
              >
                {t("tabDataCleaner.dialog.pageData.button")}
              </button>
            </section>

            <section class="tab-data-cleaner-section tab-data-cleaner-forget">
              <h3>{t("tabDataCleaner.dialog.forget.heading")}</h3>
              <p class="tab-data-cleaner-warning">
                {t("tabDataCleaner.dialog.forget.description")}
              </p>
              <div class="tab-data-cleaner-forget-actions">
                {FORGET_RANGE_KEYS.map((range) => (
                  <button
                    id={`tab-data-cleaner-forget-${range}`}
                    type="button"
                    class="tab-data-cleaner-button tab-data-cleaner-forget-button"
                    disabled={(controller.busy() || !controller.target())
                      ? true
                      : undefined}
                    onClick={() => {
                      void controller.forget(range);
                    }}
                  >
                    {t(FORGET_LABEL_KEYS[range])}
                  </button>
                ))}
              </div>
            </section>

            <Show when={controller.status()} keyed>
              {(status) => (
                <Show when={status.kind !== "idle"}>
                  <div
                    id="tab-data-cleaner-status"
                    class="tab-data-cleaner-status"
                    data-kind={status.kind}
                    role={status.kind === "error" ? "alert" : "status"}
                  >
                    {t(status.key, status.params)}
                  </div>
                </Show>
              )}
            </Show>
          </div>

          <footer class="tab-data-cleaner-footer">
            <button
              id="tab-data-cleaner-close"
              type="button"
              class="tab-data-cleaner-button"
              disabled={controller.busy() ? true : undefined}
              onClick={() => controller.close()}
            >
              {t("tabDataCleaner.dialog.close")}
            </button>
          </footer>
        </div>
      </div>
    </Show>
  );
}
