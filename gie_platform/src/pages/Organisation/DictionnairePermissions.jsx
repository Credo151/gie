import React, { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Lock, Search, Trash2 } from "lucide-react";
import PlusIcon from "../../components/icons/PlusIcon";
import LoadingState from "../../components/ui/LoadingState";
import SurfaceModal from "../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import AppToast from "../../components/ui/AppToast";
import PermissionCards from "../../components/features/acces/PermissionCards";
import authService from "../../services/authService";
import {
  HOLDING,
  MOTHER,
  SUBSIDIARY,
  canConsultAccessCatalog,
  canEditPermissionDictionary,
  catalogOptionsFor,
} from "../../constants/companyTypes";
import {
  applyCatalogOverrides,
  catalogForCompany,
  catalogSelection,
} from "../../constants/permissionCatalog";
import {
  createCustomPermission,
  deleteCustomPermission,
  getCompanyRoles,
  savePermissionCatalog,
} from "../../services/companyTeamService";
import "../../styles/parametres-entreprise.css";
import "../../styles/organisation.css";
import "../../styles/acces.css";

function introFor(user, dictionary, canEdit) {
  if (canEdit) {
    return user?.companyType === HOLDING
      ? "Ce dictionnaire s'applique à tout le groupe. Cochez les actions que les rôles du siège, des entreprises mères et des filiales pourront recevoir."
      : "Cochez les actions que les rôles pourront recevoir. Une case décochée retire l'action du dictionnaire.";
  }
  if (dictionary?.inherited || [MOTHER, SUBSIDIARY].includes(user?.companyType)) {
    const owner = dictionary?.ownerName ? `le siège ${dictionary.ownerName}` : "le siège";
    return `Actions définies par ${owner} pour tout le groupe. Vous les utilisez dans vos rôles ; seul le siège peut les modifier.`;
  }
  return "Actions que les rôles peuvent recevoir.";
}

