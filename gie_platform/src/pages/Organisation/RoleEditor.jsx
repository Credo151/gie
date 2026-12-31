import React, { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import LoadingState from "../../components/ui/LoadingState";
import PermissionCards from "../../components/features/acces/PermissionCards";
import authService from "../../services/authService";
import { ACCESS_NONE, COMPANY_ROLE_PRESETS } from "../../constants/platformRoles";
import {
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
  countGrantedActions,
  deriveAccessFromGrants,
  expandLegacyRole,
  filterGrantsToCatalog,
} from "../../constants/permissionCatalog";
import {
  createCompanyRole,
  getCompanyRoles,
  updateCompanyRole,
} from "../../services/companyTeamService";
import "../../styles/parametres-entreprise.css";
import "../../styles/organisation.css";
import "../../styles/acces.css";

export default function RoleEditor({ mode }) {
  const user = authService.getUser();
  const { roleId } = useParams();
  const navigate = useNavigate();
  const displayedId = operationalCompanyId();
  const viewingOther =
    displayedId != null && Number(displayedId) !== Number(user?.companyId);
  const canEdit =
    canEditCompanyRoles(user) &&
    !(viewingOther && !canManageOtherGroupEntities(user));
  const readOnly = mode === "view" || !canEdit;
  const consulting = isReadOnlySession(user) || !canEdit;
  const companyName = operationalCompanyName(ownCompanyName(user));
  const groupView = catalogOptionsFor(user).groupView;
  const isCreate = mode === "create";
  const [modules, setModules] = useState([]);
  const [catalogOverrides, setCatalogOverrides] = useState(null);
  const [dictionary, setDictionary] = useState(null);
  const [customPermissions, setCustomPermissions] = useState([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [grants, setGrants] = useState({});
  const [custom, setCustom] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getCompanyRoles()
      .then((data) => {
        if (cancelled) return;
        const cards = applyCatalogOverrides(
          catalogForCompany(data.modules, { groupView }),
          data.permissionCatalog,
        );
        setDictionary(data.dictionary);
        setModules(data.modules);
        setCatalogOverrides(data.permissionCatalog);
        setCustomPermissions(data.customPermissions);
        if (isCreate) return;
        const role = data.roles.find((item) => String(item.id) === String(roleId));
        if (!role) {
          setMissing(true);
          return;
        }
        setName(role.name);
        setDescription(role.description || "");
        setGrants(filterGrantsToCatalog(expandLegacyRole(role, data.modules), cards));
        setCustom(role.custom || {});
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isCreate, roleId, groupView]);

  const catalog = useMemo(
    () => applyCatalogOverrides(catalogForCompany(modules, { groupView }), catalogOverrides),
    [modules, catalogOverrides, groupView],
  );
  const granted = countGrantedActions(grants);

  if (!canConsultAccessCatalog(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  if (!canEdit && mode !== "view") {
    return (
      <Navigate
        to={roleId ? `/admin/gestion-roles/${roleId}` : "/admin/gestion-roles"}
        replace
      />
    );
  }
  if (missing) {
    return <Navigate to="/admin/gestion-roles" replace />;
  }

  const applyPreset = (preset) => {
    setName(preset.name);
    setDescription(preset.description);
    setGrants(filterGrantsToCatalog(expandLegacyRole(preset, modules), catalog));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (readOnly) return;
    if (!name.trim()) {
      setError("Le nom du rôle est requis.");
      return;
    }
    if (!granted) {
      setError("Cochez au moins une permission.");
      return;
    }
    const derived = deriveAccessFromGrants(filterGrantsToCatalog(grants, catalog));
    const permissions = Object.fromEntries(
      modules.map((key) => [key, derived.permissions[key] || ACCESS_NONE]),
    );
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        permissions,
        actions: derived.actions,
        custom,
        grants: derived.grants,
      };
      if (isCreate) await createCompanyRole(payload);
      else await updateCompanyRole(roleId, payload);
      navigate("/admin/gestion-roles");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const title = isCreate ? "Nouveau rôle" : readOnly ? name || "Rôle" : "Modifier le rôle";

  return (
    <div className="pe-page acces-page">
      <div className="acces-toolbar">
        <div>
          <p className="acces-kicker">{`Gestion des rôles · ${companyName}`}</p>
          <h2 className="pe-section-title">{title}</h2>
          <p className="org-section-intro">
            {readOnly
              ? "Consultation des permissions accordées à ce rôle."
              : `Ce rôle ne vaut que pour ${companyName}. Indiquez le nom, puis cochez les actions autorisées pour chaque module.`}
            {!readOnly && dictionary?.inherited
              ? ` Les actions proposées viennent du dictionnaire de ${dictionary.ownerName || "votre siège"}.`
              : ""}
          </p>
        </div>
        <div className="acces-toolbar__actions">
          <Link to="/admin/gestion-roles" className="pe-btn pe-btn--ghost">
            Retour
          </Link>
          {readOnly && roleId && !consulting ? (
            <Link to={`/admin/gestion-roles/${roleId}/modifier`} className="pe-btn pe-btn--primary">
              Modifier
            </Link>
          ) : null}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Chargement du rôle…" />
      ) : (
        <form className="role-editor" onSubmit={handleSubmit}>
          {isCreate ? (
            <div className="role-presets">
              <span>Modèle</span>
              {COMPANY_ROLE_PRESETS.map((preset) => (
                <button key={preset.id} type="button" onClick={() => applyPreset(preset)}>
                  {preset.name}
                </button>
              ))}
            </div>
          ) : null}

          <div className="role-identity">
            <label>
              <span>Nom du rôle</span>
              <input
                value={name}
                maxLength={60}
                disabled={readOnly}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex. Assistant RH, Finance…"
                required={!readOnly}
              />
            </label>
            <label>
              <span>Description</span>
              <input
                value={description}
                maxLength={240}
                disabled={readOnly}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Courte description du rôle"
              />
            </label>
          </div>

          <div className="role-perms-head">
            <h3>Permissions</h3>
            <p>
              {granted
                ? `${granted} action${granted > 1 ? "s" : ""} cochée${granted > 1 ? "s" : ""}`
                : "Aucune action cochée"}
            </p>
          </div>

          <PermissionCards
            catalog={catalog}
            grants={grants}
            customPermissions={customPermissions}
            custom={custom}
            readOnly={readOnly}
            onGrantsChange={setGrants}
            onCustomChange={(next) =>
              setCustom(
                Object.fromEntries(Object.entries(next).filter(([, value]) => value === true)),
              )
            }
          />

          {error ? <p className="pe-form-error">{error}</p> : null}

          {!readOnly ? (
            <div className="role-editor__actions">
              <Link to="/admin/gestion-roles" className="pe-btn pe-btn--ghost">
                Annuler
              </Link>
              <button type="submit" className="pe-btn pe-btn--primary" disabled={saving}>
                {saving ? "Enregistrement…" : isCreate ? "Créer le rôle" : "Enregistrer"}
              </button>
            </div>
          ) : null}
        </form>
      )}
    </div>
  );
}
