import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ADMIN_BASE,
  ALL_MODULE_KEYS,
  MODULE_LABELS,
} from "../../constants/routes";
import {
  STANDALONE,
  HOLDING,
  COMPANY_TYPE_LABELS,
  COMPANY_TYPE_DESCRIPTIONS,
} from "../../constants/companyTypes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import { createCompany } from "../../services/companiesService";
import EmployeAccountCreatedModal from "../../components/features/ressources-humaines/EmployeAccountCreatedModal";

const SUPER_ADMIN_COMPANY_TYPES = [STANDALONE, HOLDING];

export default function NouvelleEntreprise() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminFullName, setAdminFullName] = useState("");
  const [companyType, setCompanyType] = useState(STANDALONE);
  const [modules, setModules] = useState(["rh"]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [createdAccount, setCreatedAccount] = useState(null);

  const toggleModule = (key) => {
    setModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    setLoading(true);
    try {
      const result = await createCompany({
        name,
        adminEmail,
        adminFullName,
        modules,
        companyType,
        groupMode: companyType === HOLDING,
      });
      setCreatedAccount({
        companyId: result.company?.id,
        email: result.adminAccount.email,
        username: result.adminAccount.username,
        temporaryPassword: result.adminAccount.temporaryPassword,
        fullName: result.adminAccount.fullName,
      });
    } catch (err) {
      setError(err.message || "Impossible de créer l'entreprise");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-page admin-nouvelle-entreprise">
      <EmployeAccountCreatedModal
        open={Boolean(createdAccount)}
        account={createdAccount}
        employeName={createdAccount?.fullName}
        onClose={() => {
          const id = createdAccount?.companyId;
          setCreatedAccount(null);
          navigate(
            id ? `${ADMIN_BASE}/entreprises/${id}` : `${ADMIN_BASE}/entreprises`,
          );
        }}
      />

      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Entreprises", to: `${ADMIN_BASE}/entreprises` },
              { label: "Nouvelle entreprise", current: true },
            ]}
          />
        }
        title="Nouvelle entreprise"
      />

      <form className="admin-form-card" onSubmit={handleSubmit}>
        <fieldset className="admin-type-fieldset">
          <legend>Type d&apos;organisation</legend>
          <div className="admin-type-options admin-type-options--duo">
            {SUPER_ADMIN_COMPANY_TYPES.map((type) => (
              <label
                key={type}
                className={`admin-type-option${companyType === type ? " admin-type-option--active" : ""}`}
              >
                <input
                  type="radio"
                  name="companyType"
                  value={type}
                  checked={companyType === type}
                  onChange={() => setCompanyType(type)}
                />
                <span className="admin-type-option__title">
                  {COMPANY_TYPE_LABELS[type]}
                </span>
                <span className="admin-type-option__desc">
                  {COMPANY_TYPE_DESCRIPTIONS[type]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="admin-form-grid admin-form-grid--row-3">
          <label className="admin-field">
            <span>Nom de l&apos;entreprise</span>
            <input
              className="crm-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label className="admin-field">
            <span>Nom de l&apos;administrateur</span>
            <input
              className="crm-input"
              value={adminFullName}
              onChange={(e) => setAdminFullName(e.target.value)}
              placeholder="Prénom Nom"
            />
          </label>
          <label className="admin-field">
            <span>Email administrateur</span>
            <input
              type="email"
              className="crm-input"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              required
            />
          </label>
        </div>

        <fieldset className="admin-modules-fieldset">
          <legend>Modules activés</legend>
          <div className="admin-modules-grid">
            {ALL_MODULE_KEYS.map((key) => (
              <label key={key} className="admin-module-tile">
                <input
                  type="checkbox"
                  checked={modules.includes(key)}
                  onChange={() => toggleModule(key)}
                />
                <span className="admin-module-tile__label">
                  {MODULE_LABELS[key]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {error ? <p className="admin-error">{error}</p> : null}

        <div className="admin-form-actions">
          <Link to={`${ADMIN_BASE}/entreprises`} className="btn-outline">
            Annuler
          </Link>
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? "Création…" : "Créer l'entreprise"}
          </button>
        </div>
      </form>
    </div>
  );
}
