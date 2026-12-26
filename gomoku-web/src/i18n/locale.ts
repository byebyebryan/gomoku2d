import { baseLanguages, urlAliases, variants, type BaseId, type LanguageId, type Variant, type VariantId } from "./languages";

export type { LanguageId, Locale } from "./languages";
export type Catalog<T> = Readonly<Record<LanguageId, T>>;

const baseIds = Object.keys(baseLanguages) as BaseId[];

function language(id: LanguageId, base: BaseId, label: string) {
  return { id, base, label, locale: baseLanguages[base].locale };
}

export const languages = [
  ...baseIds.map((id) => language(id, id, baseLanguages[id].label)),
  ...Object.entries<Variant>(variants).map(([id, variant]) => {
    if (baseIds.some((base) => base === id)) throw new Error(`Duplicate language ID: ${id}`);
    return language(id as VariantId, variant.base, variant.label);
  }),
];

export function byLanguage<T>(get: (id: LanguageId, base: BaseId) => T): Catalog<T> {
  return Object.fromEntries(languages.map(({ id, base }) => [id, get(id, base)])) as Catalog<T>;
}

export const locales = byLanguage((_, base) => baseLanguages[base].locale);

// Whole strings, lists and formatter functions are replaced as units. Nested
// records (e.g. the guide's prompts) can override just one field.
type Patch<T> = T extends ((...args: never[]) => unknown) | readonly unknown[] ? T
  : T extends object ? { [K in keyof T]?: Patch<T[K]> }
  : T;

export type Messages<T extends object, Overrides extends string = VariantId> = { en: T }
  & Record<Exclude<BaseId, "en">, NoInfer<T>>
  & Partial<Record<Overrides, Patch<NoInfer<T>>>>;

function merge<T extends object>(base: T, patch: object): T {
  const result = { ...base };
  for (const key of Object.keys(patch) as (keyof T)[]) {
    const value = (patch as Partial<T>)[key];
    if (value === undefined) continue;
    const current = base[key];
    result[key] = current && typeof current === "object" && !Array.isArray(current)
      ? merge(current, value as object)
      : value;
  }
  return result;
}

// The English entry defines the keys and formatter signatures for this
// feature. Each catalog stays in the chunk that uses it.
export function catalog<T extends object>(messages: Messages<T>): Catalog<T> {
  return byLanguage((id, base) => {
    const original = messages[base];
    const patch = messages[id];
    return id === base || !patch ? original : merge(original, patch);
  });
}

export const LANGUAGE_KEY = "gomoku2d.ui-language.v1";

export function browserLanguage(preferences: readonly string[]): BaseId {
  const earlier: Intl.Locale[] = [];
  for (const tag of preferences) {
    let locale: Intl.Locale;
    try {
      locale = new Intl.Locale(tag);
    } catch {
      continue;
    }
    const id = baseIds.find((key) => baseLanguages[key].matches(locale, earlier));
    if (id) return id;
    earlier.push(locale);
  }
  return "en";
}

export interface LanguageChoice {
  id: LanguageId;
  automatic: boolean;
  source: "preference" | "link" | "unsaved";
}

function choice(override: LanguageId | null, source: LanguageChoice["source"] = "preference"): LanguageChoice {
  return {
    id: override ?? browserLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]),
    automatic: override === null,
    source,
  };
}

function registeredId(value: string | null) {
  return languages.find(({ id }) => id === value)?.id;
}

// Consume the hint before BrowserRouter reads the entry. Back and reload
// then use the clean URL, without another navigation or a preference write.
export function takeLanguageFromUrl(): LanguageChoice | null {
  const url = new URL(window.location.href);
  const values = url.searchParams.getAll("lang");
  if (values.length !== 1) return null;
  const id = registeredId(values[0]) ?? urlAliases.get(values[0]);
  if (!id) return null;
  url.searchParams.delete("lang");
  window.history.replaceState(window.history.state, "", url);
  return choice(id, "link");
}

export function readLanguage(): LanguageChoice {
  try {
    const saved = registeredId(window.localStorage.getItem(LANGUAGE_KEY));
    if (saved) return choice(saved);
  } catch {
    // No game or profile storage is needed to choose a language.
  }
  return choice(null);
}

export function saveLanguage(override: LanguageId | null): LanguageChoice {
  try {
    if (override === null) window.localStorage.removeItem(LANGUAGE_KEY);
    else window.localStorage.setItem(LANGUAGE_KEY, override);
    return choice(override);
  } catch {
    return choice(override, "unsaved");
  }
}
