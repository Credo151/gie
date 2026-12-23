import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import RhStatCard from "../../components/features/ressources-humaines/RhStatCard";
import {
  IconRhEmployees,
  IconRhLeave,
  IconRhPayroll,
} from "../../components/features/ressources-humaines/RhDashboardIcons";
import { getEmployes, getEmployeQuota } from "../../services/employesService";
import EmployeeQuotaBanner from "../../components/features/ressources-humaines/EmployeeQuotaBanner";
import {
  getBulletins,
  formatMontantFcfa,
  autoGenerateIfDue,
} from "../../services/paieService";
import { getConges } from "../../services/congesService";
import authService from "../../services/authService";
import { canCompanyAction } from "../../constants/platformRoles";
import "../../styles/ressources-humaines.css";

export default function TableauDeBordRh() {
  const navigate = useNavigate();
  const voitSalaires = canCompanyAction(authService.getUser(), "salaires_voir");
  const [stats, setStats] = useState({
    masseSalariale: "—",
    totalEmployesActifs: "—",
    demandesCongesEnAttente: "—",
    loading: true,
    error: null,
  });

  const [quota, setQuota] = useState(null);

  useEffect(() => {
    getEmployeQuota()
      .then(setQuota)
      .catch(() => setQuota(null));
  }, []);

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        if (voitSalaires) {
          try {
            await autoGenerateIfDue();
          } catch (e) {
            console.warn("autoGenerateIfDue failed:", e);
          }
        }

        const currentDate = new Date();
        const currentMonth = currentDate.getMonth() + 1;
        const currentYear = currentDate.getFullYear();

        const employes = await getEmployes();
        const employesActifs = employes.filter((e) => e.statut === "Actif");

        const bulletins = voitSalaires
          ? await getBulletins({ mois: currentMonth, annee: currentYear })
          : [];
        const masseSalarialeTotal = bulletins.reduce(
          (sum, b) => sum + (Number(b.salaireBrut) || 0),
          0,
        );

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
  }, [voitSalaires]);

  return (
    <div className="rh-dashboard">
      <BreadcrumbTrail
        items={[
          {
            label: "Ressource humaine",
            to: "/admin/rh/tableau-de-bord",
          },
          { label: "Tableau de bord RH", current: true },
        ]}
      />

      <EmployeeQuotaBanner usage={quota} className="mb-3" />

      <div className="rh-dashboard__stats">
        {voitSalaires ? (
          <RhStatCard
            title="Masse salariale"
            value={stats.masseSalariale}
            subtitle="Cette année"
            Icon={IconRhPayroll}
            showArrow
            onClick={() => navigate("/admin/rh/paie")}
          />
        ) : null}
        <RhStatCard
          title="Total employés"
          value={String(stats.totalEmployesActifs)}
          subtitle="Employés enregistrés avec un statut actif dans le système"
          Icon={IconRhEmployees}
          showArrow
          onClick={() => navigate("/admin/rh/employes")}
        />
        <RhStatCard
          title="Demandes de congé"
          value={String(stats.demandesCongesEnAttente)}
          subtitle="Demandes en attente de validation"
          Icon={IconRhLeave}
          showArrow
          onClick={() => navigate("/admin/rh/conges")}
        />
      </div>
    </div>
  );
}
