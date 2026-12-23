import React from "react";
import { useLocation } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ComingSoonNotice from "../../components/ui/ComingSoonNotice";
import { resolveNavModule } from "../../constants/navigationConfig";

const COPY = {
  "tableau-de-bord": "Montants dus, échéances proches et retards, toutes obligations confondues.",
  "taxes-ventes": "Taxe collectée sur les factures moins taxe déductible sur les achats (TVA ou équivalent local).",
  "autres-impots": "Impôt sur les bénéfices, patente, taxes locales et autres obligations propres au pays.",
  declarations: "Une déclaration par obligation et par période, avec son statut : à préparer, déposée, payée.",
  paiements: "Règlements aux administrations : date, montant, référence et justificatif.",
  echeancier: "Calendrier des dates limites calculé à partir des règles d’échéance de chaque obligation.",
};

/** Sous-pages Impôts pas encore branchées. */
export default function ImpotsBientot() {
  const segment = String(useLocation().pathname || "").split("/").filter(Boolean).pop();
  const child = resolveNavModule("impots")?.children?.find((c) => c.to === segment);
  const titre = child?.title || child?.label || "Impôts";

  return (
    <div className="flex flex-col gap-4">
      <BreadcrumbTrail
        items={[
          { label: "Impôts", to: "/admin/impots/charges-sociales" },
          { label: titre, current: true },
        ]}
      />
      <h1 className="m-0 text-xl font-bold text-slate-900">{titre}</h1>
      <ComingSoonNotice title="Bientôt disponible">
        {COPY[segment] || "Cette section sera disponible prochainement."}
      </ComingSoonNotice>
    </div>
  );
}
