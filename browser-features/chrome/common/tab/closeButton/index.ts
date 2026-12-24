/* -*- indent-tabs-mode: nil; js-indent-level: 2 -*-
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { onCleanup } from "solid-js";
import style from "./style.css?inline";

export const TAB_CLOSE_BUTTON_PREF = "browser.tabs.closeButton";

/**
 * Hides the tab close button when `browser.tabs.closeButton` is true.
 *
 * The preference defaults to false in `static/gecko/pref/override.ini` and is
 * observed live so changing it from about:config updates every open window.
 */
export class TabCloseButton {
  private readonly styleElement = document.createElement("style");
  private readonly handlePrefChange = () => this.update();

  constructor() {
    this.styleElement.setAttribute("data-nord-feature", "tab-close-button");
    document.head?.appendChild(this.styleElement);
    this.update();
    Services.prefs.addObserver(TAB_CLOSE_BUTTON_PREF, this.handlePrefChange);
    onCleanup(() => {
      Services.prefs.removeObserver(
        TAB_CLOSE_BUTTON_PREF,
        this.handlePrefChange,
      );
      this.styleElement.remove();
    });
  }

  private update(): void {
    const hideCloseButton = Services.prefs.getBoolPref(
      TAB_CLOSE_BUTTON_PREF,
      false,
    );
    this.styleElement.textContent = hideCloseButton ? style : "";
  }
}
