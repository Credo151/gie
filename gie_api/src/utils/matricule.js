export const MATRICULE_SEQ_PAD = 5;
export const MATRICULE_PREFIX_MAX = 8;

/** Nettoie et normalise le préfixe (lettres uniquement, majuscules). */
export function normalizeMatriculePrefix(raw) {
  const cleaned = String(raw || "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();

  if (!cleaned) return "EMP";
  return cleaned.slice(0, MATRICULE_PREFIX_MAX);
}

/** Suggestion par défaut à partir du nom d'entreprise (personnalisable ensuite). */
export function suggestMatriculePrefix(companyName) {
  const clean = String(companyName || "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();

  if (!clean) return "EMP";
  if (clean.length <= 6) return clean.slice(0, Math.min(3, clean.length));

  const vowels = "AEIOUY";
  let prefix = clean[0];
  for (let i = 1; i < clean.length && prefix.length < 2; i += 1) {
    if (!vowels.includes(clean[i])) prefix += clean[i];
  }

  return prefix || clean.slice(0, 3);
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
