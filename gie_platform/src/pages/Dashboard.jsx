import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/dashboard.css";
import { COMPANY_ADMIN_BASE, RH_BASE } from "../constants/routes";
import DashboardKpi, {
  DashboardKpiSquelette,
} from "../components/features/dashboard/DashboardKpi";
import CaMensuelChart from "../components/features/dashboard/CaMensuelChart";
import GroupHealthPanel, {
  APERCU_SANTE_DASHBOARD,
} from "../components/features/dashboard/GroupHealthPanel";
import Repartition from "../components/features/dashboard/Repartition";
import AvancementTaches from "../components/features/dashboard/AvancementTaches";
import ListeATraiter from "../components/features/dashboard/ListeATraiter";
import EcrituresPaie from "../components/features/dashboard/EcrituresPaie";
import Panel from "./SuperAdmin/dashboard/Panel";
import { getDashboardResume } from "../services/dashboardService";
import {
  getSubsidiaryContext,
  SCOPE_LEVEL_GROUP,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../services/subsidiaryContext";
import { useLanguage } from "../i18n/LanguageContext";

/** Pages ouvertes depuis les cartes et la liste « À traiter ». */
const CIBLES = {
  factures: `${COMPANY_ADMIN_BASE}/gestion-factures/factures/gerer`,
  clients: `${COMPANY_ADMIN_BASE}/crm/clients`,
  tickets: `${COMPANY_ADMIN_BASE}/crm/tickets`,
  projets: `${COMPANY_ADMIN_BASE}/gestion-projets`,
  employes: `${RH_BASE}/employes`,
  conges: `${RH_BASE}/conges`,
  paie: `${RH_BASE}/paie`,
  filiales: `${RH_BASE}/vue-groupe`,
  meres: `${RH_BASE}/vue-groupe`,
};

/** Couleurs par statut : vert = bon, orange = en cours, gris = clos. */
const COULEURS_PROJETS = { "En cours": "#10b981", "En attente": "#f59e0b", Terminés: "#94a3b8" };
const COULEURS_TICKETS = {
  Ouvert: "#f43f5e",
  "En cours": "#f59e0b",
  Résolu: "#10b981",
  Fermé: "#94a3b8",
};

const avecCouleurs = (donnees, couleurs) =>
  donnees.map((d) => ({ ...d, couleur: couleurs[d.nom] }));

export default function Dashboard() {
  const navigate = useNavigate();
  const { tr, translateCountries } = useLanguage();
  const [resume, setResume] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [contexte, setContexte] = useState(() => getSubsidiaryContext());

  useEffect(() => {
    let cancelled = false;
    let requestId = 0;

    const charger = () => {
      const id = ++requestId;
      setContexte(getSubsidiaryContext());
      setLoading(true);
      setError("");

      getDashboardResume()
        .then((data) => {
          if (cancelled || id !== requestId) return;
          setResume(data);
        })
        .catch((err) => {
          if (cancelled || id !== requestId) return;
          console.error(err);
          setError(err.message || "Impossible de charger le tableau de bord");
          setResume(null);
        })
        .finally(() => {
          if (!cancelled && id === requestId) setLoading(false);
        });
    };

    charger();
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, charger);
    return () => {
      cancelled = true;
      window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, charger);
    };
  }, []);

  const [santeDepliee, setSanteDepliee] = useState(false);

  const ouvrir = (cible) => {
    const chemin = CIBLES[cible];
    if (chemin) navigate(chemin);
  };

  const graphiques = resume?.graphiques;
  const niveau = contexte?.level || SCOPE_LEVEL_GROUP;
  // Données API uniquement — pas d'injection du catalogue mock Quitus (KP).
  const cartes = Array.isArray(resume?.cartes) ? resume.cartes : [];
  const entitesSante = Array.isArray(resume?.entites) ? resume.entites : [];
  const montrerSante =
    Boolean(resume?.vueGroupe) &&
    entitesSante.length > 0 &&
    niveau !== "country";

  return (
    <div className="dashboard-page flex flex-col gap-4 text-[13px]">
      {error ? (
        <p
          role="alert"
          className="m-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700"
        >
          {tr(error)}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {loading
          ? Array.from({ length: cartes.length || 5 }, (_, i) => (
              <DashboardKpiSquelette key={i} />
            ))
          : cartes.map((carte, index) => (
              <DashboardKpi
                key={carte.id}
                stat={
                  carte.id === "filiales"
                    ? { ...carte, subtitle: translateCountries(carte.subtitle) }
                    : carte
                }
                index={index}
                onClick={CIBLES[carte.cible] ? () => ouvrir(carte.cible) : undefined}
              />
            ))}
      </div>

      {montrerSante ? (
        <Panel
          title={tr(
            niveau === "mother"
              ? "État de santé · entreprise mère"
              : "État de santé du groupe",
          )}
          delay={200}
          action={
            entitesSante.length > APERCU_SANTE_DASHBOARD ? (
              <button
                type="button"
                onClick={() => setSanteDepliee((v) => !v)}
                className="dashboard-voir-plus"
                aria-expanded={santeDepliee}
              >
                {tr(santeDepliee ? "Voir moins" : "Voir plus")}
              </button>
            ) : null
          }
        >
          <GroupHealthPanel
            entites={entitesSante}
            deplie={santeDepliee}
            holdingNom={
              niveau === "mother"
                ? contexte?.motherName || ""
                : resume.holdingNom || ""
            }
            titre={tr(
              niveau === "mother"
                ? `Filiales rattachées à « ${contexte?.motherName || "cette entreprise mère"} ».`
                : entitesSante.some((e) => e.role === "mere")
                  ? `État de santé « ${resume.holdingNom || "groupe"} » — siège et entreprises mères.`
                  : `État de santé « ${resume.holdingNom || "groupe"} » — siège et filiales.`,
            )}
            onNavigate={navigate}
          />
        </Panel>
      ) : null}

      {graphiques ? (
        <>
          {graphiques.chiffreAffaires ? (
            <Panel
              title={tr(`Chiffre d'affaires par mois · ${resume.annee}`)}
              delay={420}
            >
              <CaMensuelChart mois={graphiques.chiffreAffaires} unite={resume.deviseLabel} />
            </Panel>
          ) : null}

          {resume.comptabilitePaie ? (
            <Panel
              title={tr(`Paie · écritures comptables · ${resume.comptabilitePaie.periode}`)}
              delay={540}
              action={
                <button type="button" onClick={() => ouvrir("paie")} className="dashboard-voir-plus">
                  {tr("Voir les bulletins")}
                </button>
              }
            >
              <EcrituresPaie donnees={resume.comptabilitePaie} />
            </Panel>
          ) : null}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Panel
              title={tr("À traiter")}
              delay={500}
              action={
                resume.aTraiter.length ? (
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-600 ring-1 ring-rose-200">
                    {resume.aTraiter.length}
                  </span>
                ) : null
              }
            >
              <ListeATraiter elements={resume.aTraiter} onOuvrir={ouvrir} />
            </Panel>

            {graphiques.effectifs ? (
              <Panel title={tr("Équipe par département")} delay={580}>
                <Repartition
                  donnees={graphiques.effectifs}
                  unite={tr("employés")}
                  vide={tr("Aucun employé enregistré.")}
                />
              </Panel>
            ) : null}

            {graphiques.projets ? (
              <Panel title={tr("Projets")} delay={660}>
                <Repartition
                  donnees={avecCouleurs(graphiques.projets.parStatut, COULEURS_PROJETS)}
                  unite={tr("projets")}
                  vide={tr("Aucun projet pour le moment.")}
                />
                <AvancementTaches taches={graphiques.projets.taches} />
              </Panel>
            ) : null}

            {graphiques.tickets ? (
              <Panel title={tr("Support client")} delay={740}>
                <Repartition
                  variante="barres"
                  donnees={avecCouleurs(graphiques.tickets, COULEURS_TICKETS)}
                  unite={tr("tickets")}
                  vide={tr("Aucun ticket d'assistance.")}
                />
              </Panel>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
