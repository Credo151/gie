import { compteReference } from "../constants/comptesBancaires";

export const PASSERELLE_INTEGREE = "Intégrée";
export const PASSERELLE_HEBERGEE = "Hébergée";

export const CANAL_MODE = "mode";
export const CANAL_PASSERELLE = "passerelle";

export const CAT_ESPECES = "Espèces";
export const CAT_BANCAIRE = "Bancaire";
export const CAT_CHEQUE = "Chèque";
export const CAT_MOBILE = "Mobile Money";
export const CAT_CARTE = "Carte";

export const MODE_CATEGORIES = [
  CAT_ESPECES,
  CAT_BANCAIRE,
  CAT_CHEQUE,
  CAT_MOBILE,
  CAT_CARTE,
];

export const MOBILE_OPERATEURS = ["MTN", "Moov", "Orange", "Wave"];

function normalizeCategorie(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (["espèces", "especes", "cash", "physique"].includes(raw)) return CAT_ESPECES;
  if (["bancaire", "virement"].includes(raw)) return CAT_BANCAIRE;
  if (["chèque", "cheque"].includes(raw)) return CAT_CHEQUE;
  if (["mobile money", "mobile-money", "momo"].includes(raw)) return CAT_MOBILE;
  if (["carte", "carte bancaire"].includes(raw)) return CAT_CARTE;
  return "";
}

export function modeCategorie(mode) {
  const mapped = normalizeCategorie(mode?.categorie);
  if (mapped) return mapped;
  const hay = `${mode?.nom || ""} ${mode?.type || ""} ${mode?.operateur || ""}`.toLowerCase();
  if (/ch[eè]que/.test(hay)) return CAT_CHEQUE;
  if (/esp[eè]ce|cash/.test(hay)) return CAT_ESPECES;
  if (/mtn|moov|orange|wave|momo|mobile/.test(hay)) return CAT_MOBILE;
  if (/carte/.test(hay)) return CAT_CARTE;
  if (/virement|iban|bancaire/.test(hay)) return CAT_BANCAIRE;
  if (mode?.type === "Bancaire") return CAT_BANCAIRE;
  if (mode?.type === "Physique") return CAT_ESPECES;
  return "";
}

export function modeOperateur(mode) {
  const explicit = String(mode?.operateur || "").trim();
  if (explicit) return explicit;
  const hay = String(mode?.nom || "").toLowerCase();
  if (/\bmtn\b/.test(hay)) return "MTN";
  if (/moov/.test(hay)) return "Moov";
  if (/orange/.test(hay)) return "Orange";
  if (/wave/.test(hay)) return "Wave";
  return "";
}

export function modeDisplayName(mode) {
  if (!mode) return "";
  const cat = modeCategorie(mode);
  if (cat === CAT_MOBILE) {
    const operateur = modeOperateur(mode);
    return operateur ? `Mobile Money (${operateur})` : mode.nom || CAT_MOBILE;
  }
  return mode.nom || cat;
}

export function isHebergée(passerelle) {
  return String(passerelle?.hebergement || "") === PASSERELLE_HEBERGEE;
}

export function isIntégrée(passerelle) {
  return !isHebergée(passerelle);
}

export function activePaiementItems(list) {
  return (Array.isArray(list) ? list : []).filter(
    (item) => item && item.statut === "Actif",
  );
}

export function formatCompteNumero(numero, masquer = false) {
  const value = String(numero || "").trim();
  if (!value) return "—";
  if (!masquer) return value;
  const compact = value.replace(/\s+/g, "");
  if (compact.length <= 4) return "••••";
  return `•••• ${compact.slice(-4)}`;
}

function randomToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `pay-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function appOrigin() {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return "http://localhost:5173";
}

export function buildPaymentLink({ passerelle, payToken, factureRef }) {
  const token = payToken || randomToken();
  const origin = appOrigin();
  const returnUrl = `${origin}/paiement/${token}`;

  if (isHebergée(passerelle) && passerelle?.lienBase) {
    try {
      const url = new URL(passerelle.lienBase, origin);
      if (factureRef) url.searchParams.set("ref", String(factureRef));
      url.searchParams.set("return", returnUrl);
      return { lienPaiement: url.toString(), payToken: token };
    } catch {
      /* fallback GIE */
    }
  }

  return { lienPaiement: returnUrl, payToken: token };
}

/** URL publique lecture seule / paiement (encodée dans le QR facture). */
export function buildInvoicePublicUrl(payToken) {
  const token = payToken || randomToken();
  return {
    payToken: token,
    lienPublic: `${appOrigin()}/paiement/${token}`,
  };
}

export function snapshotInvoicePaiement({
  condition,
  canalKind,
  mode,
  passerelle,
  compte,
  afficherCompte = true,
  factureRef = "",
  existing,
} = {}) {
  const kind =
    canalKind ||
    (passerelle ? CANAL_PASSERELLE : mode ? CANAL_MODE : existing?.canalKind || "");
  const usePasserelle = kind === CANAL_PASSERELLE ? passerelle : null;
  const useMode = kind === CANAL_MODE ? mode : null;
  const categorie = modeCategorie(useMode);
  const operateur = modeOperateur(useMode);
  const useCompte =
    categorie === CAT_BANCAIRE || categorie === CAT_CHEQUE ? compte : null;
  const publicLink = buildInvoicePublicUrl(existing?.payToken);
  const payToken = publicLink.payToken;
  const passerelleLink = usePasserelle
    ? buildPaymentLink({ passerelle: usePasserelle, payToken, factureRef })
    : null;

  return {
    canalKind: kind,
    conditionId: condition?.id || "",
    conditionNom: condition?.nom || "",
    conditionDelai: condition?.delai || "",
    modeId: useMode?.id || "",
    modeNom: modeDisplayName(useMode),
    modeCategorie: categorie,
    modeOperateur: operateur,
    modeNumero: categorie === CAT_MOBILE ? String(useMode?.numero || "").trim() : "",
    modeOrdre: categorie === CAT_CHEQUE ? String(useMode?.ordre || "").trim() : "",
    modeAdresseCheque:
      categorie === CAT_CHEQUE ? String(useMode?.adresseCheque || "").trim() : "",
    passerelleId: usePasserelle?.id || "",
    passerelleNom: usePasserelle?.nom || "",
    passerelleType: usePasserelle
      ? isHebergée(usePasserelle)
        ? PASSERELLE_HEBERGEE
        : PASSERELLE_INTEGREE
      : "",
    /** Lien passerelle externe si hébergée ; sinon URL publique GIE. */
    lienPaiement: passerelleLink?.lienPaiement || publicLink.lienPublic,
    /** URL toujours valide pour le QR code sur la facture. */
    lienPublic: publicLink.lienPublic,
    payToken,
    compteId: useCompte?.id || "",
    compteBanque: useCompte?.banque || "",
    compteTitulaire: useCompte?.titulaire || "",
    compteNumero: compteReference(useCompte),
    compteSwift: useCompte?.swift || "",
    compteDevise: useCompte?.devise || "",
    afficherCompte: Boolean(
      useCompte && (categorie === CAT_CHEQUE || afficherCompte),
    ),
  };
}

export function findPaiementConfigItem(list, id) {
  if (!id) return null;
  return (Array.isArray(list) ? list : []).find(
    (item) => String(item.id) === String(id),
  ) || null;
}
