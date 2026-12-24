// SPDX-License-Identifier: MPL-2.0

import { createSignal } from "solid-js";
import i18next from "i18next";
import { addI18nObserver } from "#i18n/config-browser-chrome.ts";
import type { TabDataCleanerController } from "./controller.ts";

const LABEL_KEY = "tabDataCleaner.menu.label";

export const TAB_DATA_CLEANER_MENU_ID = "context_manageTabData";

export function TabDataCleanerMenuItem(props: {
  controller: TabDataCleanerController;
}) {
  const [label, setLabel] = createSignal(i18next.t(LABEL_KEY));

  addI18nObserver(() => {
    setLabel(i18next.t(LABEL_KEY));
  });

  return (
    <xul:menuitem
      id={TAB_DATA_CLEANER_MENU_ID}
      data-floorp-context-menu-key="floorp.tab-data-cleaner.open"
      label={label()}
      onCommand={() => {
        props.controller.openFromContextMenu();
      }}
    />
  );
}
