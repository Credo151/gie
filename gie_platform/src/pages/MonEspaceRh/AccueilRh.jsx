import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  ChevronRight,
  ClipboardList,
  FileText,
  GraduationCap,
  UserRound,
} from "lucide-react";
import authService from "../../services/authService";
import { getEmployeRhDataPortal } from "../../services/rhSharedService";
import DashboardKpi from "../../components/features/dashboard/DashboardKpi";
import Panel from "../SuperAdmin/dashboard/Panel";

function greetingForHour(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return "Bonjour";
  if (h < 18) return "Bon après-midi";
  return "Bonsoir";
}

function formatLongDate(date = new Date()) {
  return date.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const QUICK_LINKS = [
  {
    to: "/mon-espace/conges",
    title: "Mes congés",
    desc: "Solde, demandes et historique",
    Icon: CalendarDays,
    tone: "sky",
  },
  {
    to: "/mon-espace/bulletins",
    title: "Mes bulletins",
    desc: "Consulter et télécharger vos fiches",
    Icon: FileText,
    tone: "teal",
  },
  {
    to: "/mon-espace/missions",
    title: "Mes missions",
    desc: "Fonctions, tâches et missions assignées",
    Icon: ClipboardList,
    tone: "violet",
  },
  {
    to: "/mon-espace/formations",
    title: "Mes formations",
    desc: "Disponible bientôt",
    Icon: GraduationCap,
    tone: "violet",
  },
  {
    to: "/mon-espace/profil",
    title: "Mon profil",
    desc: "Informations personnelles et contrat",
    Icon: UserRound,
    tone: "slate",
  },
];

export default function AccueilRh() {
  const navigate = useNavigate();
  const user = authService.getUser();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const employeeId = user?.employeeId;
    if (!employeeId) {
      setLoading(false);
      return;
    }

    getEmployeRhDataPortal(employeeId)
      .then((payload) => setData(payload))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [user?.employeeId]);

  const now = useMemo(() => new Date(), []);
  const greeting = greetingForHour(now);
  const dateLabel = formatLongDate(now);
  const displayName = user?.fullName || "Collaborateur";

  const summary = data?.congesSummary || {
    remaining: 0,
    pending: 0,
    used: 0,
    total: 0,
    reserved: 0,
  };
  const pro = data?.sections?.professionnel || {};
  const poste = data?.employe?.poste || pro.poste || "—";
  const departement = data?.employe?.departement || pro.departement || "—";
  const bulletinsCount = Array.isArray(data?.bulletins) ? data.bulletins.length : 0;

  const kpis = [
    {
      id: "employees",
      title: "Solde de congés",
      value: String(summary.remaining ?? 0),
      subtitle: `${summary.used ?? 0} pris · ${summary.total ?? 0} au total`,
    },
    {
      id: "projets",
      title: "Demandes en attente",
      value: String(summary.pending ?? 0),
      subtitle:
        (summary.reserved ?? 0) > 0
          ? `${summary.reserved} jour${summary.reserved > 1 ? "s" : ""} réservés`
          : "Aucune demande en cours",
    },
    {
      id: "clients",
      title: "Bulletins disponibles",
      value: String(bulletinsCount),
      subtitle: "Fiches de paie à consulter",
    },
    {
      id: "filiales",
      title: "Jours validés",
      value: `${summary.used ?? 0}`,
      subtitle: `Sur ${summary.total ?? 0} jours annuels`,
    },
  ];

  return (
    <div className="employee-home employee-home--admin dashboard-page">
      <section className="employee-home-hero employee-home-hero--admin">
        <div className="employee-home-hero__main">
          <p className="employee-home-hero__eyebrow">
            {greeting}
            <span aria-hidden="true"> · </span>
            <time dateTime={now.toISOString()}>{dateLabel}</time>
          </p>
          <h1 className="employee-home-hero__title">{displayName}</h1>
          <p className="employee-home-hero__meta">
            {user?.companyName ? (
              <span className="employee-home-chip">{user.companyName}</span>
            ) : null}
            <span className="employee-home-chip">{poste}</span>
            <span className="employee-home-chip employee-home-chip--soft">
              {departement}
            </span>
          </p>
          <div className="employee-home-hero__actions">
            <Link to="/mon-espace/profil" className="btn-outline">
              Voir mon profil
            </Link>
            <Link to="/mon-espace/conges/nouveau" className="btn-primary">
              Nouvelle demande de congé
            </Link>
          </div>
        </div>
        <div className="employee-home-hero__aside employee-home-hero__aside--admin">
          <p className="employee-home-hero__aside-kicker">
            Solde annuel {summary.year ?? now.getFullYear()}
          </p>
          <p className="employee-home-hero__aside-value">
            {loading ? "…" : summary.remaining}
            <span> jours restants</span>
          </p>
          <p className="employee-home-hero__aside-text">
            {loading
              ? "Chargement…"
              : `${summary.used} jour${summary.used > 1 ? "s" : ""} pris · ${summary.reserved} en attente`}
          </p>
          <Link to="/mon-espace/conges" className="employee-home-inline-link">
            Gérer mes congés
            <ChevronRight size={16} aria-hidden />
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((stat, index) => (
          <DashboardKpi
            key={stat.id}
            stat={stat}
            index={index}
            onClick={
              stat.id === "employees" || stat.id === "projets"
                ? () => navigate("/mon-espace/conges")
                : stat.id === "clients"
                  ? () => navigate("/mon-espace/bulletins")
                  : undefined
            }
          />
        ))}
      </div>

      <Panel title="Accès rapide" delay={420}>
        <div className="employee-home-quick employee-home-quick--admin">
          {QUICK_LINKS.map((link) => {
            const Icon = link.Icon;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`employee-home-quick__card employee-home-quick__card--${link.tone}`}
              >
                <span className="employee-home-quick__icon">
                  <Icon size={18} aria-hidden strokeWidth={1.85} />
                </span>
                <div className="employee-home-quick__copy">
                  <h3>{link.title}</h3>
                  <p>{link.desc}</p>
                </div>
                <span className="employee-home-quick__go" aria-hidden>
                  <ChevronRight size={16} />
                </span>
              </Link>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
