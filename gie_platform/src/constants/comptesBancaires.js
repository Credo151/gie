/**
 * Référentiel et utilitaires pour les comptes bancaires (Paramètres → Paiements).
 *
 * Zones franc CFA (UEMOA / CEMAC) : le RIB = code banque + code guichet
 * + n° de compte + clé, et l'IBAN = code pays + clé IBAN + RIB.
 */

export const ZONE_UEMOA = "UEMOA";
export const ZONE_CEMAC = "CEMAC";

export const COMPTE_PAYS = [
  { code: "CI", nom: "Côte d'Ivoire", devise: "XOF", zone: ZONE_UEMOA },
  { code: "SN", nom: "Sénégal", devise: "XOF", zone: ZONE_UEMOA },
  { code: "BF", nom: "Burkina Faso", devise: "XOF", zone: ZONE_UEMOA },
  { code: "ML", nom: "Mali", devise: "XOF", zone: ZONE_UEMOA },
  { code: "NE", nom: "Niger", devise: "XOF", zone: ZONE_UEMOA },
  { code: "TG", nom: "Togo", devise: "XOF", zone: ZONE_UEMOA },
  { code: "BJ", nom: "Bénin", devise: "XOF", zone: ZONE_UEMOA },
  { code: "GW", nom: "Guinée-Bissau", devise: "XOF", zone: ZONE_UEMOA },
  { code: "CM", nom: "Cameroun", devise: "XAF", zone: ZONE_CEMAC },
  { code: "GA", nom: "Gabon", devise: "XAF", zone: ZONE_CEMAC },
  { code: "CG", nom: "Congo", devise: "XAF", zone: ZONE_CEMAC },
  { code: "TD", nom: "Tchad", devise: "XAF", zone: ZONE_CEMAC },
  { code: "CF", nom: "Centrafrique", devise: "XAF", zone: ZONE_CEMAC },
  { code: "GQ", nom: "Guinée équatoriale", devise: "XAF", zone: ZONE_CEMAC },
  { code: "GN", nom: "Guinée", devise: "GNF", zone: "" },
  { code: "GH", nom: "Ghana", devise: "GHS", zone: "" },
  { code: "NG", nom: "Nigeria", devise: "NGN", zone: "" },
  { code: "MA", nom: "Maroc", devise: "MAD", zone: "" },
  { code: "FR", nom: "France", devise: "EUR", zone: "" },
];

export const DEFAULT_PAYS_CODE = "CI";

export const COMPTE_DEVISES = ["XOF", "XAF", "EUR", "USD", "GBP", "GNF", "GHS", "NGN", "MAD"];

/** Longueur max de chaque bloc du RIB (zone CFA). */
export const RIB_LENGTHS = { codeBanque: 5, codeGuichet: 5, numero: 12, cle: 2 };

export function findPays(code) {
  const wanted = String(code || "").trim().toUpperCase();
  return COMPTE_PAYS.find((p) => p.code === wanted) || null;
}

/** Accepte un code ISO ou un nom de pays (import CSV) et renvoie le code. */
export function resolvePaysCode(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return "";
  return (
    COMPTE_PAYS.find((p) => p.code.toLowerCase() === raw || p.nom.toLowerCase() === raw)
      ?.code || ""
  );
}

/** Les pays de la zone CFA utilisent le RIB (code banque / guichet / clé). */
export function paysUsesRib(code) {
  return Boolean(findPays(code)?.zone);
}

export function normalizeIban(value) {
  return String(value || "").replace(/\s+/g, "").toUpperCase();
}

export function formatIban(value) {
  return normalizeIban(value).replace(/(.{4})/g, "$1 ").trim();
}

function mod97(numeric) {
  let remainder = 0;
  for (const digit of numeric) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder;
}

function ibanToNumeric(rearranged) {
  return rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
}

/** Contrôle IBAN : format + clé (modulo 97). Vide = valide (champ optionnel). */
export function isValidIban(value) {
  const iban = normalizeIban(value);
  if (!iban) return true;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  return mod97(ibanToNumeric(rearranged)) === 1;
}

/** Contrôle SWIFT / BIC (8 ou 11 caractères). Vide = valide. */
export function isValidSwift(value) {
  const swift = String(value || "").replace(/\s+/g, "").toUpperCase();
  if (!swift) return true;
  return /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(swift);
}

/** Calcule l'IBAN d'un compte de la zone CFA à partir de son RIB. */
export function ibanFromRib(paysCode, { codeBanque, codeGuichet, numero, cle } = {}) {
  if (!paysUsesRib(paysCode)) return "";
  const rib = [codeBanque, codeGuichet, numero, cle]
    .map((part) => String(part || "").replace(/\s+/g, "").toUpperCase())
    .join("");
  if (!/^[A-Z0-9]+$/.test(rib)) return "";
  const country = String(paysCode).toUpperCase();
  const check = 98 - mod97(ibanToNumeric(`${rib}${country}00`));
  return `${country}${String(check).padStart(2, "0")}${rib}`;
}

export function hasRib(compte) {
  return Boolean(compte?.codeBanque && compte?.codeGuichet && compte?.numero);
}

/** RIB lisible : « CI008 01234 012345678901 23 ». */
export function formatRib(compte) {
  return [compte?.codeBanque, compte?.codeGuichet, compte?.numero, compte?.cle]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * Référence à afficher (liste, facture) : IBAN s'il existe, sinon le RIB
 * complet, sinon le simple n° de compte (anciens enregistrements inclus).
 */
export function compteReference(compte) {
  if (!compte) return "";
  const iban = normalizeIban(compte.iban);
  if (iban) return formatIban(iban);
  if (hasRib(compte)) return formatRib(compte);
  return String(compte.numero || "").trim();
}
