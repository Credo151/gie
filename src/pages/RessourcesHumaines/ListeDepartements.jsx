import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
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

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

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
          const updated = updateDepartement(row.id, { statut: newStatus });
          setItems((prev) =>
            prev.map((item) =>
              item.id === row.id ? { ...item, statut: updated.statut } : item,
            ),
          );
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
            deleteDepartement(selectedId);
            setItems((prev) => prev.filter((d) => d.id !== selectedId));
            setSuccessOpen(true);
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
                to: "/ressources-humaines/tableau-de-bord",
              },
              { label: "Départements", current: true },
            ]}
          />
        }
        title="Liste des départements"
        actions={
          <>
            <ExporterButton
              data={items}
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
                navigate("/ressources-humaines/departements/nouveau")
              }
            >
              <PlusIcon />
              <span> Nouveau département </span>
            </button>
          </>
        }
      />

      <ZebraDataTable
        columns={columns}
        rows={paginated}
        getRowKey={(row) => row.id}
      />

      <div className="rh-liste-departements__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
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
