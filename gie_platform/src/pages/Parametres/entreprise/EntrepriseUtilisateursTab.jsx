import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LogIn, Search } from "lucide-react";
import PlusIcon from "../../../components/icons/PlusIcon";
import ZebraDataTable from "../../../components/ui/ZebraDataTable";
import RowActionIcons from "../../../components/ui/RowActionIcons";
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
import { countryDisplayLabel } from "../../../utils/countryFlag";
import {
  createNomination,
  deleteNomination,
  getNominations,
  getOrganisationCatalogue,
  resetNominationPassword,
  setNominationStatus,
  updateNomination,
} from "../../../services/organisationService";
import authService from "../../../services/authService";
import { getHomeRouteForUser } from "../../../utils/authRedirect";
import {
  canEditCompanyRoles,
  canManageCompanyUsers,
  canManageNominations,
  isReadOnlySession,
  ownCompanyName,
} from "../../../constants/companyTypes";
import { operationalCompanyName } from "../../../services/subsidiaryContext";
import {
  ACCESS_NONE,
  COMPANY_ACTION_LABELS,
  COMPANY_PERMISSION_LABELS,
} from "../../../constants/platformRoles";
import {
  KIND_HINTS,
  NIVEAUX,
  allowsMultipleCountries,
  groupKindsFor,
  groupRoleKey,
  needsCountries,
  orderedRoleChoices,
  parseGroupRoleKey,
  perimeterLabel,
  permissionsFor,
} from "../../Organisation/groupRoles";
import "../../../styles/rh-nouvel-employe.css";
import "../../../styles/organisation.css";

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

function isGroupAccount(user) {
  return Boolean(user?.appointmentKind);
}

function actionItemsFor(user, { currentUserId, impersonating }) {
  const self = String(user.id) === String(currentUserId);
  const active = user.status !== "disabled";
  const items = [{ key: "view", label: "Voir", icon: "eye" }];
  if (impersonating) return items;
  items.push({ key: "edit", label: "Modifier", icon: "edit" });
  if (!isSystemAccount(user) && !self && active) {
    items.push({
      key: "loginAs",
      label: "Log as",
      icon: <LogIn aria-hidden />,
    });
  }
  if (!isSystemAccount(user)) {
    items.push(
      {
        key: "status",
        label: active ? "Suspendre" : "Réactiver",
        icon: active ? "ban" : "refresh",
      },
      { key: "delete", label: "Supprimer", icon: "trash", danger: true },
    );
  }
  return items;
}

function fromAppointment(item) {
  return {
    id: item.userId,
    fullName: item.fullName,
    email: item.email,
    username: item.username || "",
    roleLabel: item.label,
    appointmentKind: item.kind,
    domain: item.domain || "finance",
    countries: item.countries || [],
    permissions: item.permissions || {},
    actions: item.actions || {},
    status: item.status || "active",
    mustChangePassword: Boolean(item.mustChangePassword),
    editable: true,
    isSystemAccount: false,
    companyRoleId: null,
  };
}

const TAB_LOCAL = "comptes";
const TAB_GROUP = "nominations";
const NO_CHOICES = [];

function byName(a, b) {
  return String(a.fullName || "").localeCompare(String(b.fullName || ""), "fr");
}

/** Deux listes distinctes : un compte appartient à l'entreprise ou au groupe, jamais aux deux. */
function splitUsers(localUsers, appointments) {
  const group = appointments.map(fromAppointment).sort(byName);
  const groupIds = new Set(group.map((item) => Number(item.id)));
  const local = localUsers
    .filter((item) => !groupIds.has(Number(item.id)))
    .sort((a, b) => Number(isSystemAccount(b)) - Number(isSystemAccount(a)) || byName(a, b));
  return { local, group };
}

function emptyGroupDraft(catalogue, kind) {
  const nextKind = kind || groupKindsFor(catalogue)[0]?.kind || "country";
  return {
    kind: nextKind,
    domain: "finance",
    countries: [],
    permissions: permissionsFor(catalogue, nextKind, "finance"),
    actions: { ...(catalogue?.actionDefaults?.[nextKind] || {}) },
  };
}

