// SPDX-License-Identifier: MPL-2.0

const { AppConstants } = ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs",
);

const SOURCE_NAME_PREFIX = "nord-l10n";
const OVERRIDE_RESOURCE_ROOT = "resource://app/nord-l10n";
const LOCALE_TOPIC = "intl:app-locales-changed";
const LANGPACK_STARTUP_TOPIC = "webextension-langpack-startup";
const LANGPACK_SHUTDOWN_TOPIC = "webextension-langpack-shutdown";
const SHUTDOWN_TOPIC = "profile-before-change";

/**
 * Nord replacements for language-pack resources whose literal values contain
 * "Firefox". The Runtime Fluent transform rewrites literal "Firefox" to
 * "Floorp" and "Mozilla" to "Ablaze"; keeping these localized resources in a
 * shadow source inside the active langpack metasource prevents that rewrite
 * from reaching Nord UI.
 */
export const NORD_L10N_OVERRIDE_FILES: readonly string[] = [
  "branding/brand.ftl",
  "browser/appExtensionFields.ftl",
  "browser/policies/policies-descriptions.ftl",
  "browser/profile/default-bookmarks.ftl",
  "devtools/client/aboutdebugging.ftl",
  "devtools/client/application.ftl",
  "toolkit/about/aboutAddons.ftl",
  "toolkit/about/aboutTelemetry.ftl",
  "toolkit/branding/brandings.ftl",
];

export const NORD_L10N_OVERRIDE_LOCALES: readonly string[] = ["en-GB"];

let installed = false;
const registeredSourceNames = new Set<string>();

function productCodeName(): string {
  return AppConstants.MOZ_BUILD_APP.replace(/\//g, "-");
}

export function nordLangpackId(locale: string): string {
  return `langpack-${locale}-${productCodeName()}`;
}

function sourceNameForLocale(locale: string): string {
  return `${SOURCE_NAME_PREFIX}-${locale}`;
}

function makeOverrideSource(
  locale: string,
  langpackId: string,
): L10nFileSource {
  const prePath = `${OVERRIDE_RESOURCE_ROOT}/{locale}/`;
  const index = NORD_L10N_OVERRIDE_FILES.map((file) =>
    `${OVERRIDE_RESOURCE_ROOT}/${locale}/${file}`
  );
  return new L10nFileSource(
    sourceNameForLocale(locale),
    langpackId,
    [locale],
    prePath,
    {},
    index,
  );
}

function hasLangpackSources(langpackId: string): boolean {
  const registry = L10nRegistry.getInstance();
  return registry.hasSource(`toolkit-${langpackId}`) ||
    registry.hasSource(`browser-${langpackId}`);
}

function unregisterLocale(locale: string): void {
  const sourceName = sourceNameForLocale(locale);
  if (!registeredSourceNames.delete(sourceName)) return;
  const registry = L10nRegistry.getInstance();
  if (registry.hasSource(sourceName)) {
    registry.removeSources([sourceName]);
  }
}

function registerLocale(
  locale: string,
  langpackId: string,
  reorder = false,
): void {
  if (!Services.locale.appLocalesAsBCP47.includes(locale)) {
    unregisterLocale(locale);
    return;
  }
  if (!hasLangpackSources(langpackId)) {
    unregisterLocale(locale);
    return;
  }

  const sourceName = sourceNameForLocale(locale);
  const registry = L10nRegistry.getInstance();
  if (registry.hasSource(sourceName)) {
    if (!reorder) {
      registeredSourceNames.add(sourceName);
      return;
    }
    registry.removeSources([sourceName]);
    registeredSourceNames.delete(sourceName);
  }

  // Sources later in the same metasource take precedence. Register after the
  // language pack so our overrides win for the files we replace.
  registry.registerSources([makeOverrideSource(locale, langpackId)]);
  registeredSourceNames.add(sourceName);
}

function refreshLocales(reorder = false): void {
  for (const locale of NORD_L10N_OVERRIDE_LOCALES) {
    registerLocale(locale, nordLangpackId(locale), reorder);
  }
}

function langpackIdFromSubject(subject: unknown): string | null {
  try {
    const wrapper = (subject as { wrappedJSObject?: unknown })?.wrappedJSObject;
    const langpack = (wrapper as { langpack?: { langpackId?: unknown } })
      ?.langpack;
    return typeof langpack?.langpackId === "string"
      ? langpack.langpackId
      : null;
  } catch {
    return null;
  }
}

function handleObservation(_subject: unknown, topic: string): void {
  switch (topic) {
    case LOCALE_TOPIC:
      refreshLocales();
      break;
    case LANGPACK_STARTUP_TOPIC: {
      const langpackId = langpackIdFromSubject(_subject);
      if (!langpackId) break;
      for (const locale of NORD_L10N_OVERRIDE_LOCALES) {
        if (langpackId === nordLangpackId(locale)) {
          registerLocale(locale, langpackId, true);
        }
      }
      break;
    }
    case LANGPACK_SHUTDOWN_TOPIC: {
      const langpackId = langpackIdFromSubject(_subject);
      if (!langpackId) break;
      for (const locale of NORD_L10N_OVERRIDE_LOCALES) {
        if (langpackId === nordLangpackId(locale)) {
          unregisterLocale(locale);
        }
      }
      break;
    }
    case SHUTDOWN_TOPIC:
      for (const locale of NORD_L10N_OVERRIDE_LOCALES) {
        unregisterLocale(locale);
      }
      unsubscribe();
      break;
  }
}

const observer = handleObservation;
let subscribed = false;

function unsubscribe(): void {
  if (!subscribed) return;
  subscribed = false;
  for (
    const topic of [
      LOCALE_TOPIC,
      LANGPACK_STARTUP_TOPIC,
      LANGPACK_SHUTDOWN_TOPIC,
      SHUTDOWN_TOPIC,
    ]
  ) {
    try {
      Services.obs.removeObserver(observer, topic);
    } catch {
      // Shutdown should continue even if an observer was never registered.
    }
  }
}

function subscribe(): void {
  if (subscribed) return;
  subscribed = true;
  Services.obs.addObserver(observer, LOCALE_TOPIC);
  Services.obs.addObserver(observer, LANGPACK_STARTUP_TOPIC);
  Services.obs.addObserver(observer, LANGPACK_SHUTDOWN_TOPIC);
  Services.obs.addObserver(observer, SHUTDOWN_TOPIC);
}

export function installNordLocaleOverrides(): void {
  if (installed) return;
  installed = true;
  subscribe();
  refreshLocales();
}
