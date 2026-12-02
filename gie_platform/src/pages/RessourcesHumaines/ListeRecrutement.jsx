import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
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
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreDepartement, setFiltreDepartement] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState(null);

  const reload = useCallback(() => {
    getOffres()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut, filtreDepartement]);

  const departements = useMemo(
    () =>
      [...new Set(items.map((o) => o.departement).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [items],
  );

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (o) =>
          o.titrePoste?.toLowerCase().includes(q) ||
          o.reference?.toLowerCase().includes(q) ||
          o.departement?.toLowerCase().includes(q) ||
          o.lieu?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) {
      list = list.filter((o) => o.statut === filtreStatut);
    }
    if (filtreDepartement) {
      list = list.filter((o) => o.departement === filtreDepartement);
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
      buildRecrutementListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate,
        onToggleStatus: (row) => {
          const newStatus = row.statut === "Actif" ? "Inactif" : "Actif";
          updateOffre(row.id, { statut: newStatus })
            .then((updated) => {
              setItems((prev) =>
                prev.map((item) =>
                  item.id === row.id
                    ? { ...item, statut: updated.statut }
                    : item,
                ),
              );
            })
            .catch(() => {
              window.alert("Impossible de mettre à jour le statut.");
            });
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
                to: "/admin/rh/tableau-de-bord",
              },
              { label: "Recrutement", current: true },
            ]}
          />
        }
        title="Liste des offres d'emploi"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="rh-recrutement-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered}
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
                navigate("/admin/rh/recrutement/nouveau")
              }
            >
              <PlusIcon />
              <span> Nouvelle offre </span>
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="rh-recrutement-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Poste, référence, lieu…"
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
              <option value="Actif">Actif</option>
              <option value="Inactif">Inactif</option>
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
      />

      <div className="rh-liste-recrutement__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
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
