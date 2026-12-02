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
import GroupeItemModal from "./GroupeItemModal";
import {
  getClientGroupsListRows,
  createGroup,
  updateGroup,
  deleteGroup,
  toggleGroupStatus,
  importGroups,
  GROUPS_UPDATED_EVENT,
} from "../../services/crmClientGroupsService";
import { CLIENTS_UPDATED_EVENT } from "../../services/unifiedClientRegistry";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import "../../styles/produits.css";

export default function GroupesClients() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) list = list.filter((g) => g.name?.toLowerCase().includes(q));
    if (filtreStatut) list = list.filter((g) => g.status === filtreStatut);
    return list;
  }, [items, recherche, filtreStatut]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut]);

  const selected = useMemo(
    () => items.find((g) => g.id === selectedId) || null,
    [items, selectedId],
  );

  const reloadGroups = useCallback(() => {
    getClientGroupsListRows()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    reloadGroups();
    const onUpd = () => reloadGroups();
    window.addEventListener(CLIENTS_UPDATED_EVENT, onUpd);
    window.addEventListener(GROUPS_UPDATED_EVENT, onUpd);
    return () => {
      window.removeEventListener(CLIENTS_UPDATED_EVENT, onUpd);
      window.removeEventListener(GROUPS_UPDATED_EVENT, onUpd);
    };
  }, [reloadGroups]);

  const handleSaveGroup = async (payload) => {
    try {
      if (editing) {
        await updateGroup(editing.id, payload);
      } else {
        await createGroup(payload);
      }
      setCreating(false);
      setEditing(null);
      reloadGroups();
    } catch (e) {
      window.alert(e?.message || "Impossible d'enregistrer le groupe.");
    }
  };

  const handleImport = async (rows) => {
    if (!rows || !rows.length) return;
    try {
      await importGroups(rows);
      reloadGroups();
    } catch (e) {
      window.alert(e?.message || "Impossible d'importer les groupes.");
    }
  };

  const columns = useMemo(
    () => [
      { key: "name", header: "Nom", render: (row) => row.name },
      {
        key: "clientCount",
        header: "Nombre de clients",
        render: (row) => row.clientCount ?? 0,
      },
      {
        key: "status",
        header: "Statut",
        render: (row) => (
          <StatusPill status={row.status} inactiveTone="neutral" />
        ),
      },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        headerClassName: "categories-col-actions",
        cellClassName: "categories-col-actions",
        render: (row) => (
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <RowActionsMenu
              open={menuOpenId === row.id}
              onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
              items={[
                { key: "view", label: "Voir détails", icon: "eye" },
                {
                  key: "status",
                  label: row.status === "Actif" ? "Désactiver" : "Activer",
                  icon: "refresh",
                },
                { key: "edit", label: "Modifier", icon: "edit" },
                {
                  key: "delete",
                  label: "Supprimer",
                  icon: "trash",
                  danger: true,
                },
              ]}
              onAction={(key) => {
                setMenuOpenId(null);
                if (key === "delete") {
                  setSelectedId(row.id);
                  setDeleteOpen(true);
                  return;
                }
                if (key === "view") {
                  navigate(`/admin/crm/groupes/${row.id}`);
                  return;
                }
                if (key === "status") {
                  toggleGroupStatus(row.id)
                    .then(() => reloadGroups())
                    .catch((e) =>
                      window.alert(e?.message || "Statut impossible à changer."),
                    );
                  return;
                }
                if (key === "edit") {
                  setEditing(row);
                }
              }}
            />
          </div>
        ),
      },
    ],
    [menuOpenId, navigate, reloadGroups],
  );

  return (
    <div className="crm-page-body">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={async () => {
          if (selectedId != null) {
            try {
              await deleteGroup(selectedId);
              setSuccessOpen(true);
              reloadGroups();
            } catch (e) {
              window.alert(e?.message || "Impossible de supprimer le groupe.");
            }
          }
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        ariaLabel="Supprimer le groupe"
        subjectType="groupe"
        message={
          selected
            ? `Supprimer « ${selected.name} » ? Les clients rattachés ne seront pas supprimés, mais perdront ce groupe.`
            : "Cette action est irréversible."
        }
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Suppression réussie"
      />

      <GroupeItemModal
        open={creating || Boolean(editing)}
        title={editing ? "Modifier le groupe" : "Nouveau groupe"}
        initial={editing || { status: "Actif" }}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSave={handleSaveGroup}
      />

      <ListPageHeader
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "CRM", to: "/admin/crm/clients" },
              { label: "Listes des groupes", current: true },
            ]}
          />
        }
        title="Liste des groupes clients"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="crm-groupes-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered}
              filename="groupes-clients-export.csv"
              fields={["id", "name", "slug", "clientCount", "status"]}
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
              onClick={() => setCreating(true)}
            >
              <PlusIcon />
              <span> Nouveau groupe </span>
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="crm-groupes-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom du groupe…"
            />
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
            </select>
          </label>
          <div className="rh-list-filter-reset">
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setRecherche("");
                setFiltreStatut("");
              }}
            >
              Réinitialiser
            </button>
          </div>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="pp-empty-state" style={{ marginTop: 12 }}>
          <p>Aucun groupe de clients.</p>
          <p className="pp-empty-state__hint">
            Créez un groupe pour organiser vos clients.
          </p>
        </div>
      ) : (
        <ZebraDataTable
          columns={columns}
          rows={paginated}
          getRowKey={(row) => row.id}
        />
      )}

      <div style={{ marginTop: 14 }}>
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} groupes`
          }
        />
      </div>
    </div>
  );
}
