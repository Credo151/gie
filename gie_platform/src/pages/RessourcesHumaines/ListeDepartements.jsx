import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import {
  deleteDepartement,
  getDepartements,
  updateDepartement,
} from "../../services/departementsService";
import { buildDepartementsListTableColumns } from "./departementsListTableColumns";

export default function ListeDepartements() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const reload = useCallback(() => {
    getDepartements()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.nom?.toLowerCase().includes(q) ||
          d.code?.toLowerCase().includes(q) ||
          d.responsableName?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) {
      list = list.filter((d) => d.statut === filtreStatut);
    }
    return list;
  }, [items, recherche, filtreStatut]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  const selected = useMemo(
    () => items.find((d) => d.id === selectedId) || null,
    [items, selectedId],
  );

  const handleImport = async (rows) => {
    if (!rows?.length) return;
    const baseId = items.reduce(
      (max, d) => Math.max(max, Number(d.id) || 0),
      0,
    );
    const imported = rows.map((r, i) => ({
      id: baseId + i + 1,
      code:
        r.code ||
        r["Code département"] ||
        `DEPT-${String(baseId + i + 1).padStart(3, "0")}`,
      nom: r.nom || r["Nom du département"] || r.Nom || "Import",
      description: r.description || r.Description || "",
      responsableName: r.responsableName || r.Responsable || "—",
      statut: r.statut || r.Statut || "Actif",
      dateCreation: r.dateCreation || new Date().toISOString().slice(0, 10),
      budgetAnnuel: r.budgetAnnuel || r["Budget annuel"] || "",
    }));
    setItems((prev) => [...prev, ...imported]);
    setPage(Math.max(1, Math.ceil((items.length + imported.length) / perPage)));
  };

  const columns = useMemo(
    () =>
      buildDepartementsListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate,
        onDeleteRow: (row) => {
          setSelectedId(row.id);
          setDeleteOpen(true);
        },
        onToggleStatus: (row) => {
          const newStatus = row.statut === "Actif" ? "Inactif" : "Actif";
          updateDepartement(row.id, { statut: newStatus })
            .then((updated) => {
              setItems((prev) =>
                prev.map((item) =>
                  item.id === row.id
                    ? { ...item, statut: updated.statut }
                    : item,
                ),
              );
            })
            .catch(() => {
              window.alert("Impossible de mettre à jour le statut.");
            });
        },
      }),
    [menuOpenId, navigate],
  );

  return (
    <div className="rh-liste-departements">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={() => {
          if (selectedId != null) {
            deleteDepartement(selectedId)
              .then(() => {
                setItems((prev) => prev.filter((d) => d.id !== selectedId));
                setSuccessOpen(true);
              })
              .catch(() => {
                window.alert("Impossible de supprimer le département.");
              })
              .finally(() => {
                setDeleteOpen(false);
                setSelectedId(null);
              });
            return;
          }
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        ariaLabel="Supprimer le département"
        subjectType="departement"
        message={
          selected
            ? `Supprimer le département « ${selected.nom} » ? Cette action est irréversible.`
            : "Cette action est irréversible. Confirmez-vous la suppression ?"
        }
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Suppression réussie"
      />

      <ListPageHeader
        className="rh-liste-departements-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Ressource humaine",
                to: "/admin/rh/tableau-de-bord",
              },
              { label: "Départements", current: true },
            ]}
          />
        }
        title="Liste des départements"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="rh-departements-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered}
              filename="departements-export.csv"
              fields={[
                "code",
                "nom",
                "responsableName",
                "nbEmployes",
                "statut",
              ]}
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
              onClick={() =>
                navigate("/admin/rh/departements/nouveau")
              }
            >
              <PlusIcon />
              <span> Nouveau département </span>
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="rh-departements-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, code, responsable…"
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

      <ZebraDataTable
        columns={columns}
        rows={paginated}
        getRowKey={(row) => row.id}
      />

      <div className="rh-liste-departements__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} départements`
          }
        />
      </div>
    </div>
  );
}
