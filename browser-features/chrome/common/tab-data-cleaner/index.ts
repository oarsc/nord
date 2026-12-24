// SPDX-License-Identifier: MPL-2.0

import { render } from "@nora/solid-xul";
import { onCleanup } from "solid-js";
import {
  noraComponent,
  NoraComponentBase,
} from "#features-chrome/utils/base.ts";
import { TabDataCleanerController } from "./controller.ts";
import { TabDataCleanerDialog } from "./dialog.tsx";
import {
  TAB_DATA_CLEANER_MENU_ID,
  TabDataCleanerMenuItem,
} from "./tab-context-menu.tsx";
import style from "./style.css?inline";

const STYLE_ID = "tab-data-cleaner-style";
const MOUNT_ID = "tab-data-cleaner-mount";

@noraComponent(import.meta.hot)
export default class TabDataCleaner extends NoraComponentBase {
  init(): void {
    if (typeof document === "undefined") {
      this.logger.warn(
        "Document is unavailable; skip initializing tab data cleaner.",
      );
      return;
    }

    const styleElement = document.createElement("style");
    styleElement.id = STYLE_ID;
    styleElement.textContent = style;
    document.getElementById(STYLE_ID)?.remove();
    document.head?.appendChild(styleElement);
    onCleanup(() => styleElement.remove());

    const controller = new TabDataCleanerController(window);

    const tabContextMenu = document.getElementById("tabContextMenu");
    if (!tabContextMenu) {
      this.logger.error(
        "Failed to locate #tabContextMenu; tab data cleaner menu will not be injected.",
      );
    } else if (document.getElementById(TAB_DATA_CLEANER_MENU_ID)) {
      this.logger.info(
        "Tab data cleaner menu item already exists; skip duplicate injection.",
      );
    } else {
      const marker = document.getElementById("context_selectAllTabs");
      try {
        const disposeMenu = render(
          () => TabDataCleanerMenuItem({ controller }),
          tabContextMenu,
          {
            marker: marker?.parentElement === tabContextMenu
              ? marker
              : undefined,
          },
        );
        onCleanup(disposeMenu);
      } catch (error) {
        this.logger.error(
          "Failed to render tab data cleaner context menu item",
          error,
        );
      }

      const captureContextTab = () => {
        controller.captureContextTab(globalThis.TabContextMenu?.contextTab);
      };
      tabContextMenu.addEventListener("popupshowing", captureContextTab);
      tabContextMenu.addEventListener("popupshown", captureContextTab);
      onCleanup(() => {
        tabContextMenu.removeEventListener("popupshowing", captureContextTab);
        tabContextMenu.removeEventListener("popupshown", captureContextTab);
      });
    }

    const mainWindow = document.getElementById("main-window");
    if (!mainWindow) {
      this.logger.error(
        "Failed to locate #main-window; tab data cleaner dialog will not be mounted.",
      );
      return;
    }

    const mount = document.createElement("div");
    mount.id = MOUNT_ID;
    mount.style.display = "contents";
    document.getElementById(MOUNT_ID)?.remove();
    mainWindow.appendChild(mount);
    onCleanup(() => mount.remove());

    try {
      const disposeDialog = render(
        () => TabDataCleanerDialog({ controller }),
        mount,
      );
      onCleanup(disposeDialog);
    } catch (error) {
      this.logger.error(
        "Failed to render tab data cleaner dialog",
        error,
      );
    }
  }
}
