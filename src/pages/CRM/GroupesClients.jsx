import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import { SAMPLE_CLIENT_GROUPS } from "../../mocks/crmClientGroupsSample";
import { getClientGroupsListRows } from "../../services/crmClientGroupsService";
import { CLIENTS_UPDATED_EVENT } from "../../services/unifiedClientRegistry";

export default function GroupesClients() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const selected = useMemo(() => items.find((g) => g.id === selectedId) || null, [items, selectedId]);

  const reloadGroups = useCallback(() => {
    getClientGroupsListRows()
      .then(setItems)
      .catch(() => setItems(SAMPLE_CLIENT_GROUPS));
  }, []);

  useEffect(() => {
    reloadGroups();
    const onUpd = () => reloadGroups();
    window.addEventListener(CLIENTS_UPDATED_EVENT, onUpd);
    return () => window.removeEventListener(CLIENTS_UPDATED_EVENT, onUpd);
  }, [reloadGroups]);

  const toggleStatus = useCallback((row) => {
    setItems((prev) =>
      prev.map((g) =>
        g.id === row.id ? { ...g, status: g.status === "Actif" ? "Inactif" : "Actif" } : g
      )
    );
    setMenuOpenId(null);
  }, []);

  const handleImport = (rows) => {
    if (!rows || !rows.length) return;
    const parsed = rows.map((r, idx) => ({
      id: items.length + idx + 1,
      name: r.name || r.Nom || `Groupe ${idx + 1}`,
      clientCount: Number(r.clientCount || r["Nombre total du clients"] || 0),
      status: r.status || r.Statut || "Actif",
    }));
    setItems((s) => [...s, ...parsed]);
    setPage(Math.ceil((items.length + parsed.length) / perPage));
  };

  const columns = useMemo(
    () => [
      { key: "name", header: "Nom", render: (row) => row.name },
      {
        key: "clientCount",
        header: "Nombre total du clients",
        render: (row) => row.clientCount,
      },
      {
        key: "status",
        header: "Statut",
        render: (row) => <StatusPill status={row.status} inactiveTone="neutral" />,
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
              open={menuOpenId === row.id}
              onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
              items={[
                { key: "view", label: "Voir détails", icon: "eye" },
                { key: "status", label: "Changer le statut", icon: "refresh" },
                { key: "edit", label: "Modifier", icon: "edit" },
                { key: "mail", label: "Envoyez un mail", icon: "mail" },
                { key: "sms", label: "Envoyez un SMS", icon: "sms" },
                { key: "delete", label: "Supprimer", icon: "trash", danger: true },
              ]}
              onAction={(key) => {
                if (key === "delete") {
                  setSelectedId(row.id);
                  setDeleteOpen(true);
                  return;
                }
                if (key === "view") {
                  navigate(`/crm/groupes/${row.id}`);
                  return;
                }
                if (key === "status") {
                  toggleStatus(row);
                  return;
                }
                if (key === "edit") {
                  window.alert(`Édition groupe (à brancher) : ${row.name}`);
                  return;
                }
                if (key === "mail") {
                  window.alert("Envoi mail groupe (à brancher sur un modèle ou liste diffusion).");
                  return;
                }
                if (key === "sms") {
                  window.alert("Envoi SMS groupe (à brancher).");
                }
              }}
            />
          </div>
        ),
      },
    ],
    [menuOpenId, navigate, toggleStatus]
  );

  return (
    <div className="crm-page-body">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={() => {
          if (selectedId != null) {
            setItems((prev) => prev.filter((g) => g.id !== selectedId));
            setSuccessOpen(true);
          }
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        ariaLabel="Supprimer le groupe"
        subjectType="groupe"
        message={
          selected ? `Supprimer « ${selected.name} » ? Cette action est irréversible.` : "Cette action est irréversible."
        }
      />
      <SuccessFeedbackModal open={successOpen} onClose={() => setSuccessOpen(false)} ariaLabel="Suppression réussie" />

      <ListPageHeader
        breadcrumb={
          <BreadcrumbTrail
            items={[{ label: "CRM", to: "/crm/clients" }, { label: "Listes des groupes", current: true }]}
          />
        }
        title="Liste des groupes clients"
        actions={
          <>
            <ExporterButton
              data={items}
              filename="groupes-clients-export.csv"
              fields={["id", "name", "clientCount", "status"]}
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <ImporterButton onImport={handleImport} className="btn-outline">
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                window.alert("Formulaire « Nouveau groupe » : à brancher sur l’API.");
              }}
            >
              <PlusIcon />
              <span> Nouveau groupe </span>
            </button>
          </>
        }
      />

      <ZebraDataTable columns={columns} rows={paginated} getRowKey={(row) => row.id} />

      <div style={{ marginTop: 14 }}>
      <TablePagination
        page={page}
        pageCount={pageCount}
        totalItems={items.length}
        perPage={perPage}
        onPageChange={setPage}
        formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} groupes`}
      />
      </div>
    </div>
  );
}
