import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import { buildCrmClientsListTableColumns } from "./crmClientsListTableColumns";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import ClientsImportReportModal from "./ClientsImportReportModal";
import {
  createClientsBatch,
  deleteClient,
  getClients,
} from "../../services/clientService";
import {
  downloadClientsWorkbook,
  readClientsSpreadsheet,
} from "../../utils/clientsSpreadsheet";
import {
  getCrmListRows,
  CLIENTS_UPDATED_EVENT,
} from "../../services/unifiedClientRegistry";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import EmptyState, { ListSkeleton } from "../../components/ui/EmptyState";

function sortClientsNewestFirst(list) {
  return [...list].sort((a, b) => {
    const na = Number(a.id);
    const nb = Number(b.id);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) {
      return nb - na;
    }
    return String(b.id).localeCompare(String(a.id), "fr");
  });
}

export default function ListeClients() {
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [createSuccessOpen, setCreateSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [importReport, setImportReport] = useState(null);
  const [recherche, setRecherche] = useState("");
  const [filtrePays, setFiltrePays] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(() => {
    getCrmListRows()
      .then((rows) => setItems(sortClientsNewestFirst(rows)))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
    const onStorage = (e) => {
      if (
        e.key === "gie_crm_created_clients" ||
        e.key === "gie_crm_hidden_client_ids" ||
        e.key === null
      ) {
        reload();
      }
    };
    window.addEventListener(CLIENTS_UPDATED_EVENT, reload);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CLIENTS_UPDATED_EVENT, reload);
      window.removeEventListener("storage", onStorage);
    };
  }, [reload]);

  useEffect(() => {
    if (!location.state?.clientCreated) return;
    setCreateSuccessOpen(true);
    navigate(location.pathname, { replace: true, state: {} });
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtrePays]);

  const paysOptions = useMemo(
    () =>
      [...new Set(items.map((c) => c.countryIso2).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [items],
  );

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.fullName?.toLowerCase().includes(q) ||
          c.matricule?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          c.phone?.toLowerCase().includes(q) ||
          c.entreprise?.toLowerCase().includes(q) ||
          c.address?.toLowerCase().includes(q) ||
          c.groupeSlug?.toLowerCase().includes(q),
      );
    }
    if (filtrePays) {
      list = list.filter((c) => c.countryIso2 === filtrePays);
    }
    return sortClientsNewestFirst(list);
  }, [items, recherche, filtrePays]);

  const activeFilters = [recherche.trim(), filtrePays].filter(Boolean).length;
  const resetFilters = () => {
    setRecherche("");
    setFiltrePays("");
  };

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  const selected = useMemo(() => items.find((c) => c.id === selectedId) || null, [items, selectedId]);

  const handleExport = async () => {
    const all = await getClients();
    const byId = new Map(all.map((client) => [String(client.id), client]));
    const rows = filtered
      .map((row) => byId.get(String(row.id)))
      .filter(Boolean);
    await downloadClientsWorkbook(rows);
  };

  const handleImport = async (result) => {
    if (result?.error) {
      window.alert(result.error);
      return;
    }
    const batch = Array.isArray(result?.rows) ? result.rows : [];
    const skippedRows = Array.isArray(result?.skippedRows) ? result.skippedRows : [];
    if (!batch.length) {
      window.alert("Aucune ligne à importer.");
      return;
    }
    try {
      const bilan = await createClientsBatch(batch);
      // Le serveur numérote les lignes du lot ; on revient aux lignes du fichier.
      const toFileLine = (issue) => ({
        ...issue,
        ligne: batch[issue.ligne - 1]?.ligneFichier ?? issue.ligne,
      });
      setImportReport({
        createdCount: bilan.created.length,
        duplicates: bilan.duplicates.map(toFileLine),
        invalid: [...skippedRows, ...bilan.invalid.map(toFileLine)].sort((a, b) => a.ligne - b.ligne),
      });
      if (bilan.created.length) {
        const fresh = await getCrmListRows();
        setItems(sortClientsNewestFirst(fresh));
        setPage(1);
      }
    } catch (e) {
      window.alert(e?.message || "Impossible d'importer les clients.");
    }
  };

  const columns = useMemo(
    () =>
      buildCrmClientsListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate,
        includeDelete: true,
        onDeleteRow: (row) => {
          setSelectedId(row.id);
          setDeleteOpen(true);
        },
      }),
    [menuOpenId, navigate]
  );

  return (
    <div className="crm-liste-clients crm-page-body">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => {
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        onConfirm={async () => {
          if (selectedId != null) {
            try {
              await deleteClient(selectedId);
              setItems((prev) => prev.filter((c) => c.id !== selectedId));
              setSuccessOpen(true);
            } catch (e) {
              window.alert(e?.message || "Impossible de supprimer le client.");
            }
          }
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        ariaLabel="Supprimer le client"
        subjectType="client"
        message={
          selected
            ? `Supprimer ${selected.fullName} ? Cette action est irréversible.`
            : "Cette action est irréversible. Confirmez-vous la suppression ?"
        }
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        title="Supprimer avec succès"
        ariaLabel="Suppression réussie"
      />
      <SuccessFeedbackModal
        open={createSuccessOpen}
        onClose={() => setCreateSuccessOpen(false)}
        title="Ajouté avec succès"
        ariaLabel="Client ajouté avec succès"
      />
      <ClientsImportReportModal
        open={importReport != null}
        report={importReport}
        onClose={() => setImportReport(null)}
      />

      <ListPageHeader
        className="crm-liste-clients-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[{ label: "CRM", to: "/admin/crm/clients" }, { label: "Liste des clients", current: true }]}
          />
        }
        title="Liste des clients"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="crm-clients-filters"
            activeCount={activeFilters}
          />
        }
        actions={
          <>
            <ExporterButton exportFile={handleExport} className="btn-outline">
              Exporter
            </ExporterButton>
            <ImporterButton
              accept=".xlsx,.csv,.txt"
              readFile={readClientsSpreadsheet}
              onImport={handleImport}
              className="btn-outline"
            >
              Importer
            </ImporterButton>
            <button type="button" className="btn-primary" onClick={() => navigate("/admin/crm/nouveau-client")}>
              <PlusIcon />
              <span> Nouveau client </span>
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="crm-clients-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, matricule, email, téléphone…"
            />
          </label>
          <label className="rh-list-filter">
            <span>Pays</span>
            <select
              className="crm-select"
              value={filtrePays}
              onChange={(e) => setFiltrePays(e.target.value)}
            >
              <option value="">Tous les pays</option>
              {paysOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <div className="rh-list-filter-reset">
            <button type="button" className="btn-outline" onClick={resetFilters} disabled={!activeFilters}>
              Réinitialiser
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <ListSkeleton />
      ) : filtered.length ? (
        <>
          <ZebraDataTable columns={columns} rows={paginated} getRowKey={(row) => row.id} />
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={filtered.length}
            perPage={perPage}
            onPageChange={setPage}
            formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} clients`}
          />
        </>
      ) : (
        <EmptyState
          icon="users"
          filtered={items.length > 0}
          onResetFilters={resetFilters}
          title="Aucun client enregistré"
          hint="Ajoutez votre premier client ou importez votre fichier existant (Excel ou CSV) pour commencer à facturer et suivre vos relations."
          actions={
            <>
              <ImporterButton
                accept=".xlsx,.csv,.txt"
                readFile={readClientsSpreadsheet}
                onImport={handleImport}
                className="btn-outline"
              >
                Importer un fichier
              </ImporterButton>
              <button type="button" className="btn-primary" onClick={() => navigate("/admin/crm/nouveau-client")}>
                <PlusIcon />
                <span>Nouveau client</span>
              </button>
            </>
          }
        />
      )}
    </div>
  );
}
