import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import Badge from "../../components/ui/Badge";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import { ActionsDropdown, invoiceActions } from "../../components/OptionAction";
import {
  EyeIcon,
  DownloadIcon,
  TrashIcon,
} from "../../components/OptionAction/InvoiceActionIcons";
import {
  IconWalletExpenses,
  IconTotalDue,
  IconTotalDiscount,
} from "../../components/icons/CrmClientDetailStatIcons";
import { getGroupDetailForPage, updateGroup, GROUPS_UPDATED_EVENT } from "../../services/crmClientGroupsService";
import {
  CLIENTS_UPDATED_EVENT,
  deleteClientFromUnifiedList,
} from "../../services/unifiedClientRegistry";
import { buildCrmClientsListTableColumns } from "./crmClientsListTableColumns";
import GroupeItemModal from "./GroupeItemModal";
import "../../styles/produits.css";

const INVOICE_STATUT_VARIANT = {
  Payé: "success",
  Payée: "success",
  "En attente": "warning",
  Refusée: "error",
};

const GROUP_DOCUMENT_ACTIONS = [
  { id: "visualiser", icon: EyeIcon, label: "Visualiser" },
  { id: "telecharger", icon: DownloadIcon, label: "Télécharger" },
  { id: "supprimer", icon: TrashIcon, label: "Supprimer", variant: "danger" },
];

const GROUP_TABS = [
  { id: "membres", label: "Liste des membres" },
  { id: "invoices", label: "Les factures du groupe" },
  { id: "dossier", label: "Dossier rattaché" },
];

