export const STANDALONE = "standalone";
export const HOLDING = "holding";
export const SUBSIDIARY = "subsidiary";

export const COMPANY_TYPE_LABELS = {
  [STANDALONE]: "Autonome",
  [HOLDING]: "Siège / Groupe",
  [SUBSIDIARY]: "Filiale",
};

export const COMPANY_TYPE_DESCRIPTIONS = {
  [STANDALONE]:
    "Entreprise indépendante sans filiales. Gestion classique sur un seul périmètre.",
  [HOLDING]:
    "Siège d'un groupe multinational. Peut créer des filiales et superviser leurs activités.",
  [SUBSIDIARY]:
    "Entité rattachée à un siège. Gère son propre périmètre RH et opérationnel.",
};

/**
 * Vue groupe (page filiales) : réservée aux sièges (holding).
 */
export function canShowGroupView(user) {
  return user?.companyType === HOLDING;
}
