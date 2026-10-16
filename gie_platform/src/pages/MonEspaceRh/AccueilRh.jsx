import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import authService from "../../services/authService";
import { getEmployeRhDataPortal } from "../../services/rhSharedService";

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

function initialsFromName(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "C";
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

function SoldeRing({ remaining, total }) {
  const safeTotal = Math.max(1, Number(total) || 30);
  const safeRemaining = Math.max(0, Math.min(safeTotal, Number(remaining) || 0));
  const ratio = safeRemaining / safeTotal;
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);

  return (
    <div className="employee-home-ring" aria-hidden="true">
      <svg viewBox="0 0 88 88" width="88" height="88">
        <circle
          className="employee-home-ring__track"
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          strokeWidth="8"
        />
        <circle
          className="employee-home-ring__progress"
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          strokeWidth="8"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 44 44)"
        />
      </svg>
      <div className="employee-home-ring__label">
        <strong>{safeRemaining}</strong>
        <span>j restants</span>
      </div>
    </div>
  );
}

function IconConges() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconBulletins() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M14 3v5h5M9 13h6M9 17h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconFormations() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 8.5 12 4l9 4.5-9 4.5L3 8.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M7 11v5.5c0 .8 2.2 2.5 5 2.5s5-1.7 5-2.5V11" stroke="currentColor" strokeWidth="1.8" />
      <path d="M21 8.5V14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconProfil() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5 19.5c1.5-3.2 3.8-4.8 7-4.8s5.5 1.6 7 4.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconArrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const QUICK_LINKS = [
  {
    to: "/mon-espace/conges",
    title: "Mes congés",
    desc: "Solde, demandes et historique",
    icon: IconConges,
    tone: "gold",
  },
  {
    to: "/mon-espace/bulletins",
    title: "Mes bulletins",
    desc: "Consulter et télécharger vos fiches",
    icon: IconBulletins,
    tone: "sand",
  },
  {
    to: "/mon-espace/formations",
    title: "Mes formations",
    desc: "Disponible bientôt",
    icon: IconFormations,
    tone: "cream",
  },
  {
    to: "/mon-espace/profil",
    title: "Mon profil",
    desc: "Informations personnelles et contrat",
    icon: IconProfil,
    tone: "brown",
  },
];

export default function AccueilRh() {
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
  const initials = initialsFromName(displayName);

  const summary = data?.congesSummary || {
    remaining: 30,
    pending: 0,
    used: 0,
    total: 30,
    reserved: 0,
  };
  const poste = data?.employe?.poste || "—";
  const departement = data?.employe?.departement || "—";

  const usedPct = Math.min(
    100,
    Math.round(((Number(summary.used) || 0) / Math.max(1, Number(summary.total) || 30)) * 100),
  );

  return (
    <div className="employee-home">
      <section className="employee-home-hero" aria-labelledby="employee-home-title">
        <div className="employee-home-hero__main">
          <div className="employee-home-hero__identity">
            <p className="employee-home-hero__eyebrow">
              {greeting}
              <span aria-hidden="true"> · </span>
              <time dateTime={now.toISOString()}>{dateLabel}</time>
            </p>
            <div className="employee-home-hero__identity-row">
              <div className="employee-home-avatar" aria-hidden="true">
                {initials}
              </div>
              <div className="employee-home-hero__identity-copy">
                <h1 id="employee-home-title" className="employee-home-hero__title">
                  {displayName}
                </h1>
                <p className="employee-home-hero__meta">
                  <span className="employee-home-chip">{poste}</span>
                  <span className="employee-home-chip employee-home-chip--soft">
                    {departement}
                  </span>
                </p>
                <div className="employee-home-hero__actions">
                  <Link to="/mon-espace/profil" className="employee-home-cta-ghost">
                    Voir mon profil
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="employee-home-hero__aside" aria-label="Solde de congés">
          <SoldeRing remaining={summary.remaining} total={summary.total} />
          <div className="employee-home-hero__aside-copy">
            <p className="employee-home-hero__aside-title">Solde annuel</p>
            <p className="employee-home-hero__aside-text">
              {loading
                ? "Chargement…"
                : `${summary.used} jour${summary.used > 1 ? "s" : ""} pris · ${summary.reserved} en réserve`}
            </p>
            <div className="employee-home-meter" aria-hidden="true">
              <span style={{ width: `${usedPct}%` }} />
            </div>
            <Link to="/mon-espace/conges" className="employee-home-inline-link">
              Gérer mes congés <IconArrow />
            </Link>
          </div>
        </div>
      </section>

      <section className="employee-home-section" aria-labelledby="employee-quick-title">
        <div className="employee-home-panel__head">
          <h2 id="employee-quick-title">Accès rapide</h2>
        </div>
        <div className="employee-home-quick">
          {QUICK_LINKS.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`employee-home-quick__card employee-home-quick__card--${link.tone}`}
              >
                <span className="employee-home-quick__icon">
                  <Icon />
                </span>
                <div className="employee-home-quick__copy">
                  <h3>{link.title}</h3>
                  <p>{link.desc}</p>
                </div>
                <span className="employee-home-quick__go" aria-hidden="true">
                  <IconArrow />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
