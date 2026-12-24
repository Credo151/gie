import React, { useCallback, useEffect, useMemo, useState } from "react";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import Badge from "../../components/ui/Badge";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import SurfaceModal from "../../components/ui/SurfaceModal";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import EmptyState, { ListSkeleton } from "../../components/ui/EmptyState";
import {
  listTickets,
  createTicket,
  updateTicket,
  deleteTicket,
  TICKETS_UPDATED_EVENT,
} from "../../services/supportTicketsService";
import { mergeAllClientsForInvoice } from "../../services/unifiedClientRegistry";
import "../../styles/produits.css";

const STATUS_VARIANT = {
  Ouvert: "warning",
  "En cours": "info",
  Résolu: "success",
  Fermé: "default",
};

const PRIORITY_VARIANT = {
  Basse: "default",
  Normale: "default",
  Haute: "warning",
  Urgente: "error",
};

const EMPTY_FORM = {
  subject: "",
  description: "",
  clientId: "",
  status: "Ouvert",
  priority: "Normale",
  assignee: "",
};

export default function TicketsAssistance() {
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtrePriorite, setFiltrePriorite] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [successOpen, setSuccessOpen] = useState(false);

  const reload = useCallback(() => {
    listTickets()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
    mergeAllClientsForInvoice()
      .then((list) => setClients(Array.isArray(list) ? list : []))
      .catch(() => setClients([]));
    const onUpd = () => reload();
    window.addEventListener(TICKETS_UPDATED_EVENT, onUpd);
    return () => window.removeEventListener(TICKETS_UPDATED_EVENT, onUpd);
  }, [reload]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          String(t.subject || "").toLowerCase().includes(q) ||
          String(t.clientName || "").toLowerCase().includes(q) ||
          String(t.assignee || "").toLowerCase().includes(q),
      );
    }
    if (filtreStatut) list = list.filter((t) => t.status === filtreStatut);
    if (filtrePriorite) list = list.filter((t) => t.priority === filtrePriorite);
    return list;
  }, [items, recherche, filtreStatut, filtrePriorite]);

  const activeFilters = [recherche.trim(), filtreStatut, filtrePriorite].filter(Boolean).length;
  const resetFilters = () => {
    setRecherche("");
    setFiltreStatut("");
    setFiltrePriorite("");
  };

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut, filtrePriorite]);

  const selected = useMemo(
    () => items.find((t) => String(t.id) === String(selectedId)) || null,
    [items, selectedId],
  );

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      subject: row.subject || "",
      description: row.description || "",
      clientId: row.clientId != null ? String(row.clientId) : "",
      status: row.status || "Ouvert",
      priority: row.priority || "Normale",
      assignee: row.assignee || "",
    });
    setFormError("");
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const subject = String(form.subject || "").trim();
    if (!subject) {
      setFormError("Le sujet est requis.");
      return;
    }
    const client = clients.find((c) => String(c.id) === String(form.clientId));
    const payload = {
      subject,
      description: String(form.description || "").trim(),
      clientId: form.clientId ? Number(form.clientId) : null,
      clientName: client?.nom || "",
      status: form.status,
      priority: form.priority,
      assignee: String(form.assignee || "").trim(),
    };
    setSaving(true);
    setFormError("");
    try {
      if (editing) await updateTicket(editing.id, payload);
      else await createTicket(payload);
      setFormOpen(false);
      setSuccessOpen(true);
      reload();
    } catch (err) {
      setFormError(err?.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: "id",
        header: "N°",
        render: (row) => `#${String(row.id).padStart(4, "0")}`,
      },
      { key: "subject", header: "Sujet", render: (row) => row.subject },
      {
        key: "client",
        header: "Client",
        render: (row) => row.clientName || "—",
      },
      {
        key: "priority",
        header: "Priorité",
        render: (row) => (
          <Badge variant={PRIORITY_VARIANT[row.priority] || "default"} size="md">
            {row.priority}
          </Badge>
        ),
      },
      {
        key: "status",
        header: "Statut",
        render: (row) => (
          <Badge variant={STATUS_VARIANT[row.status] || "default"} size="md">
            {row.status}
          </Badge>
        ),
      },
      {
        key: "assignee",
        header: "Assigné à",
        render: (row) => row.assignee || "—",
      },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        headerClassName: "categories-col-actions",
        cellClassName: "categories-col-actions",
        render: (row) => (
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <RowActionsMenu
              variant="crm"
              open={menuOpenId === row.id}
              onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
              items={[
                { key: "edit", label: "Modifier", icon: "edit" },
                { key: "progress", label: "Passer En cours", icon: "edit" },
                { key: "resolve", label: "Marquer Résolu", icon: "eye" },
                { key: "delete", label: "Supprimer", icon: "trash", danger: true },
              ]}
              onAction={async (key) => {
                setMenuOpenId(null);
                if (key === "edit") {
                  openEdit(row);
                  return;
                }
                if (key === "progress") {
                  try {
                    await updateTicket(row.id, { ...row, status: "En cours" });
                    reload();
                  } catch (err) {
                    window.alert(err?.message || "Mise à jour impossible.");
                  }
                  return;
                }
                if (key === "resolve") {
                  try {
                    await updateTicket(row.id, { ...row, status: "Résolu" });
                    reload();
                  } catch (err) {
                    window.alert(err?.message || "Mise à jour impossible.");
                  }
                  return;
                }
                if (key === "delete") {
                  setSelectedId(row.id);
                  setDeleteOpen(true);
                }
              }}
            />
          </div>
        ),
      },
    ],
    [menuOpenId, reload],
  );

  return (
    <div className="crm-page-body crm-liste-clients">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={async () => {
          if (selectedId != null) {
            try {
              await deleteTicket(selectedId);
              setSuccessOpen(true);
              reload();
            } catch (e) {
              window.alert(e?.message || "Suppression impossible.");
            }
          }
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        ariaLabel="Supprimer le ticket"
        subjectType="ticket"
        message={
          selected
            ? `Supprimer le ticket « ${selected.subject} » ?`
            : "Cette action est irréversible."
        }
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Opération réussie"
      />

      <SurfaceModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        ariaLabel={editing ? "Modifier le ticket" : "Nouveau ticket"}
      >
        <div className="products-modal-header">
          <h3 className="products-modal-title">
            {editing ? "Modifier le ticket" : "Nouveau ticket d'assistance"}
          </h3>
          <button
            type="button"
            className="products-modal-close"
            onClick={() => setFormOpen(false)}
            aria-label="Fermer"
          >
            ✕
          </button>
        </div>
        <form className="product-edit-form" onSubmit={handleSave}>
          <div className="product-edit-fields">
            <label className="product-edit-field product-edit-field--full">
              <span>Sujet</span>
              <input
                value={form.subject}
                onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                required
                autoFocus
              />
            </label>
            <label className="product-edit-field product-edit-field--full">
              <span>Description</span>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              />
            </label>
            <label className="product-edit-field">
              <span>Client</span>
              <select
                className="crm-select"
                value={form.clientId}
                onChange={(e) => setForm((p) => ({ ...p, clientId: e.target.value }))}
              >
                <option value="">— Aucun —</option>
                {clients.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </label>
            <label className="product-edit-field">
              <span>Priorité</span>
              <select
                className="crm-select"
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
              >
                <option value="Basse">Basse</option>
                <option value="Normale">Normale</option>
                <option value="Haute">Haute</option>
                <option value="Urgente">Urgente</option>
              </select>
            </label>
            <label className="product-edit-field">
              <span>Statut</span>
              <select
                className="crm-select"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="Ouvert">Ouvert</option>
                <option value="En cours">En cours</option>
                <option value="Résolu">Résolu</option>
                <option value="Fermé">Fermé</option>
              </select>
            </label>
            <label className="product-edit-field">
              <span>Assigné à</span>
              <input
                value={form.assignee}
                onChange={(e) => setForm((p) => ({ ...p, assignee: e.target.value }))}
                placeholder="Ex. Support N1"
              />
            </label>
          </div>
          {formError ? (
            <p className="admin-feedback" style={{ color: "#ed3c14" }}>
              {formError}
            </p>
          ) : null}
          <div className="product-edit-actions">
            <button type="button" className="btn-outline" onClick={() => setFormOpen(false)}>
              Annuler
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </SurfaceModal>

      <ListPageHeader
        className="crm-liste-clients-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "CRM", to: "/admin/crm/clients" },
              { label: "Tickets d'assistance", current: true },
            ]}
          />
        }
        title="Tickets d'assistance"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="crm-tickets-filters"
            activeCount={activeFilters}
          />
        }
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <PlusIcon />
            <span> Nouveau ticket </span>
          </button>
        }
      />

      {filtersOpen ? (
        <div id="crm-tickets-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Sujet, client, assigné…"
            />
          </label>
          <label className="rh-list-filter">
            <span>Statut</span>
            <select
              className="crm-select"
              value={filtreStatut}
              onChange={(e) => setFiltreStatut(e.target.value)}
            >
              <option value="">Tous</option>
              <option value="Ouvert">Ouvert</option>
              <option value="En cours">En cours</option>
              <option value="Résolu">Résolu</option>
              <option value="Fermé">Fermé</option>
            </select>
          </label>
          <label className="rh-list-filter">
            <span>Priorité</span>
            <select
              className="crm-select"
              value={filtrePriorite}
              onChange={(e) => setFiltrePriorite(e.target.value)}
            >
              <option value="">Toutes</option>
              <option value="Basse">Basse</option>
              <option value="Normale">Normale</option>
              <option value="Haute">Haute</option>
              <option value="Urgente">Urgente</option>
            </select>
          </label>
          <div className="rh-list-filter-reset">
            <button type="button" className="btn-outline" onClick={resetFilters} disabled={!activeFilters}>
              Réinitialiser
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <ListSkeleton />
      ) : filtered.length ? (
        <>
          <ZebraDataTable columns={columns} rows={paginated} getRowKey={(r) => r.id} />
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={filtered.length}
            perPage={perPage}
            onPageChange={setPage}
            formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} tickets`}
          />
        </>
      ) : (
        <EmptyState
          icon="ticket"
          filtered={items.length > 0}
          onResetFilters={resetFilters}
          title="Aucun ticket d'assistance"
          hint="Les demandes de vos clients apparaîtront ici. Créez un ticket pour suivre une demande de son ouverture à sa résolution."
          actions={
            <button type="button" className="btn-primary" onClick={openCreate}>
              <PlusIcon />
              <span>Nouveau ticket</span>
            </button>
          }
        />
      )}
    </div>
  );
}
