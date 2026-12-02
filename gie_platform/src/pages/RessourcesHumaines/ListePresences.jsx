import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import { IconRhPresencesDemandes } from "../../components/icons/RhPresencesIcons";
import { getPresences } from "../../services/presencesService";
import { countCongesEnAttente } from "../../services/congesService";
import { buildPresencesListTableColumns } from "./presencesListTableColumns";

export default function ListePresences() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [pendingCongesCount, setPendingCongesCount] = useState(0);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreDepartement, setFiltreDepartement] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const reload = useCallback(() => {
    Promise.all([getPresences(), countCongesEnAttente()])
      .then(([presences, pending]) => {
        setItems(presences);
        setPendingCongesCount(pending);
      })
      .catch(() => {
        setItems([]);
        setPendingCongesCount(0);
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut, filtreDepartement]);

  const departements = useMemo(
    () =>
      [...new Set(items.map((p) => p.departement).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [items],
  );

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.fullName?.toLowerCase().includes(q) ||
          p.departement?.toLowerCase().includes(q) ||
          p.dateLabel?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) {
      list = list.filter((p) => p.statut === filtreStatut);
    }
    if (filtreDepartement) {
      list = list.filter((p) => p.departement === filtreDepartement);
    }
    return list;
  }, [items, recherche, filtreStatut, filtreDepartement]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  const columns = useMemo(
    () =>
      buildPresencesListTableColumns({
        onView: (row) => navigate(`/admin/rh/presences/${row.id}`),
      }),
    [navigate]
  );

  return (
    <div className="rh-liste-presences">
      <ListPageHeader
        className="rh-liste-presences-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
              { label: "Présences", current: true },
            ]}
          />
        }
        title="Liste des présences"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="rh-presences-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered}
              filename="presences-export.csv"
              fields={[
                "dateLabel",
                "fullName",
                "departement",
                "heureEntree",
                "heureSortie",
                "statut",
                "heuresTravaillees",
              ]}
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <button
              type="button"
              className="rh-presences-demandes-btn"
              onClick={() => navigate("/admin/rh/conges")}
            >
              <IconRhPresencesDemandes />
              <span>Consulter les demandes</span>
              {pendingCongesCount > 0 ? (
                <span
                  className="rh-presences-demandes-badge"
                  aria-label={`${pendingCongesCount} demandes`}
                >
                  {pendingCongesCount}
                </span>
              ) : null}
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="rh-presences-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, département, date…"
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
              <option value="Présent">Présent</option>
              <option value="Absent">Absent</option>
              <option value="Retard">Retard</option>
              <option value="Congé">Congé</option>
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

      <ZebraDataTable columns={columns} rows={paginated} getRowKey={(row) => row.id} />

      <div className="rh-liste-presences__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} présences`}
        />
      </div>
    </div>
  );
}
