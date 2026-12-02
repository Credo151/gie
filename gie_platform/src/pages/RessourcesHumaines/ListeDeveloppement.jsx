import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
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
  deleteFormation,
  getFormations,
} from "../../services/formationsService";
import { buildFormationsListTableColumns } from "./formationsListTableColumns";

export default function ListeDeveloppement() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreType, setFiltreType] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const reload = useCallback(() => {
    getFormations()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const location = useLocation();
  useEffect(() => {
    if (location?.state?.reload) {
      const modifiedId = location.state.modifiedId;
      reload();
      if (modifiedId != null) {
        setHighlightedId(modifiedId);
        setTimeout(() => setHighlightedId(null), 4000);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location, reload, navigate]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut, filtreType]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) =>
          e.titre?.toLowerCase().includes(q) ||
          e.formateur?.toLowerCase().includes(q) ||
          e.departement?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) {
      list = list.filter((e) => e.statut === filtreStatut);
    }
    if (filtreType) {
      list = list.filter((e) => e.type === filtreType);
    }
    return list;
  }, [items, recherche, filtreStatut, filtreType]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  const selected = useMemo(
    () => items.find((e) => e.id === selectedId) || null,
    [items, selectedId],
  );

  const handleImport = async (rows) => {
    if (!rows?.length) return;
    const baseId = items.reduce((max, e) => Math.max(max, e.id), 0);
    const imported = rows.map((r, i) => ({
      id: baseId + i + 1,
      titre: r.titre || r["Titre de la formation"] || "Import",
      type: r.type || r["Type"] || "Interne",
      departement: r.departement || r["Département"] || "—",
      employesConcernes: r.employesConcernes || r["Employés concernés"] || 0,
      formateur: r.formateur || r["Formateur"] || "—",
      dates: r.dates || r["Dates"] || "—",
      statut: r.statut || r["Statut"] || "À venir",
    }));
    setItems((prev) => [...prev, ...imported]);
    setPage(Math.max(1, Math.ceil((items.length + imported.length) / perPage)));
  };

  const columns = useMemo(
    () =>
      buildFormationsListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate,
        onDeleteRow: (row) => {
          setSelectedId(row.id);
          setDeleteOpen(true);
        },
      }),
    [menuOpenId, navigate],
  );

  return (
    <div className="rh-liste-developpement">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={() => {
          if (selectedId != null) {
            deleteFormation(selectedId);
            setItems((prev) => prev.filter((e) => e.id !== selectedId));
            setSuccessOpen(true);
          }
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        ariaLabel="Supprimer la formation"
        subjectType="formation"
        message={
          selected
            ? `Supprimer la formation "${selected.titre}" ? Cette action est irréversible.`
            : "Cette action est irréversible. Confirmez-vous la suppression ?"
        }
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Suppression réussie"
      />

      <ListPageHeader
        className="rh-liste-developpement-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Ressources Humaines",
                to: "/admin/rh/tableau-de-bord",
              },
              { label: "Développement", current: true },
            ]}
          />
        }
        title="Suivi des formations"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="rh-developpement-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered}
              filename="formations-export.csv"
              fields={[
                "titre",
                "type",
                "departement",
                "employesConcernes",
                "formateur",
                "dates",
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
                navigate("/admin/rh/developpement/nouveau")
              }
            >
              <PlusIcon />
              <span> Nouvelle formation </span>
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="rh-developpement-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Titre, formateur, département…"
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
              <option value="Interne">Interne</option>
              <option value="Externe">Externe</option>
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
              <option value="À venir">À venir</option>
              <option value="En cours">En cours</option>
              <option value="Terminé">Terminé</option>
            </select>
          </label>
          <div className="rh-list-filter-reset">
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setRecherche("");
                setFiltreStatut("");
                setFiltreType("");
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
        highlightedId={highlightedId}
      />

      <div className="rh-liste-developpement__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} formations`
          }
        />
      </div>
    </div>
  );
}
