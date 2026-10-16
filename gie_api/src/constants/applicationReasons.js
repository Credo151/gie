/** Motifs de refus d'une demande d'inscription, repris dans l'e-mail au candidat. */
export const REJECTION_REASONS = {
  missing_documents: "Pièces justificatives manquantes",
  outdated_file: "Dossier pas à jour (documents expirés ou informations obsolètes)",
  incomplete_info: "Informations incomplètes ou incohérentes",
  invalid_tax_id: "Numéro fiscal (NIF / IFU) invalide ou introuvable",
  not_eligible: "Activité ou structure non éligible à la plateforme",
  other: "Autre motif",
};

export const REJECTION_REASON_KEYS = Object.keys(REJECTION_REASONS);
