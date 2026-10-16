import React, { useCallback, useEffect, useMemo, useState } from "react";
import PlusIcon from "../../../components/icons/PlusIcon";
import ZebraDataTable from "../../../components/ui/ZebraDataTable";
import RowActionsMenu from "../../../components/ui/RowActionsMenu";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import {
  ACCESS_LEVEL_HINT,
  ACCESS_LEVEL_OPTIONS,
  ACCESS_NONE,
  ACCESS_READ,
  COMPANY_PERMISSION_LABELS,
  COMPANY_ROLE_PRESETS,
} from "../../../constants/platformRoles";
import {
  createCompanyRole,
  deleteCompanyRole,
  getCompanyRoles,
  updateCompanyRole,
} from "../../../services/companyTeamService";

const actionItems = [
  { key: "edit", label: "Modifier", icon: "edit" },
  { key: "delete", label: "Supprimer", icon: "trash", danger: true },
];

function emptyPermissions(modules) {
  return Object.fromEntries(modules.map((key) => [key, ACCESS_NONE]));
}

function AccessSummary({ permissions, modules }) {
  const granted = modules.filter((key) => (permissions?.[key] || ACCESS_NONE) !== ACCESS_NONE);
  if (!granted.length) return <span className="pe-muted">Aucun accès</span>;
  return (
    <div className="pe-access-chips">
      {granted.map((key) => (
        <span
          key={key}
          className={`pe-access-chip${permissions[key] === ACCESS_READ ? " is-read" : ""}`}
          title={
            permissions[key] === ACCESS_READ
              ? "Accès partiel : consultation uniquement"
              : "Accès total : consultation et modification"
          }
        >
          {COMPANY_PERMISSION_LABELS[key] || key}
          {permissions[key] === ACCESS_READ ? " · partiel" : " · total"}
        </span>
      ))}
    </div>
  );
}

