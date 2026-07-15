import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import RhStatCard from "../../components/features/ressources-humaines/RhStatCard";
import {
  IconRhEmployees,
  IconRhLeave,
  IconRhPayroll,
} from "../../components/features/ressources-humaines/RhDashboardIcons";
import { getEmployes } from "../../services/employesService";
import {
  getBulletins,
  formatMontantFcfa,
  autoGenerateIfDue,
} from "../../services/paieService";
import { getConges } from "../../services/congesService";
import "../../styles/ressources-humaines.css";

export default function TableauDeBordRh() {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    masseSalariale: "—",
    totalEmployesActifs: "—",
    demandesCongesEnAttente: "—",
    loading: true,
    error: null,
  });

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        // Auto-génération si configurée et si la date du mois est atteinte
        try {
          await autoGenerateIfDue();
        } catch (e) {
          // ne pas bloquer le chargement du dashboard
          console.warn("autoGenerateIfDue failed:", e);
        }
        const currentDate = new Date();
        const currentMonth = currentDate.getMonth() + 1; // 1-indexed
        const currentYear = currentDate.getFullYear();

        // 1. Charger les employés actifs
        const employes = await getEmployes();
        const employesActifs = employes.filter((e) => e.statut === "Actif");

        // 2. Charger les bulletins pour le mois en cours et calculer la masse salariale
        const bulletins = await getBulletins({
          mois: currentMonth,
          annee: currentYear,
        });
        const masseSalarialeTotal = bulletins.reduce(
          (sum, b) => sum + (Number(b.salaireBrut) || 0),
          0,
        );

        // 3. Charger les congés en attente
        const conges = await getConges();
        const congesEnAttente = conges.filter((c) => c.statut === "En attente");

        setStats({
          masseSalariale: formatMontantFcfa(masseSalarialeTotal),
          totalEmployesActifs: employesActifs.length,
          demandesCongesEnAttente: congesEnAttente.length,
          loading: false,
          error: null,
        });
      } catch (err) {
        console.error("Erreur lors du chargement du dashboard:", err);
        setStats((prev) => ({
          ...prev,
          loading: false,
          error: err.message,
        }));
      }
    };

    loadDashboardData();
  }, []);

  return (
    <div className="rh-dashboard">
      <BreadcrumbTrail
        items={[
          {
            label: "Ressource humaine",
            to: "/ressources-humaines/tableau-de-bord",
          },
          { label: "Tableau de bord RH", current: true },
        ]}
      />

      <div className="rh-dashboard__stats">
        <RhStatCard
          title="Masse salariale"
          value={stats.masseSalariale}
          subtitle="Cette année"
          Icon={IconRhPayroll}
          showArrow
          onClick={() => navigate("/ressources-humaines/paie")}
        />
        <RhStatCard
          title="Total employés"
          value={String(stats.totalEmployesActifs)}
          subtitle="Employés enregistrés avec un statut actif dans le système"
          Icon={IconRhEmployees}
          showArrow
          onClick={() => navigate("/ressources-humaines/employes")}
        />
        <RhStatCard
          title="Demandes de congé"
          value={String(stats.demandesCongesEnAttente)}
          subtitle="Demandes en attente de validation"
          Icon={IconRhLeave}
          showArrow
          onClick={() => navigate("/ressources-humaines/conges")}
        />
      </div>
    </div>
  );
}
