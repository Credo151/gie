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
  deleteEmploye,
  getEmployes,
  updateEmploye,
} from "../../services/employesService";
import { buildEmployesListTableColumns } from "./employesListTableColumns";

export default function ListeEmployes() {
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
    getEmployes()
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
      matricule:
        r.matricule ||
        r.Matricule ||
        `EMP-${String(baseId + i + 1).padStart(3, "0")}`,
      fullName: r.fullName || r["Nom & Prénom"] || r.Nom || "Import",
      poste: r.poste || r["Poste occupé"] || r.Poste || "—",
      departement: r.departement || r.Département || r.Departement || "—",
      contrat: r.contrat || r["Type de contrat"] || r.Contrat || "CDI",
      statut: r.statut || r.Statut || "Actif",
      avatarUrl: null,
    }));
    setItems((prev) => [...prev, ...imported]);
    setPage(Math.max(1, Math.ceil((items.length + imported.length) / perPage)));
  };

  const columns = useMemo(
    () =>
      buildEmployesListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate,
        onDeleteRow: (row) => {
          setSelectedId(row.id);
          setDeleteOpen(true);
        },
        onToggleStatus: (row) => {
          const newStatus = row.statut === "Actif" ? "Inactif" : "Actif";
          const updated = updateEmploye(row.id, { statut: newStatus });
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
    <div className="rh-liste-employes">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={() => {
          if (selectedId != null) {
            deleteEmploye(selectedId);
            setItems((prev) => prev.filter((e) => e.id !== selectedId));
            setSuccessOpen(true);
          }
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        ariaLabel="Supprimer l'employé"
        subjectType="employe"
        message={
          selected
            ? `Supprimer ${selected.fullName} ? Cette action est irréversible.`
            : "Cette action est irréversible. Confirmez-vous la suppression ?"
        }
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Suppression réussie"
      />

      <ListPageHeader
        className="rh-liste-employes-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Ressource humaine",
                to: "/ressources-humaines/tableau-de-bord",
              },
              { label: "Employés", current: true },
            ]}
          />
        }
        title="Liste des employés"
        actions={
          <>
            <ExporterButton
              data={items}
              filename="employes-export.csv"
              fields={[
                "matricule",
                "fullName",
                "poste",
                "departement",
                "contrat",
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
              onClick={() => navigate("/ressources-humaines/employes/nouveau")}
            >
              <PlusIcon />
              <span> Nouvel employé </span>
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

      <div className="rh-liste-employes__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} employés`
          }
        />
      </div>
    </div>
  );
}
