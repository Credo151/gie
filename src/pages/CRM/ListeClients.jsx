import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { normalizeClient } from "../../services/clientService";
import {
  getCrmListRows,
  CLIENTS_UPDATED_EVENT,
  deleteClientFromUnifiedList,
  appendCreatedClientsBatch,
  computeNextClientId,
} from "../../services/unifiedClientRegistry";

export default function ListeClients() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const reload = useCallback(() => {
    getCrmListRows()
      .then(setItems)
      .catch(() => setItems([]));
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

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const selected = useMemo(() => items.find((c) => c.id === selectedId) || null, [items, selectedId]);

  const handleImport = async (rows) => {
    if (!rows || !rows.length) return;
    const parsed = rows.map((r) => ({
      fullName: r.fullName || r["Nom & Prénom"] || r.Nom || r.name || "Import",
      address: r.address || r.Adresse || "",
      email: r.email || r["Adresse mail"] || "",
      phone: r.phone || r.Téléphone || "",
    }));
    const baseId = await computeNextClientId();
    const batch = parsed.map((p, i) =>
      normalizeClient({
        id: baseId + i,
        nom: p.fullName,
        adresse: p.address,
        email: p.email,
        telephone: p.phone,
        entrepotId: "",
      })
    );
    appendCreatedClientsBatch(batch);
    const fresh = await getCrmListRows();
    setItems(fresh);
    setPage(Math.max(1, Math.ceil(fresh.length / perPage)));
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
        onConfirm={() => {
          if (selectedId != null) {
            deleteClientFromUnifiedList(selectedId);
            setItems((prev) => prev.filter((c) => c.id !== selectedId));
            setSuccessOpen(true);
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
      <SuccessFeedbackModal open={successOpen} onClose={() => setSuccessOpen(false)} ariaLabel="Suppression réussie" />

      <ListPageHeader
        className="crm-liste-clients-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[{ label: "CRM", to: "/crm/clients" }, { label: "Liste des clients", current: true }]}
          />
        }
        title="Liste des clients"
        actions={
          <>
            <ExporterButton
              data={items}
              filename="clients-export.csv"
              fields={["matricule", "id", "fullName", "entreprise", "address", "email", "phone", "countryIso2"]}
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <ImporterButton onImport={handleImport} className="btn-outline">
              Importer
            </ImporterButton>
            <button type="button" className="btn-primary" onClick={() => navigate("/crm/nouveau-client")}>
              <PlusIcon />
              <span> Nouveau client </span>
            </button>
          </>
        }
      />

      <ZebraDataTable columns={columns} rows={paginated} getRowKey={(row) => row.id} />

      <div style={{ marginTop: 14 }}>
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} clients`}
        />
      </div>
    </div>
  );
}
