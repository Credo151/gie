import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Building2, Clock, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { getResumeGie } from "../../services/quitusService";
import { getSocieteIdsLiees } from "../../services/quitusLinkService";
import useAdminScopeCatalogue from "../../hooks/useAdminScopeCatalogue";
import useAdminScopeSocietes from "../../hooks/useAdminScopeSocietes";
import Badge from "./dashboard/Badge";
import KpiCard from "./dashboard/KpiCard";
import Panel from "./dashboard/Panel";
import RepartitionChart from "./dashboard/RepartitionChart";
import VentesChart from "./dashboard/VentesChart";
import { genererTableauDeBord } from "./dashboard/adminDashboardDemo";
import { formatMoney, formatMoneyParts, formatNumber } from "./dashboard/formatters";

const NIVEAUX = {
  danger: {
    Icone: AlertTriangle,
    pastille: "bg-linear-to-br from-rose-400 to-rose-600 shadow-rose-500/30",
  },
  warning: {
    Icone: Clock,
    pastille: "bg-linear-to-br from-amber-400 to-orange-500 shadow-amber-500/30",
  },
  info: {
    Icone: Info,
    pastille: "bg-linear-to-br from-sky-400 to-indigo-500 shadow-sky-500/40",
  },
};

function montant(valeur, devise) {
  return formatMoney(valeur, devise, { compact: false });
}

function kpi(id, titre, valeur, devise, detail) {
  return {
    id,
    titre,
    ...formatMoneyParts(valeur, devise),
    montant: valeur,
    devise,
    detail,
  };
}

/** Résumés Quitus des sociétés de la filiale, agrégés si la devise est la même. */
function consolider(lignes, deviseFiliale) {
  const devises = [...new Set(lignes.map((l) => l.devise).filter(Boolean))];
  const devise = devises.length === 1 ? devises[0] : deviseFiliale;
  const memeDevise = devises.length <= 1;
  const somme = (cle) => lignes.reduce((total, ligne) => total + (Number(ligne[cle]) || 0), 0);
  const ca = memeDevise ? somme("ca") : null;
  const resultat = memeDevise ? somme("resultat") : null;
  const tresorerie = memeDevise ? somme("tresorerie") : null;
  const creances = memeDevise ? somme("creances") : null;
  const dettes = memeDevise ? somme("dettes") : null;

  const kpis = memeDevise
    ? [
        kpi("ca", "Ventes", ca, devise, "Total facturé aux clients, toutes les sociétés de la filiale"),
        kpi(
          "resultat",
          "Bénéfice",
          resultat,
          devise,
          ca ? `Ce qu'il reste après les dépenses (${Math.round((resultat / ca) * 100)} % des ventes)` : "Résultat de la période",
        ),
        kpi("tresorerie", "Argent en banque", tresorerie, devise, "Somme disponible sur les comptes bancaires"),
        kpi("creances", "Clients à encaisser", creances, devise, "Factures pas encore payées"),
      ]
    : [];

  return { devise, memeDevise, kpis, ca, resultat, tresorerie, creances, dettes };
}

