import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { deleteClient } from "../../services/clientService";
import {
  getCrmListRows,
  CLIENTS_UPDATED_EVENT,
} from "../../services/unifiedClientRegistry";
import "../../styles/crm.css";

const actionItems = [
  { key: "view", label: "Voir détails", icon: "eye" },
  { key: "edit", label: "Modifier", icon: "edit" },
  { key: "mail", label: "Envoyer un mail", icon: "mail" },
  { key: "sms", label: "Envoyer un SMS", icon: "sms" },
  { key: "delete", label: "Supprimer", icon: "trash", danger: true },
];

export default function ClientsPartenaires() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const perPage = 10;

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

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) || null,
    [items, selectedId],
  );

  const columns = useMemo(
    () => [
      {
        key: "matricule",
        header: "Matricule / ID",
        render: (row) => row.matricule,
      },
      {
        key: "fullName",
        header: "Nom & Prénom",
        render: (row) => (
          <div className="crm-name-cell">
            <div className="crm-client-avatar" aria-hidden />
            <span>{row.fullName}</span>
          </div>
        ),
      },
      {
        key: "entreprise",
        header: "Entreprise",
        render: (row) => row.entreprise || "—",
      },
      {
        key: "address",
        header: "Adresse",
        render: (row) => (
          <span className="crm-liste-address-cell">{row.address}</span>
        ),
      },
      { key: "email", header: "Adresse mail", render: (row) => row.email },
      {
        key: "phone",
        header: "Téléphone",
        align: "right",
        render: (row) => row.phone,
      },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        headerClassName: "categories-col-actions",
        cellClassName: "categories-col-actions",
        render: (row) => (
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <RowActionsMenu
              variant="crm"
              open={menuOpenId === row.id}
              onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
              items={actionItems}
              onAction={(key) => {
                if (key === "delete") {
                  setMenuOpenId(null);
                  setSelectedId(row.id);
                  setDeleteOpen(true);
                  return;
                }
                if (key === "view") {
                  navigate(`/admin/crm/clients/${row.id}`);
                  return;
                }
                if (key === "edit") {
                  navigate(`/admin/crm/clients/${row.id}/modifier`);
                  setMenuOpenId(null);
                  return;
                }
                if (key === "mail") {
                  window.location.href = `mailto:${encodeURIComponent(row.email)}`;
                  return;
                }
                if (key === "sms") {
                  window.alert(`SMS (à brancher) : ${row.phone}`);
                }
              }}
            />
          </div>
        ),
      },
    ],
    [menuOpenId, navigate],
  );

  return (
    <div className="administrations-clients-partenaires administrations-page-body">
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
              setItems((prev) => prev.filter((item) => item.id !== selectedId));
              setSuccessOpen(true);
            } catch (e) {
              window.alert(e?.message || "Impossible de supprimer le contact.");
            }
          }
          setDeleteOpen(false);
          setSelectedId(null);
        }}
        ariaLabel="Supprimer le contact"
        subjectType="contact"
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
        className="administrations-clients-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Administrations",
                to: "/admin/administrations/clients-partenaires",
              },
              { label: "Clients & Partenaires", current: true },
            ]}
          />
        }
        title="Clients & Partenaires"
        actions={
          <>
            <ExporterButton
              data={items}
              filename="clients-partenaires-export.csv"
              fields={[
                "matricule",
                "id",
                "fullName",
                "entreprise",
                "address",
                "email",
                "phone",
              ]}
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <ImporterButton
              onImport={async (rows) => {
                if (!rows?.length) return;
                // import rows into existing CRM storage format (simplified)
                const mapped = rows.map((r) => ({
                  fullName:
                    r.fullName ||
                    r["Nom & Prénom"] ||
                    r.Nom ||
                    r.name ||
                    "Import",
                  address: r.address || r.Adresse || "",
                  email: r.email || r["Adresse mail"] || "",
                  phone: r.phone || r.Téléphone || "",
                }));
                // no persistence here: just reload the list if implementation is added later.
                console.warn("Importé", mapped);
              }}
              className="btn-outline"
            >
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/admin/crm/nouveau-client")}
            >
              <PlusIcon />
              <span> Nouveau contact </span>
            </button>
          </>
        }
      />

      <ZebraDataTable
        columns={columns}
        rows={paginated}
        getRowKey={(row) => row.id}
      />

      <div className="administrations-clients-partenaires__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} contacts`
          }
        />
      </div>
    </div>
  );
}