function UserFormModal({
  open,
  initial,
  roles,
  catalogue,
  groupKinds,
  canUseLocalRoles,
  groupMode,
  hideLocalDirector,
  companyName,
  onClose,
  onSaved,
}) {
  const [draft, setDraft] = useState({
    fullName: "",
    email: "",
    roleKey: "",
    domain: "finance",
    countries: [],
    permissions: {},
    actions: {},
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(initial?.id);
  const systemEdit = isEdit && isSystemAccount(initial);
  const groupEdit = isEdit && isGroupAccount(initial);
  const selectedGroup = parseGroupRoleKey(draft.roleKey);
  const selectedGroupKind = selectedGroup?.kind || "";
  const isGroupRole = groupEdit || Boolean(selectedGroupKind);
  const roleChoices = orderedRoleChoices({
    roles,
    groupKinds,
    catalogue,
    canUseLocalRoles,
    keepRoleId: initial?.companyRoleId,
    hideLocalDirector,
  });
  const title = systemEdit
    ? "Modifier le compte administrateur"
    : groupMode
      ? isEdit
        ? "Modifier la nomination"
        : "Nouvelle nomination"
      : isEdit
        ? "Modifier l'utilisateur"
        : "Nouvel utilisateur";
  const multiple = allowsMultipleCountries(selectedGroupKind || initial?.appointmentKind);
  const showCountries = isGroupRole && needsCountries(selectedGroupKind || initial?.appointmentKind);

  useEffect(() => {
    if (!open) return;
    if (groupEdit) {
      setDraft({
        fullName: initial.fullName || "",
        email: initial.email || "",
        roleKey: groupRoleKey(initial.appointmentKind, initial.domain),
        domain: initial.domain || "finance",
        countries: initial.countries || [],
        permissions: { ...(initial.permissions || {}) },
        actions: { ...(initial.actions || {}) },
      });
    } else {
      setDraft({
        fullName: initial?.fullName || "",
        email: initial?.email || "",
        roleKey: initial?.companyRoleId != null ? `local:${initial.companyRoleId}` : "",
        domain: "finance",
        countries: [],
        permissions: {},
        actions: {},
      });
    }
    setError("");
    setSaving(false);
  }, [open, initial, groupEdit]);

  const applyGroupKind = (kind, domain = draft.domain) => {
    const next = emptyGroupDraft(catalogue, kind);
    const nextDomain = kind === "functional" ? domain || catalogue?.domains?.[0]?.id || "finance" : domain;
    setDraft((current) => ({
      ...current,
      roleKey: groupRoleKey(kind, nextDomain),
      domain: nextDomain,
      countries: [],
      permissions: permissionsFor(catalogue, kind, nextDomain),
      actions: next.actions,
    }));
  };

  const toggleCountry = (country) => {
    setDraft((prev) => {
      if (!multiple) return { ...prev, countries: [country] };
      const has = prev.countries.includes(country);
      return {
        ...prev,
        countries: has ? prev.countries.filter((item) => item !== country) : [...prev.countries, country],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!systemEdit && !draft.roleKey) {
      setError("Choisissez un rôle.");
      return;
    }
    setSaving(true);
    try {
      if (systemEdit) {
        onSaved(
          await updateCompanyUser(initial.id, {
            fullName: draft.fullName.trim(),
            email: draft.email.trim(),
          }),
        );
        return;
      }
      if (isGroupRole) {
        const payload = {
          fullName: draft.fullName.trim(),
          email: draft.email.trim(),
          kind: selectedGroupKind || initial.appointmentKind,
          domain: draft.domain,
          countries: draft.countries,
          permissions: draft.permissions,
          actions: draft.actions,
        };
        if (isEdit) {
          onSaved(await updateNomination(initial.id, payload));
          return;
        }
        const result = await createNomination(payload);
        onSaved({
          account: result.account,
          user: {
            id: result.appointment?.userId,
            fullName: payload.fullName,
            isGroupAccount: true,
          },
        });
        return;
      }
      const roleId = Number(draft.roleKey.replace("local:", ""));
      const payload = {
        fullName: draft.fullName.trim(),
        email: draft.email.trim(),
        roleId,
      };
      onSaved(isEdit ? await updateCompanyUser(initial.id, payload) : await createCompanyUser(payload));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className={`products-modal--center pe-edit-modal${isGroupRole ? " pe-edit-modal--wide org-nomination-modal" : ""}`}
      ariaLabel={title}
    >
      <h3 className="pe-edit-modal__title">{title}</h3>
      <form className="pe-edit-form" onSubmit={handleSubmit}>
        {!systemEdit ? (
          <p className="pe-perm-hint">
            {groupMode
              ? "Poste du groupe : ses droits et son périmètre sont définis ici."
              : `Compte rattaché à ${companyName} : il reçoit un rôle de cette entreprise.`}
          </p>
        ) : null}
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
            <span>{groupMode ? "Poste" : "Rôle"}</span>
            <select
              className="crm-select"
              value={draft.roleKey}
              onChange={(e) => {
                const value = e.target.value;
                const group = parseGroupRoleKey(value);
                if (group) applyGroupKind(group.kind, group.domain || draft.domain);
                else setDraft((d) => ({ ...d, roleKey: value, countries: [] }));
              }}
              required={!groupEdit}
              disabled={groupEdit}
            >
              <option value="">{groupMode ? "— Choisir un poste —" : "— Choisir un rôle —"}</option>
              {roleChoices.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {isGroupRole && KIND_HINTS[selectedGroupKind || initial?.appointmentKind] ? (
          <p className="pe-perm-hint">{KIND_HINTS[selectedGroupKind || initial?.appointmentKind]}</p>
        ) : null}
        {isEdit && (selectedGroupKind || initial?.appointmentKind) === "functional" ? (
          <label className="pe-edit-form__field">
            <span>Fonction</span>
            <select
              className="crm-select"
              value={draft.domain}
              onChange={(e) => {
                const domain = e.target.value;
                setDraft((prev) => ({
                  ...prev,
                  domain,
                  roleKey: groupRoleKey("functional", domain),
                  permissions: permissionsFor(catalogue, "functional", domain),
                }));
              }}
            >
              {(catalogue?.domains || []).map((domain) => (
                <option key={domain.id} value={domain.id}>
                  {domain.title || domain.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {showCountries ? (
          <div className="pe-edit-form__field">
            <span>
              {(selectedGroupKind || initial?.appointmentKind) === "executive"
                ? "Pays (aucun = tout le groupe)"
                : multiple
                  ? "Pays à suivre"
                  : "Pays"}
            </span>
            <div className="org-country-chips" role="group" aria-label="Pays">
              {(catalogue?.countries || []).map((country) => {
                const selected = draft.countries.includes(country);
                return (
                  <button
                    key={country}
                    type="button"
                    className={`org-country-chip${selected ? " is-selected" : ""}`}
                    aria-pressed={selected}
                    onClick={() => toggleCountry(country)}
                  >
                    {countryDisplayLabel(country) || country}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        {isGroupRole ? (
          <>
            <div className="org-perm-block">
              <h4>Permissions</h4>
              <table className="org-perm-table">
                <thead>
                  <tr>
                    <th>Module</th>
                    {NIVEAUX.map((niveau) => (
                      <th key={niveau.value}>{niveau.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(COMPANY_PERMISSION_LABELS).map((key) => (
                    <tr key={key}>
                      <td>{COMPANY_PERMISSION_LABELS[key]}</td>
                      {NIVEAUX.map((niveau) => (
                        <td key={niveau.value}>
                          <input
                            type="radio"
                            name={`perm-${key}`}
                            checked={(draft.permissions[key] || ACCESS_NONE) === niveau.value}
                            onChange={() =>
                              setDraft((prev) => ({
                                ...prev,
                                permissions: { ...prev.permissions, [key]: niveau.value },
                              }))
                            }
                            aria-label={`${COMPANY_PERMISSION_LABELS[key]} : ${niveau.label}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="org-perm-block">
              <h4>Actions RH</h4>
              <div className="org-action-list">
                {Object.keys(COMPANY_ACTION_LABELS).map((key) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={Boolean(draft.actions[key])}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          actions: { ...prev.actions, [key]: e.target.checked },
                        }))
                      }
                    />
                    {COMPANY_ACTION_LABELS[key]}
                  </label>
                ))}
              </div>
            </div>
          </>
        ) : null}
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

function UserDetailModal({ user, companyName, onClose }) {
  if (!user) return null;
  const rows = [
    ["Nom", user.fullName],
    ["E-mail", user.email || "—"],
    ["Identifiant", user.username || "—"],
    ["Type de compte", isGroupAccount(user) ? "Nomination du groupe" : "Compte de l'entreprise"],
    [isGroupAccount(user) ? "Poste" : "Rôle", user.roleLabel || "—"],
    ["Périmètre", perimeterLabel(user, companyName)],
    [
      "Statut",
      user.status === "disabled" ? "Désactivé" : user.mustChangePassword ? "En attente" : "Actif",
    ],
  ];
  return (
    <SurfaceModal open onClose={onClose} ariaLabel={`Fiche de ${user.fullName}`} className="pe-edit-modal">
      <h3 className="pe-edit-modal__title">{user.fullName}</h3>
      <dl className="m-0 grid grid-cols-1 gap-3">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
            <dd className="m-0 mt-0.5 text-sm text-slate-800">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="pe-edit-form__actions">
        <button type="button" className="pe-btn pe-btn--ghost" onClick={onClose}>
          Fermer
        </button>
      </div>
    </SurfaceModal>
  );
}

export default function EntrepriseUtilisateursTab() {
  const user = authService.getUser();
  const canUseLocalRoles = canManageCompanyUsers(user);
  const canUseGroupRoles = canManageNominations(user);
  const companyName = operationalCompanyName(ownCompanyName(user));
  const [searchParams, setSearchParams] = useSearchParams();
  const hasTabs = canUseLocalRoles && canUseGroupRoles;
  const groupMode =
    canUseGroupRoles && (!canUseLocalRoles || searchParams.get("onglet") === TAB_GROUP);
  const readOnly = isReadOnlySession(user);
  const [lists, setLists] = useState({ local: [], group: [] });
  const users = groupMode ? lists.group : lists.local;
  const [roles, setRoles] = useState([]);
  const [catalogue, setCatalogue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [loginAsBusy, setLoginAsBusy] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const [recherche, setRecherche] = useState("");
  const [filtreRole, setFiltreRole] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");

  const groupKinds = useMemo(() => groupKindsFor(catalogue), [catalogue]);
  const tabRoles = groupMode ? NO_CHOICES : roles;
  const tabGroupKinds = groupMode ? groupKinds : NO_CHOICES;
  const roleChoices = useMemo(
    () =>
      orderedRoleChoices({
        roles: tabRoles,
        groupKinds: tabGroupKinds,
        catalogue,
        canUseLocalRoles: !groupMode,
        hideLocalDirector: canUseGroupRoles,
      }),
    [tabRoles, tabGroupKinds, catalogue, groupMode, canUseGroupRoles],
  );
  const showPerimeter = groupMode;

  const selectTab = (tab) => {
    setSearchParams(tab === TAB_GROUP ? { onglet: TAB_GROUP } : {}, { replace: true });
    setRecherche("");
    setFiltreRole("");
    setFiltreStatut("");
    setFeedback("");
  };

  const load = useCallback(async () => {
    try {
      const [userList, roleData, nextCatalogue, appointments] = await Promise.all([
        canUseLocalRoles ? getCompanyUsers() : Promise.resolve([]),
        canUseLocalRoles ? getCompanyRoles() : Promise.resolve({ roles: [] }),
        canUseGroupRoles ? getOrganisationCatalogue() : Promise.resolve(null),
        canUseGroupRoles ? getNominations() : Promise.resolve([]),
      ]);
      setLists(splitUsers(userList, Array.isArray(appointments) ? appointments : []));
      setRoles(roleData.roles || []);
      setCatalogue(nextCatalogue);
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLoading(false);
    }
  }, [canUseLocalRoles, canUseGroupRoles]);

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
      setFeedback("");
      if (key === "view") setViewing(row);
      if (key === "edit") setEditing(row);
      if (key === "loginAs") setConfirm({ type: "loginAs", user: row });
      if (key === "reset" || key === "delete") setConfirm({ type: key, user: row });
      if (key === "status") {
        if (row.status === "disabled") {
          run(() =>
            isGroupAccount(row)
              ? setNominationStatus(row.id, "active")
              : setCompanyUserStatus(row.id, "active"),
          );
        } else {
          setConfirm({ type: "disable", user: row });
        }
      }
    },
    [run],
  );

  const handleConfirm = async () => {
    const { type, user: row } = confirm;
    setConfirm(null);
    if (type === "delete") {
      await run(() => (isGroupAccount(row) ? deleteNomination(row.id) : deleteCompanyUser(row.id)));
    }
    if (type === "disable") {
      await run(() =>
        isGroupAccount(row)
          ? setNominationStatus(row.id, "disabled")
          : setCompanyUserStatus(row.id, "disabled"),
      );
    }
    if (type === "loginAs") {
      if (loginAsBusy) return;
      setLoginAsBusy(true);
      try {
        const { user: opened } = await authService.impersonateUser(row.id);
        window.location.assign(getHomeRouteForUser(opened));
      } catch (err) {
        setLoginAsBusy(false);
        setFeedback(err.message || "Impossible d'ouvrir ce compte.");
      }
      return;
    }
    if (type === "reset") {
      const result = await run(() =>
        isGroupAccount(row) ? resetNominationPassword(row.id) : resetCompanyUserPassword(row.id),
      );
      if (result?.account) {
        setCredentials({
          ...result.account,
          userId: row.id,
          fullName: row.fullName,
          reset: true,
          isGroupAccount: isGroupAccount(row),
        });
      }
    }
  };

  const utilisateursFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return users.filter((item) => {
      if (q) {
        const haystack = [item.fullName, item.email, item.username, item.roleLabel, perimeterLabel(item)]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (filtreRole === "__system__") {
        if (!isSystemAccount(item)) return false;
      } else if (filtreRole.startsWith("group:")) {
        const group = parseGroupRoleKey(filtreRole);
        if (item.appointmentKind !== group?.kind) return false;
        if (group?.domain && item.domain !== group.domain) return false;
      } else if (filtreRole.startsWith("local:")) {
        if (String(item.companyRoleId || "") !== filtreRole.slice(6)) return false;
      } else if (filtreRole && String(item.companyRoleId || "") !== String(filtreRole)) {
        return false;
      }
      if (filtreStatut === "active") {
        if (item.status === "disabled" || item.mustChangePassword) return false;
      } else if (filtreStatut === "pending") {
        if (item.status === "disabled" || !item.mustChangePassword) return false;
      } else if (filtreStatut === "disabled") {
        if (item.status !== "disabled") return false;
      }
      return true;
    });
  }, [users, recherche, filtreRole, filtreStatut]);

  const columns = useMemo(() => {
    const next = [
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
      { key: "username", header: "Identifiant", render: (row) => row.username || "—" },
      {
        key: "role",
        header: groupMode ? "Poste" : "Rôle",
        render: (row) => (
          <span className={isSystemAccount(row) ? "pe-role-builtin" : ""}>
            {row.roleLabel}
          </span>
        ),
      },
    ];
    if (showPerimeter) {
      next.push({
        key: "perimeter",
        header: "Périmètre",
        render: (row) => perimeterLabel(row),
      });
    }
    next.push(
      { key: "status", header: "Statut", render: (row) => <StatusBadge user={row} /> },
      {
        key: "actions",
        header: "Actions",
        align: "right",
        headerClassName: "users-table__col-actions",
        cellClassName: "users-table__col-actions",
        render: (row) => (
          <RowActionIcons
            className="w-full justify-end"
            items={actionItemsFor(row, {
              currentUserId: user?.id,
              impersonating: readOnly,
            })}
            onAction={(key) => handleAction(key, row)}
          />
        ),
      },
    );
    return next;
  }, [handleAction, showPerimeter, groupMode, user?.id, readOnly]);

  const canCreate = roleChoices.length > 0;
  const intro = groupMode
    ? canUseLocalRoles
      ? "Postes nommés par le siège pour piloter le groupe. Chaque nomination a ses propres droits et son propre périmètre."
      : "Responsables nommés dans votre périmètre."
    : `Comptes rattachés à ${companyName}. Chaque gestionnaire reçoit un rôle de cette entreprise.`;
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
    loginAs: {
      title: `Se connecter en tant que ${confirm?.user.fullName || "cet utilisateur"} ?`,
      message: "Vous consulterez ce compte en lecture seule. Aucune modification ne sera possible.",
      label: loginAsBusy ? "Connexion…" : "Se connecter",
    },
  }[confirm?.type];

  return (
    <div className="pe-table-section users-table-section">
      <div className="pe-section-head">
        <div>
          <h2 className="pe-section-title">Gestion des utilisateurs</h2>
          <p className="org-section-intro">{intro}</p>
        </div>
        {readOnly ? null : (
          <button
            type="button"
            className="pe-btn pe-btn--add"
            disabled={loading}
            onClick={() => {
              setFeedback(
                canCreate
                  ? ""
                  : groupMode
                    ? "Aucun poste disponible."
                    : canEditCompanyRoles(user)
                      ? "Créez d'abord un rôle dans Gestion des rôles."
                      : "Aucun rôle n'est encore défini pour cette entreprise. Le siège doit d'abord en créer un.",
              );
              if (canCreate) setEditing({});
            }}
          >
            <PlusIcon />
            {groupMode ? "Ajouter une nomination" : "Ajouter un utilisateur"}
          </button>
        )}
      </div>

      {hasTabs ? (
        <div className="pe-tabs acces-tabs" role="tablist" aria-label="Familles de comptes">
          {[
            { id: TAB_LOCAL, label: "Comptes du siège", count: lists.local.length },
            { id: TAB_GROUP, label: "Nominations du groupe", count: lists.group.length },
          ].map((tab) => {
            const active = (tab.id === TAB_GROUP) === groupMode;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`pe-tab${active ? " is-active" : ""}`}
                onClick={() => selectTab(tab.id)}
              >
                {tab.label}
                {loading ? null : <span className="acces-tabs__count">{tab.count}</span>}
              </button>
            );
          })}
        </div>
      ) : null}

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
            aria-label={groupMode ? "Filtrer par poste" : "Filtrer par rôle"}
          >
            <option value="">{groupMode ? "Tous les postes" : "Tous les rôles"}</option>
            {groupMode ? null : <option value="__system__">Compte système</option>}
            {roleChoices.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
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
          <p>
            {groupMode
              ? "Aucune nomination enregistrée pour le moment."
              : "Aucun utilisateur enregistré pour le moment."}
          </p>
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
        roles={tabRoles}
        catalogue={catalogue}
        groupKinds={tabGroupKinds}
        canUseLocalRoles={!groupMode}
        groupMode={groupMode}
        hideLocalDirector={canUseGroupRoles}
        companyName={companyName}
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
              isGroupAccount: Boolean(result.user?.isGroupAccount),
            });
          }
        }}
      />

      <UserDetailModal user={viewing} companyName={companyName} onClose={() => setViewing(null)} />

      <ConfirmDangerModal
        open={Boolean(confirmCopy)}
        title={confirmCopy?.title}
        message={confirmCopy?.message}
        confirmLabel={confirmCopy?.label}
        onCancel={() => {
          if (loginAsBusy) return;
          setConfirm(null);
        }}
        onConfirm={handleConfirm}
      />

      <EmployeAccountCreatedModal
        open={credentials != null}
        account={credentials}
        employeName={credentials?.fullName}
        title={credentials?.reset ? "Mot de passe réinitialisé" : "Compte créé"}
        introPrefix="Le compte de"
        onResend={async () =>
          (
            await (credentials?.isGroupAccount
              ? resetNominationPassword(credentials.userId)
              : resetCompanyUserPassword(credentials.userId))
          ).account
        }
        onClose={() => setCredentials(null)}
      />
    </div>
  );
}
