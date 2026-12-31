import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import PlusIcon from "../../components/icons/PlusIcon";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import RowActionIcons from "../../components/ui/RowActionIcons";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import LoadingState from "../../components/ui/LoadingState";
import AppToast from "../../components/ui/AppToast";
import authService from "../../services/authService";
import { ACCESS_NONE, COMPANY_ROLE_PRESETS } from "../../constants/platformRoles";
import {
  HOLDING,
  MOTHER,
  canConsultAccessCatalog,
  canEditCompanyRoles,
  canManageOtherGroupEntities,
  catalogOptionsFor,
  isReadOnlySession,
  ownCompanyName,
} from "../../constants/companyTypes";
import {
  operationalCompanyId,
  operationalCompanyName,
} from "../../services/subsidiaryContext";
import {
  applyCatalogOverrides,
  catalogForCompany,
  deriveAccessFromGrants,
  expandLegacyRole,
  filterGrantsToCatalog,
} from "../../constants/permissionCatalog";
import {
  createCompanyRole,
  deleteCompanyRole,
  getCompanyRoles,
} from "../../services/companyTeamService";
import "../../styles/parametres-entreprise.css";
import "../../styles/organisation.css";
import "../../styles/acces.css";

function defaultsSeededKey() {
  return `gie.rolesDefaultsSeeded.${operationalCompanyId() || authService.getUser()?.companyId || "default"}`;
}

/** Modèles absents de l'entreprise, limités à ses modules et au dictionnaire. */
function missingPresets(roles, modules, catalog, options) {
  const existing = new Set(roles.map((role) => role.name.trim().toLowerCase()));
  const cards = applyCatalogOverrides(catalogForCompany(modules, options), catalog);
  return COMPANY_ROLE_PRESETS.filter((preset) => !existing.has(preset.name.toLowerCase()))
    .map((preset) => ({
      ...preset,
      grants: filterGrantsToCatalog(expandLegacyRole(preset, modules), cards),
    }))
    .filter((preset) => Object.keys(preset.grants).length > 0);
}

function createFromPreset(preset, modules) {
  const derived = deriveAccessFromGrants(preset.grants);
  return createCompanyRole({
    name: preset.name,
    description: preset.description,
    permissions: Object.fromEntries(
      modules.map((key) => [key, derived.permissions[key] || ACCESS_NONE]),
    ),
    actions: derived.actions,
    custom: {},
    grants: derived.grants,
  });
}

