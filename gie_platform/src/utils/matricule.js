import { countryToIso2 } from "./countryFlag";

export const MATRICULE_SEQ_PAD = 5;
export const MATRICULE_PREFIX_MAX = 8;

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

function legacySuggestMatriculePrefix(companyName) {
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

function brandMatriculeStem(companyName) {
  const clean = lettersOnly(companyName);
  if (!clean) return "";
  if (clean.includes("KPPAY") || (clean.startsWith("KPP") && clean.includes("PAY"))) {
    return "KPP";
  }
  if (clean.includes("POLYGONE")) return "KPL";
  return "";
}

export function suggestMatriculePrefix(companyName, context = {}) {
  const name = String(companyName || context.companyName || "");
  const stem = brandMatriculeStem(name);
  if (!stem) return legacySuggestMatriculePrefix(name);

  const type = String(context.companyType || "").trim();
  const iso = countryToIso2(context.country);
  const clean = lettersOnly(name);

  if (type === "holding" || (!type && clean.endsWith("GROUP"))) return `${stem}G`;
  if (type === "mother") return `${stem}S`;
  if ((type === "subsidiary" || !type) && iso) return `${stem}${iso}`;
  if (type === "subsidiary") return legacySuggestMatriculePrefix(name);
  if (iso) return `${stem}${iso}`;
  return `${stem}S`;
}

export function formatMatricule(prefix, sequence) {
  const p = normalizeMatriculePrefix(prefix);
  const seq = String(Math.max(1, Number(sequence) || 1)).padStart(
    MATRICULE_SEQ_PAD,
    "0",
  );
  return `${p}-${seq}`;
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

export function reserveMockMatricule(settings, existingMatricules) {
  const prefix = normalizeMatriculePrefix(settings.matriculePrefix);
  const maxExisting = maxMatriculeSequenceForPrefix(existingMatricules, prefix);
  const nextSeq = Math.max(settings.matriculeNextSeq || 1, maxExisting + 1);
  const matricule = formatMatricule(prefix, nextSeq);

  return {
    matricule,
    settings: { ...settings, matriculePrefix: prefix, matriculeNextSeq: nextSeq + 1 },
  };
}