export default function FinancesAdmin() {
  const { scope, filiales } = useAdminScopeCatalogue();
  const { societes, chargement } = useAdminScopeSocietes(scope);
  const [resumes, setResumes] = useState(null);
  const [lectureQuitus, setLectureQuitus] = useState(false);

  const filiale = filiales.find((f) => f.code === scope.filialeCode);
  const deviseFiliale = filiale?.devise || "EUR";

  useEffect(() => {
    if (chargement || !scope.groupId || !scope.filialeCode) return undefined;
    const cibles = societes.filter((s) => s.id && !String(s.id).startsWith("mock-"));
    if (cibles.length === 0) {
      setResumes([]);
      setLectureQuitus(false);
      return undefined;
    }

    let annule = false;
    setResumes(null);
    setLectureQuitus(true);
    Promise.allSettled(
      cibles.map((societe) =>
        getResumeGie(societe.id).then((resume) => ({ societe, resume })),
      ),
    ).then((resultats) => {
      if (annule) return;
      setResumes(
        resultats
          .filter((resultat) => resultat.status === "fulfilled")
          .map((resultat) => resultat.value),
      );
      setLectureQuitus(false);
    });
    return () => {
      annule = true;
    };
  }, [chargement, societes, scope.groupId, scope.filialeCode]);

  const liees = useMemo(() => getSocieteIdsLiees(), [societes]);

  const reel = useMemo(() => {
    if (!resumes?.length) return null;
    const lignes = resumes.map(({ societe, resume }) => ({
      id: String(societe.id),
      nom: resume.societe || societe.legalName,
      devise: resume.devise || societe.currencyCode || deviseFiliale,
      exercice: resume.exercice || "—",
      ca: Number(resume.ca_ht) || 0,
      resultat: Number(resume.resultat) || 0,
      tresorerie: Number(resume.solde_tresorerie) || 0,
      creances: Number(resume.creances_clients) || 0,
      dettes: Number(resume.dettes_fournisseurs) || 0,
      aValider: Number(resume.a_valider?.ecritures) || 0,
    }));
    return { lignes, ...consolider(lignes, deviseFiliale) };
  }, [resumes, deviseFiliale]);

  const demo = useMemo(() => {
    if (reel || !scope.groupId || !scope.filialeCode || resumes === null) return null;
    return genererTableauDeBord({
      scope,
      devise: deviseFiliale,
      societes,
      societesLiees: liees,
      demandesEnAttente: 0,
    });
  }, [reel, scope, deviseFiliale, societes, liees, resumes]);

  const devise = reel?.devise || deviseFiliale;
  const kpis = reel?.kpis || demo?.kpis || [];
  const enChargement = chargement || lectureQuitus || resumes === null;

  return (
    <div className="admin-page flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">Finances</h2>
        <p className="m-0 text-[14px] font-medium text-slate-600">
          {scope.groupName || "—"}
          <span aria-hidden> › </span>
          {scope.filialeName || "—"} · {devise}
          {demo ? (
            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Données de démonstration
            </span>
          ) : null}
        </p>
      </header>

      {enChargement ? (
        <p className="m-0 py-8 text-center text-[14px] font-medium text-slate-500">Chargement…</p>
      ) : (
        <>
          {kpis.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map((item, index) => (
                <KpiCard key={item.id} kpi={item} index={index} />
              ))}
            </div>
          ) : null}

          {reel ? <VueQuitus reel={reel} devise={devise} /> : null}
          {demo ? <VueDemo demo={demo} devise={devise} /> : null}
        </>
      )}
    </div>
  );
}

function VueQuitus({ reel, devise }) {
  const maxFlux = Math.max(Math.abs(reel.creances), Math.abs(reel.dettes), 1);
  const alertes = reel.lignes
    .filter((ligne) => ligne.aValider > 0)
    .map((ligne) => ({
      id: ligne.id,
      niveau: "warning",
      titre: `${ligne.aValider} écriture${ligne.aValider > 1 ? "s" : ""} à valider`,
      detail: ligne.nom,
    }));

  return (
    <>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Sociétés de la filiale"
          className="xl:col-span-2"
          bodyClassName="px-0 pb-2"
          action={
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {reel.lignes.length}
            </span>
          }
        >
          <TableauSocietes lignes={reel.lignes} devise={devise} />
        </Panel>
        <Panel title="Créances et dettes">
          <Comparaison
            creances={reel.creances}
            dettes={reel.dettes}
            maxFlux={maxFlux}
            devise={devise}
          />
        </Panel>
      </div>
      {alertes.length > 0 ? <ListeAlertes alertes={alertes} /> : null}
    </>
  );
}

