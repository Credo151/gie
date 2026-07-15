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
                to: "/ressources-humaines/tableau-de-bord",
              },
              { label: "Développement", current: true },
            ]}
          />
        }
        title="Suivi des formations"
        actions={
          <>
            <ExporterButton
              data={items}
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
                navigate("/ressources-humaines/developpement/nouveau")
              }
            >
              <PlusIcon />
              <span> Nouvelle formation </span>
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

      <div className="rh-liste-developpement__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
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
