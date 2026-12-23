import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../../components/ui/BreadcrumbTrail";
import LoadingState from "../../../components/ui/LoadingState";
import StatusPill from "../../../components/ui/StatusPill";
import { COMPANY_TYPE_LABELS } from "../../../constants/companyTypes";
import { formatEffectif } from "../../../constants/companyEffectifs";
import {
  ALL_MODULE_KEYS,
  MODULE_LABELS,
  QUITUS_DEPENDENT_MODULES,
} from "../../../constants/routes";
import { getSubsidiaryDetail } from "../../../services/groupService";
import { getEmployes } from "../../../services/employesService";
import { getConges } from "../../../services/congesService";
import "../../../styles/parametres-entreprise.css";

function affichage(valeur) {
  const texte = typeof valeur === "string" ? valeur.trim() : valeur;
  if (texte == null || texte === "") return null;
  return String(texte);
}

function Champ({ label, value }) {
  const texte = affichage(value);
  return (
    <div className="pe-fiche-field">
      <dt>{label}</dt>
      <dd className={texte ? undefined : "is-empty"}>{texte || "—"}</dd>
    </div>
  );
}

function modulesActifs(company) {
  const raw = company?.modules;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => (typeof m === "string" ? true : Boolean(m?.enabled)))
    .map((m) =>
      typeof m === "string" ? m : m?.moduleKey || m?.key || m?.module_key,
    )
    .filter((key) => key && ALL_MODULE_KEYS.includes(key));
}

export default function EntrepriseFiche() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [employesCount, setEmployesCount] = useState(0);
  const [congesCount, setCongesCount] = useState(0);
  const [congesPending, setCongesPending] = useState(0);

  const load = useCallback(() => {
    if (!companyId) return;
    setLoading(true);
    setError("");
    Promise.all([
      getSubsidiaryDetail(companyId),
      getEmployes({ companyId }).catch(() => []),
      getConges({ companyId }).catch(() => []),
    ])
      .then(([found, emps, cgs]) => {
        setCompany(found);
        const employes = Array.isArray(emps) ? emps : [];
        const conges = Array.isArray(cgs) ? cgs : [];
        setEmployesCount(
          employes.length || Number(found?.employesCount) || 0,
        );
        setCongesCount(conges.length);
        setCongesPending(
          conges.filter((c) => c.statut === "En attente").length,
        );
      })
      .catch((err) => {
        setCompany(null);
        setError(err.message || "Impossible de charger la fiche entreprise.");
      })
      .finally(() => setLoading(false));
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="pe-page">
        <LoadingState variant="entreprise" label="Chargement de la fiche…" />
      </div>
    );
  }

  if (error || !company) {
    return (
      <div className="pe-page">
        <BreadcrumbTrail
          items={[
            { label: "Paramètres", to: "/admin/parametres/entreprise" },
            { label: "Entreprise", to: "/admin/parametres/entreprise" },
            { label: "Détail", current: true },
          ]}
        />
        <p className="m-0 text-sm font-semibold text-red-600">
          {error || "Entreprise introuvable"}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="pe-btn pe-btn--edit" onClick={load}>
            Réessayer
          </button>
          <button
            type="button"
            className="pe-btn pe-btn--edit"
            onClick={() => navigate("/admin/parametres/entreprise")}
          >
            Retour
          </button>
        </div>
      </div>
    );
  }

  const typeKey = company.companyType || company.company_type || "";
  const typeLabel = COMPANY_TYPE_LABELS[typeKey] || typeKey || "—";
  const isActive = company.status !== "suspended";
  const actifs = modulesActifs(company);

  return (
    <div className="pe-page">
      <BreadcrumbTrail
        items={[
          { label: "Paramètres", to: "/admin/parametres/entreprise" },
          { label: "Entreprise", to: "/admin/parametres/entreprise" },
          { label: company.name || "Fiche", current: true },
        ]}
      />

      <article className="pe-info-sheet">
        <header className="pe-identity">
          <div className="pe-identity__logo-empty" role="img" aria-hidden>
            <span className="pe-identity__logo-initiales">
              {String(company.name || "?")
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() || "")
                .join("") || "?"}
            </span>
          </div>
          <div className="pe-identity__texte">
            <p className="pe-identity__eyebrow">Fiche entreprise</p>
            <h2 className="pe-identity__nom">{company.name || "Sans nom"}</h2>
            <p className="pe-identity__meta">
              {[typeLabel, affichage(company.country)]
                .filter(Boolean)
                .join(" · ") || "Groupe GIE"}
            </p>
          </div>
          <div className="pe-identity__actions">
            <StatusPill
              status={isActive ? "Active" : "Suspendue"}
              tone={isActive ? "active" : "inactive"}
            />
            <Link
              to={`/admin/parametres/entreprise/${companyId}/modify`}
              className="pe-btn pe-btn--edit no-underline"
            >
              Modifier
            </Link>
            <button
              type="button"
              className="pe-btn pe-btn--edit"
              onClick={() => navigate("/admin/parametres/entreprise")}
            >
              Retour
            </button>
          </div>
        </header>

        <dl className="pe-fiche-grid">
          <Champ label="Nom" value={company.name} />
          <Champ label="Type" value={typeLabel} />
          <Champ label="Pays" value={company.country} />
          <Champ label="Ville" value={company.city} />
          <Champ label="Adresse" value={company.address} />
          <Champ label="Téléphone" value={company.companyPhone || company.phone} />
          <Champ label="E-mail" value={company.email} />
          <Champ label="Site web" value={company.website} />
          <Champ label="Effectif" value={formatEffectif(company.employeeCount)} />
          <Champ label="NIF / IFU" value={company.taxId} />
          <Champ label="Fonction du contact" value={company.contactRole} />
          <Champ label="Besoin" value={company.message} />
          <Champ
            label="Documents KYC"
            value={
              Array.isArray(company.documents) && company.documents.length
                ? company.documents.map((d) => d.label || d.fileName).join(", ")
                : ""
            }
          />
        </dl>
      </article>

      <div className="pe-fiche-cards">
        <section className="pe-fiche-card" aria-labelledby="pe-modules-title">
          <h3 id="pe-modules-title" className="pe-fiche-card__title">
            Modules actifs
          </h3>
          <p className="pe-fiche-card__hint">Lecture seule — modification via Modifier.</p>
          {actifs.length === 0 ? (
            <p className="pe-fiche-card__empty">Aucun module actif</p>
          ) : (
            <ul className="pe-fiche-modules">
              {actifs.map((key) => (
                <li key={key} className="pe-fiche-modules__item">
                  <span>{MODULE_LABELS[key] || key}</span>
                  {QUITUS_DEPENDENT_MODULES.includes(key) ? (
                    <span className="pe-fiche-modules__badge">Quitus</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="pe-fiche-card" aria-labelledby="pe-rh-title">
          <h3 id="pe-rh-title" className="pe-fiche-card__title">
            Effectifs RH
          </h3>
          <p className="pe-fiche-card__hint">Synthèse employés et congés.</p>
          <dl className="pe-fiche-stats">
            <div>
              <dt>Employés</dt>
              <dd>{employesCount}</dd>
            </div>
            <div>
              <dt>Congés</dt>
              <dd>{congesCount}</dd>
            </div>
            <div>
              <dt>Congés en attente</dt>
              <dd>{congesPending}</dd>
            </div>
            <div>
              <dt>Comptes</dt>
              <dd>{company.usersCount ?? 0}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
