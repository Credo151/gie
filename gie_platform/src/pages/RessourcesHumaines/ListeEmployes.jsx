import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import EmployeeQuotaBanner from "../../components/features/ressources-humaines/EmployeeQuotaBanner";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import {
  deleteEmploye,
  getEmployes,
  getEmployeQuota,
  updateEmploye,
} from "../../services/employesService";
import { buildEmployesListTableColumns } from "./employesListTableColumns";
import authService from "../../services/authService";
import { SUBSIDIARY_CONTEXT_EVENT } from "../../services/subsidiaryContext";
import { canCompanyAction } from "../../constants/platformRoles";
import { canGrantEmployeeAccess } from "../../constants/companyTypes";
import EmployePermissionsModal from "../../components/features/ressources-humaines/EmployePermissionsModal";
import EmployeActivityModal from "../../components/features/ressources-humaines/EmployeActivityModal";

const FILTRES_STATUT = ["", "Actif", "Inactif", "En congé", "Suspendu"];
const FILTRES_CONTRAT = ["", "CDI", "CDD", "Stage", "Intérim"];

export default function ListeEmployes() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreDepartement, setFiltreDepartement] = useState("");
  const [filtreContrat, setFiltreContrat] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [permissionsEmploye, setPermissionsEmploye] = useState(null);
  const [activityEmploye, setActivityEmploye] = useState(null);
  const canGrant = canGrantEmployeeAccess(authService.getUser());

  const [quota, setQuota] = useState(null);

  const reload = useCallback(() => {
    getEmployes()
      .then(setItems)
      .catch(() => setItems([]));
    getEmployeQuota()
      .then(setQuota)
      .catch(() => setQuota(null));
  }, []);

  useEffect(() => {
    reload();
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, reload);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, reload);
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

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut, filtreDepartement, filtreContrat]);

  const departements = useMemo(
    () =>
      [...new Set(items.map((e) => e.departement).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "fr"),
      ),
    [items],
  );

  const resetFilters = () => {
    setRecherche("");
    setFiltreStatut("");
    setFiltreDepartement("");
    setFiltreContrat("");
  };

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();

    if (q) {
      list = list.filter((e) => {
        const email = e.formData?.personnel?.email || "";
        return (
          e.fullName?.toLowerCase().includes(q) ||
          e.matricule?.toLowerCase().includes(q) ||
          e.poste?.toLowerCase().includes(q) ||
          e.departement?.toLowerCase().includes(q) ||
          email.toLowerCase().includes(q)
        );
      });
    }
    if (filtreStatut) {
      list = list.filter((e) => e.statut === filtreStatut);
    }
    if (filtreDepartement) {
      list = list.filter((e) => e.departement === filtreDepartement);
    }
    if (filtreContrat) {
      list = list.filter((e) => e.contrat === filtreContrat);
    }

    return list;
  }, [items, recherche, filtreStatut, filtreDepartement, filtreContrat]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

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
        onDeleteRow: canCompanyAction(authService.getUser(), "employes_supprimer")
          ? (row) => {
              setSelectedId(row.id);
              setDeleteOpen(true);
            }
          : null,
        onPermissions: canGrant ? (row) => setPermissionsEmploye(row) : null,
        onActivity: (row) => setActivityEmploye(row),
        onToggleStatus: async (row) => {
          const newStatus = row.statut === "Actif" ? "Inactif" : "Actif";
          try {
            const updated = await updateEmploye(row.id, { statut: newStatus });
            setItems((prev) =>
              prev.map((item) =>
                item.id === row.id ? { ...item, statut: updated.statut } : item,
              ),
            );
          } catch (err) {
            window.alert(err.message || "Impossible de modifier le statut.");
          }
        },
      }),
    [menuOpenId, navigate, canGrant],
  );

  return (
    <div className="rh-liste-employes">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={async () => {
          if (selectedId != null) {
            try {
              const removed = await deleteEmploye(selectedId);
              if (removed) {
                setItems((prev) => prev.filter((e) => e.id !== selectedId));
                setSuccessOpen(true);
              }
            } catch (err) {
              window.alert(err.message || "Impossible de supprimer l'employé.");
            }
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
                to: "/admin/rh/tableau-de-bord",
              },
              { label: "Employés", current: true },
            ]}
          />
        }
        title="Liste des employés"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((open) => !open)}
            controlsId="rh-employes-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered}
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
              onClick={() => navigate("/admin/rh/employes/nouveau")}
            >
              <PlusIcon />
              <span> Nouvel employé </span>
            </button>
          </>
        }
      />

      <EmployeeQuotaBanner usage={quota} className="mb-3" />

      {filtersOpen ? (
        <div id="rh-employes-filters" className="rh-list-filters rh-employes-filters">
          <label className="rh-list-filter rh-list-filter--search rh-employes-filter rh-employes-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, matricule, poste, département…"
            />
          </label>
          <label className="rh-list-filter rh-employes-filter">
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
          <label className="rh-list-filter rh-employes-filter">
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
          <label className="rh-list-filter rh-employes-filter">
            <span>Type de contrat</span>
            <select
              className="crm-select"
              value={filtreContrat}
              onChange={(e) => setFiltreContrat(e.target.value)}
            >
              <option value="">Tous les contrats</option>
              {FILTRES_CONTRAT.filter(Boolean).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <div className="rh-list-filter-reset rh-employes-filter-reset">
            <button
              type="button"
              className="btn-outline"
              onClick={resetFilters}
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
        highlightedId={highlightedId}
      />

      <div className="rh-liste-employes__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} employés`
          }
        />
      </div>

      <EmployePermissionsModal
        employe={permissionsEmploye}
        onClose={() => setPermissionsEmploye(null)}
      />
      <EmployeActivityModal
        employe={activityEmploye}
        onClose={() => setActivityEmploye(null)}
      />
    </div>
  );
}
