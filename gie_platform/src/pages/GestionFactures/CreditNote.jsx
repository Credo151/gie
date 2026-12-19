import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Table, Badge } from "../../components/ui";
import Breadcrumb from "../../components/navigation/Breadcrumb";
import { ActionsDropdown } from "../../components/OptionAction";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import TablePagination from "../../components/ui/TablePagination";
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
  const [page, setPage] = useState(1);
  const perPage = 10;

  const reload = () => {
    setLoading(true);
    getNotesCredit()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reload();
  }, []);

  const filtered = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return items;
    return items.filter((note) =>
      [note.numero, note.client, note.factureNumero, note.motif]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [items, recherche]);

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
            />
          </h1>
          <div className="list-invoices-page__actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/admin/gestion-factures/note-credit/nouvelle")}
            >
              Nouvelle note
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
              onChange={(event) => {
                setRecherche(event.target.value);
                setPage(1);
              }}
              placeholder="N°, client, facture…"
            />
          </label>
        </div>
      ) : null}

      {loading ? <p>Chargement…</p> : null}
      {!loading && filtered.length === 0 ? (
        <p>Aucune note de crédit. Le bouton Nouvelle note ouvre une page à rédiger, avec aperçu avant enregistrement.</p>
      ) : null}

      {filtered.length ? (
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
