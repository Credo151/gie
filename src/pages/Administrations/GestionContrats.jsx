import React, { useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import "../../styles/administrations.css";

const sampleContracts = [
  {
    id: "CT-2025-021",
    reference: "CT-2025-021",
    type: "Client",
    societe: "CFAO Industries",
    montant: "12 500 000 FCFA",
    signeLe: "10/03/2025",
    expireLe: "10/03/2026",
    responsable: "Sonia Agossou",
    statut: "Actif",
  },
  {
    id: "CT-2025-022",
    reference: "CT-2025-022",
    type: "Fournisseur",
    societe: "CFAO Industries",
    montant: "12 500 000 FCFA",
    signeLe: "10/03/2025",
    expireLe: "10/03/2026",
    responsable: "Sonia Agossou",
    statut: "Actif",
  },
  {
    id: "CT-2025-023",
    reference: "CT-2025-023",
    type: "Client",
    societe: "ABC Logistics",
    montant: "8 750 000 FCFA",
    signeLe: "15/03/2025",
    expireLe: "15/03/2026",
    responsable: "Jean-Pierre N'Guessan",
    statut: "Actif",
  },
  {
    id: "CT-2025-024",
    reference: "CT-2025-024",
    type: "Fournisseur",
    societe: "ABC Logistics",
    montant: "8 750 000 FCFA",
    signeLe: "15/03/2025",
    expireLe: "15/03/2026",
    responsable: "Jean-Pierre N'Guessan",
    statut: "Actif",
  },
  {
    id: "CT-2025-025",
    reference: "CT-2025-025",
    type: "Client",
    societe: "Tech Innovations",
    montant: "5 500 000 FCFA",
    signeLe: "20/03/2025",
    expireLe: "20/03/2026",
    responsable: "Mariam Diallo",
    statut: "Actif",
  },
  {
    id: "CT-2025-026",
    reference: "CT-2025-026",
    type: "Fournisseur",
    societe: "Tech Innovations",
    montant: "5 500 000 FCFA",
    signeLe: "20/03/2025",
    expireLe: "20/03/2026",
    responsable: "Mariam Diallo",
    statut: "Actif",
  },
  {
    id: "CT-2025-027",
    reference: "CT-2025-027",
    type: "Client",
    societe: "Green Solutions",
    montant: "10 000 000 FCFA",
    signeLe: "25/03/2025",
    expireLe: "25/03/2026",
    responsable: "Alioune Ba",
    statut: "Actif",
  },
  {
    id: "CT-2025-028",
    reference: "CT-2025-028",
    type: "Fournisseur",
    societe: "Green Solutions",
    montant: "10 000 000 FCFA",
    signeLe: "25/03/2025",
    expireLe: "25/03/2026",
    responsable: "Alioune Ba",
    statut: "Actif",
  },
  {
    id: "CT-2025-029",
    reference: "CT-2025-029",
    type: "Client",
    societe: "Prime Technology",
    montant: "7 300 000 FCFA",
    signeLe: "30/03/2025",
    expireLe: "30/03/2026",
    responsable: "Chantal Kouadio",
    statut: "Actif",
  },
  {
    id: "CT-2025-030",
    reference: "CT-2025-030",
    type: "Fournisseur",
    societe: "Prime Technology",
    montant: "7 300 000 FCFA",
    signeLe: "30/03/2025",
    expireLe: "30/03/2026",
    responsable: "Chantal Kouadio",
    statut: "Actif",
  },
  {
    id: "CT-2025-031",
    reference: "CT-2025-031",
    type: "Client",
    societe: "Future Media",
    montant: "9 200 000 FCFA",
    signeLe: "05/04/2025",
    expireLe: "05/04/2026",
    responsable: "David Song",
    statut: "Actif",
  },
  {
    id: "CT-2025-032",
    reference: "CT-2025-032",
    type: "Fournisseur",
    societe: "Future Media",
    montant: "9 200 000 FCFA",
    signeLe: "05/04/2025",
    expireLe: "05/04/2026",
    responsable: "David Song",
    statut: "Actif",
  },
  {
    id: "CT-2025-033",
    reference: "CT-2025-033",
    type: "Client",
    societe: "Dynamic Systems",
    montant: "11 000 000 FCFA",
    signeLe: "10/04/2025",
    expireLe: "10/04/2026",
    responsable: "Fatoumata Koné",
    statut: "Actif",
  },
];

const actionItems = [
  { key: "view", label: "Voir détails", icon: "eye" },
  { key: "edit", label: "Modifier", icon: "edit" },
  { key: "delete", label: "Supprimer", icon: "trash", danger: true },
];

export default function GestionContrats() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [items] = useState(sampleContracts);
  const perPage = 10;

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const columns = useMemo(
    () => [
      {
        key: "reference",
        header: "Référence",
        render: (row) => row.reference,
      },
      {
        key: "type",
        header: "Type",
        render: (row) => row.type,
      },
      {
        key: "societe",
        header: "Société",
        render: (row) => row.societe,
      },
      {
        key: "montant",
        header: "Montant",
        render: (row) => row.montant,
      },
      {
        key: "signeLe",
        header: "Signé le",
        render: (row) => row.signeLe,
      },
      {
        key: "expireLe",
        header: "Expire le",
        render: (row) => row.expireLe,
      },
      {
        key: "responsable",
        header: "Responsable",
        render: (row) => row.responsable,
      },
      {
        key: "statut",
        header: "Statut",
        align: "center",
        render: (row) => (
          <span className="administrations-contract-status">{row.statut}</span>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        render: (row) => (
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="row-actions-button"
              onClick={() =>
                setMenuOpenId((prev) => (prev === row.id ? null : row.id))
              }
            >
              ⋮
            </button>
            {menuOpenId === row.id ? (
              <aside className="row-actions-popover">
                {actionItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={
                      item.danger
                        ? "row-actions-popover__item row-actions-popover__item--danger"
                        : "row-actions-popover__item"
                    }
                    onClick={() => {
                      setMenuOpenId(null);
                      if (item.key === "view") {
                        navigate(`/administrations/gestion-contrats`);
                      }
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </aside>
            ) : null}
          </div>
        ),
      },
    ],
    [menuOpenId, navigate],
  );

  return (
    <div className="administrations-gestion-contrats administrations-page-body">
      <ListPageHeader
        className="administrations-clients-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Administrations",
                to: "/administrations/clients-partenaires",
              },
              { label: "Gestion des contrats", current: true },
            ]}
          />
        }
        title="Gestion des contrats"
        actions={
          <>
            <ExporterButton
              data={items}
              filename="gestion-contrats-export.csv"
              fields={[
                "reference",
                "type",
                "societe",
                "montant",
                "signeLe",
                "expireLe",
                "responsable",
                "statut",
              ]}
              className="btn-outline"
            >
              Exporter liste
            </ExporterButton>
            <ImporterButton
              onImport={(rows) => {
                console.warn("Importer contrats", rows);
              }}
              className="btn-outline"
            >
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/administrations/gestion-contrats")}
            >
              <PlusIcon />
              <span>Nouveau contrat</span>
            </button>
          </>
        }
      />

      <div className="administrations-contracts-header">
        <h4>Les partenaires & clients</h4>
      </div>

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
            `Affichage ${from} - ${to} sur ${total} contrats`
          }
        />
      </div>
    </div>
  );
}
