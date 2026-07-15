import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import { IconRhPresencesDemandes } from "../../components/icons/RhPresencesIcons";
import { getPresences, PRESENCE_DEMANDES_COUNT } from "../../services/presencesService";
import { buildPresencesListTableColumns } from "./presencesListTableColumns";

export default function ListePresences() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;

  const reload = useCallback(() => {
    getPresences()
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

  const columns = useMemo(
    () =>
      buildPresencesListTableColumns({
        onView: (row) => navigate(`/ressources-humaines/presences/${row.id}`),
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
              { label: "Ressource humaine", to: "/ressources-humaines/tableau-de-bord" },
              { label: "Présences", current: true },
            ]}
          />
        }
        title="Liste des présences"
        actions={
          <>
            <ExporterButton
              data={items}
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
              onClick={() => navigate("/ressources-humaines/conges")}
            >
              <IconRhPresencesDemandes />
              <span>Consulter les demandes</span>
              <span className="rh-presences-demandes-badge" aria-label={`${PRESENCE_DEMANDES_COUNT} demandes`}>
                {PRESENCE_DEMANDES_COUNT}
              </span>
            </button>
          </>
        }
      />

      <ZebraDataTable columns={columns} rows={paginated} getRowKey={(row) => row.id} />

      <div className="rh-liste-presences__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} présences`}
        />
      </div>
    </div>
  );
}
