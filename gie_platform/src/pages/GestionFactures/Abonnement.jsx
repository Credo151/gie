import React, { useEffect, useMemo, useState } from "react";
import { Badge, Table } from "../../components/ui";
import Breadcrumb from "../../components/navigation/Breadcrumb";
import { ActionsDropdown } from "../../components/OptionAction";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import EmptyState, { ListSkeleton } from "../../components/ui/EmptyState";
import PlusIcon from "../../components/icons/PlusIcon";
import { getClients } from "../../services/clientService";
import { createFacture } from "../../services/factureService";
import { USE_MOCK_JSON } from "../../services/dataConfig";
import { getDefaultTaxRate, getFiscalConfig } from "../../services/fiscalConfigService";
import {
  createAbonnement,
  deleteAbonnement,
  emettreAbonnement,
  genererEcheancesAbonnements,
  getAbonnements,
  updateAbonnement,
} from "../../services/abonnementService";
import "./Factures/list-invoices.css";
import "./abonnement.css";

const HEADERS = [
  { key: "client", label: "Client", align: "left" },
  { key: "libelle", label: "Intitulé", align: "left" },
  { key: "montant", label: "Montant HT", align: "left" },
  { key: "periodicite", label: "Période", align: "left" },
  { key: "echeance", label: "Prochaine échéance", align: "left" },
  { key: "statut", label: "Statut", align: "left", width: "130px" },
  { key: "actions", label: "Actions", align: "center", width: "80px" },
];

const STATUT_VARIANT = {
  Actif: "success",
  Suspendu: "warning",
  Résilié: "error",
};

const EMPTY = {
  id: null,
  clientId: "",
  libelle: "",
  montant: "",
  tva: "18",
  periodicite: "Mensuel",
  dateDebut: "",
  prochaineEcheance: "",
  statut: "Actif",
};

function todayIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatDate(value) {
  if (!value) return "—";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function shiftDate(iso, periodicite) {
  const date = new Date(`${iso || todayIso()}T12:00:00`);
  const months = periodicite === "Annuel" ? 12 : periodicite === "Trimestriel" ? 3 : 1;
  date.setMonth(date.getMonth() + months);
  return date.toISOString().slice(0, 10);
}

function isDue(item) {
  if (typeof item.echeanceDue === "boolean") return item.echeanceDue;
  return Boolean(
    item.statut === "Actif" && item.prochaineEcheance && item.prochaineEcheance <= todayIso(),
  );
}

export default function Abonnement() {
  const [view, setView] = useState("list");
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtrePeriode, setFiltrePeriode] = useState("");
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState("");

  const reload = () => {
    getAbonnements()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reload();
    getClients().then(setClients).catch(() => setClients([]));
  }, []);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter((item) =>
        [item.client, item.libelle, item.periodicite].join(" ").toLowerCase().includes(q),
      );
    }
    if (filtreStatut) list = list.filter((item) => item.statut === filtreStatut);
    if (filtrePeriode) list = list.filter((item) => item.periodicite === filtrePeriode);
    return list;
  }, [items, recherche, filtreStatut, filtrePeriode]);

  const activeFilters = [recherche.trim(), filtreStatut, filtrePeriode].filter(Boolean).length;
  const resetFilters = () => {
    setRecherche("");
    setFiltreStatut("");
    setFiltrePeriode("");
  };

  const dueCount = useMemo(() => items.filter(isDue).length, [items]);

  const openCreate = () => {
    const today = todayIso();
    setDraft({
      ...EMPTY,
      tva: String(getDefaultTaxRate() || "18"),
      dateDebut: today,
      prochaineEcheance: today,
    });
    setError("");
    setView("form");
  };

  const openEdit = (item) => {
    setDraft({
      id: item.id,
      clientId: item.clientId ?? "",
      libelle: item.libelle || "",
      montant: item.montant || "",
      tva: String(item.tva ?? getDefaultTaxRate() ?? "18"),
      periodicite: item.periodicite || "Mensuel",
      dateDebut: item.dateDebut || "",
      prochaineEcheance: item.prochaineEcheance || "",
      statut: item.statut || "Actif",
    });
    setError("");
    setView("form");
  };

  const save = async (event) => {
    event.preventDefault();
    const client = clients.find((item) => String(item.id) === String(draft.clientId));
    if (!client && !draft.id) {
      setError("Choisissez un client.");
      return;
    }
    const payload = {
      client: client?.nom || items.find((item) => item.id === draft.id)?.client || "",
      clientId: draft.clientId || null,
      libelle: draft.libelle.trim(),
      montant: draft.montant.trim(),
      tva: String(draft.tva || "18").trim(),
      devise: getFiscalConfig().general.devise,
      periodicite: draft.periodicite,
      dateDebut: draft.dateDebut,
      prochaineEcheance: draft.prochaineEcheance || draft.dateDebut,
      statut: draft.statut,
    };
    setSaving(true);
    setError("");
    try {
      if (draft.id) await updateAbonnement(draft.id, payload);
      else await createAbonnement(payload);
      setView("list");
      reload();
    } catch (err) {
      setError(err?.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const emettre = async (item) => {
    if (item.statut !== "Actif") return;
    if (!window.confirm(`Émettre la facture « ${item.libelle} » pour ${item.client} ?`)) return;
    try {
      if (USE_MOCK_JSON) {
        const facture = await createFacture({
          nom: item.libelle,
          client: item.client,
          clientId: item.clientId,
          statut: "En attente",
          devise: item.devise || getFiscalConfig().general.devise,
          description: `Abonnement ${item.libelle}, échéance ${formatDate(item.prochaineEcheance || item.dateDebut)}`,
          lignes: [
            {
              nom: item.libelle,
              quantite: "1",
              prixUnitaire: String(item.montantValeur || item.montant),
              tva: String(item.tva ?? getDefaultTaxRate() ?? "18"),
            },
          ],
        });
        const prochaine = shiftDate(item.prochaineEcheance || item.dateDebut, item.periodicite);
        await updateAbonnement(item.id, {
          prochaineEcheance: prochaine,
          facturesEmises: Number(item.facturesEmises || 0) + 1,
        });
        window.alert(`Facture ${facture.facture || ""} créée. Prochaine échéance : ${formatDate(prochaine)}.`);
      } else {
        const res = await emettreAbonnement(item.id);
        window.alert(
          `Facture ${res.facture?.facture || ""} émise. Prochaine échéance : ${formatDate(res.abonnement?.prochaineEcheance)}.`,
        );
      }
      reload();
    } catch (err) {
      window.alert(err?.message || "Impossible d'émettre la facture.");
    }
  };

  const handleGenererEcheances = async () => {
    if (!dueCount || batchRunning) return;
    if (!window.confirm(`Émettre automatiquement les ${dueCount} échéance(s) arrivée(s) à terme ?`)) {
      return;
    }
    setBatchRunning(true);
    try {
      const res = await genererEcheancesAbonnements();
      window.alert(
        `${res.emisesCount || 0} facture(s) d'abonnement générée(s).`,
      );
      reload();
    } catch (err) {
      window.alert(err?.message || "Génération groupée impossible.");
    } finally {
      setBatchRunning(false);
    }
  };

  const onAction = async (actionId, item) => {
    if (actionId === "edit") openEdit(item);
    if (actionId === "emettre") emettre(item);
    if (actionId === "delete") {
      if (!window.confirm(`Supprimer l'abonnement « ${item.libelle} » ?`)) return;
      try {
        await deleteAbonnement(item.id);
        reload();
      } catch (err) {
        window.alert(err?.message || "Suppression impossible.");
      }
    }
  };

  return (
    <div className="list-invoices-page">
      <div className="list-invoices-page__header-block">
        <Breadcrumb
          items={[
            { label: "Gestions factures", href: "/admin/gestion-factures/factures/gerer" },
            { label: "Abonnement", active: true },
          ]}
        />
        <div className="list-invoices-page__toolbar">
          <h1 className="list-invoices-page__title list-page-header__title-row">
            <span className="list-page-header__title-text">
              {view === "form" ? (draft.id ? "Modifier l'abonnement" : "Nouvel abonnement") : "Abonnements"}
            </span>
            {view === "list" ? (
              <RhListFilterToggle
                open={filtersOpen}
                onToggle={() => setFiltersOpen((open) => !open)}
                controlsId="abonnements-filters"
                activeCount={activeFilters}
              />
            ) : null}
          </h1>
          {view === "list" ? (
            <div className="list-invoices-page__actions">
              {dueCount > 0 && !USE_MOCK_JSON ? (
                <button
                  type="button"
                  className="btn-outline"
                  disabled={batchRunning}
                  onClick={handleGenererEcheances}
                >
                  {batchRunning ? "Émission…" : `Émettre les échéances dues (${dueCount})`}
                </button>
              ) : null}
              <button type="button" className="btn-primary" onClick={openCreate}>
                <PlusIcon />
                <span>Nouvel abonnement</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {view === "form" ? (
        <form className="abo-form" onSubmit={save}>
          {error ? <p style={{ margin: 0, color: "#9f2d1c" }}>{error}</p> : null}
          <label>
            Client
            <select
              className="crm-select"
              value={draft.clientId}
              onChange={(event) => setDraft((current) => ({ ...current, clientId: event.target.value }))}
              required={!draft.id}
            >
              <option value="">Choisir</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>{client.nom}</option>
              ))}
            </select>
          </label>
          <label>
            Intitulé
            <input
              className="crm-input"
              value={draft.libelle}
              onChange={(event) => setDraft((current) => ({ ...current, libelle: event.target.value }))}
              placeholder="Maintenance mensuelle, licence, forfait…"
              required
            />
          </label>
          <label>
            Montant HT
            <input
              className="crm-input"
              value={draft.montant}
              onChange={(event) => setDraft((current) => ({ ...current, montant: event.target.value }))}
              placeholder="150 000"
              required
            />
          </label>
          <label>
            TVA (%)
            <input
              className="crm-input"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={draft.tva}
              onChange={(event) => setDraft((current) => ({ ...current, tva: event.target.value }))}
            />
          </label>
          <label>
            Périodicité
            <select
              className="crm-select"
              value={draft.periodicite}
              onChange={(event) => setDraft((current) => ({ ...current, periodicite: event.target.value }))}
            >
              <option>Mensuel</option>
              <option>Trimestriel</option>
              <option>Annuel</option>
            </select>
          </label>
          <label>
            Début
            <input
              className="crm-input"
              type="date"
              value={draft.dateDebut}
              onChange={(event) => setDraft((current) => ({ ...current, dateDebut: event.target.value }))}
              required
            />
          </label>
          <label>
            Prochaine échéance
            <input
              className="crm-input"
              type="date"
              value={draft.prochaineEcheance}
              onChange={(event) => setDraft((current) => ({ ...current, prochaineEcheance: event.target.value }))}
            />
          </label>
          <label>
            Statut
            <select
              className="crm-select"
              value={draft.statut}
              onChange={(event) => setDraft((current) => ({ ...current, statut: event.target.value }))}
            >
              <option>Actif</option>
              <option>Suspendu</option>
              <option>Résilié</option>
            </select>
          </label>
          <div className="abo-form__actions">
            <button type="button" className="btn-outline" onClick={() => setView("list")}>
              Annuler
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      ) : (
        <>
          {filtersOpen ? (
            <div id="abonnements-filters" className="rh-list-filters">
              <label className="rh-list-filter rh-list-filter--search">
                <span>Recherche</span>
                <input
                  type="search"
                  className="crm-input"
                  value={recherche}
                  onChange={(event) => setRecherche(event.target.value)}
                  placeholder="Client, intitulé…"
                />
              </label>
              <label className="rh-list-filter">
                <span>Statut</span>
                <select
                  className="crm-select"
                  value={filtreStatut}
                  onChange={(event) => setFiltreStatut(event.target.value)}
                >
                  <option value="">Tous les statuts</option>
                  <option value="Actif">Actif</option>
                  <option value="Suspendu">Suspendu</option>
                  <option value="Résilié">Résilié</option>
                </select>
              </label>
              <label className="rh-list-filter">
                <span>Période</span>
                <select
                  className="crm-select"
                  value={filtrePeriode}
                  onChange={(event) => setFiltrePeriode(event.target.value)}
                >
                  <option value="">Toutes</option>
                  <option value="Mensuel">Mensuel</option>
                  <option value="Trimestriel">Trimestriel</option>
                  <option value="Annuel">Annuel</option>
                </select>
              </label>
              <div className="rh-list-filter-reset">
                <button type="button" className="btn-outline" onClick={resetFilters} disabled={!activeFilters}>
                  Réinitialiser
                </button>
              </div>
            </div>
          ) : null}
          {loading ? <ListSkeleton label="Chargement des abonnements…" /> : null}
          {!loading && filtered.length === 0 ? (
            <EmptyState
              icon="repeat"
              filtered={items.length > 0}
              onResetFilters={resetFilters}
              title="Aucun abonnement"
              hint="Facturez automatiquement vos clients réguliers : chaque abonnement actif arrivé à échéance génère sa facture (mensuelle, trimestrielle ou annuelle)."
              actions={
                <button type="button" className="btn-primary" onClick={openCreate}>
                  <PlusIcon />
                  <span>Nouvel abonnement</span>
                </button>
              }
            />
          ) : null}
          {!loading && filtered.length ? (
            <Table
              headers={HEADERS}
              data={filtered}
              renderRow={(item) => (
                <>
                  <td className="ui-table-td">{item.client}</td>
                  <td className="ui-table-td">
                    {item.libelle}
                    {Number(item.facturesEmises) > 0 ? (
                      <span className="list-invoices-solde">
                        {item.facturesEmises} facture{item.facturesEmises > 1 ? "s" : ""} émise{item.facturesEmises > 1 ? "s" : ""}
                      </span>
                    ) : null}
                  </td>
                  <td className="ui-table-td">
                    {item.montant} {item.devise || ""}
                    {item.tva ? (
                      <span className="list-invoices-solde">TVA {item.tva}%</span>
                    ) : null}
                  </td>
                  <td className="ui-table-td">{item.periodicite}</td>
                  <td className="ui-table-td">
                    {formatDate(item.prochaineEcheance)}
                    {isDue(item) ? (
                      <span className="list-invoices-solde list-invoices-solde--overdue">
                        Échéance due
                      </span>
                    ) : null}
                  </td>
                  <td className="ui-table-td">
                    <Badge variant={STATUT_VARIANT[item.statut] || "default"} size="md">
                      {item.statut}
                    </Badge>
                  </td>
                  <td className="ui-table-td ui-table-cell--center">
                    <ActionsDropdown
                      actions={[
                        { id: "edit", label: "Modifier" },
                        ...(item.statut === "Actif"
                          ? [{ id: "emettre", label: "Émettre la facture" }]
                          : []),
                        { id: "delete", label: "Supprimer", variant: "danger" },
                      ]}
                      item={item}
                      onAction={onAction}
                      align="right"
                    />
                  </td>
                </>
              )}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
