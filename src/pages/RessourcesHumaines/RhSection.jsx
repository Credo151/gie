import React from "react";
import { useLocation } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";

const SECTION_TITLES = {
  "tableau-de-bord": "Tableau de bord RH",
  employes: "Employés",
  departements: "Départements",
  paie: "Paie",
  presences: "Présences",
  conges: "Congés",
  recrutement: "Recrutement",
  "documents-rh": "Documents RH",
  performances: "Performances",
  developpement: "Développement",
};

export default function RhSection() {
  const segment = useLocation().pathname.split("/").filter(Boolean).pop() || "";
  const title = SECTION_TITLES[segment] || "Ressources Humaines";

  return (
    <section className="rh-section">
      <BreadcrumbTrail
        items={[
          { label: "Ressources Humaines", to: "/ressources-humaines/tableau-de-bord" },
          { label: title, current: true },
        ]}
      />
      <header className="rh-section__head">
        <h1 className="rh-section__title">{title}</h1>
      </header>
      <p className="rh-section__placeholder">Contenu à venir — {title}.</p>
    </section>
  );
}
