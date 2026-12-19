import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import PlusIcon from "../../../components/icons/PlusIcon";
import ZebraDataTable from "../../../components/ui/ZebraDataTable";
import RowActionsMenu from "../../../components/ui/RowActionsMenu";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import LoadingState from "../../../components/ui/LoadingState";
import AppToast from "../../../components/ui/AppToast";
import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
  COMPANY_ACTION_LABELS,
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

const emptyActions = () =>
  Object.fromEntries(Object.keys(COMPANY_ACTION_LABELS).map((key) => [key, false]));

const NIVEAUX = [
  { value: ACCESS_NONE, label: "Aucun accès", hint: "Module masqué" },
  { value: ACCESS_READ, label: "Accès partiel", hint: "Lecture seule" },
  { value: ACCESS_WRITE, label: "Accès total", hint: "Lecture et modification" },
];

function AccessSummary({ permissions, actions, modules }) {
  const granted = modules.filter((key) => (permissions?.[key] || ACCESS_NONE) !== ACCESS_NONE);
  if (!granted.length) return <span className="pe-muted">Aucun accès</span>;
  const actionsAccordees = Object.keys(COMPANY_ACTION_LABELS).filter((key) => actions?.[key]);
  return (
    <div className="pe-access-chips">
      {actionsAccordees.map((key) => (
        <span key={key} className="pe-access-chip is-action" title="Action sensible autorisée">
          {COMPANY_ACTION_LABELS[key]}
        </span>
      ))}
      {granted.map((key) => (
        <span
          key={key}
          className={`pe-access-chip${permissions[key] === ACCESS_READ ? " is-read" : ""}`}
          title={
            permissions[key] === ACCESS_READ
              ? "Accès partiel : lecture seule"
              : "Accès total : lecture et modification"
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
  const [draft, setDraft] = useState({
    name: "",
    description: "",
    permissions: {},
    actions: emptyActions(),
  });
  const [presetId, setPresetId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(initial?.id);

  useEffect(() => {
    if (!open) return;
    setDraft({
      name: initial?.name || "",
      description: initial?.description || "",
      permissions: { ...emptyPermissions(modules), ...(initial?.permissions || {}) },
      actions: { ...emptyActions(), ...(initial?.actions || {}) },
    });
    setPresetId("");
    setError("");
    setSaving(false);
  }, [open, initial, modules]);

  const applyPreset = (preset) => {
    setPresetId(preset.id);
    setDraft({
      name: preset.name,
      description: preset.description,
      permissions: Object.fromEntries(
        modules.map((key) => [key, preset.permissions[key] || ACCESS_NONE]),
      ),
      actions: { ...emptyActions(), ...(preset.actions || {}) },
    });
    setError("");
  };

  const setNiveau = (key, niveau) => {
    setPresetId("");
    setDraft((d) => ({
      ...d,
      permissions: { ...d.permissions, [key]: niveau },
      actions: key === "rh" && niveau === ACCESS_NONE ? emptyActions() : d.actions,
    }));
  };

  const toggleAction = (key, checked) => {
    setPresetId("");
    setDraft((d) => ({ ...d, actions: { ...d.actions, [key]: checked } }));
  };

  const voitRh = (draft.permissions.rh || ACCESS_NONE) !== ACCESS_NONE;

  const modulesActifs = useMemo(
    () => modules.filter((key) => (draft.permissions[key] || ACCESS_NONE) !== ACCESS_NONE),
    [modules, draft.permissions],
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setError("Le nom du rôle est requis.");
      return;
    }
    if (modulesActifs.length === 0) {
      setError("Cochez au moins un module.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name,
        description: draft.description.trim(),
        permissions: draft.permissions,
        actions: voitRh ? draft.actions : emptyActions(),
      };
      const saved = isEdit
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
      className="!flex !h-auto !max-h-[calc(100dvh-1rem)] !w-[min(1100px,calc(100vw-1rem))] !max-w-[1100px] !flex-col !overflow-hidden !p-0 !text-left"
      ariaLabel={isEdit ? "Modifier le rôle" : "Nouveau rôle"}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-3 sm:px-6">
        <div className="min-w-0 text-left">
          <h3 className="m-0 text-lg font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
            {isEdit ? "Modifier le rôle" : "Nouveau rôle"}
          </h3>
          <p className="m-0 mt-0.5 text-xs text-slate-500">
            Nom, description et modules accessibles pour ce profil.
          </p>
        </div>
      </div>

      <form className="flex min-h-0 flex-col text-left" onSubmit={handleSubmit}>
        <div className="space-y-3 overflow-y-auto px-5 py-3 sm:px-6">
          {!isEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
                Modèle :
              </span>
              {COMPANY_ROLE_PRESETS.map((preset) => {
                const actif = presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={cn(
                      "!m-0 !h-auto !min-h-0 !rounded-full border !px-3 !py-1 !text-xs !font-semibold !leading-4 transition-colors",
                      actif
                        ? "!border-[var(--brand-primary,#2563EB)] !bg-[var(--brand-primary,#2563EB)] !text-white"
                        : "!border-slate-300 !bg-white !text-slate-700 hover:!border-slate-400 hover:!bg-slate-50",
                    )}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block text-left">
              <span className="mb-1 block text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
                Nom du rôle
              </span>
              <input
                className="box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
                value={draft.name}
                maxLength={60}
                placeholder="Ex. Assistant RH, Finance…"
                onChange={(e) => {
                  setPresetId("");
                  setDraft((d) => ({ ...d, name: e.target.value }));
                }}
                required
                autoFocus
              />
            </label>

            <label className="block text-left">
              <span className="mb-1 block text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
                Description
              </span>
              <input
                className="box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
                maxLength={240}
                value={draft.description}
                placeholder="Courte description du rôle"
                onChange={(e) => {
                  setPresetId("");
                  setDraft((d) => ({ ...d, description: e.target.value }));
                }}
              />
            </label>
          </div>

          <fieldset className="m-0 w-full rounded-xl border border-slate-200 p-0">
            <legend className="sr-only">Accès aux modules</legend>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
              <div>
                <p className="m-0 text-sm font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
                  Accès aux modules
                </p>
                <p className="m-0 mt-0.5 text-xs text-slate-500">
                  Accès total : lecture et modification · Accès partiel : lecture seule ·
                  Aucun accès : module masqué pour ce rôle.
                </p>
              </div>
              <p className="m-0 text-xs font-semibold text-slate-600">
                {modulesActifs.length === 0
                  ? "Aucun sélectionné"
                  : `${modulesActifs.length} sélectionné${modulesActifs.length > 1 ? "s" : ""}`}
              </p>
            </div>

            {modules.length === 0 ? (
              <p className="m-0 px-4 py-3 text-sm text-slate-500">
                Aucun module activé pour cette entreprise.
              </p>
            ) : (
              <div className="grid w-full grid-cols-1 gap-0">
                {modules.map((key) => {
                  const niveau = draft.permissions[key] || ACCESS_NONE;
                  return (
                    <div
                      key={key}
                      className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-2 text-left"
                    >
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate text-sm font-semibold",
                          niveau === ACCESS_NONE ? "text-slate-500" : "text-slate-800",
                        )}
                      >
                        {COMPANY_PERMISSION_LABELS[key] || key}
                      </span>
                      <div
                        role="radiogroup"
                        aria-label={COMPANY_PERMISSION_LABELS[key] || key}
                        className="inline-flex shrink-0 overflow-hidden rounded-md border border-slate-200"
                      >
                        {NIVEAUX.map((option) => {
                          const actif = niveau === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="radio"
                              aria-checked={actif}
                              title={option.hint}
                              onClick={() => setNiveau(key, option.value)}
                              className={cn(
                                "!m-0 !h-auto !min-h-0 !min-w-0 !rounded-none !border-0 !px-2.5 !py-1 !text-[11px] !font-semibold !leading-4 !shadow-none transition-colors",
                                actif
                                  ? option.value === ACCESS_NONE
                                    ? "!bg-slate-200 text-slate-700"
                                    : option.value === ACCESS_READ
                                      ? "!bg-sky-100 text-sky-800"
                                      : "!bg-emerald-100 text-emerald-800"
                                  : "!bg-white text-slate-400 hover:text-slate-600",
                              )}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {modules.includes("rh") && voitRh ? (
              <div className="border-t border-slate-200 px-4 py-3">
                <p className="m-0 text-sm font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
                  Actions sensibles · Ressources Humaines
                </p>
                <p className="m-0 mt-0.5 mb-2 text-xs text-slate-500">
                  Accordées en plus du niveau d&apos;accès au module RH.
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {Object.entries(COMPANY_ACTION_LABELS).map(([key, label]) => (
                    <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        className="size-4 rounded border-slate-300 text-[var(--brand-primary,#2563EB)]"
                        checked={Boolean(draft.actions[key])}
                        onChange={(e) => toggleAction(key, e.target.checked)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {modulesActifs.length > 0 ? (
              <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
                <span className="font-semibold">Sélection : </span>
                {modulesActifs
                  .map(
                    (key) =>
                      `${COMPANY_PERMISSION_LABELS[key] || key}${draft.permissions[key] === ACCESS_READ ? " (partiel)" : " (total)"}`,
                  )
                  .join(", ")}
              </div>
            ) : null}
          </fieldset>

          {error ? (
            <p className="m-0 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-2.5 sm:px-6">
          <button
            type="button"
            className="pe-btn pe-btn--ghost px-4 py-2"
            onClick={onClose}
          >
            Annuler
          </button>
          <button
            type="submit"
            className="pe-btn pe-btn--primary px-5 py-2 font-bold"
            disabled={saving}
          >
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
  const [recherche, setRecherche] = useState("");
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });

  const showToast = useCallback((message, tone = "success") => {
    setToast({ open: true, message, tone });
  }, []);

  const closeToast = useCallback(() => {
    setToast((t) => ({ ...t, open: false }));
  }, []);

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
      showToast(`Rôle « ${role.name} » supprimé.`);
    } catch (err) {
      setFeedback(err.message);
      showToast(err.message, "error");
    }
  };

  const rolesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((role) => {
      const haystack = [role.name, role.description]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [roles, recherche]);

  const columns = useMemo(
    () => [
      { key: "name", header: "Nom du rôle", render: (row) => <strong>{row.name}</strong> },
      {
        key: "access",
        header: "Accès",
        render: (row) => (
          <AccessSummary permissions={row.permissions} actions={row.actions} modules={modules} />
        ),
      },
      {
        key: "users",
        header: "Utilisateurs",
        align: "center",
        render: (row) => (
          <span className="inline-flex min-w-7 justify-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
            {row.usersCount ?? 0}
          </span>
        ),
      },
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

      {!loading && roles.length > 0 ? (
        <div className="mb-3">
          <label className="relative block max-w-sm">
            <span className="sr-only">Rechercher un rôle</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher un rôle…"
              className="box-border w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
            />
          </label>
        </div>
      ) : null}

      {feedback ? <p className="pe-form-error">{feedback}</p> : null}

      {loading ? (
        <LoadingState label="Chargement des rôles…" />
      ) : roles.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun rôle pour le moment.</p>
          <p className="pe-empty-state__hint">
            Créez un rôle (ex. Assistant RH, Finance) puis attribuez-le aux comptes
            gestionnaires dans l&apos;onglet Utilisateurs.
          </p>
        </div>
      ) : rolesFiltres.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun rôle ne correspond à la recherche.</p>
        </div>
      ) : (
        <ZebraDataTable columns={columns} rows={rolesFiltres} getRowKey={(row) => row.id} />
      )}

      <RoleFormModal
        open={editing != null}
        initial={editing}
        modules={modules}
        onClose={() => setEditing(null)}
        onSaved={async (saved) => {
          const created = !editing?.id;
          setEditing(null);
          await load();
          showToast(
            created
              ? `Rôle « ${saved?.name || "nouveau"} » créé.`
              : `Rôle « ${saved?.name || ""} » mis à jour.`,
          );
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

      <AppToast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={closeToast}
      />
    </div>
  );
}
