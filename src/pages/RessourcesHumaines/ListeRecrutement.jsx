import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import { getOffres, updateOffre } from "../../services/recrutementService";
import { buildRecrutementListTableColumns } from "./recrutementListTableColumns";

export default function ListeRecrutement() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);

  const reload = useCallback(() => {
    getOffres()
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
      buildRecrutementListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate,
        onToggleStatus: (row) => {
          const newStatus = row.statut === "Actif" ? "Inactif" : "Actif";
          const updated = updateOffre(row.id, { statut: newStatus });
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
    <div className="rh-liste-recrutement">
      <ListPageHeader
        className="rh-liste-recrutement-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Ressource humaine",
                to: "/ressources-humaines/tableau-de-bord",
              },
              { label: "Recrutement", current: true },
            ]}
          />
        }
        title="Liste des offres d'emploi"
        actions={
          <>
            <ExporterButton
              data={items}
              filename="offres-emploi-export.csv"
              fields={[
                "reference",
                "titrePoste",
                "departement",
                "typeContrat",
                "lieu",
                "nbCandidats",
                "statut",
              ]}
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <ImporterButton
              className="btn-outline"
              onImport={() => window.alert("Import offres (à brancher).")}
            >
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                navigate("/ressources-humaines/recrutement/nouveau")
              }
            >
              <PlusIcon />
              <span> Nouvelle offre </span>
            </button>
          </>
        }
      />

      <ZebraDataTable
        columns={columns}
        rows={paginated}
        getRowKey={(row) => row.id}
      />

      <div className="rh-liste-recrutement__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} offres`
          }
        />
      </div>
    </div>
  );
}
