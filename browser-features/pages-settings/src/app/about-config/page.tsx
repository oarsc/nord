/* -*- indent-tabs-mode: nil; js-indent-level: 2 -*-
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import type {} from "@/types/settings_format.d.ts";
import styles from "@/components/common/settings-sections.module.css";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ExternalLink,
  Globe,
  Grip,
  Menu,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/common/button.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/common/card.tsx";
import { Switch } from "@/components/common/switch.tsx";
import {
  ABOUT_CONFIG_GROUPS,
  type AboutConfigOption,
  type AboutConfigValues,
  getAboutConfigValues,
  getDefaultAboutConfigValues,
  saveAboutConfigValue,
} from "./dataManager.ts";

const GROUP_ICONS = {
  tabs: Grip,
  "tab-context-menu": Menu,
  "external-links": Globe,
} as const;

/** About:config preferences added recently, exposed as direct switches. */
export default function Page() {
  const { t } = useTranslation();
  const [values, setValues] = useState<AboutConfigValues>(
    getDefaultAboutConfigValues,
  );
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await getAboutConfigValues();
      if (!cancelled) {
        setValues(loaded);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggle = useCallback(
    (option: AboutConfigOption, next: boolean) => {
      setSaveFailed(false);
      setValues((current) => ({ ...current, [option.pref]: next }));
      setPending((current) => new Set(current).add(option.pref));

      saveAboutConfigValue(option.pref, next)
        .catch((error) => {
          console.error(
            `[AboutConfig] Failed to save ${option.pref}:`,
            error,
          );
          setSaveFailed(true);
          setValues((current) => ({ ...current, [option.pref]: !next }));
        })
        .finally(() => {
          setPending((current) => {
            const nextPending = new Set(current);
            nextPending.delete(option.pref);
            return nextPending;
          });
        });
    },
    [],
  );

  return (
    <div className={`floorp-settings-page ${styles.page}`}>
      <div className="floorp-page-header">
        <h1 className="floorp-page-heading">{t("aboutConfig.title")}</h1>
        <p className="floorp-page-description">
          {t("aboutConfig.description")}
        </p>
        <div className="mt-4">
          <Button
            variant="secondary"
            size="sm"
            className="inline-flex items-center gap-2"
            onClick={() =>
              (globalThis as unknown as Window).NRAddTab("about:config")}
          >
            <ExternalLink className="size-4" />
            {t("aboutConfig.openAboutConfig")}
          </Button>
        </div>
      </div>

      <div className={styles.sections}>
        {loading
          ? (
            <Card className={styles.section}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <SlidersHorizontal className="size-5" />
                  {t("aboutConfig.title")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p role="status" className="text-sm text-muted-foreground">
                  {t("ui.loading")}
                </p>
              </CardContent>
            </Card>
          )
          : ABOUT_CONFIG_GROUPS.map((group) => {
            const Icon = GROUP_ICONS[group.id as keyof typeof GROUP_ICONS] ??
              SlidersHorizontal;
            return (
              <Card className={styles.section} key={group.id}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Icon className="size-5" />
                    {t(group.titleKey)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {t(group.descriptionKey)}
                  </p>
                  {group.options.map((option) => (
                    <div className={styles.row} key={option.pref}>
                      <div className="space-y-1">
                        <label
                          htmlFor={option.id}
                          className="font-medium cursor-pointer"
                        >
                          {t(option.titleKey)}
                        </label>
                        {option.descriptionKey && (
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            {t(option.descriptionKey)}
                          </p>
                        )}
                        <code className="block text-xs text-muted-foreground font-mono break-all">
                          {option.pref}
                        </code>
                      </div>
                      <Switch
                        id={option.id}
                        checked={values[option.pref] ??
                          option.defaultValue}
                        disabled={pending.has(option.pref)}
                        onChange={(event) => {
                          // The async save runs after React clears currentTarget.
                          const next = event.currentTarget.checked;
                          handleToggle(option, next);
                        }}
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
      </div>

      {saveFailed && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {t("aboutConfig.saveFailed")}
        </p>
      )}
    </div>
  );
}
