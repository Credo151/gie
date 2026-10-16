import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ADMIN_BASE } from "../../constants/routes";
import {
  ACCESS_LEVEL_OPTIONS,
  GIE_ASSIGNABLE_ROLES,
  GIE_ROLE_LABELS,
  PLATFORM_ADMIN_MODULES,
  defaultPermissionsForRole,
} from "../../constants/platformRoles";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import GieUserModulePermissionsField from "../../components/features/super-admin/GieUserModulePermissionsField";
import authService from "../../services/authService";
import {
  getGieUserById,
  updateGieUser,
} from "../../services/adminPlatformService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function DetailUtilisateurGie() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getGieUserById(userId)
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [userId]);

  if (loading) return <p className="admin-loading">Chargement…</p>;
  if (!user) {
    return (
      <div className="admin-empty-state">
        <p>Utilisateur introuvable.</p>
        <Link to={`${ADMIN_BASE}/utilisateurs-gie`} className="btn-outline">
          Retour à la liste
        </Link>
      </div>
    );
  }

  const accessLabel = (level) =>
    ACCESS_LEVEL_OPTIONS.find((o) => o.value === level)?.label || "Aucun accès";

  return (
    <div className="admin-page admin-detail-utilisateur-gie">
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
              { label: user.fullName || user.username, current: true },
            ]}
          />
        }
        title={user.fullName || user.username}
        actions={
          canManage ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                navigate(`${ADMIN_BASE}/utilisateurs-gie/${user.id}/modifier`)
              }
            >
              Modifier
            </button>
          ) : null
        }
      />

      <div className="admin-detail-meta">
        <StatusPill
          status={user.status === "active" ? "Actif" : "Désactivé"}
          tone={user.status === "active" ? "active" : "inactive"}
        />
        <span className={`admin-gie-role admin-gie-role--${user.role}`}>
          {GIE_ROLE_LABELS[user.role] || user.roleLabel}
        </span>
      </div>

      <div className="admin-detail-grid">
        <section className="admin-card">
          <h2>Identité</h2>
          <dl className="admin-dl">
            <div>
              <dt>Identifiant</dt>
              <dd>{user.username}</dd>
            </div>
            <div>
              <dt>E-mail</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Créé le</dt>
              <dd>{formatDate(user.createdAt)}</dd>
            </div>
          </dl>
        </section>
        <section className="admin-card">
          <h2>Permissions modules</h2>
          <ul className="admin-permissions-list">
            {PLATFORM_ADMIN_MODULES.map((mod) => (
              <li key={mod.key}>
                <span>{mod.label}</span>
                <strong>{accessLabel(user.permissions?.[mod.key])}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function ModifierUtilisateurGie() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!canManage) {
      navigate(`${ADMIN_BASE}/utilisateurs-gie`, { replace: true });
      return;
    }
    getGieUserById(userId)
      .then((data) => {
        setForm({
          fullName: data.fullName || "",
          email: data.email || "",
          role: data.role,
          permissions:
            data.permissions || defaultPermissionsForRole(data.role),
        });
      })
      .catch(() => setForm(null))
      .finally(() => setLoading(false));
  }, [userId, canManage, navigate]);

  if (loading) return <p className="admin-loading">Chargement…</p>;
  if (!form) {
    return <p className="admin-empty-state">Utilisateur introuvable.</p>;
  }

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
      await updateGieUser(userId, form);
      navigate(`${ADMIN_BASE}/utilisateurs-gie/${userId}`);
    } catch (err) {
      setError(err.message || "Impossible d'enregistrer");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page admin-modifier-utilisateur-gie">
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
              { label: "Modifier", current: true },
            ]}
          />
        }
        title="Modifier l'utilisateur"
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
          <Link
            to={`${ADMIN_BASE}/utilisateurs-gie/${userId}`}
            className="btn-outline"
          >
            Annuler
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </div>
  );
}
