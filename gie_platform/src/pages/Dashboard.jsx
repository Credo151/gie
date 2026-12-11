import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/dashboard.css";
import { COMPANY_ADMIN_BASE, RH_BASE } from "../constants/routes";
import DashboardKpi, {
  DashboardKpiSquelette,
} from "../components/features/dashboard/DashboardKpi";
import CaMensuelChart from "../components/features/dashboard/CaMensuelChart";
import GroupHealthPanel from "../components/features/dashboard/GroupHealthPanel";
import Repartition from "../components/features/dashboard/Repartition";
import AvancementTaches from "../components/features/dashboard/AvancementTaches";
import ListeATraiter from "../components/features/dashboard/ListeATraiter";
import Panel from "./SuperAdmin/dashboard/Panel";
import { getDashboardResume } from "../services/dashboardService";
import authService from "../services/authService";
import {
  getSubsidiaryContext,
  SCOPE_LEVEL_GROUP,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../services/subsidiaryContext";
import { GROUPES_QUITUS } from "../services/quitusCatalogueMock";
import { getLienQuitus } from "../services/quitusLinkService";
import { countryToIso2 } from "../utils/countryFlag";

/** Pages ouvertes depuis les cartes et la liste « À traiter ». */
const CIBLES = {
  factures: `${COMPANY_ADMIN_BASE}/gestion-factures/factures/gerer`,
  clients: `${COMPANY_ADMIN_BASE}/crm/clients`,
  tickets: `${COMPANY_ADMIN_BASE}/crm/tickets`,
  projets: `${COMPANY_ADMIN_BASE}/gestion-projets`,
  employes: `${RH_BASE}/employes`,
  conges: `${RH_BASE}/conges`,
  filiales: `${RH_BASE}/vue-groupe`,
  meres: `${RH_BASE}/vue-groupe`,
};

/** Mères du groupe (SAS + PROPERTIES) — vide si GIE seul (ex. Ezeck). */
function meresQuitusDuSiege() {
  const lien = getLienQuitus();
  const user = authService.getUser();
  if (!user?.withQuitus && !lien?.societeId && !lien?.groupeId) return [];
  return GROUPES_QUITUS;
}

/**
 * Vue groupe : carte « entreprises mères » seulement si lien Quitus.
 * Sinon on garde « Filiales actives » (structure GIE).
 */
function cartesPourPerimetre(cartes, niveau) {
  if (!Array.isArray(cartes) || niveau !== SCOPE_LEVEL_GROUP) return cartes || [];
  const meres = meresQuitusDuSiege();
  if (meres.length === 0) return cartes;
  const noms = meres.map((g) => g.libelle).filter(Boolean);
  return cartes.map((carte) => {
    if (carte.id !== "filiales") return carte;
    return {
      ...carte,
      id: "meres",
      title: "Entreprises mères",
      value: String(meres.length),
      subtitle: noms.length
        ? noms.join(", ")
        : "Aucune entreprise mère",
      cible: "meres",
    };
  });
}

const PRIORITE_SANTE = { critique: 3, attention: 2, neutre: 1, ok: 0 };

/**
 * Vue groupe + Quitus : siège + cartes entreprises mères.
 * Siège GIE seul : entités API (siège + filiales pays).
 */
function entitesSantePourPerimetre(entites, niveau, contexte) {
  if (!Array.isArray(entites) || entites.length === 0) return [];

  const meres = meresQuitusDuSiege();
  if (meres.length === 0) return entites;

  const siege = entites.find((e) => e.role === "siege");
  const filiales = entites.filter((e) => e.role !== "siege");

  if (niveau === "mother") {
    const mere =
      meres.find((g) => String(g.id) === String(contexte?.motherId || "")) ||
      null;
    const codes = mere
      ? (mere.filiales || [])
          .map((f) => String(f.code || "").toUpperCase())
          .filter(Boolean)
      : Array.isArray(contexte?.countryCodes)
        ? contexte.countryCodes.map((c) => String(c).toUpperCase())
        : [];
    const codeSet = new Set(codes);
    return filiales.filter((f) => {
      const iso =
        countryToIso2(f.pays) ||
        String(f.pays || "")
          .trim()
          .toUpperCase();
      return iso && codeSet.has(iso);
    });
  }

  if (niveau !== SCOPE_LEVEL_GROUP) return entites;

  const cartesMeres = meres.map((groupe) => {
    const codes = (groupe.filiales || [])
      .map((f) => String(f.code || "").toUpperCase())
      .filter(Boolean);
    const codeSet = new Set(codes);
    const liees = filiales.filter((f) => {
      const iso =
        countryToIso2(f.pays) ||
        String(f.pays || "")
          .trim()
          .toUpperCase();
      return iso && codeSet.has(iso);
    });

    const congesEnAttente = liees.reduce(
      (n, f) => n + (Number(f.congesEnAttente) || 0),
      0,
    );
    let sante = "ok";
    let santeLabel = "Périmètre opérationnel";
    for (const f of liees) {
      if ((PRIORITE_SANTE[f.sante] || 0) > (PRIORITE_SANTE[sante] || 0)) {
        sante = f.sante;
      }
    }
    if (liees.length === 0) {
      sante = "neutre";
      santeLabel = "Aucune filiale GIE liée pour l’instant";
    } else if (congesEnAttente > 0) {
      sante = "attention";
      santeLabel = `${congesEnAttente} congé${congesEnAttente > 1 ? "s" : ""} en attente sur le périmètre`;
    } else if (sante === "ok") {
      santeLabel = `${liees.length} filiale${liees.length > 1 ? "s" : ""} GIE rattachée${liees.length > 1 ? "s" : ""}`;
    } else {
      santeLabel = liees.find((f) => f.sante === sante)?.santeLabel || santeLabel;
    }

    return {
      id: `mere-${groupe.id}`,
      motherId: String(groupe.id),
      nom: String(groupe.libelle),
      role: "mere",
      status: "active",
      sante,
      santeLabel,
      countryCodes: codes,
      paysCouverts: codes.length,
      filialesGie: liees.length,
      paysLies: liees.map((f) => f.pays).filter(Boolean),
      congesEnAttente,
      annee: siege?.annee || filiales[0]?.annee || String(new Date().getFullYear()),
    };
  });

  return [siege, ...cartesMeres].filter(Boolean);
}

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

  const ouvrir = (cible) => {
    const chemin = CIBLES[cible];
    if (chemin) navigate(chemin);
  };

  const graphiques = resume?.graphiques;
  const niveau = contexte?.level || SCOPE_LEVEL_GROUP;
  const cartes = cartesPourPerimetre(resume?.cartes, niveau);
  const entitesSante = entitesSantePourPerimetre(
    resume?.entites,
    niveau,
    contexte,
  );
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
          {error}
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
                stat={carte}
                index={index}
                onClick={CIBLES[carte.cible] ? () => ouvrir(carte.cible) : undefined}
              />
            ))}
      </div>

      {montrerSante ? (
        <Panel
          title={
            niveau === "mother"
              ? "État de santé · entreprise mère"
              : "État de santé du groupe"
          }
          delay={200}
        >
          <GroupHealthPanel
            entites={entitesSante}
            holdingNom={
              niveau === "mother"
                ? contexte?.motherName || ""
                : resume.holdingNom || ""
            }
            titre={
              niveau === "mother"
                ? `Filiales rattachées à « ${contexte?.motherName || "cette entreprise mère"} ».`
                : entitesSante.some((e) => e.role === "mere")
                  ? `État de santé « ${resume.holdingNom || "groupe"} » — siège et entreprises mères.`
                  : `État de santé « ${resume.holdingNom || "groupe"} » — siège et filiales.`
            }
            onNavigate={navigate}
          />
        </Panel>
      ) : null}

      {graphiques ? (
        <>
          <div className="grid gap-4 xl:grid-cols-3">
            <Panel
              title={`Chiffre d'affaires par mois · ${resume.annee}`}
              className="xl:col-span-2"
              delay={420}
            >
              <CaMensuelChart mois={graphiques.chiffreAffaires} unite={resume.deviseLabel} />
            </Panel>

            <Panel
              title="À traiter"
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
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Panel title="Équipe par département" delay={580}>
              <Repartition
                donnees={graphiques.effectifs}
                unite="employés"
                vide="Aucun employé enregistré."
              />
            </Panel>

            <Panel title="Projets" delay={660}>
              <Repartition
                donnees={avecCouleurs(graphiques.projets.parStatut, COULEURS_PROJETS)}
                unite="projets"
                vide="Aucun projet pour le moment."
              />
              <AvancementTaches taches={graphiques.projets.taches} />
            </Panel>

            <Panel title="Support client" delay={740}>
              <Repartition
                variante="barres"
                donnees={avecCouleurs(graphiques.tickets, COULEURS_TICKETS)}
                unite="tickets"
                vide="Aucun ticket d'assistance."
              />
            </Panel>
          </div>
        </>
      ) : null}
    </div>
  );
}
