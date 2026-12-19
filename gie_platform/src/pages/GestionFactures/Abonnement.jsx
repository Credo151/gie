import React, { useEffect, useMemo, useState } from "react";
import { Badge, Table } from "../../components/ui";
import Breadcrumb from "../../components/navigation/Breadcrumb";
import { ActionsDropdown } from "../../components/OptionAction";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import { getClients } from "../../services/clientService";
import { createFacture } from "../../services/factureService";
import { getDefaultTaxRate, getFiscalConfig } from "../../services/fiscalConfigService";
import {
  createAbonnement,
  deleteAbonnement,
  getAbonnements,
  updateAbonnement,
} from "../../services/abonnementService";
import "./Factures/list-invoices.css";
import "./abonnement.css";

const HEADERS = [
  { key: "client", label: "Client", align: "left" },
  { key: "libelle", label: "Intitulé", align: "left" },
  { key: "montant", label: "Montant", align: "left" },
  { key: "periodicite", label: "Période", align: "left" },
  { key: "echeance", label: "Prochaine échéance", align: "left" },
  { key: "statut", label: "Statut", align: "left", width: "110px" },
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
  periodicite: "Mensuel",
  dateDebut: "",
  prochaineEcheance: "",
  statut: "Actif",
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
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

export default function Abonnement() {
  const [view, setView] = useState("list");
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState("");

  const reload = () => {
    setLoading(true);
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
    const q = recherche.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.client, item.libelle, item.periodicite].join(" ").toLowerCase().includes(q),
    );
  }, [items, recherche]);

  const openCreate = () => {
    const today = todayIso();
    setDraft({ ...EMPTY, dateDebut: today, prochaineEcheance: today });
    setError("");
    setView("form");
  };

  const openEdit = (item) => {
    setDraft({
      id: item.id,
      clientId: item.clientId ?? "",
      libelle: item.libelle || "",
      montant: item.montant || "",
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
      const facture = await createFacture({
        nom: `Abonnement ${item.libelle}`,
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
            tva: getDefaultTaxRate(),
          },
        ],
      });
      const prochaine = shiftDate(item.prochaineEcheance || item.dateDebut, item.periodicite);
      await updateAbonnement(item.id, { prochaineEcheance: prochaine });
      window.alert(`Facture ${facture.facture || ""} créée. Prochaine échéance : ${formatDate(prochaine)}.`);
      reload();
    } catch (err) {
      window.alert(err?.message || "Impossible d'émettre la facture.");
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
              />
            ) : null}
          </h1>
          {view === "list" ? (
            <div className="list-invoices-page__actions">
              <button type="button" className="btn-primary" onClick={openCreate}>
                Nouvel abonnement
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
              required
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
            Montant
            <input
              className="crm-input"
              value={draft.montant}
              onChange={(event) => setDraft((current) => ({ ...current, montant: event.target.value }))}
              placeholder="150 000"
              required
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
            </div>
          ) : null}
          {loading ? <p>Chargement…</p> : null}
          {!loading && filtered.length === 0 ? (
            <p>Aucun abonnement. Un abonnement actif peut émettre la facture de l'échéance en cours.</p>
          ) : null}
          {filtered.length ? (
            <Table
              headers={HEADERS}
              data={filtered}
              renderRow={(item) => (
                <>
                  <td className="ui-table-td">{item.client}</td>
                  <td className="ui-table-td">{item.libelle}</td>
                  <td className="ui-table-td">
                    {item.montant} {item.devise || ""}
                  </td>
                  <td className="ui-table-td">{item.periodicite}</td>
                  <td className="ui-table-td">{formatDate(item.prochaineEcheance)}</td>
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
