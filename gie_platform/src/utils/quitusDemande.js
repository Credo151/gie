const ETATS_ENVOYEE = ["creee", "deja_connue", "envoyee"];

/**
 * État de la demande de société envoyée à Quitus, pour les écrans super-admin.
 * @param {{ etat?: string, message?: string } | null | undefined} demande
 * @returns {{ ton: "ok"|"attention"|"danger"|"neutre", label: string, message: string }}
 */
export function decrireDemandeQuitus(demande) {
  const etat = demande?.etat;
  if (etat === "deja_relie") {
    return { ton: "ok", label: "Reliée", message: "Cette entreprise est déjà reliée à Quitus." };
  }
  if (ETATS_ENVOYEE.includes(etat)) {
    return {
      ton: "attention",
      label: "En attente de Quitus",
      message:
        etat === "deja_connue"
          ? "Quitus a déjà cette demande. L'entreprise sera reliée dès que Quitus l'aura validée."
          : "Demande envoyée à Quitus. L'entreprise sera reliée dès que Quitus l'aura validée.",
    };
  }
  if (etat === "file_attente") {
    return {
      ton: "attention",
      label: "Envoi en attente",
      message:
        "Quitus n'a pas pu recevoir la demande pour l'instant. Elle sera renvoyée automatiquement.",
    };
  }
  if (etat === "parent_non_relie") {
    return {
      ton: "attention",
      label: "Attend le parent",
      message:
        "L'entreprise parente n'est pas encore reliée à Quitus. La demande partira automatiquement dès qu'elle le sera.",
    };
  }
  if (etat && etat !== "sans_quitus") {
    return {
      ton: "danger",
      label: "Refusée",
      message: `La demande n'a pas été acceptée${demande.message ? ` : ${demande.message}` : "."}`,
    };
  }
  return {
    ton: "neutre",
    label: "Non envoyée",
    message: "Aucune demande enregistrée pour cette entreprise : envoyez-la à Quitus.",
  };
}
