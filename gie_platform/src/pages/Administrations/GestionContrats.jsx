import React, { useEffect, useMemo, useState, useCallback } from "react";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import SurfaceModal from "../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import {
  createContrat,
  deleteContrat,
  getContratFichier,
  listContrats,
  updateContrat,
} from "../../services/contratsService";
import { getEntrepriseProfile } from "../../services/entrepriseService";
import authService from "../../services/authService";
import { canCompanyGrant } from "../../utils/companyGrants";
import { COUNTRIES_FOR_SELECT } from "../../utils/countryIso";
import { countryDisplayLabel, countryToIso2 } from "../../utils/countryFlag";
import ContratForm, { EMPTY_CONTRAT_FORM, EMPTY_DETAILS } from "./ContratForm";
import "../../styles/administrations.css";

const DETAIL_LABELS = {
  nature: "Nature",
  fonction: "Fonction",
  lieu: "Lieu de travail",
  tempsTravail: "Temps de travail",
  periodicite: "Périodicité de paie",
  essai: "Période d’essai",
  immatriculation: "Immatriculation",
  formeJuridique: "Forme juridique",
  adresse: "Adresse",
  objet: "Objet",
  livraison: "Livraison",
  paiement: "Paiement",
  garanties: "Garanties et pénalités",
  perimetre: "Périmètre",
  tarification: "Tarification",
  delaiReglement: "Délai de règlement",
  propriete: "Propriété intellectuelle",
};

function matchCountry(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const iso = countryToIso2(raw);
  const found = COUNTRIES_FOR_SELECT.find(
    (country) =>
      (iso && country.iso2.toUpperCase() === iso) ||
      country.iso2.toUpperCase() === raw.toUpperCase() ||
      country.nameFr.localeCompare(raw, "fr", { sensitivity: "base" }) === 0,
  );
  return found?.nameFr || "";
}

const actionItems = [
  { key: "view", label: "Voir détails" },
  { key: "edit", label: "Modifier" },
  { key: "delete", label: "Supprimer", danger: true },
];

function formatDate(value) {
  const raw = String(value || "").slice(0, 10);
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return raw || "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatMontant(value, devise = "FCFA") {
  const amount = Number(value);
  const shown = Number.isFinite(amount)
    ? new Intl.NumberFormat("fr-FR").format(amount)
    : "0";
  return `${shown} ${devise || "FCFA"}`;
}

function toForm(contrat) {
  if (!contrat) return { ...EMPTY_CONTRAT_FORM, details: { ...EMPTY_DETAILS } };
  return {
    reference: contrat.reference || "",
    type: contrat.type || "Client",
    societe: contrat.societe || "",
    montant: contrat.montant ?? "",
    devise: contrat.devise || "FCFA",
    signeLe: String(contrat.signeLe || "").slice(0, 10),
    expireLe: String(contrat.expireLe || "").slice(0, 10),
    responsable: contrat.responsable || "",
    statut: contrat.statut || "Actif",
    notes: contrat.notes || "",
    pays: contrat.pays || "",
    fichierId: contrat.fichierId || null,
    fichierNom: contrat.fichierNom || "",
    nouveauFichier: null,
    retirerFichier: false,
    details: { ...EMPTY_DETAILS, ...(contrat.details || {}) },
  };
}

