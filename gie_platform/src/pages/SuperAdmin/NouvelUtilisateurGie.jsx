import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ADMIN_BASE } from "../../constants/routes";
import {
  GIE_ASSIGNABLE_ROLES,
  SUPER_ADMIN_ROLE,
  defaultPermissionsForRole,
} from "../../constants/platformRoles";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import EmployeAccountCreatedModal from "../../components/features/ressources-humaines/EmployeAccountCreatedModal";
import GieUserModulePermissionsField from "../../components/features/super-admin/GieUserModulePermissionsField";
import authService from "../../services/authService";
import { createGieUser } from "../../services/adminPlatformService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";

export default function NouvelUtilisateurGie() {
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    role: SUPER_ADMIN_ROLE,
    permissions: defaultPermissionsForRole(SUPER_ADMIN_ROLE),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdAccount, setCreatedAccount] = useState(null);

  useEffect(() => {
    if (!canManage) {
      navigate(`${ADMIN_BASE}/utilisateurs-gie`, { replace: true });
    }
  }, [canManage, navigate]);

  if (!canManage) return null;

  const setRole = (role) => {
    setForm((f) => ({
      ...f,
      role,
      permissions: defaultPermissionsForRole(role),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const result = await createGieUser(form);
      setCreatedAccount(result.account);
    } catch (err) {
      setError(err.message || "Impossible de créer l'utilisateur");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page admin-nouvel-utilisateur-gie">
      <EmployeAccountCreatedModal
        open={Boolean(createdAccount)}
        account={createdAccount}
        employeName={createdAccount?.fullName}
        title="Compte staff créé"
        introPrefix="Le compte de"
        onClose={() => {
          setCreatedAccount(null);
          navigate(`${ADMIN_BASE}/utilisateurs-gie`);
        }}
      />

      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              {
                label: "Utilisateurs et Rôles",
                to: `${ADMIN_BASE}/utilisateurs-gie`,
              },
              { label: "Nouvel utilisateur", current: true },
            ]}
          />
        }
        title="Nouvel utilisateur"
      />

      <form className="admin-form-card admin-gie-user-form" onSubmit={handleSubmit}>
        <div className="admin-form-grid admin-form-grid--row-3">
          <label className="admin-field">
            <span>Nom complet</span>
            <input
              className="crm-input"
              value={form.fullName}
              onChange={(e) =>
                setForm((f) => ({ ...f, fullName: e.target.value }))
              }
              required
              placeholder="Ex. Aïcha Koné"
            />
          </label>
          <label className="admin-field">
            <span>E-mail</span>
            <input
              type="email"
              className="crm-input"
              value={form.email}
              onChange={(e) =>
                setForm((f) => ({ ...f, email: e.target.value }))
              }
              required
              placeholder="ex. aicha@gie-platform.com"
            />
          </label>
          <label className="admin-field">
            <span>Rôle</span>
            <select
              className="crm-select"
              value={form.role}
              onChange={(e) => setRole(e.target.value)}
              required
            >
              {GIE_ASSIGNABLE_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <GieUserModulePermissionsField
          role={form.role}
          permissions={form.permissions}
          onChange={(permissions) =>
            setForm((f) => ({ ...f, permissions }))
          }
        />

        {error ? (
          <p className="admin-inline-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="admin-form-actions">
          <Link to={`${ADMIN_BASE}/utilisateurs-gie`} className="btn-outline">
            Annuler
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Création…" : "Créer le compte"}
          </button>
        </div>
      </form>
    </div>
  );
}
