import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  LANGUAGE_STORAGE_KEY,
} from "./languages";
import { TRANSLATIONS } from "./translations";
import { translateDynamicString } from "./dynamicPatterns";
import {
  translateCountryList,
  translateCountryName,
} from "./countryTranslator";
import PlatformDomTranslator from "./PlatformDomTranslator";
import { countryDisplayLabel } from "../utils/countryFlag";

const LanguageContext = createContext(null);

const LOCALE_BY_LANG = {
  fr: "fr-FR",
  en: "en-US",
  es: "es-ES",
  pt: "pt-PT",
  ar: "ar",
};

function readStoredLanguage() {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (LANGUAGES.some((l) => l.code === stored)) return stored;
  } catch {
    /* ignore */
  }
  return DEFAULT_LANGUAGE;
}

function applyDocumentLanguage(code) {
  const lang = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
  document.documentElement.setAttribute("lang", lang.code);
  // Garde la structure applicative LTR (sidebar gauche + sélecteur de langue en haut à droite)
  document.documentElement.setAttribute("dir", "ltr");
  document.documentElement.setAttribute("data-lang-dir", lang.dir);
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readStoredLanguage);

  useEffect(() => {
    applyDocumentLanguage(language);
  }, [language]);

  const setLanguage = useCallback((code) => {
    if (!LANGUAGES.some((l) => l.code === code)) return;
    setLanguageState(code);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
    } catch {
      /* ignore */
    }
  }, []);

  const t = useCallback(
    (key, fallback) => {
      const fromKeys =
        TRANSLATIONS[language]?.[key] ?? TRANSLATIONS[DEFAULT_LANGUAGE]?.[key];
      if (fromKeys !== undefined) return fromKeys;
      const source = fallback ?? key;
      return language === "fr"
        ? source
        : translateDynamicString(source, language);
    },
    [language],
  );

  const tr = useCallback(
    (text) =>
      language === "fr" ? text : translateDynamicString(text, language),
    [language],
  );

  const translateCountry = useCallback(
    (name) => {
      const raw = String(name || "").trim();
      if (!raw) return name;
      if (raw.includes(",")) {
        const sep = language === "ar" ? "، " : ", ";
        return raw
          .split(/\s*,\s*/)
          .map((part) => translateCountry(part))
          .join(sep);
      }
      const abrege = countryDisplayLabel(raw);
      if (abrege === "RDC" || abrege === "RCA") return abrege;
      if (language === "fr") return abrege || raw;
      return translateCountryName(raw, language) || abrege || raw;
    },
    [language],
  );

  const translateCountries = useCallback(
    (listOrText) => {
      if (Array.isArray(listOrText)) {
        return listOrText.map((c) => translateCountry(c));
      }
      if (language === "fr") return countryDisplayLabel(listOrText) || listOrText;
      return translateCountryList(listOrText, language) || countryDisplayLabel(listOrText) || listOrText;
    },
    [language, translateCountry],
  );

  const locale = LOCALE_BY_LANG[language] || "fr-FR";

  const value = useMemo(
    () => ({
      language,
      locale,
      setLanguage,
      t,
      tr,
      translateCountry,
      translateCountries,
    }),
    [language, locale, setLanguage, t, tr, translateCountry, translateCountries],
  );

  return (
    <LanguageContext.Provider value={value}>
      <PlatformDomTranslator language={language} />
      {children}
    </LanguageContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage doit être utilisé dans <LanguageProvider>");
  }
  return ctx;
}