export default function GestionContrats() {
  const user = authService.getUser();
  const peutCreer = canCompanyGrant(user, "administrations.gestion-contrats", "creer");
  const peutModifier = canCompanyGrant(user, "administrations.gestion-contrats", "modifier");
  const peutSupprimer = canCompanyGrant(user, "administrations.gestion-contrats", "supprimer");
  const [page, setPage] = useState(1);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recherche, setRecherche] = useState("");
  const [filtreType, setFiltreType] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_CONTRAT_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [viewing, setViewing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const perPage = 10;

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await listContrats());
    } catch (err) {
      setError(err?.message || "Impossible de charger les contrats");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.reference?.toLowerCase().includes(q) ||
          c.societe?.toLowerCase().includes(q) ||
          c.pays?.toLowerCase().includes(q) ||
          c.responsable?.toLowerCase().includes(q),
      );
    }
    if (filtreType) list = list.filter((c) => c.type === filtreType);
    if (filtreStatut) list = list.filter((c) => c.statut === filtreStatut);
    return list;
  }, [items, recherche, filtreType, filtreStatut]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreType, filtreStatut]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  async function openCreate() {
    setFormMode("create");
    setEditingId(null);
    setFormError("");
    setForm({ ...EMPTY_CONTRAT_FORM, details: { ...EMPTY_DETAILS } });
    setFormOpen(true);
    try {
      const profile = await getEntrepriseProfile();
      const pays = matchCountry(profile?.country);
      if (pays) {
        setForm((prev) => (prev.pays ? prev : { ...prev, pays }));
      }
    } catch {
      /* le pays reste à choisir */
    }
  }

  function openEdit(row) {
    setFormMode("edit");
    setEditingId(row.id);
    setForm(toForm(row));
    setFormError("");
    setFormOpen(true);
  }

  async function submitForm(event) {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    if (form.type === "Employé" && form.details?.nature === "CDD" && !form.expireLe) {
      setSaving(false);
      setFormError("La date de fin du CDD est requise.");
      return;
    }
    const payload = {
      ...form,
      montant: form.montant === "" ? 0 : Number(String(form.montant).replace(/\s/g, "").replace(",", ".")),
      fichier: form.nouveauFichier || null,
      retirerFichier: Boolean(form.retirerFichier && !form.nouveauFichier),
    };
    delete payload.nouveauFichier;
    try {
      if (formMode === "edit") await updateContrat(editingId, payload);
      else await createContrat(payload);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setFormError(err?.message || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  }

  async function openFichier(contrat) {
    try {
      const file = await getContratFichier(contrat.id);
      const response = await fetch(file.url);
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      window.open(href, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(href), 60000);
    } catch (err) {
      setError(err?.message || "Impossible d’ouvrir le fichier");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteContrat(deleteTarget.id);
      setDeleteTarget(null);
      await reload();
    } catch (err) {
      setError(err?.message || "Suppression impossible");
      setDeleteTarget(null);
    }
  }

  async function importRows(rows) {
    if (!Array.isArray(rows) || !rows.length) return;
    setError("");
    let paysDefaut = "";
    try {
      const profile = await getEntrepriseProfile();
      paysDefaut = matchCountry(profile?.country);
    } catch {
      paysDefaut = "";
    }
    let failed = 0;
    for (const row of rows) {
      try {
        await createContrat({
          reference: row.reference || row.Référence || "",
          type: row.type || row.Type || "Client",
          societe: row.societe || row.Société || row.société || row.Partie || "",
          montant: row.montant || row.Montant || 0,
          devise: row.devise || row.Devise || "FCFA",
          signeLe: row.signeLe || row["Signé le"] || "",
          expireLe: row.expireLe || row["Expire le"] || "",
          responsable: row.responsable || row.Responsable || "",
          statut: row.statut || row.Statut || "Actif",
          pays: matchCountry(row.pays || row.Pays || "") || paysDefaut,
          details: {
            nature: row.nature || row.Nature || "",
          },
        });
      } catch {
        failed += 1;
      }
    }
    if (failed) {
      setError(`${failed} ligne(s) n'ont pas pu être importées.`);
    }
    await reload();
  }

  const columns = useMemo(
    () => [
      { key: "reference", header: "Référence", render: (row) => row.reference },
      { key: "type", header: "Type", render: (row) => row.type },
      { key: "societe", header: "Partie", render: (row) => row.societe },
      { key: "pays", header: "Pays", render: (row) => countryDisplayLabel(row.pays) || "—" },
      {
        key: "montant",
        header: "Montant",
        render: (row) => formatMontant(row.montant, row.devise),
      },
      { key: "signeLe", header: "Signé le", render: (row) => formatDate(row.signeLe) },
      { key: "expireLe", header: "Expire le", render: (row) => formatDate(row.expireLe) },
      { key: "responsable", header: "Responsable", render: (row) => row.responsable || "—" },
      {
        key: "statut",
        header: "Statut",
        align: "center",
        render: (row) => (
          <span
            className={`administrations-contract-status administrations-contract-status--${String(row.statut || "")
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")}`}
          >
            {row.statut}
          </span>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        render: (row) => (
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="row-actions-button"
              onClick={() => setMenuOpenId((prev) => (prev === row.id ? null : row.id))}
            >
              ⋮
            </button>
            {menuOpenId === row.id ? (
              <aside className="row-actions-popover">
                {actionItems.filter((item) => {
                  if (item.key === "edit") return peutModifier;
                  if (item.key === "delete") return peutSupprimer;
                  return true;
                }).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={
                      item.danger
                        ? "row-actions-popover__item row-actions-popover__item--danger"
                        : "row-actions-popover__item"
                    }
                    onClick={() => {
                      setMenuOpenId(null);
                      if (item.key === "view") setViewing(row);
                      if (item.key === "edit") openEdit(row);
                      if (item.key === "delete") setDeleteTarget(row);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </aside>
            ) : null}
          </div>
        ),
      },
    ],
    [menuOpenId, peutModifier, peutSupprimer],
  );

  return (
    <div className="administrations-gestion-contrats administrations-page-body">
      <ListPageHeader
        className="administrations-clients-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administrations" },
              { label: "Gestion des contrats", current: true },
            ]}
          />
        }
        title="Gestion des contrats"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="contrats-list-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered.map((row) => ({
                ...row,
                montant: formatMontant(row.montant, row.devise),
                signeLe: formatDate(row.signeLe),
                expireLe: formatDate(row.expireLe),
              }))}
              filename="gestion-contrats-export.csv"
              fields={[
                "reference",
                "type",
                "societe",
                "pays",
                "montant",
                "signeLe",
                "expireLe",
                "responsable",
                "statut",
              ]}
              className="btn-outline"
            >
              Exporter liste
            </ExporterButton>
            {peutCreer ? (
              <ImporterButton onImport={importRows} className="btn-outline">
                Importer
              </ImporterButton>
            ) : null}
            {peutCreer ? (
              <button type="button" className="btn-primary" onClick={openCreate}>
                <PlusIcon />
                <span>Nouveau contrat</span>
              </button>
            ) : null}
          </>
        }
      />

      {filtersOpen ? (
        <div id="contrats-list-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Référence, société, responsable…"
            />
          </label>
          <label className="rh-list-filter">
            <span>Type</span>
            <select
              className="crm-select"
              value={filtreType}
              onChange={(e) => setFiltreType(e.target.value)}
            >
              <option value="">Tous les types</option>
              <option value="Employé">Employé</option>
              <option value="Fournisseur">Fournisseur</option>
              <option value="Client">Client</option>
            </select>
          </label>
          <label className="rh-list-filter">
            <span>Statut</span>
            <select
              className="crm-select"
              value={filtreStatut}
              onChange={(e) => setFiltreStatut(e.target.value)}
            >
              <option value="">Tous les statuts</option>
              <option value="Actif">Actif</option>
              <option value="Inactif">Inactif</option>
              <option value="Expiré">Expiré</option>
              <option value="Résilié">Résilié</option>
            </select>
          </label>
          <div className="rh-list-filter-reset">
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setRecherche("");
                setFiltreType("");
                setFiltreStatut("");
              }}
            >
              Réinitialiser
            </button>
          </div>
        </div>
      ) : null}

      <div className="administrations-contracts-header">
        <h4>Les contrats</h4>
      </div>

      {error ? <p className="administrations-contrat-banner">{error}</p> : null}
      {loading ? <p className="administrations-contrat-banner">Chargement des contrats…</p> : null}
      {!loading && !items.length ? (
        <p className="administrations-contrat-banner">
          Aucun contrat pour le moment. Créez le premier avec « Nouveau contrat ».
        </p>
      ) : null}

      <ZebraDataTable columns={columns} rows={paginated} getRowKey={(row) => row.id} />
      <div className="administrations-clients-partenaires__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} contrats`
          }
        />
      </div>

      <SurfaceModal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        ariaLabel={formMode === "edit" ? "Modifier le contrat" : "Nouveau contrat"}
        className="administrations-contrat-modal"
      >
        <form onSubmit={submitForm}>
          <header className="products-modal-header">
            <h3 className="products-modal-title">
              {formMode === "edit" ? "Modifier le contrat" : "Nouveau contrat"}
            </h3>
            <button type="button" className="products-modal-close" onClick={() => setFormOpen(false)}>
              ×
            </button>
          </header>
          <ContratForm
            form={form}
            onChange={setForm}
            keepPartieId={formMode === "edit" ? form.details?.partieId : ""}
          />
          {formError ? <p className="administrations-contrat-banner">{formError}</p> : null}
          <div className="administrations-contrat-form__actions">
            <button type="button" className="btn-outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Annuler
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </SurfaceModal>

      <SurfaceModal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        ariaLabel="Détail du contrat"
        className="administrations-contrat-modal"
      >
        {viewing ? (
          <>
            <header className="products-modal-header">
              <h3 className="products-modal-title">{viewing.reference}</h3>
              <button type="button" className="products-modal-close" onClick={() => setViewing(null)}>
                ×
              </button>
            </header>
            <dl className="administrations-contrat-detail">
              <div><dt>Type</dt><dd>{viewing.type}</dd></div>
              <div><dt>Partie</dt><dd>{viewing.societe}</dd></div>
              <div><dt>Pays applicable</dt><dd>{countryDisplayLabel(viewing.pays) || "—"}</dd></div>
              <div><dt>Montant</dt><dd>{formatMontant(viewing.montant, viewing.devise)}</dd></div>
              <div><dt>Statut</dt><dd>{viewing.statut}</dd></div>
              <div><dt>Début</dt><dd>{formatDate(viewing.signeLe)}</dd></div>
              <div><dt>Échéance</dt><dd>{formatDate(viewing.expireLe)}</dd></div>
              <div><dt>Responsable</dt><dd>{viewing.responsable || "—"}</dd></div>
              {Object.entries(viewing.details || {}).filter(([key]) => key !== "partieId" && key !== "partieSource").map(([key, value]) => (
                <div key={key}>
                  <dt>{DETAIL_LABELS[key] || key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
              <div className="administrations-contrat-form__wide">
                <dt>Fichier PDF</dt>
                <dd>
                  {viewing.fichierNom ? (
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => openFichier(viewing)}
                    >
                      {viewing.fichierNom}
                    </button>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div className="administrations-contrat-form__wide">
                <dt>Mentions locales</dt>
                <dd>{viewing.notes || "—"}</dd>
              </div>
            </dl>
          </>
        ) : null}
      </SurfaceModal>

      <ConfirmDangerModal
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Supprimer ce contrat ?"
        message={
          deleteTarget
            ? `Supprimer ${deleteTarget.reference} (${deleteTarget.societe}) ?`
            : "Confirmez-vous la suppression ?"
        }
      />
    </div>
  );
}
