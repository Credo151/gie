import React from "react";
import { ADMIN_BASE } from "../../constants/routes";
import useAdminScopeCatalogue from "../../hooks/useAdminScopeCatalogue";
import useAdminScopeSocietes from "../../hooks/useAdminScopeSocietes";
import TiersQuitusPage from "../Comptabilite/TiersQuitusPage";

/** Clients ou fournisseurs de la société Quitus qui tient la comptabilité du périmètre. */
export default function FinancesTiers({ kind }) {
  const { scope } = useAdminScopeCatalogue();
  const { societes, chargement } = useAdminScopeSocietes(scope);
  const societe = societes[0];
  const titre = kind === "clients" ? "Clients" : "Fournisseurs";

  if (chargement) {
    return <p className="m-0 py-8 text-center text-[14px] font-medium text-slate-500">Chargement…</p>;
  }

  if (!societe) {
    return (
      <div className="admin-page flex flex-col gap-3">
        <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">{titre}</h2>
        <p className="m-0 text-[14px] font-medium text-slate-600">
          Aucune société Quitus pour {scope.groupName || "ce groupe"} › {scope.filialeName || "cette filiale"}.
          Les {titre.toLowerCase()} s&apos;affichent dès qu&apos;une société tient la comptabilité.
        </p>
      </div>
    );
  }

  return (
    <TiersQuitusPage
      kind={kind}
      societeIdFixe={societe.id}
      societeNom={societe.legalName}
      masquerSelecteur
      filAriane={[
        { label: "Finances", to: `${ADMIN_BASE}/finances` },
        { label: titre, current: true },
      ]}
    />
  );
}
