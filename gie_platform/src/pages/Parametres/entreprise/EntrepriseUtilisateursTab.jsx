import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PlusIcon from "../../../components/icons/PlusIcon";
import ZebraDataTable from "../../../components/ui/ZebraDataTable";
import RowActionsMenu from "../../../components/ui/RowActionsMenu";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import LoadingState from "../../../components/ui/LoadingState";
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

function SystemAccountBadge() {
  return (
    <span
      className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-600"
      title="Compte administrateur de l'entreprise — modification du profil uniquement"
    >
      Compte système
    </span>
  );
}

function isSystemAccount(user) {
  return Boolean(user?.isSystemAccount) || user?.editable === false;
}

/** Compte système : Modifier. Gestionnaires : Modifier · Suspendre · Supprimer. */
function actionItemsFor(user) {
  if (isSystemAccount(user)) {
    return [{ key: "edit", label: "Modifier", icon: "edit" }];
  }
  const active = user.status !== "disabled";
  return [
    { key: "edit", label: "Modifier", icon: "edit" },
    {
      key: "status",
      label: active ? "Suspendre" : "Réactiver",
      icon: active ? "ban" : "refresh",
    },
    { key: "delete", label: "Supprimer", icon: "trash", danger: true },
  ];
}

function UserFormModal({ open, initial, roles, onClose, onSaved }) {
  const [draft, setDraft] = useState({ fullName: "", email: "", roleId: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(initial?.id);
  const systemEdit = isEdit && isSystemAccount(initial);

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
    if (!systemEdit && !draft.roleId) {
      setError("Choisissez un rôle.");
      return;
    }
    setSaving(true);
    try {
      const payload = systemEdit
        ? {
            fullName: draft.fullName.trim(),
            email: draft.email.trim(),
          }
        : {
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
        {systemEdit
          ? "Modifier le compte administrateur"
          : isEdit
            ? "Modifier l'utilisateur"
            : "Nouvel utilisateur gestionnaire"}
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
          <span>{systemEdit ? "E-mail de connexion" : "E-mail"}</span>
          <input
            type="email"
            value={draft.email}
            onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
            required
          />
        </label>
        {systemEdit ? (
          <p className="pe-perm-hint">
            Cet e-mail sert à la connexion. Le rôle Administrateur ne peut pas être modifié ici.
          </p>
        ) : (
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
        )}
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
  const [recherche, setRecherche] = useState("");
  const [filtreRole, setFiltreRole] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");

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
        setCredentials({ ...result.account, userId: user.id, fullName: user.fullName, reset: true });
      }
    }
  };

  const utilisateursFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return users.filter((user) => {
      if (q) {
        const haystack = [user.fullName, user.email, user.username, user.roleLabel]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (filtreRole === "__system__") {
        if (!isSystemAccount(user)) return false;
      } else if (filtreRole && String(user.companyRoleId || "") !== String(filtreRole)) {
        return false;
      }
      if (filtreStatut === "active") {
        if (user.status === "disabled" || user.mustChangePassword) return false;
      } else if (filtreStatut === "pending") {
        if (user.status === "disabled" || !user.mustChangePassword) return false;
      } else if (filtreStatut === "disabled") {
        if (user.status !== "disabled") return false;
      }
      return true;
    });
  }, [users, recherche, filtreRole, filtreStatut]);

  const columns = useMemo(
    () => [
      {
        key: "name",
        header: "Nom",
        render: (row) => (
          <div className="flex flex-col items-start gap-1">
            <strong>{row.fullName}</strong>
            {isSystemAccount(row) ? <SystemAccountBadge /> : null}
          </div>
        ),
      },
      { key: "email", header: "E-mail", render: (row) => row.email },
      { key: "username", header: "Identifiant", render: (row) => row.username },
      {
        key: "role",
        header: "Rôle",
        render: (row) => (
          <span className={isSystemAccount(row) ? "pe-role-builtin" : ""}>
            {row.roleLabel}
          </span>
        ),
      },
      { key: "status", header: "Statut", render: (row) => <StatusBadge user={row} /> },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        render: (row) => (
          <RowActionsMenu
            open={menuOpenId === row.id}
            onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
            items={actionItemsFor(row)}
            onAction={(key) => handleAction(key, row)}
            variant="crm"
          />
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
      title: "Suspendre ce compte ?",
      message: `${confirm?.user.fullName} sera déconnecté et ne pourra plus se connecter jusqu'à réactivation.`,
      label: "Suspendre",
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

      {!loading && users.length > 0 ? (
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="relative min-w-0 flex-1 sm:max-w-xs">
            <span className="sr-only">Rechercher</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher nom, e-mail, identifiant…"
              className="box-border w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
            />
          </label>
          <select
            value={filtreRole}
            onChange={(e) => setFiltreRole(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
            aria-label="Filtrer par rôle"
          >
            <option value="">Tous les rôles</option>
            <option value="__system__">Compte système</option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
          <select
            value={filtreStatut}
            onChange={(e) => setFiltreStatut(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
            aria-label="Filtrer par statut"
          >
            <option value="">Tous les statuts</option>
            <option value="active">Actif</option>
            <option value="pending">En attente</option>
            <option value="disabled">Désactivé</option>
          </select>
        </div>
      ) : null}

      {feedback ? <p className="pe-form-error">{feedback}</p> : null}

      {loading ? (
        <LoadingState label="Chargement des utilisateurs…" />
      ) : users.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun utilisateur enregistré pour cette entreprise.</p>
        </div>
      ) : utilisateursFiltres.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun utilisateur ne correspond à la recherche.</p>
        </div>
      ) : (
        <ZebraDataTable
          columns={columns}
          rows={utilisateursFiltres}
          getRowKey={(row) => row.id}
        />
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
            setCredentials({
              ...result.account,
              userId: result.user?.id,
              fullName: result.user?.fullName,
            });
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
        onResend={async () => (await resetCompanyUserPassword(credentials.userId)).account}
        onClose={() => setCredentials(null)}
      />
    </div>
  );
}
