import React, { useCallback, useEffect, useMemo, useState } from "react";
import PlusIcon from "../../../components/icons/PlusIcon";
import { KeyIcon } from "../../../components/icons/KeyIcon";
import ZebraDataTable from "../../../components/ui/ZebraDataTable";
import RowActionsMenu from "../../../components/ui/RowActionsMenu";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import EmployeAccountCreatedModal from "../../../components/features/ressources-humaines/EmployeAccountCreatedModal";
import {
  createCompanyUser,
  deleteCompanyUser,
  getCompanyRoles,
  getCompanyUsers,
  resetCompanyUserPassword,
  setCompanyUserStatus,
  updateCompanyUser,
} from "../../../services/companyTeamService";
import "../../../styles/rh-nouvel-employe.css";

function StatusBadge({ user }) {
  const active = user.status !== "disabled";
  const pending = active && user.mustChangePassword;
  const tone = !active ? "is-inactive" : pending ? "is-pending" : "is-active";
  return (
    <span
      className={`pe-status-badge ${tone}`}
      title={pending ? "Mot de passe temporaire pas encore changé" : undefined}
    >
      {!active ? "Désactivé" : pending ? "En attente" : "Actif"}
    </span>
  );
}

function actionItemsFor(user) {
  const active = user.status !== "disabled";
  return [
    { key: "edit", label: "Modifier", icon: "edit" },
    { key: "reset", label: "Réinitialiser le mot de passe", icon: <KeyIcon />, disabled: !active },
    { key: "status", label: active ? "Désactiver" : "Réactiver", icon: active ? "ban" : "refresh" },
    { key: "delete", label: "Supprimer", icon: "trash", danger: true },
  ];
}

