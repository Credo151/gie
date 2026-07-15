import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import {
  deleteEvaluation,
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

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const selected = useMemo(
    () => items.find((e) => e.id === selectedId) || null,
    [items, selectedId],
  );

  const handleImport = async (rows) => {
    if (!rows?.length) return;
    const baseId = items.reduce((max, e) => Math.max(max, e.id), 0);
    const imported = rows.map((r, i) => ({
      id: baseId + i + 1,
      employe: r.employe || r["Employé"] || r.Nom || "Import",
      departement: r.departement || r["Département"] || "—",
      campagne: r.campagne || r["Campagne"] || "T2-2025",
      scoreGlobal: r.scoreGlobal || r["Score global"] || "—",
      manager: r.manager || r["Manager"] || "—",
      dateEvaluation: r.dateEvaluation || r["Date évaluation"] || "—",
      statut: r.statut || r["Statut"] || "En attente",
    }));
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
        onConfirm={() => {
          if (selectedId != null) {
            deleteEvaluation(selectedId);
            setItems((prev) => prev.filter((e) => e.id !== selectedId));
            setSuccessOpen(true);
          }
          setDeleteOpen(false);
          setSelectedId(null);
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
                to: "/ressources-humaines/tableau-de-bord",
              },
              { label: "Performances", current: true },
            ]}
          />
        }
        title="Liste des employés évalués"
        actions={
          <>
            <ExporterButton
              data={items}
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
                navigate("/ressources-humaines/performances/nouveau")
              }
            >
              <PlusIcon />
              <span> Nouvelle évaluation </span>
            </button>
          </>
        }
      />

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
          totalItems={items.length}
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
