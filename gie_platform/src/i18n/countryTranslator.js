import { countryToIso2 } from "../utils/countryFlag.js";

const REGION_CODES = (() => {
  const codes = [];
  for (let i = 65; i <= 90; i++) {
    for (let j = 65; j <= 90; j++) {
      codes.push(String.fromCharCode(i) + String.fromCharCode(j));
    }
  }
  return codes;
})();

function normalizeKey(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/[\u2019`]/g, "'")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

let frNameToIsoCache = null;
const displayNamesCache = new Map();

function getDisplayNames(lang) {
  const locale = lang || "fr";
  if (!displayNamesCache.has(locale)) {
    try {
      displayNamesCache.set(
        locale,
        new Intl.DisplayNames([locale], { type: "region" }),
      );
    } catch {
      displayNamesCache.set(locale, null);
    }
  }
  return displayNamesCache.get(locale);
}

function getFrNameToIsoMap() {
  if (frNameToIsoCache) return frNameToIsoCache;
  const map = new Map();
  const dnFr = getDisplayNames("fr");
  const dnEn = getDisplayNames("en");
  for (const code of REGION_CODES) {
    try {
      const frName = dnFr?.of(code);
      if (frName && frName !== code && !/^\d+$/.test(frName)) {
        map.set(normalizeKey(frName), code);
      }
      const enName = dnEn?.of(code);
      if (enName && enName !== code && !/^\d+$/.test(enName)) {
        const key = normalizeKey(enName);
        if (!map.has(key)) map.set(key, code);
      }
    } catch {
      /* ignore invalid region code */
    }
  }
  frNameToIsoCache = map;
  return map;
}

export function resolveCountryIso2(nameOrCode) {
  const raw = String(nameOrCode || "").trim();
  if (!raw) return "";
  const direct = countryToIso2(raw);
  if (direct) return direct;
  return getFrNameToIsoMap().get(normalizeKey(raw)) || "";
}

/** Traduit un nom de pays (ex. « Guinée-Bissau », « Inde ») dans la langue active. */
export function translateCountryName(rawName, lang) {
  const trimmed = String(rawName || "").trim();
  if (!trimmed || lang === "fr") return rawName;
  if (trimmed === "Siège") {
    const siege = {
      en: "Headquarters",
      es: "Sede",
      pt: "Sede",
      ar: "المقر الرئيسي",
    };
    return siege[lang] || rawName;
  }
  const iso = resolveCountryIso2(trimmed);
  if (!iso) return null;
  const dn = getDisplayNames(lang);
  const translated = dn?.of(iso);
  return translated && translated !== iso ? translated : null;
}

/** Traduit une liste « Inde, Guinée-Bissau, Canada » si tous les éléments sont des pays. */
export function translateCountryList(text, lang) {
  if (!text || lang === "fr") return null;
  const parts = String(text).split(/\s*,\s*/);
  if (parts.length < 1) return null;
  let changed = false;
  const out = [];
  for (const part of parts) {
    // Gère un éventuel suffixe « +2 » (ex. « SAS, KP · +2 » ignoré car non-pays)
    const tr = translateCountryName(part, lang);
    if (!tr) return null;
    if (tr !== part) changed = true;
    out.push(tr);
  }
  const sep = lang === "ar" ? "، " : ", ";
  return changed ? out.join(sep) : null;
}
