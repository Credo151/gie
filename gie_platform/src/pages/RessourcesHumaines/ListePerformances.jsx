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
  appendEvaluation,
  deleteEvaluation,
  evaluationFromForm,
  getEvaluations,
} from "../../services/evaluationsService";
import { buildPerformancesListTableColumns } from "./performancesListTableColumns";

export default function ListePerformances() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreDepartement, setFiltreDepartement] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const reload = useCallback(() => {
    getEvaluations()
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
  }, [recherche, filtreStatut, filtreDepartement]);

  const departements = useMemo(
    () =>
      [...new Set(items.map((e) => e.departement).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [items],
  );

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) =>
          e.employe?.toLowerCase().includes(q) ||
          e.campagne?.toLowerCase().includes(q) ||
          e.manager?.toLowerCase().includes(q) ||
          e.departement?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) {
      list = list.filter((e) => e.statut === filtreStatut);
    }
    if (filtreDepartement) {
      list = list.filter((e) => e.departement === filtreDepartement);
    }
    return list;
  }, [items, recherche, filtreStatut, filtreDepartement]);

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
    const imported = [];
    for (const r of rows) {
      const payload = evaluationFromForm({
        employeId: r.employeId || "",
        employe: r.employe || r["Employé"] || r.Nom || "Import",
        departement: r.departement || r["Département"] || "—",
        campagne: r.campagne || r["Campagne"] || "T2-2025",
        scoreGlobal: r.scoreGlobal || r["Score global"] || "—",
        manager: r.manager || r["Manager"] || "—",
        dateEvaluation: r.dateEvaluation || r["Date évaluation"] || "—",
        statut: r.statut || r["Statut"] || "En attente",
      });
      try {
        const created = await appendEvaluation(payload);
        imported.push(created);
      } catch {
        /* ignorer les lignes invalides */
      }
    }
    if (!imported.length) return;
    setItems((prev) => [...prev, ...imported]);
    setPage(Math.max(1, Math.ceil((items.length + imported.length) / perPage)));
  };

  const columns = useMemo(
    () =>
      buildPerformancesListTableColumns({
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
    <div className="rh-liste-performances">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={async () => {
          if (selectedId == null || deleting) return;
          setDeleting(true);
          try {
            await deleteEvaluation(selectedId);
            setItems((prev) => prev.filter((e) => e.id !== selectedId));
            setSuccessOpen(true);
          } catch (err) {
            window.alert(err.message || "Erreur lors de la suppression");
          } finally {
            setDeleting(false);
            setDeleteOpen(false);
            setSelectedId(null);
          }
        }}
        ariaLabel="Supprimer l'évaluation"
        subjectType="évaluation"
        message={
          selected
            ? `Supprimer l'évaluation de ${selected.employe} ? Cette action est irréversible.`
            : "Cette action est irréversible. Confirmez-vous la suppression ?"
        }
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Suppression réussie"
      />

      <ListPageHeader
        className="rh-liste-performances-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Ressources Humaines",
                to: "/admin/rh/tableau-de-bord",
              },
              { label: "Performances", current: true },
            ]}
          />
        }
        title="Liste des employés évalués"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="rh-performances-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered}
              filename="evaluations-export.csv"
              fields={[
                "employe",
                "departement",
                "campagne",
                "scoreGlobal",
                "manager",
                "dateEvaluation",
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
                navigate("/admin/rh/performances/nouveau")
              }
            >
              <PlusIcon />
              <span> Nouvelle évaluation </span>
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="rh-performances-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Employé, campagne, manager…"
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
              <option value="À faire">À faire</option>
              <option value="En attente">En attente</option>
              <option value="En cours">En cours</option>
              <option value="Terminé">Terminé</option>
            </select>
          </label>
          <label className="rh-list-filter">
            <span>Département</span>
            <select
              className="crm-select"
              value={filtreDepartement}
              onChange={(e) => setFiltreDepartement(e.target.value)}
            >
              <option value="">Tous les départements</option>
              {departements.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <div className="rh-list-filter-reset">
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setRecherche("");
                setFiltreStatut("");
                setFiltreDepartement("");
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

      <div className="rh-liste-performances__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} évaluations`
          }
        />
      </div>
    </div>
  );
}
