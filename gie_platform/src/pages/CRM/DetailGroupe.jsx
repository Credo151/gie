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
import {
  getGroupDetailForPage,
  updateGroup,
  addMembersToGroup,
  removeMemberFromGroup,
  GROUPS_UPDATED_EVENT,
} from "../../services/crmClientGroupsService";
import { getClientById, updateClient } from "../../services/clientService";
import { CLIENTS_UPDATED_EVENT } from "../../services/unifiedClientRegistry";
import { buildCrmClientsListTableColumns } from "./crmClientsListTableColumns";
import GroupeItemModal from "./GroupeItemModal";
import AddGroupMembersModal from "./AddGroupMembersModal";
import CrmDocumentModal from "./CrmDocumentModal";
import PlusIcon from "../../components/icons/PlusIcon";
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
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [addDocOpen, setAddDocOpen] = useState(false);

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
      setDocumentRows([...(group.documentRows || [])]);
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
          navigate("/admin/gestion-factures/factures/visualiser", {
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
          navigate("/admin/gestion-factures/factures/nouvelle", {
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
    if (actionId === "visualiser" || actionId === "telecharger") {
      if (doc.fileDataUrl) {
        const a = document.createElement("a");
        a.href = doc.fileDataUrl;
        a.download = doc.name || "document";
        a.target = "_blank";
        a.rel = "noopener";
        a.click();
        return;
      }
      window.alert(
        actionId === "telecharger"
          ? `Aucun fichier joint pour « ${doc.name} ».`
          : `Pas de prévisualisation pour « ${doc.name} » (métadonnées uniquement).`,
      );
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
      {
        key: "owner",
        header: "Rattaché à",
        render: (row) =>
          row.scope === "group" ? "Groupe" : row.clientName || "—",
      },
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
        deleteLabel: "Retirer du groupe",
        onDeleteRow: (row) => {
          setMemberDeleteTargetId(row.id);
          setMemberDeleteOpen(true);
        },
      }),
    [menuOpenMemberId, navigate]
  );

  const docMemberOptions = useMemo(() => {
    const opts = [{ id: "group", label: `Dossier du groupe` }];
    for (const m of group?.members || []) {
      opts.push({ id: m.id, label: m.fullName || m.nom || `Client #${m.id}` });
    }
    return opts;
  }, [group?.members]);

  const persistDeleteDocument = useCallback(
    async (doc) => {
      if (!group || !doc) return;
      if (doc.scope === "group" || (!doc.clientId && doc.scope !== "client")) {
        const next = (group.documents || []).filter(
          (d) => String(d.id) !== String(doc.id),
        );
        await updateGroup(group.id, { documents: next });
        return;
      }
      if (doc.clientId) {
        const client = await getClientById(doc.clientId);
        if (!client) throw new Error("Client introuvable");
        const docs = (client.crmExtended?.documents || []).filter(
          (d) => String(d.id) !== String(doc.id),
        );
        await updateClient(client.id, {
          ...client,
          crmExtended: { ...(client.crmExtended || {}), documents: docs },
        });
      }
    },
    [group],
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
            { label: "CRM", to: "/admin/crm/clients" },
            { label: "Listes des groupes", to: "/admin/crm/groupes" },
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
            { label: "CRM", to: "/admin/crm/clients" },
            { label: "Listes des groupes", to: "/admin/crm/groupes" },
            { label: "Détails", current: true },
          ]}
        />
        <p className="crm-detail-notfound">Groupe introuvable.</p>
        <button type="button" className="crm-btn-ghost" onClick={() => navigate("/admin/crm/groupes")}>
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
        onConfirm={async () => {
          if (deleteDocRow) {
            try {
              await persistDeleteDocument(deleteDocRow);
              setDocDeleteSuccessOpen(true);
              reloadGroup();
            } catch (e) {
              window.alert(e?.message || "Impossible de supprimer le document.");
            }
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
        onSave={async (payload) => {
          try {
            await updateGroup(group.id, payload);
            setEditOpen(false);
            reloadGroup();
          } catch (e) {
            window.alert(e?.message || "Impossible d'enregistrer le groupe.");
          }
        }}
      />
      <AddGroupMembersModal
        open={addMembersOpen}
        onClose={() => setAddMembersOpen(false)}
        groupName={group?.name}
        memberIds={(group?.members || []).map((m) => m.id)}
        onConfirm={async (clientIds) => {
          await addMembersToGroup(group.id, clientIds);
          reloadGroup();
        }}
      />
      <CrmDocumentModal
        open={addDocOpen}
        onClose={() => setAddDocOpen(false)}
        title="Ajouter un document"
        memberOptions={docMemberOptions}
        onSave={async (doc) => {
          const payload = {
            id: doc.id,
            name: doc.name,
            type: doc.type,
            date: doc.date,
            fileDataUrl: doc.fileDataUrl || null,
          };
          if (String(doc.memberId) === "group") {
            const current = Array.isArray(group.documents) ? group.documents : [];
            await updateGroup(group.id, { documents: [...current, payload] });
          } else {
            const client = await getClientById(doc.memberId);
            if (!client) throw new Error("Client introuvable");
            const docs = [...(client.crmExtended?.documents || []), payload];
            await updateClient(client.id, {
              ...client,
              crmExtended: { ...(client.crmExtended || {}), documents: docs },
            });
          }
          reloadGroup();
        }}
      />
      <ConfirmDangerModal
        open={memberDeleteOpen}
        onCancel={() => {
          setMemberDeleteOpen(false);
          setMemberDeleteTargetId(null);
        }}
        onConfirm={async () => {
          if (memberDeleteTargetId != null) {
            try {
              await removeMemberFromGroup(group.id, memberDeleteTargetId);
              setMemberDeleteSuccessOpen(true);
              reloadGroup();
            } catch (e) {
              window.alert(e?.message || "Impossible de retirer le membre.");
            }
          }
          setMemberDeleteOpen(false);
          setMemberDeleteTargetId(null);
        }}
        ariaLabel="Retirer le membre du groupe"
        subjectType="client"
        message={
          memberDeleteLabel
            ? `Retirer ${memberDeleteLabel} de ce groupe ? Le client ne sera pas supprimé.`
            : "Retirer ce client du groupe ? Le client ne sera pas supprimé."
        }
      />
      <SuccessFeedbackModal
        open={memberDeleteSuccessOpen}
        onClose={() => setMemberDeleteSuccessOpen(false)}
        ariaLabel="Membre retiré"
      />

      <BreadcrumbTrail
        items={[
          { label: "CRM", to: "/admin/crm/clients" },
          { label: "Listes des groupes", to: "/admin/crm/groupes" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="crm-detail-title-row">
        <button type="button" className="crm-detail-back" onClick={() => navigate("/admin/crm/groupes")} aria-label="Retour">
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
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginBottom: 12,
                }}
              >
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setAddMembersOpen(true)}
                >
                  <PlusIcon />
                  <span> Ajouter un client </span>
                </button>
              </div>
              {group.members?.length ? (
                <ZebraDataTable columns={memberColumns} rows={group.members} getRowKey={(r) => r.id} />
              ) : (
                <p className="crm-detail-empty">
                  Aucun membre dans ce groupe pour le moment. Ajoutez un client existant ci-dessus.
                </p>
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
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginBottom: 12,
                }}
              >
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setAddDocOpen(true)}
                >
                  <PlusIcon />
                  <span> Ajouter un document </span>
                </button>
              </div>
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
