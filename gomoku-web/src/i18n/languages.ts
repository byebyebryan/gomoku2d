interface BaseLanguage {
  label: string;
  locale: string;
  matches: (tag: Intl.Locale, earlier: readonly Intl.Locale[]) => boolean;
}

function traditional({ language, script, region }: Intl.Locale) {
  return language === "zh" &&
    (script === "Hant" || (!script && (region === "TW" || region === "HK" || region === "MO")));
}

export const baseLanguages = {
  en: {
    label: "English",
    locale: "en",
    matches: (tag) => tag.language === "en",
  },
  "zh-Hans": {
    label: "中文",
    locale: "zh-Hans",
    matches(tag, earlier) {
      if (tag.language !== "zh") return false;
      if (tag.script) return tag.script === "Hans";
      if (tag.region === "CN" || tag.region === "SG") return true;
      // Browsers can append a bare "zh" to a Traditional Chinese preference.
      return tag.baseName === "zh" && !earlier.some(traditional);
    },
  },
} as const satisfies Record<string, BaseLanguage>;

export type BaseId = keyof typeof baseLanguages;
export type Locale = (typeof baseLanguages)[BaseId]["locale"];

export interface Variant {
  label: string;
  base: BaseId;
}

// Variants are selected explicitly. Formatting and document language always
// come from the base, even when a variant supplies a different game title.
export const variants = {
  laocheng: { label: "老程", base: "zh-Hans" },
} satisfies Record<string, Variant>;
export type VariantId = keyof typeof variants;
export type LanguageId = BaseId | VariantId;

// Short spellings are for incoming links only. Stored choices use pack IDs.
export const urlAliases = new Map<string, LanguageId>([["zh", "zh-Hans"]]);
