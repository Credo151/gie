/** Entreprise autonome, sans filiales. */
export const STANDALONE = "standalone";

/** Siège / holding — peut créer et superviser des filiales. */
export const HOLDING = "holding";

/**
 * Entreprise mère d'un groupe (ex. K-POLYGONE SAS, KP-PROPERTIES).
 * Rattachée à un siège ; peut créer ses propres filiales.
 */
export const MOTHER = "mother";

/** Filiale rattachée à un holding ou à une entreprise mère. */
export const SUBSIDIARY = "subsidiary";

export const COMPANY_TYPES = [STANDALONE, HOLDING, MOTHER, SUBSIDIARY];

export const COMPANY_TYPE_LABELS = {
  [STANDALONE]: "Autonome",
  [HOLDING]: "Siège / Groupe",
  [MOTHER]: "Entreprise mère",
  [SUBSIDIARY]: "Filiale",
};
