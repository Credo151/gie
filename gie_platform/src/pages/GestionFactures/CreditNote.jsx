import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Table, Badge } from "../../components/ui";
import Breadcrumb from "../../components/navigation/Breadcrumb";
import { ActionsDropdown } from "../../components/OptionAction";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import TablePagination from "../../components/ui/TablePagination";
import EmptyState, { ListSkeleton } from "../../components/ui/EmptyState";
import PlusIcon from "../../components/icons/PlusIcon";
import { deleteNoteCredit, getNotesCredit } from "../../services/noteCreditService";
import "./Factures/list-invoices.css";

const HEADERS = [
  { key: "numero", label: "N°", align: "left" },
  { key: "date", label: "Date", align: "left" },
  { key: "client", label: "Client", align: "left" },
  { key: "facture", label: "Facture", align: "left" },
  { key: "total", label: "Montant", align: "left" },
  { key: "statut", label: "Statut", align: "left", width: "110px" },
  { key: "actions", label: "Actions", align: "center", width: "80px" },
];

const ACTIONS = [
  { id: "ouvrir", label: "Ouvrir" },
  { id: "supprimer", label: "Supprimer", variant: "danger" },
];

function formatDate(value) {
  if (!value) return "—";
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!iso) return value;
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export default function CreditNote() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [dateDu, setDateDu] = useState("");
  const [dateAu, setDateAu] = useState("");
  const [page, setPage] = useState(1);
  const perPage = 10;

  const reload = () => {
    getNotesCredit()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reload();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [recherche, dateDu, dateAu]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter((note) =>
        [note.numero, note.client, note.factureNumero, note.motif]
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    }
    if (dateDu) list = list.filter((note) => String(note.date || "") >= dateDu);
    if (dateAu) list = list.filter((note) => String(note.date || "") <= dateAu);
    return list;
  }, [items, recherche, dateDu, dateAu]);

  const activeFilters = [recherche.trim(), dateDu, dateAu].filter(Boolean).length;
  const resetFilters = () => {
    setRecherche("");
    setDateDu("");
    setDateAu("");
  };
  const openCreate = () => navigate("/admin/gestion-factures/note-credit/nouvelle");

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = filtered.slice((page - 1) * perPage, page * perPage);

  const onAction = async (actionId, note) => {
    if (actionId === "ouvrir") {
      navigate(`/admin/gestion-factures/note-credit/${note.id}`);
      return;
    }
    if (actionId === "supprimer") {
      if (!window.confirm(`Supprimer la note ${note.numero} ? Le solde de la facture sera recalculé.`)) return;
      try {
        await deleteNoteCredit(note.id);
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
            { label: "Note de crédit", active: true },
          ]}
        />
        <div className="list-invoices-page__toolbar">
          <h1 className="list-invoices-page__title list-page-header__title-row">
            <span className="list-page-header__title-text">Notes de crédit</span>
            <RhListFilterToggle
              open={filtersOpen}
              onToggle={() => setFiltersOpen((open) => !open)}
              controlsId="notes-credit-filters"
              activeCount={activeFilters}
            />
          </h1>
          <div className="list-invoices-page__actions">
            <button type="button" className="btn-primary" onClick={openCreate}>
              <PlusIcon />
              <span>Nouvelle note</span>
            </button>
          </div>
        </div>
      </div>

      {filtersOpen ? (
        <div id="notes-credit-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(event) => setRecherche(event.target.value)}
              placeholder="N°, client, facture…"
            />
          </label>
          <label className="rh-list-filter">
            <span>Du</span>
            <input
              type="date"
              className="crm-input"
              value={dateDu}
              max={dateAu || undefined}
              onChange={(event) => setDateDu(event.target.value)}
            />
          </label>
          <label className="rh-list-filter">
            <span>Au</span>
            <input
              type="date"
              className="crm-input"
              value={dateAu}
              min={dateDu || undefined}
              onChange={(event) => setDateAu(event.target.value)}
            />
          </label>
          <div className="rh-list-filter-reset">
            <button type="button" className="btn-outline" onClick={resetFilters} disabled={!activeFilters}>
              Réinitialiser
            </button>
          </div>
        </div>
      ) : null}

      {loading ? <ListSkeleton label="Chargement des notes de crédit…" /> : null}
      {!loading && filtered.length === 0 ? (
        <EmptyState
          icon="credit-note"
          filtered={items.length > 0}
          onResetFilters={resetFilters}
          title="Aucune note de crédit"
          hint="Une note de crédit annule tout ou partie d'une facture (retour, remise, erreur). Le solde de la facture liée est recalculé automatiquement."
          actions={
            <button type="button" className="btn-primary" onClick={openCreate}>
              <PlusIcon />
              <span>Nouvelle note</span>
            </button>
          }
        />
      ) : null}

      {!loading && filtered.length ? (
        <>
          <Table
            headers={HEADERS}
            data={paginated}
            renderRow={(item) => (
              <>
                <td className="ui-table-td">{item.numero}</td>
                <td className="ui-table-td">{formatDate(item.date)}</td>
                <td className="ui-table-td">{item.client}</td>
                <td className="ui-table-td">{item.factureNumero || "—"}</td>
                <td className="ui-table-td">{item.total}</td>
                <td className="ui-table-td">
                  <Badge variant="success" size="md">{item.statut || "Émise"}</Badge>
                </td>
                <td className="ui-table-td ui-table-cell--center">
                  <ActionsDropdown actions={ACTIONS} item={item} onAction={onAction} align="right" />
                </td>
              </>
            )}
          />
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={filtered.length}
            perPage={perPage}
            onPageChange={setPage}
            formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} notes`}
          />
        </>
      ) : null}
    </div>
  );
}
