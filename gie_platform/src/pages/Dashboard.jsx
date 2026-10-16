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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    getDashboardStats()
      .then((raw) => {
        if (cancelled) return;
        setStats(
          raw.map((s) => ({
            ...s,
            Icon: s.iconKey ? ICON_MAP[s.iconKey] : null,
            trendIcon: s.route ? <Arrow /> : null,
            iconBgColor: !s.iconKey
              ? "var(--Couleurs-Primaire-900, #753112)"
              : undefined,
            onClick: s.route ? () => navigate(s.route) : undefined,
          })),
        );
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setError(err.message || "Impossible de charger le tableau de bord");
        setStats([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="dashboard-page">
      {loading ? <p className="dashboard-page__status">Chargement…</p> : null}
      {error ? (
        <p className="dashboard-page__status dashboard-page__status--error">
          {error}
        </p>
      ) : null}
      <div className="stats-grid">
        {stats.map((stat, index) => (
          <StatCard key={index} {...stat} />
        ))}
      </div>
    </div>
  );
}

