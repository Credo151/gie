import React from "react";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ComingSoonNotice from "../../components/ui/ComingSoonNotice";

/** Sous-page réservée aux futurs états OHADA détaillés. */
export default function EtatsComptaBientot() {
  return (
    <div className="compta-dashboard">
      <BreadcrumbTrail
        items={[
          { label: "Comptabilité", to: "/admin/comptabilite/tableau-de-bord" },
          { label: "États", current: true },
        ]}
      />
      <header className="compta-dashboard__header">
        <div className="compta-dashboard__intro">
          <h1 className="compta-dashboard__title">États</h1>
          <p className="compta-dashboard__meta">
            Balance, grand livre et états OHADA
          </p>
        </div>
      </header>
      <ComingSoonNotice title="États comptables">
        Ces écrans seront branchés plus tard. Pour l’instant, utilisez le
        tableau de bord comptabilité.
      </ComingSoonNotice>
    </div>
  );
}
