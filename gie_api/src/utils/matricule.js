import { HOLDING, MOTHER, SUBSIDIARY } from "../constants/companyTypes.js";
import { countryToIso2 } from "./countryNames.js";

export const MATRICULE_SEQ_PAD = 5;
export const MATRICULE_PREFIX_MAX = 8;

const LEGACY_AUTO_PREFIXES = new Set(["KP", "KPG", "KPBJ", "EMP"]);

/** Nettoie et normalise le préfixe (lettres uniquement, majuscules). */
export function normalizeMatriculePrefix(raw) {
  const cleaned = String(raw || "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();

  if (!cleaned) return "EMP";
  return cleaned.slice(0, MATRICULE_PREFIX_MAX);
}

function lettersOnly(value) {
  return String(value || "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();
}

/** Ancienne suggestion, encore utile hors marques K-POLYGONE / KP PAY. */
export function legacySuggestMatriculePrefix(companyName) {
  const clean = lettersOnly(companyName);

  if (!clean) return "EMP";
  if (clean.length <= 6) return clean.slice(0, Math.min(3, clean.length));

  const vowels = "AEIOUY";
  let prefix = clean[0];
  for (let i = 1; i < clean.length && prefix.length < 2; i += 1) {
    if (!vowels.includes(clean[i])) prefix += clean[i];
  }

  return prefix || clean.slice(0, 3);
}

/** Marque à 3 lettres : K-POLYGONE → KPL, KP PAY → KPP. */
export function brandMatriculeStem(companyName) {
  const clean = lettersOnly(companyName);
  if (!clean) return "";
  if (clean.includes("KPPAY") || (clean.startsWith("KPP") && clean.includes("PAY"))) {
    return "KPP";
  }
  if (clean.includes("POLYGONE")) return "KPL";
  return "";
}

/**
 * Suggestion de préfixe.
 * K-POLYGONE GROUP → KPLG, K-POLYGONE SAS → KPLS, filiale Bénin → KPLBJ.
 * @param {string} companyName
 * @param {{ companyType?: string, country?: string }} [context]
 */
export function suggestMatriculePrefix(companyName, context = {}) {
  const name = String(companyName || context.companyName || "");
  const stem = brandMatriculeStem(name);
  if (!stem) return legacySuggestMatriculePrefix(name);

  const type = String(context.companyType || "").trim();
  const iso = countryToIso2(context.country);
  const clean = lettersOnly(name);

  if (type === HOLDING || (!type && clean.endsWith("GROUP"))) return `${stem}G`;
  if (type === MOTHER) return `${stem}S`;
  if ((type === SUBSIDIARY || !type) && iso) return `${stem}${iso}`;
  if (type === SUBSIDIARY) return legacySuggestMatriculePrefix(name);
  if (iso) return `${stem}${iso}`;
  return `${stem}S`;
}

/** Préfixe encore issu de l'ancienne règle, donc remplaçable à la migration. */
export function isReplaceableMatriculePrefix(prefix, companyName) {
  const current = normalizeMatriculePrefix(prefix);
  if (LEGACY_AUTO_PREFIXES.has(current)) return true;
  return current === legacySuggestMatriculePrefix(companyName);
}

/**
 * Premier préfixe libre à partir de la suggestion.
 * @param {string} desired
 * @param {Iterable<string>} taken
 */
export function nextAvailableMatriculePrefix(desired, taken) {
  const used = new Set(
    [...taken].map((value) => normalizeMatriculePrefix(value)).filter(Boolean),
  );
  const base = normalizeMatriculePrefix(desired);
  if (!used.has(base)) return base;

  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const letter of alphabet) {
    const candidate =
      base.length < MATRICULE_PREFIX_MAX
        ? `${base}${letter}`
        : `${base.slice(0, MATRICULE_PREFIX_MAX - 1)}${letter}`;
    if (!used.has(candidate)) return candidate;
  }
  for (const first of alphabet) {
    for (const second of alphabet) {
      const candidate = `${base.slice(0, Math.max(1, MATRICULE_PREFIX_MAX - 2))}${first}${second}`.slice(
        0,
        MATRICULE_PREFIX_MAX,
      );
      if (!used.has(candidate)) return candidate;
    }
  }
  return base;
}

export function formatMatricule(prefix, sequence) {
  const p = normalizeMatriculePrefix(prefix);
  const seq = String(Math.max(1, Number(sequence) || 1)).padStart(
    MATRICULE_SEQ_PAD,
    "0",
  );
  return `${p}-${seq}`;
}

/** Matricule généré `PREFIXE-00001`. Null si le format n'est pas celui du système. */
export function parseGeneratedMatricule(matricule) {
  const match = String(matricule || "")
    .trim()
    .match(/^([A-Za-z]{1,8})-(\d+)$/);
  if (!match) return null;
  return {
    prefix: match[1].toUpperCase(),
    sequence: Number.parseInt(match[2], 10),
  };
}

export function parseMatriculeSequence(matricule, prefix) {
  const p = normalizeMatriculePrefix(prefix);
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = String(matricule || "").match(new RegExp(`^${escaped}-(\\d+)$`, "i"));
  return match ? Number.parseInt(match[1], 10) : null;
}

export function maxMatriculeSequenceForPrefix(matricules, prefix) {
  let max = 0;
  for (const matricule of matricules) {
    const seq = parseMatriculeSequence(matricule, prefix);
    if (seq != null && seq > max) max = seq;
  }
  return max;
}
