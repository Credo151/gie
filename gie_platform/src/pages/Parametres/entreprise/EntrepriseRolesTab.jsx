import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import authService from "../../../services/authService";
import { cn } from "@/lib/utils";
import PlusIcon from "../../../components/icons/PlusIcon";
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
  createCustomPermission,
  deleteCompanyRole,
  deleteCustomPermission,
  getCompanyRoles,
  updateCompanyRole,
} from "../../../services/companyTeamService";
import { getNominations, getOrganisationCatalogue } from "../../../services/organisationService";
import { canManageNominations } from "../../../constants/companyTypes";
import ZebraDataTable from "../../../components/ui/ZebraDataTable";
import { KIND_HINTS, KIND_PERIMETERS } from "../../Organisation/groupRoles";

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
        custom: initial?.custom || {},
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

function PermissionFormModal({ open, onClose, onSaved }) {
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLabel("");
    setDescription("");
    setError("");
    setSaving(false);
  }, [open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!label.trim()) {
      setError("Le nom de la permission est requis.");
      return;
    }
    setSaving(true);
    try {
      onSaved(await createCustomPermission({ label: label.trim(), description: description.trim() }));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const inputClass =
    "box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20";

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="!h-auto !w-[min(480px,calc(100vw-1rem))] !max-w-[480px] !p-0 !text-left"
      ariaLabel="Nouvelle permission"
    >
      <div className="border-b border-slate-200 px-5 py-3">
        <h3 className="m-0 text-lg font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
          Nouvelle permission
        </h3>
        <p className="m-0 mt-0.5 text-xs text-slate-500">
          Permission personnalisée, à cocher ensuite pour chaque rôle dans la matrice.
        </p>
      </div>
      <form className="flex flex-col gap-3 px-5 py-4" onSubmit={handleSubmit}>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
            Nom de la permission
          </span>
          <input
            className={inputClass}
            value={label}
            maxLength={80}
            placeholder="Ex. Exporter les factures"
            onChange={(e) => {
              setLabel(e.target.value);
              setError("");
            }}
            autoFocus
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
            Description
          </span>
          <input
            className={inputClass}
            value={description}
            maxLength={240}
            placeholder="Optionnel"
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <p className="m-0 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Une permission personnalisée sert de repère : elle n&apos;a pas d&apos;effet automatique
          dans l&apos;application tant qu&apos;elle n&apos;y est pas branchée.
        </p>
        {error ? (
          <p className="m-0 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="pe-btn pe-btn--ghost px-4 py-2" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="pe-btn pe-btn--primary px-5 py-2 font-bold" disabled={saving}>
            {saving ? "Création…" : "Créer"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}

const MATRIX_LEVELS = [
  { level: ACCESS_READ, label: "Consulter" },
  { level: ACCESS_WRITE, label: "Modifier" },
];

function roleRights(role) {
  return {
    permissions: { ...(role?.permissions || {}) },
    actions: { ...emptyActions(), ...(role?.actions || {}) },
    custom: { ...(role?.custom || {}) },
  };
}

function rightsSignature(rights, modules, customIds) {
  return JSON.stringify({
    p: modules.map((key) => rights.permissions[key] || ACCESS_NONE),
    a: Object.keys(COMPANY_ACTION_LABELS).map((key) => Boolean(rights.actions[key])),
    c: customIds.map((id) => Boolean(rights.custom[id])),
  });
}

function MatrixToggle({ checked, onToggle, label }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={`${label} : ${checked ? "autorisé" : "refusé"}`}
      className={cn("pe-matrix__toggle", checked ? "is-on" : "is-off")}
      onClick={onToggle}
    >
      {checked ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}
    </button>
  );
}

function defaultsSeededKey() {
  return `gie.rolesDefaultsSeeded.${authService.getUser()?.companyId || "default"}`;
}

/** Modèles de rôles absents de l'entreprise et applicables à ses modules. */
function missingPresets(roles, modules) {
  const existing = new Set(roles.map((role) => role.name.trim().toLowerCase()));
  return COMPANY_ROLE_PRESETS.filter(
    (preset) =>
      !existing.has(preset.name.toLowerCase()) &&
      modules.some((key) => (preset.permissions[key] || ACCESS_NONE) !== ACCESS_NONE),
  );
}

async function createPresetRoles(presets, modules) {
  let created = 0;
  for (const preset of presets) {
    try {
      await createCompanyRole({
        name: preset.name,
        description: preset.description,
        permissions: Object.fromEntries(
          modules.map((key) => [key, preset.permissions[key] || ACCESS_NONE]),
        ),
        actions: { ...emptyActions(), ...(preset.actions || {}) },
        custom: {},
      });
      created += 1;
    } catch {
      /* rôle déjà présent ou sans module disponible */
    }
  }
  return created;
}

export default function EntrepriseRolesTab() {
  const showGroupRoles = canManageNominations(authService.getUser());
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [roles, setRoles] = useState([]);
  const [groupRoles, setGroupRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [customPermissions, setCustomPermissions] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [creatingPermission, setCreatingPermission] = useState(false);
  const [deletingPermission, setDeletingPermission] = useState(null);
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });

  const showToast = useCallback((message, tone = "success") => {
    setToast({ open: true, message, tone });
  }, []);

  const closeToast = useCallback(() => {
    setToast((t) => ({ ...t, open: false }));
  }, []);

  const load = useCallback(async () => {
    try {
      let data = await getCompanyRoles();
      const seededKey = defaultsSeededKey();
      if (!localStorage.getItem(seededKey) && data.modules.length) {
        localStorage.setItem(seededKey, "1");
        const presets = missingPresets(data.roles, data.modules);
        if (presets.length && (await createPresetRoles(presets, data.modules))) {
          data = await getCompanyRoles();
        }
      }
      setRoles(data.roles);
      setModules(data.modules);
      setCustomPermissions(data.customPermissions);
      if (showGroupRoles) {
        const [catalogue, nominations] = await Promise.all([
          getOrganisationCatalogue(),
          getNominations(),
        ]);
        const counts = {};
        for (const item of Array.isArray(nominations) ? nominations : []) {
          counts[item.kind] = (counts[item.kind] || 0) + 1;
        }
        const kinds = catalogue?.pdg
          ? catalogue.kinds || []
          : catalogue?.secondaryAdmin
            ? (catalogue.kinds || []).filter((item) => item.kind !== "secondary_admin")
            : catalogue?.kinds || [];
        setGroupRoles(
          kinds.map((item) => ({
            ...item,
            usersCount: counts[item.kind] || 0,
            perimeter: KIND_PERIMETERS[item.kind] || "—",
            hint: KIND_HINTS[item.kind] || "",
          })),
        );
      } else {
        setGroupRoles([]);
      }
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLoading(false);
    }
  }, [showGroupRoles]);

  useEffect(() => {
    load();
  }, [load]);

  const customIds = useMemo(() => customPermissions.map((perm) => perm.id), [customPermissions]);
  const actionKeys = useMemo(() => Object.keys(COMPANY_ACTION_LABELS), []);

  const rightsOf = useCallback(
    (role) => drafts[String(role.id)] || roleRights(role),
    [drafts],
  );

  const updateRights = useCallback(
    (role, change) => {
      setFeedback("");
      setDrafts((prev) => {
        const key = String(role.id);
        const next = change(prev[key] || roleRights(role));
        const copy = { ...prev };
        if (
          rightsSignature(next, modules, customIds) ===
          rightsSignature(roleRights(role), modules, customIds)
        ) {
          delete copy[key];
        } else {
          copy[key] = next;
        }
        return copy;
      });
    },
    [modules, customIds],
  );

  const toggleModule = (role, moduleKey, level) =>
    updateRights(role, (rights) => {
      const current = rights.permissions[moduleKey] || ACCESS_NONE;
      let nextLevel;
      if (level === ACCESS_READ) nextLevel = current === ACCESS_NONE ? ACCESS_READ : ACCESS_NONE;
      else nextLevel = current === ACCESS_WRITE ? ACCESS_READ : ACCESS_WRITE;
      return {
        ...rights,
        permissions: { ...rights.permissions, [moduleKey]: nextLevel },
        actions: moduleKey === "rh" && nextLevel === ACCESS_NONE ? emptyActions() : rights.actions,
      };
    });

  const toggleAction = (role, actionKey) =>
    updateRights(role, (rights) => {
      const checked = !rights.actions[actionKey];
      const rh = rights.permissions.rh || ACCESS_NONE;
      return {
        ...rights,
        actions: { ...rights.actions, [actionKey]: checked },
        permissions:
          checked && rh === ACCESS_NONE
            ? { ...rights.permissions, rh: ACCESS_READ }
            : rights.permissions,
      };
    });

  const toggleCustom = (role, permId) =>
    updateRights(role, (rights) => {
      const custom = { ...rights.custom };
      if (custom[permId]) delete custom[permId];
      else custom[permId] = true;
      return { ...rights, custom };
    });

  const dirtyCount = Object.keys(drafts).length;

  const handleSave = async () => {
    const dirtyRoles = roles.filter((role) => drafts[String(role.id)]);
    const sansModule = dirtyRoles.filter(
      (role) =>
        !modules.some(
          (key) => (drafts[String(role.id)].permissions[key] || ACCESS_NONE) !== ACCESS_NONE,
        ),
    );
    if (sansModule.length) {
      setFeedback(
        `Chaque rôle doit donner accès à au moins un module : ${sansModule
          .map((role) => role.name)
          .join(", ")}.`,
      );
      return;
    }
    setSaving(true);
    setFeedback("");
    const failed = {};
    const errors = [];
    for (const role of dirtyRoles) {
      const key = String(role.id);
      try {
        await updateCompanyRole(role.id, {
          name: role.name,
          description: role.description,
          ...drafts[key],
        });
      } catch (err) {
        failed[key] = drafts[key];
        errors.push(`${role.name} : ${err.message}`);
      }
    }
    setDrafts(failed);
    await load();
    setSaving(false);
    if (errors.length) {
      setFeedback(errors.join(" · "));
      showToast("Certaines modifications n'ont pas été enregistrées.", "error");
    } else {
      showToast("Permissions des rôles enregistrées.");
    }
  };

  const handleAction = useCallback(
    (key, role) => {
      setMenuOpenId(null);
      setFeedback("");
      if (key === "edit") setEditing({ ...role, ...rightsOf(role) });
      if (key === "delete") setDeleting(role);
    },
    [rightsOf],
  );

  const confirmDelete = async () => {
    const role = deleting;
    setDeleting(null);
    try {
      await deleteCompanyRole(role.id);
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[String(role.id)];
        return copy;
      });
      await load();
      showToast(`Rôle « ${role.name} » supprimé.`);
    } catch (err) {
      setFeedback(err.message);
      showToast(err.message, "error");
    }
  };

  const confirmDeletePermission = async () => {
    const perm = deletingPermission;
    setDeletingPermission(null);
    try {
      await deleteCustomPermission(perm.id);
      setDrafts((prev) =>
        Object.fromEntries(
          Object.entries(prev).map(([key, rights]) => {
            const custom = { ...rights.custom };
            delete custom[perm.id];
            return [key, { ...rights, custom }];
          }),
        ),
      );
      await load();
      showToast(`Permission « ${perm.label} » supprimée.`);
    } catch (err) {
      setFeedback(err.message);
      showToast(err.message, "error");
    }
  };

  const categories = useMemo(() => {
    const list = modules.map((moduleKey) => {
      const features = MATRIX_LEVELS.map(({ level, label }) => ({
        id: `mod:${moduleKey}:${level}`,
        label,
        isChecked: (rights) => {
          const current = rights.permissions[moduleKey] || ACCESS_NONE;
          return level === ACCESS_READ ? current !== ACCESS_NONE : current === ACCESS_WRITE;
        },
        onToggle: (role) => toggleModule(role, moduleKey, level),
      }));
      if (moduleKey === "rh") {
        for (const actionKey of actionKeys) {
          features.push({
            id: `act:${actionKey}`,
            label: COMPANY_ACTION_LABELS[actionKey],
            isChecked: (rights) => Boolean(rights.actions[actionKey]),
            onToggle: (role) => toggleAction(role, actionKey),
          });
        }
      }
      return {
        id: moduleKey,
        label: COMPANY_PERMISSION_LABELS[moduleKey] || moduleKey,
        features,
      };
    });
    if (customPermissions.length) {
      list.push({
        id: "custom",
        label: "Personnalisées",
        features: customPermissions.map((perm) => ({
          id: `cus:${perm.id}`,
          label: perm.label,
          description: perm.description,
          custom: perm,
          isChecked: (rights) => Boolean(rights.custom[perm.id]),
          onToggle: (role) => toggleCustom(role, perm.id),
        })),
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules, actionKeys, customPermissions]);

  const presetsManquants = useMemo(() => missingPresets(roles, modules), [roles, modules]);

  const addDefaultRoles = async () => {
    setFeedback("");
    const created = await createPresetRoles(presetsManquants, modules);
    await load();
    showToast(
      created
        ? `${created} rôle${created > 1 ? "s" : ""} par défaut ajouté${created > 1 ? "s" : ""}.`
        : "Aucun rôle par défaut n'a pu être ajouté.",
      created ? "success" : "error",
    );
  };

  return (
    <div className="pe-table-section">
      <div className="pe-section-head">
        <h2 className="pe-section-title">Rôles et permissions</h2>
        <div className="flex flex-wrap items-center gap-2">
          {!loading && presetsManquants.length ? (
            <button
              type="button"
              className="pe-btn pe-btn--ghost"
              onClick={addDefaultRoles}
              title={presetsManquants.map((preset) => preset.name).join(", ")}
            >
              <PlusIcon />
              Rôles par défaut ({presetsManquants.length})
            </button>
          ) : null}
          <button
            type="button"
            className="pe-btn pe-btn--ghost"
            onClick={() => {
              setFeedback("");
              setCreatingPermission(true);
            }}
          >
            <PlusIcon />
            Nouvelle permission
          </button>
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
      </div>

      {feedback ? <p className="pe-form-error">{feedback}</p> : null}

      {!loading && groupRoles.length ? (
        <div className="org-group-roles">
          <h3 className="org-group-roles__title">Rôles du groupe</h3>
          <p className="org-section-intro">
            Ces rôles s’attribuent depuis Utilisateurs. Les permissions se règlent à la création du compte.
          </p>
          <ZebraDataTable
            columns={[
              { key: "label", header: "Rôle", render: (row) => row.label },
              { key: "perimeter", header: "Périmètre", render: (row) => row.perimeter },
              { key: "hint", header: "Usage", render: (row) => row.hint },
              {
                key: "usersCount",
                header: "Comptes",
                render: (row) => row.usersCount,
              },
            ]}
            rows={groupRoles}
            getRowKey={(row) => row.kind}
          />
        </div>
      ) : null}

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
      ) : (
        <div className="pe-matrix-card">
          <div className="pe-matrix-scroll">
            <table className="pe-matrix">
              <thead>
                <tr>
                  <th scope="col" className="pe-matrix__corner pe-matrix__col-cat">
                    Module
                  </th>
                  <th scope="col" className="pe-matrix__corner pe-matrix__col-feat">
                    Permission
                  </th>
                  {roles.map((role) => (
                    <th
                      key={role.id}
                      scope="col"
                      className={cn("pe-matrix__role", drafts[String(role.id)] && "is-dirty")}
                    >
                      <div className="pe-matrix__role-head">
                        <span className="pe-matrix__role-name" title={role.description || role.name}>
                          {role.name}
                        </span>
                        <RowActionsMenu
                          open={menuOpenId === role.id}
                          onOpenChange={(open) => setMenuOpenId(open ? role.id : null)}
                          items={actionItems}
                          onAction={(key) => handleAction(key, role)}
                          variant="crm"
                        />
                      </div>
                      <span className="pe-matrix__role-meta">
                        {role.usersCount ?? 0} utilisateur{(role.usersCount ?? 0) > 1 ? "s" : ""}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {categories.map((category) =>
                  category.features.map((feature, index) => (
                    <tr
                      key={feature.id}
                      className={cn("pe-matrix__row", index === 0 && "is-first")}
                    >
                      {index === 0 ? (
                        <th
                          scope="rowgroup"
                          rowSpan={category.features.length}
                          className="pe-matrix__cat"
                        >
                          {category.label}
                        </th>
                      ) : null}
                      <th scope="row" className="pe-matrix__label">
                        {feature.custom ? (
                          <div className="pe-matrix__custom">
                            <span title={feature.description || feature.label}>
                              {feature.label}
                            </span>
                            <button
                              type="button"
                              className="pe-matrix__icon-btn"
                              onClick={() => setDeletingPermission(feature.custom)}
                              aria-label={`Supprimer la permission ${feature.label}`}
                              title="Supprimer la permission"
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        ) : (
                          feature.label
                        )}
                      </th>
                      {roles.map((role) => (
                        <td key={role.id} className="pe-matrix__cell">
                          <MatrixToggle
                            checked={feature.isChecked(rightsOf(role))}
                            onToggle={() => feature.onToggle(role)}
                            label={`${role.name} · ${category.label} · ${feature.label}`}
                          />
                        </td>
                      ))}
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>

          {dirtyCount > 0 ? (
            <div className="pe-matrix__savebar">
              <span>
                {dirtyCount} rôle{dirtyCount > 1 ? "s" : ""} modifié{dirtyCount > 1 ? "s" : ""}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="pe-btn pe-btn--ghost"
                  onClick={() => {
                    setDrafts({});
                    setFeedback("");
                  }}
                  disabled={saving}
                >
                  Annuler
                </button>
                <button
                  type="button"
                  className="pe-btn pe-btn--primary"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <RoleFormModal
        open={editing != null}
        initial={editing}
        modules={modules}
        onClose={() => setEditing(null)}
        onSaved={async (saved) => {
          const created = !editing?.id;
          if (editing?.id) {
            setDrafts((prev) => {
              const copy = { ...prev };
              delete copy[String(editing.id)];
              return copy;
            });
          }
          setEditing(null);
          await load();
          showToast(
            created
              ? `Rôle « ${saved?.name || "nouveau"} » créé.`
              : `Rôle « ${saved?.name || ""} » mis à jour.`,
          );
        }}
      />

      <PermissionFormModal
        open={creatingPermission}
        onClose={() => setCreatingPermission(false)}
        onSaved={async (perm) => {
          setCreatingPermission(false);
          await load();
          showToast(`Permission « ${perm?.label || ""} » créée.`);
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

      <ConfirmDangerModal
        open={deletingPermission != null}
        title="Supprimer cette permission ?"
        message={`La permission « ${deletingPermission?.label || ""} » sera retirée de tous les rôles.`}
        onCancel={() => setDeletingPermission(null)}
        onConfirm={confirmDeletePermission}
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
