/** Motifs de refus d'une demande d'inscription (mêmes clés que l'API). */
export const REJECTION_REASONS = [
  { key: "missing_documents", label: "Pièces justificatives manquantes" },
  {
    key: "outdated_file",
    label: "Dossier pas à jour (documents expirés ou informations obsolètes)",
  },
  { key: "incomplete_info", label: "Informations incomplètes ou incohérentes" },
  { key: "invalid_tax_id", label: "Numéro fiscal (NIF / IFU) invalide ou introuvable" },
  { key: "not_eligible", label: "Activité ou structure non éligible à la plateforme" },
  { key: "other", label: "Autre motif" },
];

export const REJECTION_REASON_LABELS = Object.fromEntries(
  REJECTION_REASONS.map((reason) => [reason.key, reason.label]),
);