export default function DictionnairePermissions() {
  const user = authService.getUser();
  const groupView = catalogOptionsFor(user).groupView;
  const [modules, setModules] = useState([]);
  const [dictionary, setDictionary] = useState(null);
  const [customPermissions, setCustomPermissions] = useState([]);
  const [selection, setSelection] = useState({});
  const [savedSelection, setSavedSelection] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [recherche, setRecherche] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });
  const canEdit =
    canEditPermissionDictionary(user) && dictionary?.editable === true;

  const load = () =>
    getCompanyRoles()
      .then((data) => {
        const nextModules = data.dictionary?.modules || data.modules;
        const cards = catalogForCompany(nextModules, { groupView });
        const next = catalogSelection(cards, data.permissionCatalog);
        setModules(nextModules);
        setDictionary(data.dictionary);
        setCustomPermissions(data.customPermissions);
        setSelection(next);
        setSavedSelection(next);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const catalog = useMemo(() => {
    const query = recherche.trim().toLowerCase();
    const all = catalogForCompany(modules, { groupView });
    const cards = canEdit ? all : applyCatalogOverrides(all, savedSelection);
    if (!query) return cards;
    return cards
      .map((card) => {
        const cardHit = card.label.toLowerCase().includes(query);
        return {
          ...card,
          submodules: cardHit
            ? card.submodules
            : card.submodules.filter((item) => item.label.toLowerCase().includes(query)),
        };
      })
      .filter((card) => card.submodules.length > 0);
  }, [modules, recherche, groupView, canEdit, savedSelection]);

  const dirty = JSON.stringify(selection) !== JSON.stringify(savedSelection);

  if (!canConsultAccessCatalog(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <div className="pe-page acces-page">
      <div className="pe-table-section">
        <div className="pe-section-head">
          <div>
            <h2 className="pe-section-title">Dictionnaire de permission</h2>
            <p className="org-section-intro">
              {introFor(user, dictionary, canEdit)}
            </p>
          </div>
          {canEdit ? (
            <button
              type="button"
              className="pe-btn pe-btn--add"
              onClick={() => setCreating(true)}
            >
              <PlusIcon />
              Nouvelle permission
            </button>
          ) : (
            <span className="acces-readonly">
              <Lock className="size-3.5" aria-hidden />
              Lecture seule
            </span>
          )}
        </div>

        <label className="relative mb-4 block min-w-0 sm:max-w-sm">
          <span className="sr-only">Rechercher</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <input
            type="search"
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            placeholder="Rechercher un module ou une action…"
            className="box-border w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
          />
        </label>

        {error ? <p className="pe-form-error">{error}</p> : null}

        {loading ? (
          <LoadingState label="Chargement du dictionnaire…" />
        ) : (
          <>
            {catalog.length ? (
              <PermissionCards
                catalog={catalog}
                dictionary={canEdit}
                reference={!canEdit}
                selection={selection}
                readOnly={!canEdit}
                onSelectionChange={setSelection}
              />
            ) : (
              <div className="pe-empty-state">
                <p>Aucune permission à afficher.</p>
              </div>
            )}
            {canEdit && dirty ? (
              <div className="perm-savebar">
                <span>Le dictionnaire a été modifié.</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="pe-btn pe-btn--ghost"
                    onClick={() => setSelection(savedSelection)}
                    disabled={saving}
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    className="pe-btn pe-btn--primary"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      setError("");
                      try {
                        await savePermissionCatalog(selection);
                        setSavedSelection(selection);
                        setToast({
                          open: true,
                          message: "Dictionnaire de permissions enregistré.",
                          tone: "success",
                        });
                      } catch (err) {
                        setError(err.message);
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    {saving ? "Enregistrement…" : "Enregistrer"}
                  </button>
                </div>
              </div>
            ) : null}
            {customPermissions.length ? (
              <section className="perm-card perm-card--custom">
                <header className="perm-card__head">
                  <div>
                    <h3>Permissions personnalisées</h3>
                    <p>
                      Repères créés pour {dictionary?.groupWide ? "tout le groupe" : "cette entreprise"}. Elles se cochent ensuite dans un rôle,
                      sans effet automatique tant qu&apos;elles ne sont pas branchées.
                    </p>
                  </div>
                </header>
                <ul className="perm-custom-list">
                  {customPermissions.map((perm) => (
                    <li key={perm.id}>
                      <div>
                        <strong>{perm.label}</strong>
                        <span>{perm.description || "Sans description"}</span>
                      </div>
                      {canEdit ? (
                        <button
                          type="button"
                          className="pe-btn pe-btn--ghost"
                          onClick={() => setDeleting(perm)}
                          aria-label={`Supprimer ${perm.label}`}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </div>

      <CustomPermissionModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={async (perm) => {
          setCreating(false);
          await load();
          setToast({
            open: true,
            message: `Permission « ${perm?.label || ""} » créée.`,
            tone: "success",
          });
        }}
      />
      <ConfirmDangerModal
        open={deleting != null}
        title="Supprimer cette permission ?"
        message={`La permission « ${deleting?.label || ""} » sera retirée de tous les rôles${dictionary?.groupWide ? " du groupe" : ""}.`}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          const perm = deleting;
          setDeleting(null);
          try {
            await deleteCustomPermission(perm.id);
            await load();
            setToast({ open: true, message: `Permission « ${perm.label} » supprimée.`, tone: "success" });
          } catch (err) {
            setToast({ open: true, message: err.message, tone: "error" });
          }
        }}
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

function CustomPermissionModal({ open, onClose, onSaved }) {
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
          Elle apparaîtra dans le dictionnaire, puis pourra être cochée dans un rôle.
        </p>
      </div>
      <form
        className="flex flex-col gap-3 px-5 py-4"
        onSubmit={async (event) => {
          event.preventDefault();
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
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
            Nom de la permission
          </span>
          <input
            className="box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            value={label}
            maxLength={80}
            onChange={(event) => setLabel(event.target.value)}
            autoFocus
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
            Description
          </span>
          <input
            className="box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            value={description}
            maxLength={240}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        {error ? <p className="pe-form-error">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="pe-btn pe-btn--ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="pe-btn pe-btn--primary" disabled={saving}>
            {saving ? "Création…" : "Créer"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
