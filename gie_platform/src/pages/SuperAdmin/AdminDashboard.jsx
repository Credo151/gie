import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { ADMIN_BASE } from "../../constants/routes";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import { getPlatformStats } from "../../services/companiesService";
import { getApplications } from "../../services/applicationsService";
import VuePlateforme from "./dashboard/VuePlateforme";

/**
 * Tableau de bord du super-admin : compte technique de la plateforme GIE.
 * Il gère les entreprises, les modules et les demandes d'inscription.
 * La comptabilité (Quitus) n'est pas affichée ici.
 */
export default function AdminDashboard() {
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());
  const [stats, setStats] = useState(null);
  const [demandes, setDemandes] = useState([]);

  useEffect(() => {
    let annule = false;
    Promise.all([getPlatformStats(), getApplications({ status: "pending" })])
      .then(([s, apps]) => {
        if (annule) return;
        setStats(s);
        setDemandes(Array.isArray(apps) ? apps : []);
      })
      .catch(() => {
        if (annule) return;
        setStats(null);
        setDemandes([]);
      });
    return () => {
      annule = true;
    };
  }, []);

  const demandesEnAttente = stats?.pendingApplications ?? demandes.length;

  const statsPlateforme = [
    { id: "entreprises", label: "Entreprises", aide: "inscrites sur GIE", valeur: stats?.companies, to: `${ADMIN_BASE}/entreprises` },
    { id: "actives", label: "Actives", aide: "en service", valeur: stats?.activeCompanies, to: `${ADMIN_BASE}/entreprises` },
    { id: "filiales", label: "Filiales", aide: "rattachées à un groupe", valeur: stats?.subsidiaries, to: `${ADMIN_BASE}/entreprises` },
    { id: "demandes", label: "Demandes", aide: "en attente de réponse", valeur: demandesEnAttente, to: `${ADMIN_BASE}/demandes` },
  ];

  return (
    <div className="admin-page admin-dashboard flex flex-col gap-4 text-[13px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-lg font-extrabold tracking-tight text-black">
            Tableau de bord
          </h2>
          <p className="m-0 mt-0.5 text-sm font-medium text-black">
            Plateforme GIE : entreprises, modules et demandes d'inscription
          </p>
        </div>
        {canManage ? (
          <Link
            to={`${ADMIN_BASE}/entreprises/nouvelle`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--Couleurs-bouton-defaut,#557C91)] px-3 text-xs font-semibold !text-white no-underline transition-colors hover:bg-[var(--Couleurs-bouton-hover,#446578)] hover:!text-white"
          >
            <Plus size={14} aria-hidden />
            Nouvelle entreprise
          </Link>
        ) : null}
      </header>

      <VuePlateforme
        tuiles={statsPlateforme}
        demandes={demandes}
        demandesEnAttente={demandesEnAttente}
        lienDemandes={`${ADMIN_BASE}/demandes`}
        lienDemande={(id) => `${ADMIN_BASE}/demandes/${id}`}
        onNavigate={navigate}
      />
    </div>
  );
}
