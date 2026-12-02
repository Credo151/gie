import React from "react";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ComingSoonNotice from "../../components/ui/ComingSoonNotice";

export default function FormationsBientot() {
  return (
    <div className="rh-liste-developpement">
      <ListPageHeader
        className="rh-liste-developpement-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Ressources Humaines", to: "/admin/rh/tableau-de-bord" },
              { label: "Développement", current: true },
            ]}
          />
        }
        title="Suivi des formations"
      />
      <ComingSoonNotice title="Gestion des formations">
        <p>
          Le suivi des formations sera connecté à une plateforme partenaire.
          Cette fonctionnalité n&apos;est pas encore disponible dans cette
          version.
        </p>
      </ComingSoonNotice>
    </div>
  );
}
