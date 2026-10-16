import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RH_BASE } from "../../constants/routes";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ListPageHeader from "../../components/ui/ListPageHeader";
import { createSubsidiary } from "../../services/groupService";
import EmployeAccountCreatedModal from "../../components/features/ressources-humaines/EmployeAccountCreatedModal";
import "../../styles/rh-group.css";

export default function NouvelleFilialeRh() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    country: "",
    adminEmail: "",
    adminFullName: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdAccount, setCreatedAccount] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await createSubsidiary({
        ...form,
        modules: ["rh"],
      });
      setCreatedAccount({
        email: result.adminAccount.email,
        username: result.adminAccount.username,
        temporaryPassword: result.adminAccount.temporaryPassword,
        fullName: result.adminAccount.fullName,
      });
    } catch (err) {
      setError(err.message || "Impossible de créer la filiale");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rh-group-page rh-group-page--form">
      <EmployeAccountCreatedModal
        open={Boolean(createdAccount)}
        account={createdAccount}
        employeName={createdAccount?.fullName}
        onClose={() => {
          setCreatedAccount(null);
          navigate(`${RH_BASE}/vue-groupe`);
        }}
      />

      <ListPageHeader
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Ressources Humaines", to: `${RH_BASE}/tableau-de-bord` },
              { label: "Vue groupe", to: `${RH_BASE}/vue-groupe` },
              { label: "Nouvelle filiale", current: true },
            ]}
          />
        }
        title="Créer une filiale"
      />

      <form className="rh-group-form" onSubmit={handleSubmit}>
        <div className="rh-group-form__grid">
          <label>
            <span>Nom de la filiale</span>
            <input
              className="crm-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </label>
          <label>
            <span>Pays</span>
            <input
              className="crm-input"
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
              placeholder="France, Canada, Bénin…"
            />
          </label>
          <label>
            <span>Administrateur - nom</span>
            <input
              className="crm-input"
              value={form.adminFullName}
              onChange={(e) =>
                setForm({ ...form, adminFullName: e.target.value })
              }
              placeholder="Prénom Nom"
            />
          </label>
          <label>
            <span>Administrateur - email</span>
            <input
              type="email"
              className="crm-input"
              value={form.adminEmail}
              onChange={(e) =>
                setForm({ ...form, adminEmail: e.target.value })
              }
              required
            />
          </label>
        </div>

        {error ? <p className="rh-group-error">{error}</p> : null}

        <div className="rh-group-form__actions">
          <Link to={`${RH_BASE}/vue-groupe`} className="btn-outline">
            Annuler
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Création…" : "Créer la filiale"}
          </button>
        </div>
      </form>
    </div>
  );
}
