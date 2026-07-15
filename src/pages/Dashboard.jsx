import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/dashboard.css";
import StatCard from "../components/features/dashboard/StatCard";
import { getDashboardStats } from "../services/dashboardService";
import { SvgBenefice, SvgEmployees, SvgAlertes, SvgVentes, Arrow } from "../components/features/dashboard/Icons";

const ICON_MAP = {
  benefice: SvgBenefice,
  employees: SvgEmployees,
  ventes: SvgVentes,
  alertes: SvgAlertes,
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState([]);

  useEffect(() => {
    getDashboardStats()
      .then((raw) =>
        raw.map((s) => ({
          ...s,
          Icon: s.iconKey ? ICON_MAP[s.iconKey] : null,
          trendIcon: <Arrow />,
          iconBgColor: !s.iconKey ? "var(--Couleurs-Primaire-900, #753112)" : undefined,
          onClick: s.route ? () => navigate(s.route) : undefined,
        }))
      )
      .then(setStats)
      .catch(console.error);
  }, [navigate]);

  return (
    <div className="dashboard-page">
      <div className="stats-grid">
        {stats.map((stat, index) => (
          <StatCard key={index} {...stat} />
        ))}
      </div>
    </div>
  );
}