function UserFormModal({ open, initial, roles, onClose, onSaved }) {
  const [draft, setDraft] = useState({ fullName: "", email: "", roleId: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(initial?.id);

  useEffect(() => {
    if (!open) return;
    setDraft({
      fullName: initial?.fullName || "",
      email: initial?.email || "",
      roleId: initial?.companyRoleId != null ? String(initial.companyRoleId) : "",
    });
    setError("");
    setSaving(false);
  }, [open, initial]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!draft.roleId) {
      setError("Choisissez un rôle.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        fullName: draft.fullName.trim(),
        email: draft.email.trim(),
        roleId: Number(draft.roleId),
      };
      const result = isEdit
        ? await updateCompanyUser(initial.id, payload)
        : await createCompanyUser(payload);
      onSaved(result);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="products-modal--center pe-edit-modal"
      ariaLabel={isEdit ? "Modifier l'utilisateur" : "Nouvel utilisateur"}
    >
      <h3 className="pe-edit-modal__title">
        {isEdit ? "Modifier l'utilisateur" : "Nouvel utilisateur gestionnaire"}
      </h3>
      <form className="pe-edit-form" onSubmit={handleSubmit}>
        <label className="pe-edit-form__field">
          <span>Nom complet</span>
          <input
            value={draft.fullName}
            maxLength={120}
            onChange={(e) => setDraft((d) => ({ ...d, fullName: e.target.value }))}
            required
            autoFocus
          />
        </label>
        <label className="pe-edit-form__field">
          <span>E-mail</span>
          <input
            type="email"
            value={draft.email}
            onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
            required
          />
        </label>
        <label className="pe-edit-form__field">
          <span>Rôle</span>
          <select
            className="crm-select"
            value={draft.roleId}
            onChange={(e) => setDraft((d) => ({ ...d, roleId: e.target.value }))}
            required
          >
            <option value="">— Choisir un rôle —</option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
        </label>
        {!isEdit ? (
          <p className="pe-perm-hint">
            Un mot de passe temporaire est généré ; il devra être changé à la première connexion.
          </p>
        ) : null}

        {error ? <p className="pe-form-error">{error}</p> : null}
        <div className="pe-edit-form__actions">
          <button type="button" className="pe-btn pe-btn--ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="pe-btn pe-btn--primary" disabled={saving}>
            {saving ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer le compte"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}

export default function EntrepriseUtilisateursTab() {
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [credentials, setCredentials] = useState(null);

  const load = useCallback(async () => {
    try {
      const [userList, roleData] = await Promise.all([getCompanyUsers(), getCompanyRoles()]);
      setUsers(userList);
      setRoles(roleData.roles);
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = useCallback(
    async (task) => {
      setFeedback("");
      try {
        const result = await task();
        await load();
        return result;
      } catch (err) {
        setFeedback(err.message);
        return null;
      }
    },
    [load],
  );

  const handleAction = useCallback(
    (key, row) => {
      setMenuOpenId(null);
      setFeedback("");
      if (key === "edit") setEditing(row);
      if (key === "reset" || key === "delete") setConfirm({ type: key, user: row });
      if (key === "status") {
        if (row.status === "disabled") {
          run(() => setCompanyUserStatus(row.id, "active"));
        } else {
          setConfirm({ type: "disable", user: row });
        }
      }
    },
    [run],
  );

  const handleConfirm = async () => {
    const { type, user } = confirm;
    setConfirm(null);
    if (type === "delete") await run(() => deleteCompanyUser(user.id));
    if (type === "disable") await run(() => setCompanyUserStatus(user.id, "disabled"));
    if (type === "reset") {
      const result = await run(() => resetCompanyUserPassword(user.id));
      if (result?.account) {
        setCredentials({ ...result.account, fullName: user.fullName, reset: true });
      }
    }
  };

  const columns = useMemo(
    () => [
      { key: "name", header: "Nom", render: (row) => <strong>{row.fullName}</strong> },
      { key: "email", header: "E-mail", render: (row) => row.email },
      { key: "username", header: "Identifiant", render: (row) => row.username },
      {
        key: "role",
        header: "Rôle",
        render: (row) => (
          <span className={row.editable ? "" : "pe-role-builtin"}>{row.roleLabel}</span>
        ),
      },
      { key: "status", header: "Statut", render: (row) => <StatusBadge user={row} /> },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        render: (row) =>
          row.editable ? (
            <RowActionsMenu
              open={menuOpenId === row.id}
              onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
              items={actionItemsFor(row)}
              onAction={(key) => handleAction(key, row)}
              variant="crm"
            />
          ) : (
            <span className="pe-muted" title="Compte géré par la plateforme">—</span>
          ),
      },
    ],
    [menuOpenId, handleAction],
  );

  const confirmCopy = {
    delete: {
      title: "Supprimer ce compte ?",
      message: `Le compte de ${confirm?.user.fullName} sera définitivement supprimé.`,
      label: "Supprimer",
    },
    disable: {
      title: "Désactiver ce compte ?",
      message: `${confirm?.user.fullName} sera déconnecté et ne pourra plus se connecter jusqu'à réactivation.`,
      label: "Désactiver",
    },
    reset: {
      title: "Réinitialiser le mot de passe ?",
      message: `Un nouveau mot de passe temporaire sera généré pour ${confirm?.user.fullName}. Ses sessions ouvertes seront fermées.`,
      label: "Réinitialiser",
    },
  }[confirm?.type];

  return (
    <div className="pe-table-section">
      <div className="pe-section-head">
        <h2 className="pe-section-title">Gestion des utilisateurs</h2>
        <button
          type="button"
          className="pe-btn pe-btn--add"
          onClick={() => {
            setFeedback(roles.length ? "" : "Créez d'abord un rôle dans l'onglet Rôles.");
            if (roles.length) setEditing({});
          }}
        >
          <PlusIcon />
          Ajouter un utilisateur
        </button>
      </div>

      {feedback ? <p className="pe-form-error">{feedback}</p> : null}

      {loading ? (
        <p className="pe-loading">Chargement…</p>
      ) : users.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun utilisateur enregistré pour cette entreprise.</p>
        </div>
      ) : (
        <ZebraDataTable columns={columns} rows={users} getRowKey={(row) => row.id} />
      )}

      <UserFormModal
        open={editing != null}
        initial={editing}
        roles={roles}
        onClose={() => setEditing(null)}
        onSaved={async (result) => {
          const created = !editing?.id;
          setEditing(null);
          await load();
          if (created && result?.account) {
            setCredentials({ ...result.account, fullName: result.user?.fullName });
          }
        }}
      />

      <ConfirmDangerModal
        open={Boolean(confirmCopy)}
        title={confirmCopy?.title}
        message={confirmCopy?.message}
        confirmLabel={confirmCopy?.label}
        onCancel={() => setConfirm(null)}
        onConfirm={handleConfirm}
      />

      <EmployeAccountCreatedModal
        open={credentials != null}
        account={credentials}
        employeName={credentials?.fullName}
        title={credentials?.reset ? "Mot de passe réinitialisé" : "Compte gestionnaire créé"}
        introPrefix="Le compte de"
        onClose={() => setCredentials(null)}
      />
    </div>
  );
}
