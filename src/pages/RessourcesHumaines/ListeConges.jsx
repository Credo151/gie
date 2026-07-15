import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import CongeValidationModal from "../../components/features/ressources-humaines/CongeValidationModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import { getConges, updateCongeStatut } from "../../services/congesService";
import { buildCongesListTableColumns } from "./congesListTableColumns";

const FILTRES_STATUT = ["", "En attente", "Validé", "Refusé"];

export default function ListeConges() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [filtreStatut, setFiltreStatut] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [validationTarget, setValidationTarget] = useState(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const reload = useCallback(() => {
    getConges()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    setPage(1);
  }, [filtreStatut]);

  const filtered = useMemo(() => {
    if (!filtreStatut) return items;
    return items.filter((c) => c.statut === filtreStatut);
  }, [items, filtreStatut]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  const handleValidation = (payload) => {
    if (!validationTarget) return;
    updateCongeStatut(validationTarget.id, payload);
    setItems((prev) =>
      prev.map((c) =>
        c.id === validationTarget.id
          ? {
              ...c,
              statut: payload.statut,
              validePar: payload.validePar,
              commentaireRh: payload.commentaireRh,
            }
          : c
      )
    );
    setSuccessMessage(
      payload.statut === "Validé"
        ? "Demande validée avec succès"
        : "Demande refusée"
    );
    setSuccessOpen(true);
    setValidationTarget(null);
  };

  const columns = useMemo(
    () =>
      buildCongesListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate,
        onValidate: (row) => setValidationTarget(row),
      }),
    [menuOpenId, navigate]
  );

  return (
    <div className="rh-liste-conges">
      <CongeValidationModal
        open={Boolean(validationTarget)}
        conge={validationTarget}
        onClose={() => setValidationTarget(null)}
        onConfirm={handleValidation}
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        title={successMessage}
        buttonLabel="Fermer"
        ariaLabel="Traitement réussi"
      />

      <ListPageHeader
        className="rh-liste-conges-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Ressource humaine", to: "/ressources-humaines/tableau-de-bord" },
              { label: "Congés", current: true },
            ]}
          />
        }
        title="Liste des demandes de congé"
        actions={
          <>
            <ExporterButton
              data={filtered}
              filename="demandes-conges-export.csv"
              fields={[
                "reference",
                "fullName",
                "typeConge",
                "dateDebutLabel",
                "dateFinLabel",
                "nbJours",
                "statut",
              ]}
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/ressources-humaines/conges/nouveau")}
            >
              <PlusIcon />
              <span> Nouvelle demande </span>
            </button>
          </>
        }
      />

      <div className="rh-conges-filters">
        <label className="rh-conges-filter">
          <span>Statut</span>
          <select
            className="crm-select"
            value={filtreStatut}
            onChange={(e) => setFiltreStatut(e.target.value)}
          >
            <option value="">Tous les statuts</option>
            {FILTRES_STATUT.filter(Boolean).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ZebraDataTable columns={columns} rows={paginated} getRowKey={(row) => row.id} />

      <div className="rh-liste-conges__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} demandes`}
        />
      </div>
    </div>
  );
}