function VueDemo({ demo, devise }) {
  const alertes = demo.alertes.filter((alerte) => alerte.id !== "demandes");

  return (
    <>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title={`Ventes, dépenses et bénéfice par mois (en ${devise})`}
          className="xl:col-span-2"
        >
          <VentesChart mois={demo.mois} devise={devise} />
        </Panel>
        <Panel title="Répartition des dépenses">
          <RepartitionChart
            repartition={demo.repartition}
            total={demo.chargesTotales}
            devise={devise}
          />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Sociétés Quitus de la filiale"
          className="xl:col-span-2"
          bodyClassName="px-0 pb-2"
          action={
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {demo.lignesSocietes.length}
            </span>
          }
        >
          {demo.lignesSocietes.length === 0 ? (
            <p className="m-0 px-4 py-8 text-center text-[13px] font-medium text-slate-500">
              Aucune société Quitus pour cette filiale.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-2.5 font-bold">Société</th>
                    <th className="px-2 py-2.5 font-bold">Devise</th>
                    <th className="px-2 py-2.5 font-bold">Exercice</th>
                    <th className="px-2 py-2.5 text-right font-bold">Écritures</th>
                    <th className="px-2 py-2.5 font-bold">Lien GIE</th>
                    <th className="px-4 py-2.5 font-bold">Comptabilité</th>
                  </tr>
                </thead>
                <tbody>
                  {demo.lignesSocietes.map((ligne) => (
                    <tr key={ligne.id} className="border-t border-slate-100 hover:bg-[#f4f7f9]">
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        <span className="flex items-center gap-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-linear-to-br from-[#6b97ad] to-[#3f6377] text-white">
                            <Building2 size={15} aria-hidden />
                          </span>
                          {ligne.nom}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                          {ligne.devise}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 text-slate-600">{ligne.exercice}</td>
                      <td className="px-2 py-3 text-right font-semibold tabular-nums text-slate-700">
                        {formatNumber(ligne.ecritures)}
                      </td>
                      <td className="px-2 py-3">
                        <Badge ton={ligne.liee ? "ok" : "neutre"}>{ligne.liee ? "Liée" : "Non liée"}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge ton={ligne.aCloturer ? "attention" : "ok"}>
                          {ligne.aCloturer ? "À clôturer" : "À jour"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <ListeAlertes alertes={alertes} />
      </div>
    </>
  );
}

function TableauSocietes({ lignes, devise }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
        <thead>
          <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <th className="px-4 py-2.5 font-bold">Société</th>
            <th className="px-2 py-2.5 font-bold">Exercice</th>
            <th className="px-2 py-2.5 text-right font-bold">Ventes</th>
            <th className="px-2 py-2.5 text-right font-bold">Bénéfice</th>
            <th className="px-2 py-2.5 text-right font-bold">Banque</th>
            <th className="px-4 py-2.5 text-right font-bold">Clients</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne) => (
            <tr key={ligne.id} className="border-t border-slate-100 hover:bg-[#f4f7f9]">
              <td className="px-4 py-3 font-semibold text-slate-800">
                <span className="flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-linear-to-br from-[#6b97ad] to-[#3f6377] text-white">
                    <Building2 size={15} aria-hidden />
                  </span>
                  <span>
                    {ligne.nom}
                    <span className="mt-0.5 block text-[11px] font-semibold text-slate-500">{ligne.devise}</span>
                  </span>
                </span>
              </td>
              <td className="px-2 py-3 text-slate-600">{ligne.exercice}</td>
              <td className="px-2 py-3 text-right font-semibold tabular-nums text-slate-800">
                {montant(ligne.ca, ligne.devise || devise)}
              </td>
              <td className={cn("px-2 py-3 text-right font-semibold tabular-nums", ligne.resultat < 0 ? "text-rose-700" : "text-emerald-700")}>
                {montant(ligne.resultat, ligne.devise || devise)}
              </td>
              <td className="px-2 py-3 text-right tabular-nums text-slate-700">
                {montant(ligne.tresorerie, ligne.devise || devise)}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                {montant(ligne.creances, ligne.devise || devise)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Comparaison({ creances, dettes, maxFlux, devise }) {
  const ecart = creances - dettes;
  const barre = (valeur, couleur) => (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
      <div className={cn("h-full rounded-full", couleur)} style={{ width: `${Math.min(100, (Math.abs(valeur) / maxFlux) * 100)}%` }} />
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="m-0 text-[12px] font-semibold text-slate-500">Créances clients</p>
        <p className="m-0 mt-1 text-[16px] font-extrabold tabular-nums text-slate-900">{montant(creances, devise)}</p>
        {barre(creances, "bg-[#557C91]")}
      </div>
      <div>
        <p className="m-0 text-[12px] font-semibold text-slate-500">Dettes fournisseurs</p>
        <p className="m-0 mt-1 text-[16px] font-extrabold tabular-nums text-slate-900">{montant(dettes, devise)}</p>
        {barre(dettes, "bg-amber-500")}
      </div>
      <p className="m-0 text-[13px] font-medium text-slate-600">
        {ecart === 0
          ? "Créances et dettes sont à l'équilibre."
          : ecart > 0
            ? `Les créances dépassent les dettes de ${montant(ecart, devise)}.`
            : `Les dettes dépassent les créances de ${montant(Math.abs(ecart), devise)}.`}
      </p>
    </div>
  );
}

function ListeAlertes({ alertes }) {
  return (
    <Panel
      title="À traiter"
      action={
        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-600 ring-1 ring-rose-200">
          {alertes.length}
        </span>
      }
    >
      {alertes.length === 0 ? (
        <p className="m-0 py-4 text-[13px] font-medium text-slate-500">Rien à traiter sur cette filiale.</p>
      ) : (
        <ul className="m-0 list-none space-y-2 p-0">
          {alertes.map((alerte) => {
            const { Icone, pastille } = NIVEAUX[alerte.niveau] || NIVEAUX.info;
            return (
              <li key={alerte.id} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white p-2.5">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-md", pastille)}>
                  <Icone size={16} aria-hidden />
                </span>
                <span className="min-w-0">
                  <strong className="block truncate text-[13px] text-slate-800">{alerte.titre}</strong>
                  <span className="block truncate text-[12px] text-slate-500">{alerte.detail}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
