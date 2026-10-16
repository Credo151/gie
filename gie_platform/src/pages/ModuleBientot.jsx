import React from "react";
import { useLocation } from "react-router-dom";
import { MODULE_LABELS } from "../constants/routes";
import { SIDEBAR_MODULE_KEY } from "../constants/sidebarModules";

const COPY = {
  finances:
    "Comptabilité, trésorerie et suivi financier de l’entreprise. Le déploiement se fera sur le même socle que les autres modules.",
  statistiques:
    "Tableaux de bord et indicateurs d’activité. Ce module sera branché progressivement.",
};

export default function ModuleBientot() {
  const segment = String(useLocation().pathname || "")
    .split("/")
    .filter(Boolean)[0];
  const moduleKey = SIDEBAR_MODULE_KEY[segment];
  const title = MODULE_LABELS[moduleKey] || "Module";
  const text =
    COPY[moduleKey] ||
    "Ce module sera bientôt disponible sur la plateforme.";

  return (
    <div className="admin-page">
      <h1>{title}</h1>
      <div className="admin-empty-state">
        <p>{text}</p>
      </div>
    </div>
  );
}