function RoleFormModal({ open, initial, modules, onClose, onSaved }) {
  const [draft, setDraft] = useState({ name: "", description: "", permissions: {} });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft({
      name: initial?.name || "",
      description: initial?.description || "",
      permissions: { ...emptyPermissions(modules), ...(initial?.permissions || {}) },
    });
    setError("");
    setSaving(false);
  }, [open, initial, modules]);

  const applyPreset = (preset) => {
    setDraft((prev) => ({
      name: prev.name.trim() ? prev.name : preset.name,
      description: prev.description.trim() ? prev.description : preset.description,
      permissions: Object.fromEntries(
        modules.map((key) => [key, preset.permissions[key] || ACCESS_NONE]),
      ),
    }));
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setError("Le nom du rôle est requis.");
      return;
    }
    if (!modules.some((key) => (draft.permissions[key] || ACCESS_NONE) !== ACCESS_NONE)) {
      setError("Donnez accès à au moins un module.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name,
        description: draft.description.trim(),
        permissions: draft.permissions,
      };
      const saved = initial?.id
        ? await updateCompanyRole(initial.id, payload)
        : await createCompanyRole(payload);
      onSaved(saved);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="products-modal--center pe-edit-modal pe-edit-modal--wide"
      ariaLabel={initial?.id ? "Modifier le rôle" : "Nouveau rôle"}
    >
      <h3 className="pe-edit-modal__title">
        {initial?.id ? "Modifier le rôle" : "Nouveau rôle"}
      </h3>
      <form className="pe-edit-form" onSubmit={handleSubmit}>
        {!initial?.id ? (
          <div className="pe-presets">
            <span className="pe-presets__label">Partir d&apos;un modèle :</span>
            {COMPANY_ROLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="pe-preset-btn"
                onClick={() => applyPreset(preset)}
              >
                {preset.name}
              </button>
            ))}
          </div>
        ) : null}

        <label className="pe-edit-form__field">
          <span>Nom du rôle</span>
          <input
            value={draft.name}
            maxLength={60}
            placeholder="Ex. Assistant RH, Finance…"
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            required
            autoFocus
          />
        </label>
        <label className="pe-edit-form__field">
          <span>Description</span>
          <textarea
            rows={2}
            maxLength={240}
            value={draft.description}
            onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
          />
        </label>

        <fieldset className="pe-perm-fieldset">
          <legend>Accès aux modules</legend>
          <p className="pe-perm-hint">
            {ACCESS_LEVEL_HINT} Seuls les modules activés pour votre entreprise sont proposés.
          </p>
          <div className="pe-perm-table">
            {modules.map((key) => (
              <div key={key} className="pe-perm-row">
                <span className="pe-perm-row__label">{COMPANY_PERMISSION_LABELS[key] || key}</span>
                <select
                  className="crm-select"
                  value={draft.permissions[key] || ACCESS_NONE}
                  aria-label={`Accès ${COMPANY_PERMISSION_LABELS[key] || key}`}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      permissions: { ...d.permissions, [key]: e.target.value },
                    }))
                  }
                >
                  {ACCESS_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </fieldset>

        {error ? <p className="pe-form-error">{error}</p> : null}
        <div className="pe-edit-form__actions">
          <button type="button" className="pe-btn pe-btn--ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="pe-btn pe-btn--primary" disabled={saving}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}

export default function EntrepriseRolesTab() {
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await getCompanyRoles();
      setRoles(data.roles);
      setModules(data.modules);
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = useCallback((key, row) => {
    setMenuOpenId(null);
    setFeedback("");
    if (key === "edit") setEditing(row);
    if (key === "delete") setDeleting(row);
  }, []);

  const confirmDelete = async () => {
    const role = deleting;
    setDeleting(null);
    try {
      await deleteCompanyRole(role.id);
      await load();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const columns = useMemo(
    () => [
      { key: "name", header: "Nom du rôle", render: (row) => <strong>{row.name}</strong> },
      {
        key: "description",
        header: "Description",
        render: (row) => row.description || <span className="pe-muted">—</span>,
      },
      {
        key: "access",
        header: "Accès",
        render: (row) => <AccessSummary permissions={row.permissions} modules={modules} />,
      },
      { key: "users", header: "Utilisateurs", align: "center", render: (row) => row.usersCount },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        render: (row) => (
          <RowActionsMenu
            open={menuOpenId === row.id}
            onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
            items={actionItems}
            onAction={(key) => handleAction(key, row)}
            variant="crm"
          />
        ),
      },
    ],
    [menuOpenId, modules, handleAction],
  );

  return (
    <div className="pe-table-section">
      <div className="pe-section-head">
        <h2 className="pe-section-title">Gestion des rôles</h2>
        <button
          type="button"
          className="pe-btn pe-btn--add"
          onClick={() => {
            setFeedback("");
            setEditing({});
          }}
        >
          <PlusIcon />
          Ajouter un rôle
        </button>
      </div>

      {feedback ? <p className="pe-form-error">{feedback}</p> : null}

      {loading ? (
        <p className="pe-loading">Chargement…</p>
      ) : roles.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun rôle pour le moment.</p>
          <p className="pe-empty-state__hint">
            Créez un rôle (ex. Assistant RH, Finance) puis attribuez-le aux comptes
            gestionnaires dans l&apos;onglet Utilisateurs.
          </p>
        </div>
      ) : (
        <ZebraDataTable columns={columns} rows={roles} getRowKey={(row) => row.id} />
      )}

      <RoleFormModal
        open={editing != null}
        initial={editing}
        modules={modules}
        onClose={() => setEditing(null)}
        onSaved={async () => {
          setEditing(null);
          await load();
        }}
      />

      <ConfirmDangerModal
        open={deleting != null}
        title="Supprimer ce rôle ?"
        message={
          deleting?.usersCount
            ? `Ce rôle est attribué à ${deleting.usersCount} utilisateur(s) : changez-leur de rôle avant de le supprimer.`
            : `Le rôle « ${deleting?.name || ""} » sera définitivement supprimé.`
        }
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
