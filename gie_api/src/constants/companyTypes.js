/** Entreprise autonome, sans filiales. */
export const STANDALONE = "standalone";

/** Siège / holding — peut créer et superviser des filiales. */
export const HOLDING = "holding";

/** Filiale rattachée à un holding. */
export const SUBSIDIARY = "subsidiary";

export const COMPANY_TYPES = [STANDALONE, HOLDING, SUBSIDIARY];

export const COMPANY_TYPE_LABELS = {
  [STANDALONE]: "Autonome",
  [HOLDING]: "Siège / Groupe",
  [SUBSIDIARY]: "Filiale",
};
