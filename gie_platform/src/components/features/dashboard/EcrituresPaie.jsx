import React from "react";
import { useLanguage } from "../../../i18n/LanguageContext";

const montant = (valeur, devise) =>
  valeur
    ? `${Number(valeur).toLocaleString("fr-FR")} ${devise === "XOF" || devise === "XAF" ? "FCFA" : devise}`
    : "";

/** Écritures de paie SYSCOHADA de la période et montants à reverser (virement, CNSS, impôts). */
export default function EcrituresPaie({ donnees }) {
  const { tr } = useLanguage();
  const { devise, ecritures, reversements, enAttente } = donnees;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {reversements.map((r) => (
          <div
            key={r.id}
            className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5"
          >
            <p className="m-0 text-[11px] font-semibold text-slate-500">{tr(r.libelle)}</p>
            <p className="m-0 text-[15px] font-extrabold tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
              {montant(r.montant, devise)}
            </p>
            <p className="m-0 text-[10px] text-slate-400">{tr(`compte ${r.compte}`)}</p>
          </div>
        ))}
      </div>

      {ecritures.map((e) => {
        const totalDebit = e.lignes.reduce((t, l) => t + (l.debit || 0), 0);
        const totalCredit = e.lignes.reduce((t, l) => t + (l.credit || 0), 0);
        return (
          <div key={e.id} className="overflow-x-auto">
            <p className="m-0 mb-1.5 text-[12px] font-bold text-slate-700">{tr(e.libelle)}</p>
            <table className="w-full border-collapse text-[11.5px]">
              <thead>
                <tr className="text-left text-[10.5px] uppercase tracking-wide text-slate-400">
                  <th className="w-14 py-1 pr-2 font-semibold">{tr("Compte")}</th>
                  <th className="py-1 pr-2 font-semibold">{tr("Libellé")}</th>
                  <th className="py-1 pl-2 text-right font-semibold">{tr("Débit")}</th>
                  <th className="py-1 pl-2 text-right font-semibold">{tr("Crédit")}</th>
                </tr>
              </thead>
              <tbody>
                {e.lignes.map((l) => (
                  <tr key={`${l.compte}-${l.libelle}`} className="border-t border-slate-100">
                    <td className="py-1.5 pr-2 font-bold tabular-nums text-slate-700">{l.compte}</td>
                    <td className={l.credit ? "py-1.5 pl-4 pr-2 text-slate-600" : "py-1.5 pr-2 text-slate-600"}>
                      {tr(l.libelle)}
                    </td>
                    <td className="py-1.5 pl-2 text-right tabular-nums text-slate-700">
                      {montant(l.debit, devise)}
                    </td>
                    <td className="py-1.5 pl-2 text-right tabular-nums text-slate-700">
                      {montant(l.credit, devise)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-slate-200 font-bold text-slate-700">
                  <td />
                  <td className="py-1.5 pr-2 text-[10.5px] uppercase tracking-wide text-slate-400">
                    {tr("Total")}
                  </td>
                  <td className="py-1.5 pl-2 text-right tabular-nums">{montant(totalDebit, devise)}</td>
                  <td className="py-1.5 pl-2 text-right tabular-nums">{montant(totalCredit, devise)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        );
      })}

      {enAttente > 0 ? (
        <p className="m-0 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200">
          {enAttente} {enAttente > 1 ? "bulletins ne sont pas encore validés" : "bulletin n'est pas encore validé"} :
          les montants peuvent encore changer.
        </p>
      ) : null}
    </div>
  );
}
