import React from "react";
import { ADMIN_BASE } from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";

/** Placeholder — module finances / comptabilité plateforme (à brancher). */
export default function FinancesAdmin() {
  return (
    <div className="admin-page admin-finances">
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Finances", current: true },
            ]}
          />
        }
        title="Finances"
      />

      <div className="admin-empty-state">
        <p>Le module Finances sera disponible prochainement.</p>
        <p className="admin-page__note">
          Contrats, paiements et CA global seront centralisés ici pour
          l&apos;équipe comptable de la plateforme.
        </p>
      </div>
    </div>
  );
}
