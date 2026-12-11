export const STANDALONE = "standalone";
export const HOLDING = "holding";
export const MOTHER = "mother";
export const SUBSIDIARY = "subsidiary";

export const COMPANY_TYPE_LABELS = {
  [STANDALONE]: "Autonome",
  [HOLDING]: "Siège / Groupe",
  [MOTHER]: "Entreprise mère",
  [SUBSIDIARY]: "Filiale",
};

export const COMPANY_TYPE_DESCRIPTIONS = {
  [STANDALONE]:
    "Entreprise indépendante sans filiales. Gestion classique sur un seul périmètre.",
  [HOLDING]:
    "Siège d'un groupe multinational. Peut créer des entreprises mères et superviser le groupe.",
  [MOTHER]:
    "Entreprise mère rattachée au siège. Peut créer et gérer ses propres filiales.",
  [SUBSIDIARY]:
    "Entité rattachée à une entreprise mère (ou au siège). Gère son propre périmètre RH et opérationnel.",
};

/**
 * Vue groupe : sièges et entreprises mères (pas les filiales).
 */
export function canShowGroupView(user) {
  return user?.companyType === HOLDING || user?.companyType === MOTHER;
}

/** Admin du siège groupe (peut créer mères ou filiales d'une mère). */
export function isTopGroupAdmin(user) {
  return user?.companyType === HOLDING;
}

/** Admin d'une entreprise mère (ne crée que des filiales). */
export function isMotherAdmin(user) {
  return user?.companyType === MOTHER;
}
