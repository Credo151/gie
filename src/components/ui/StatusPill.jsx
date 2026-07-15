import React from "react";

/**
 * Pastille de statut (ex. Actif / Inactif) — style gestion produits.
 * @param {string} status - libellé affiché
 * @param {string} [activeWhen] - valeur considérée comme « actif » (défaut : Actif)
 * @param {"active"|"inactive"|"neutral"|"busy"|"free"|"disabled"} [tone] - force la couleur (sinon déduite).
 * @param {Record<string, "active"|"inactive"|"neutral"|"busy"|"free"|"disabled">} [toneByStatus] - mapping par libellé.
 * @param {"default"|"neutral"} [inactiveTone] - « neutral » : inactif gris-bleu (ex. groupes CRM)
 */
export default function StatusPill({
  status,
  activeWhen = "Actif",
  tone,
  toneByStatus,
  className = "",
  inactiveTone = "default",
}) {
  const inferred =
    toneByStatus && status != null && toneByStatus[status] ? toneByStatus[status] : undefined;
  const resolvedTone = tone || inferred;
  const active = status === activeWhen;
  const finalTone = resolvedTone || (active ? "active" : inactiveTone === "neutral" ? "neutral" : "inactive");
  return (
    <span
      className={`product-status-pill ${className}`.trim()}
      data-status={finalTone}
    >
      {status}
    </span>
  );
}