export default function GestionRoles() {
  const user = authService.getUser();
  const navigate = useNavigate();
  const displayedId = operationalCompanyId();
  const viewingOther =
    displayedId != null && Number(displayedId) !== Number(user?.companyId);
  const readOnly =
    isReadOnlySession(user) ||
    !canEditCompanyRoles(user) ||
    (viewingOther && !canManageOtherGroupEntities(user));
  const companyName = operationalCompanyName(ownCompanyName(user));
  const hasChildren = user?.companyType === HOLDING || user?.companyType === MOTHER;
  const groupView = catalogOptionsFor(user).groupView;
  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [recherche, setRecherche] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });

  const load = useCallback(async () => {
    try {
      let data = await getCompanyRoles();
      const seededKey = defaultsSeededKey();
      if (!readOnly && !localStorage.getItem(seededKey) && data.modules.length) {
        localStorage.setItem(seededKey, "1");
        const presets = missingPresets(data.roles, data.modules, data.permissionCatalog, {
          groupView,
        });
        if (presets.length) {
          for (const preset of presets) {
            try {
              await createFromPreset(preset, data.modules);
            } catch {
              /* rôle déjà présent */
            }
          }
          data = await getCompanyRoles();
        }
      }
      setRoles(data.roles);
      setModules(data.modules);
      setCatalog(data.permissionCatalog);
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLoading(false);
    }
  }, [readOnly, groupView]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = recherche.trim().toLowerCase();
    if (!query) return roles;
    return roles.filter((role) =>
      [role.name, role.description].filter(Boolean).join(" ").toLowerCase().includes(query),
    );
  }, [roles, recherche]);

  const presetsManquants = useMemo(
    () => missingPresets(roles, modules, catalog, { groupView }),
    [roles, modules, catalog, groupView],
  );

  if (!canConsultAccessCatalog(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const addDefaultRoles = async () => {
    setFeedback("");
    let created = 0;
    for (const preset of presetsManquants) {
      try {
        await createFromPreset(preset, modules);
        created += 1;
      } catch {
        /* déjà présent */
      }
    }
    await load();
    setToast({
      open: true,
      message: created
        ? `${created} rôle${created > 1 ? "s" : ""} par défaut ajouté${created > 1 ? "s" : ""}.`
        : "Aucun rôle par défaut n'a pu être ajouté.",
      tone: created ? "success" : "error",
    });
  };

  const confirmDelete = async () => {
    const role = deleting;
    setDeleting(null);
    try {
      await deleteCompanyRole(role.id);
      await load();
      setToast({ open: true, message: `Rôle « ${role.name} » supprimé.`, tone: "success" });
    } catch (err) {
      setFeedback(err.message);
      setToast({ open: true, message: err.message, tone: "error" });
    }
  };

  return (
    <div className="pe-page acces-page roles-page">
      <div className="pe-table-section">
        <div className="pe-section-head">
          <div>
            <h2 className="pe-section-title">Gestion des rôles</h2>
            <p className="org-section-intro">
              {readOnly
                ? `Rôles de ${companyName}. Vous pouvez les consulter ; seul le siège, ou une entreprise autonome, peut les créer ou les modifier.`
                : `Rôles propres à ${companyName}. Chaque compte gestionnaire de cette entreprise reçoit l'un de ces rôles.`}
              {!readOnly && hasChildren
                ? " Les entreprises rattachées ont leurs propres rôles."
                : ""}
            </p>
          </div>
          {readOnly ? null : (
            <div className="flex flex-wrap items-center gap-2">
              {!loading && presetsManquants.length ? (
                <button type="button" className="pe-btn pe-btn--ghost" onClick={addDefaultRoles}>
                  <PlusIcon />
                  Rôles par défaut ({presetsManquants.length})
                </button>
              ) : null}
              <Link to="/admin/gestion-roles/nouveau" className="pe-btn pe-btn--add">
                <PlusIcon />
                Ajouter un rôle
              </Link>
            </div>
          )}
        </div>

        {feedback ? <p className="pe-form-error">{feedback}</p> : null}

        {!loading && roles.length > 0 ? (
          <label className="relative mb-3 block min-w-0 sm:max-w-xs">
            <span className="sr-only">Rechercher</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              value={recherche}
              onChange={(event) => setRecherche(event.target.value)}
              placeholder="Rechercher un rôle…"
              className="box-border w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
            />
          </label>
        ) : null}

        {loading ? (
          <LoadingState label="Chargement des rôles…" />
        ) : roles.length === 0 ? (
          <div className="pe-empty-state">
            <p>{`Aucun rôle pour ${companyName}.`}</p>
            <p className="pe-empty-state__hint">
              {readOnly
                ? "Les rôles se consultent ici. Seul le siège, ou une entreprise autonome, peut les créer ou les modifier."
                : "Créez un rôle, puis attribuez-le aux comptes dans Gestion des Utilisateurs."}
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="pe-empty-state">
            <p>Aucun rôle ne correspond à la recherche.</p>
          </div>
        ) : (
          <ZebraDataTable
            columns={[
              {
                key: "name",
                header: "Rôle",
                headerClassName: "roles-table__col-role",
                cellClassName: "roles-table__col-role",
                render: (row) => (
                  <div className="org-person">
                    <strong>{row.name}</strong>
                    <span>{row.description || "Sans description"}</span>
                  </div>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                headerClassName: "roles-table__col-actions",
                cellClassName: "roles-table__col-actions",
                render: (row) => (
                  <RowActionIcons
                    className="w-full justify-end"
                    items={[
                      { key: "view", label: "Voir", icon: "eye" },
                      ...(readOnly
                        ? []
                        : [
                            { key: "edit", label: "Modifier", icon: "edit" },
                            { key: "delete", label: "Supprimer", icon: "trash", danger: true },
                          ]),
                    ]}
                    onAction={(key) => {
                      if (key === "view") navigate(`/admin/gestion-roles/${row.id}`);
                      if (key === "edit") navigate(`/admin/gestion-roles/${row.id}/modifier`);
                      if (key === "delete") setDeleting(row);
                    }}
                  />
                ),
              },
            ]}
            rows={filtered}
            getRowKey={(row) => row.id}
          />
        )}
      </div>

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
        onClose={() => setToast((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}
