import React from "react";
import { useLocation } from "react-router-dom";
import { MODULE_LABELS } from "../constants/routes";
import { SIDEBAR_MODULE_KEY } from "../constants/sidebarModules";
import ComingSoonNotice from "../components/ui/ComingSoonNotice";

const COPY = {
  finances:
    "Comptabilité, trésorerie et suivi financier de l’entreprise. Module en cours de développement.",
  statistiques:
    "Tableaux de bord et indicateurs d’activité. Module en cours de développement.",
};

export default function ModuleBientot() {
  const segment = String(useLocation().pathname || "")
    .split("/")
    .filter(Boolean)[0];
  const moduleKey = SIDEBAR_MODULE_KEY[segment];
  const title = MODULE_LABELS[moduleKey] || "Module";
  const text =
    COPY[moduleKey] ||
    "Ce module est en cours de développement et sera disponible prochainement.";

  return (
    <div className="admin-page">
      <h1>{title}</h1>
      <ComingSoonNotice title="Bientôt disponible">{text}</ComingSoonNotice>
    </div>
  );
}