export default function DetailGroupe() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState("membres");
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuOpenMemberId, setMenuOpenMemberId] = useState(null);
  const [invoiceRows, setInvoiceRows] = useState([]);
  const [documentRows, setDocumentRows] = useState([]);
  const [deleteInvoiceRow, setDeleteInvoiceRow] = useState(null);
  const [deleteDocRow, setDeleteDocRow] = useState(null);
  const [invoiceDeleteSuccessOpen, setInvoiceDeleteSuccessOpen] = useState(false);
  const [docDeleteSuccessOpen, setDocDeleteSuccessOpen] = useState(false);
  const [memberDeleteOpen, setMemberDeleteOpen] = useState(false);
  const [memberDeleteTargetId, setMemberDeleteTargetId] = useState(null);
  const [memberDeleteSuccessOpen, setMemberDeleteSuccessOpen] = useState(false);

  const [group, setGroup] = useState(null);
  const [groupLoading, setGroupLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);

  const reloadGroup = useCallback(() => {
    if (groupId == null || groupId === "") {
      setGroup(null);
      setGroupLoading(false);
      return;
    }
    setGroupLoading(true);
    getGroupDetailForPage(groupId)
      .then((g) => setGroup(g))
      .catch(() => setGroup(null))
      .finally(() => setGroupLoading(false));
  }, [groupId]);

  useEffect(() => {
    reloadGroup();
  }, [reloadGroup]);

  useEffect(() => {
    const onUpd = () => reloadGroup();
    window.addEventListener(CLIENTS_UPDATED_EVENT, onUpd);
    window.addEventListener(GROUPS_UPDATED_EVENT, onUpd);
    return () => {
      window.removeEventListener(CLIENTS_UPDATED_EVENT, onUpd);
      window.removeEventListener(GROUPS_UPDATED_EVENT, onUpd);
    };
  }, [reloadGroup]);

  useEffect(() => {
    if (group) {
      setInvoiceRows([...(group.invoices || [])]);
      setDocumentRows([...(group.documents || [])]);
    } else {
      setInvoiceRows([]);
      setDocumentRows([]);
    }
  }, [group]);

  const invoicePreviewRowsFor = useCallback((row) => {
    const totalRaw = String(row.total ?? "").replace(/\s*FCFA/gi, "").trim();
    return [
      {
        id: row.id,
        nom: row.facture,
        quantite: "1",
        prixUnitaire: "",
        tva: "",
        montantHT: totalRaw || row.total,
      },
    ];
  }, []);

  const handleGroupInvoiceAction = useCallback(
    (actionId, item) => {
      const clientName = group?.name || "";
      switch (actionId) {
        case "voir":
          navigate("/gestion-factures/factures/visualiser", {
            state: {
              clientName,
              rows: invoicePreviewRowsFor(item),
              description: `Facture du groupe — ${item.facture} — ${item.statut}`,
            },
          });
          break;
        case "telecharger":
          window.alert(`Téléchargement PDF (démo) : ${item.facture}`);
          break;
        case "imprimer":
          window.alert(`Impression (démo) : ${item.facture}`);
          break;
        case "editer":
          navigate("/gestion-factures/factures/nouvelle", {
            state: {
              editInvoice: {
                factureId: item.id,
                clientName,
                selectedClient: null,
                rows: invoicePreviewRowsFor(item),
                description: `Facture du groupe — ${item.facture}`,
              },
            },
          });
          break;
        case "supprimer":
          setDeleteInvoiceRow(item);
          break;
        default:
          window.alert(`Action « ${actionId} » : à brancher sur l’API (facture groupe démo).`);
      }
    },
    [group?.name, navigate, invoicePreviewRowsFor]
  );

  const handleDocumentAction = useCallback((actionId, doc) => {
    if (actionId === "visualiser") {
      window.alert(`Visualisation (démo) : ${doc.name}`);
      return;
    }
    if (actionId === "telecharger") {
      window.alert(`Téléchargement (démo) : ${doc.name}`);
      return;
    }
    if (actionId === "supprimer") {
      setDeleteDocRow(doc);
    }
  }, []);

  const invoiceColumns = useMemo(
    () => [
      { key: "facture", header: "N° facture", render: (row) => row.facture },
      { key: "date", header: "Date", render: (row) => row.date },
      { key: "total", header: "Montant", render: (row) => row.total },
      {
        key: "statut",
        header: "Statut",
        render: (row) => (
          <Badge variant={INVOICE_STATUT_VARIANT[row.statut] || "default"} size="md">
            {row.statut}
          </Badge>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        headerClassName: "categories-col-actions",
        cellClassName: "categories-col-actions",
        render: (row) => (
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <ActionsDropdown
              actions={invoiceActions}
              item={row}
              onAction={handleGroupInvoiceAction}
              align="right"
            />
          </div>
        ),
      },
    ],
    [handleGroupInvoiceAction]
  );

  const dossierColumns = useMemo(
    () => [
      { key: "name", header: "Document", render: (row) => row.name },
      { key: "type", header: "Type", render: (row) => row.type },
      { key: "date", header: "Date d'ajout", render: (row) => row.date },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        headerClassName: "categories-col-actions",
        cellClassName: "categories-col-actions",
        render: (row) => (
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <ActionsDropdown
              actions={GROUP_DOCUMENT_ACTIONS}
              item={row}
              onAction={handleDocumentAction}
              align="right"
            />
          </div>
        ),
      },
    ],
    [handleDocumentAction]
  );

  const memberColumns = useMemo(
    () =>
      buildCrmClientsListTableColumns({
        menuOpenId: menuOpenMemberId,
        setMenuOpenId: setMenuOpenMemberId,
        navigate,
        includeDelete: true,
        onDeleteRow: (row) => {
          setMemberDeleteTargetId(row.id);
          setMemberDeleteOpen(true);
        },
      }),
    [menuOpenMemberId, navigate]
  );

  const memberDeleteLabel = useMemo(() => {
    if (memberDeleteTargetId == null || !group?.members) return "";
    const row = group.members.find((m) => String(m.id) === String(memberDeleteTargetId));
    return row?.fullName || "";
  }, [memberDeleteTargetId, group?.members]);

  if (groupLoading) {
    return (
      <div className="crm-detail-client crm-detail-loading">
        <BreadcrumbTrail
          items={[
            { label: "CRM", to: "/crm/clients" },
            { label: "Listes des groupes", to: "/crm/groupes" },
            { label: "Détails", current: true },
          ]}
        />
        Chargement…
      </div>
    );
  }

  if (!group) {
    return (
      <div className="crm-detail-client">
        <BreadcrumbTrail
          items={[
            { label: "CRM", to: "/crm/clients" },
            { label: "Listes des groupes", to: "/crm/groupes" },
            { label: "Détails", current: true },
          ]}
        />
        <p className="crm-detail-notfound">Groupe introuvable.</p>
        <button type="button" className="crm-btn-ghost" onClick={() => navigate("/crm/groupes")}>
          Retour à la liste
        </button>
      </div>
    );
  }

  const stats = group.stats;

  return (
    <div className="crm-detail-client">
      <ConfirmDangerModal
        open={!!deleteInvoiceRow}
        onCancel={() => setDeleteInvoiceRow(null)}
        onConfirm={() => {
          if (deleteInvoiceRow) {
            setInvoiceRows((prev) => prev.filter((r) => r.id !== deleteInvoiceRow.id));
            setInvoiceDeleteSuccessOpen(true);
          }
          setDeleteInvoiceRow(null);
        }}
        ariaLabel="Supprimer la facture"
        subjectType="facture"
        message={`La facture ${deleteInvoiceRow?.facture ?? ""} sera retirée de la liste. Cette action est irréversible.`}
      />
      <ConfirmDangerModal
        open={!!deleteDocRow}
        onCancel={() => setDeleteDocRow(null)}
        onConfirm={() => {
          if (deleteDocRow) {
            setDocumentRows((prev) => prev.filter((r) => r.id !== deleteDocRow.id));
            setDocDeleteSuccessOpen(true);
          }
          setDeleteDocRow(null);
        }}
        ariaLabel="Supprimer le document"
        subjectType="document"
        message={`Supprimer « ${deleteDocRow?.name ?? ""} » ? Cette action est irréversible.`}
      />
      <SuccessFeedbackModal
        open={invoiceDeleteSuccessOpen}
        onClose={() => setInvoiceDeleteSuccessOpen(false)}
        ariaLabel="Suppression facture réussie"
      />
      <SuccessFeedbackModal
        open={docDeleteSuccessOpen}
        onClose={() => setDocDeleteSuccessOpen(false)}
        ariaLabel="Suppression document réussie"
      />
      <GroupeItemModal
        open={editOpen}
        title="Modifier le groupe"
        initial={group}
        onClose={() => setEditOpen(false)}
        onSave={(payload) => {
          try {
            updateGroup(group.id, payload);
            setEditOpen(false);
            reloadGroup();
          } catch (e) {
            window.alert(e?.message || "Impossible d'enregistrer le groupe.");
          }
        }}
      />
      <ConfirmDangerModal
        open={memberDeleteOpen}
        onCancel={() => {
          setMemberDeleteOpen(false);
          setMemberDeleteTargetId(null);
        }}
        onConfirm={() => {
          if (memberDeleteTargetId != null) {
            deleteClientFromUnifiedList(memberDeleteTargetId);
            setMemberDeleteSuccessOpen(true);
            reloadGroup();
          }
          setMemberDeleteOpen(false);
          setMemberDeleteTargetId(null);
        }}
        ariaLabel="Supprimer le client"
        subjectType="client"
        message={
          memberDeleteLabel
            ? `Supprimer ${memberDeleteLabel} ? Cette action est irréversible.`
            : "Cette action est irréversible. Confirmez-vous la suppression ?"
        }
      />
      <SuccessFeedbackModal
        open={memberDeleteSuccessOpen}
        onClose={() => setMemberDeleteSuccessOpen(false)}
        ariaLabel="Suppression réussie"
      />

      <BreadcrumbTrail
        items={[
          { label: "CRM", to: "/crm/clients" },
          { label: "Listes des groupes", to: "/crm/groupes" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="crm-detail-title-row">
        <button type="button" className="crm-detail-back" onClick={() => navigate("/crm/groupes")} aria-label="Retour">
          <span aria-hidden>←</span>
        </button>
        <h1 className="crm-detail-page-title">Détail groupe</h1>
      </div>

      <section className="crm-detail-header-card">
        <div className="crm-detail-avatar-wrap">
          <ImagePreviewStub name={group.name} src="" className="crm-client-avatar" />
        </div>
        <div className="crm-detail-header-main">
          <div className="crm-detail-name-row">
            <h2 className="crm-detail-name">{group.name}</h2>
            <span className="crm-detail-id-pill">ID #{group.displayId}</span>
          </div>
          <p className="crm-detail-contact">
            <span>{group.members?.length ?? group.clientCount} membre(s)</span>
            <span className="crm-detail-contact-sep" aria-hidden>
              |
            </span>
            <span>Statut : {group.status}</span>
          </p>
        </div>
        <div className="crm-detail-header-actions">
          <button type="button" className="crm-detail-btn-primary" onClick={() => setTab("invoices")}>
            Historique factures
          </button>
          <button type="button" className="crm-detail-btn-outline" onClick={() => setTab("dossier")}>
            Preuve de paiement
          </button>
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <RowActionsMenu
              variant="crm"
              open={menuOpen}
              onOpenChange={setMenuOpen}
              items={[
                { key: "edit", label: "Modifier le groupe", icon: "edit" },
              ]}
              onAction={(key) => {
                setMenuOpen(false);
                if (key === "edit") {
                  setEditOpen(true);
                }
              }}
            />
          </div>
        </div>
      </section>

      <section className="crm-detail-stats" aria-label="Synthèse financière du groupe">
        <div className="crm-detail-stat-card crm-detail-stat-card--featured">
          <IconWalletExpenses />
          <div className="crm-detail-stat-text">
            <div className="crm-detail-stat-label">Solde du portefeuille</div>
            <div className="crm-detail-stat-value">{stats?.wallet ?? "—"}</div>
          </div>
        </div>
        <div className="crm-detail-stat-card">
          <IconWalletExpenses />
          <div className="crm-detail-stat-text">
            <div className="crm-detail-stat-label">Dépenses</div>
            <div className="crm-detail-stat-value">{stats?.expenses ?? "—"}</div>
          </div>
        </div>
        <div className="crm-detail-stat-card">
          <IconTotalDue />
          <div className="crm-detail-stat-text">
            <div className="crm-detail-stat-label">Total dû</div>
            <div className="crm-detail-stat-value">{stats?.totalDue ?? "—"}</div>
          </div>
        </div>
        <div className="crm-detail-stat-card">
          <IconTotalDiscount />
          <div className="crm-detail-stat-text">
            <div className="crm-detail-stat-label">Remise totale</div>
            <div className="crm-detail-stat-value">{stats?.discount ?? "—"}</div>
          </div>
        </div>
      </section>

      <section className="crm-detail-tabs-card">
        <div className="crm-detail-tabs" role="tablist" aria-label="Sections fiche groupe">
          {GROUP_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`crm-detail-tab${tab === t.id ? " crm-detail-tab--active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="crm-detail-tab-panel" role="tabpanel">
          {tab === "membres" && (
            <div className="crm-detail-table-wrap crm-liste-clients">
              {group.members?.length ? (
                <ZebraDataTable columns={memberColumns} rows={group.members} getRowKey={(r) => r.id} />
              ) : (
                <p className="crm-detail-empty">Aucun membre dans ce groupe pour le moment.</p>
              )}
            </div>
          )}

          {tab === "invoices" && (
            <div className="crm-detail-table-wrap">
              {invoiceRows.length ? (
                <ZebraDataTable columns={invoiceColumns} rows={invoiceRows} getRowKey={(r) => r.id} />
              ) : (
                <p className="crm-detail-empty">Aucune facture liée à ce groupe pour le moment.</p>
              )}
            </div>
          )}

          {tab === "dossier" && (
            <div className="crm-detail-table-wrap">
              {documentRows.length ? (
                <ZebraDataTable columns={dossierColumns} rows={documentRows} getRowKey={(r) => r.id} />
              ) : (
                <p className="crm-detail-empty">Aucun document enregistré pour ce groupe.</p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
