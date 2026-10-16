import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ADMIN_BASE,
  ALL_MODULE_KEYS,
  MODULE_LABELS,
} from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import {
  getCompanyById,
  updateCompanyModules,
  updateCompanyStatus,
} from "../../services/companiesService";
import { getCompanyAccounts } from "../../services/adminPlatformService";
import { buildAdminAccountsTableColumns } from "./adminAccountsTableColumns";
import TvaControlSection from "../../components/features/super-admin/TvaControlSection";
import {
  COMPANY_TYPE_LABELS,
  HOLDING,
} from "../../constants/companyTypes";

const ACCOUNT_ROLE_OPTIONS = [
  { value: "", label: "Tous les rôles" },
  { value: "company_admin", label: "Administrateur" },
  { value: "admin", label: "Administrateur (legacy)" },
  { value: "rh_manager", label: "Gestionnaire RH" },
];

export default function DetailEntreprise() {
  const { companyId } = useParams();
  const [company, setCompany] = useState(null);
  const [modules, setModules] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [rechercheCompte, setRechercheCompte] = useState("");
  const [filtreRole, setFiltreRole] = useState("");

  const reload = useCallback(() => {
    setLoading(true);
    Promise.all([
      getCompanyById(companyId),
      getCompanyAccounts().catch(() => []),
    ])
      .then(([data, list]) => {
        setCompany(data);
        const enabled = (data.modules || [])
          .filter((m) => m.enabled)
          .map((m) => m.moduleKey);
        setModules(enabled.length ? enabled : ["rh"]);
        const rows = Array.isArray(list) ? list : [];
        setAccounts(
          rows.filter(
            (account) => String(account.companyId) === String(data.id),
          ),
        );
      })
      .catch(() => {
        setCompany(null);
        setAccounts([]);
      })
      .finally(() => setLoading(false));
  }, [companyId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const toggleModule = (key) => {
    setModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key],
    );
  };

  const handleSaveModules = async () => {
    setSaving(true);
    setMessage("");
    try {
      const updated = await updateCompanyModules(companyId, modules);
      setCompany(updated);
      setMessage("Modules mis à jour avec succès.");
    } catch (err) {
      setMessage(err.message || "Erreur");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    const next = company.status === "active" ? "suspended" : "active";
    try {
      const updated = await updateCompanyStatus(companyId, next);
      setCompany(updated);
      setMessage(
        next === "active"
          ? "Entreprise réactivée."
          : "Entreprise suspendue.",
      );
    } catch (err) {
      setMessage(err.message || "Erreur");
    }
  };

  const filteredAccounts = useMemo(() => {
    let list = accounts;
    const q = rechercheCompte.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (account) =>
          account.fullName?.toLowerCase().includes(q) ||
          account.username?.toLowerCase().includes(q) ||
          account.email?.toLowerCase().includes(q),
      );
    }
    if (filtreRole) {
      list = list.filter((account) => account.role === filtreRole);
    }
    return list;
  }, [accounts, rechercheCompte, filtreRole]);

  const accountColumns = useMemo(
    () => buildAdminAccountsTableColumns({ hideCompany: true }),
    [],
  );

  if (loading) return <p className="admin-loading">Chargement…</p>;
  if (!company) return <p className="admin-empty-state">Entreprise introuvable.</p>;

  return (
    <div className="admin-page admin-detail-entreprise">
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Entreprises", to: `${ADMIN_BASE}/entreprises` },
              { label: company.name, current: true },
            ]}
          />
        }
        title={company.name}
        actions={
          <button
            type="button"
            className="btn-outline"
            onClick={handleToggleStatus}
          >
            {company.status === "active"
              ? "Suspendre l'entreprise"
              : "Réactiver l'entreprise"}
          </button>
        }
      />

      <div className="admin-detail-meta">
        <StatusPill
          status={company.status === "active" ? "Active" : "Suspendue"}
          tone={company.status === "active" ? "active" : "inactive"}
        />
        <span className={`admin-company-type admin-company-type--${company.companyType || "standalone"}`}>
          {COMPANY_TYPE_LABELS[company.companyType] || "Autonome"}
        </span>
        <span className="admin-detail-slug">Identifiant : {company.slug}</span>
        {company.country ? (
          <span className="admin-detail-slug">Pays : {company.country}</span>
        ) : null}
      </div>

      {company.parent ? (
        <section className="admin-card admin-card--inline">
          <h2>Siège parent</h2>
          <p>
            Cette filiale est rattachée à{" "}
            <Link to={`${ADMIN_BASE}/entreprises/${company.parent.id}`}>
              {company.parent.name}
            </Link>
            .
          </p>
        </section>
      ) : null}

      <div className="admin-detail-grid">
        <section className="admin-card">
          <h2>Statistiques</h2>
          <dl className="admin-dl">
            <div>
              <dt>Employés</dt>
              <dd>{company.employesCount}</dd>
            </div>
            <div>
              <dt>Comptes utilisateurs</dt>
              <dd>{accounts.length || company.usersCount}</dd>
            </div>
          </dl>
        </section>

        <section className="admin-card admin-card--modules">
          <div className="admin-card__head">
            <h2>Modules activés</h2>
            <button
              type="button"
              className="btn-primary"
              disabled={saving}
              onClick={handleSaveModules}
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>

          <div className="admin-modules-grid">
            {ALL_MODULE_KEYS.map((key) => (
              <label key={key} className="admin-module-tile">
                <input
                  type="checkbox"
                  checked={modules.includes(key)}
                  onChange={() => toggleModule(key)}
                />
                <span className="admin-module-tile__label">{MODULE_LABELS[key]}</span>
              </label>
            ))}
          </div>

          {message ? <p className="admin-feedback">{message}</p> : null}
        </section>
      </div>

      <section className="admin-card admin-card--accounts">
        <div className="admin-card__head">
          <div>
            <h2>Comptes</h2>
            <p>
              {accounts.length} compte{accounts.length > 1 ? "s" : ""} rattaché
              {accounts.length > 1 ? "s" : ""} à cette entreprise
            </p>
          </div>
        </div>

        {accounts.length > 0 ? (
          <div className="admin-filters">
            <label className="admin-filter admin-filter--wide">
              <span>Recherche</span>
              <input
                type="search"
                className="crm-input"
                value={rechercheCompte}
                onChange={(e) => setRechercheCompte(e.target.value)}
                placeholder="Nom, identifiant ou e-mail…"
              />
            </label>
            <label className="admin-filter">
              <span>Rôle</span>
              <select
                className="crm-select"
                value={filtreRole}
                onChange={(e) => setFiltreRole(e.target.value)}
              >
                {ACCOUNT_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value || "all"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}

        {filteredAccounts.length === 0 ? (
          <p className="admin-empty-inline">
            {accounts.length === 0
              ? "Aucun compte n’est encore rattaché à cette entreprise."
              : "Aucun compte ne correspond à votre recherche."}
          </p>
        ) : (
          <ZebraDataTable
            columns={accountColumns}
            rows={filteredAccounts}
            getRowKey={(row) => row.id}
          />
        )}
      </section>

      {company.companyType === HOLDING && company.subsidiaries?.length > 0 ? (
        <section className="admin-card admin-card--subsidiaries">
          <h2>Filiales ({company.subsidiaries.length})</h2>
          <div className="admin-subsidiaries-list">
            {company.subsidiaries.map((sub) => (
              <Link
                key={sub.id}
                to={`${ADMIN_BASE}/entreprises/${sub.id}`}
                className="admin-subsidiary-row"
              >
                <div>
                  <strong>{sub.name}</strong>
                  <span>{sub.country || "—"}</span>
                </div>
                <div className="admin-subsidiary-row__stats">
                  <span>{sub.employesCount ?? 0} employés</span>
                  <StatusPill
                    status={sub.status === "active" ? "Active" : "Suspendue"}
                    tone={sub.status === "active" ? "active" : "inactive"}
                  />
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <TvaControlSection companyId={company.id} />
    </div>
  );
}
