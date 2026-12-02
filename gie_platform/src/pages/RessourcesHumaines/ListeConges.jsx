import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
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
  const [recherche, setRecherche] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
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
  }, [filtreStatut, recherche]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.fullName?.toLowerCase().includes(q) ||
          c.reference?.toLowerCase().includes(q) ||
          c.typeConge?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) {
      list = list.filter((c) => c.statut === filtreStatut);
    }
    return list;
  }, [items, filtreStatut, recherche]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  const handleValidation = async (payload) => {
    if (!validationTarget) return;

    try {
      const updated = await updateCongeStatut(validationTarget.id, payload);
      if (!updated) {
        window.alert("Impossible de mettre à jour cette demande.");
        return;
      }
      setItems((prev) =>
        prev.map((c) => (c.id === validationTarget.id ? updated : c)),
      );
      setSuccessMessage(
        payload.statut === "Validé"
          ? "Demande validée avec succès"
          : "Demande refusée",
      );
      setSuccessOpen(true);
      setValidationTarget(null);
    } catch (err) {
      window.alert(err.message || "Impossible de traiter la demande.");
    }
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
              { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
              { label: "Congés", current: true },
            ]}
          />
        }
        title="Liste des demandes de congé"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="rh-conges-filters"
          />
        }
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
              onClick={() => navigate("/admin/rh/conges/nouveau")}
            >
              <PlusIcon />
              <span> Nouvelle demande </span>
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="rh-conges-filters" className="rh-list-filters rh-conges-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, référence, type…"
            />
          </label>
          <label className="rh-list-filter rh-conges-filter">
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
