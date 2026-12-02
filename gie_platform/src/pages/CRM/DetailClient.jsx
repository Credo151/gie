import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import Badge from "../../components/ui/Badge";
import {
  deleteClient,
  getClientById,
  getEntrepots,
  updateClient,
} from "../../services/clientService";
import {
  CLIENTS_UPDATED_EVENT,
  getClientDisplayContactName,
} from "../../services/unifiedClientRegistry";
import { getFactures, getFactureById } from "../../services/factureService";
import {
  formatBillingCountryDisplay,
  formatClientMatricule,
  resolveBillingCountryIso2,
} from "../../utils/countryIso";
import { parseAmountFr } from "../../utils/invoiceAmounts";
import { formatCurrency, resolveCompanyCurrency } from "../../utils/currency";
import { getFiscalConfig } from "../../services/fiscalConfigService";
import {
  IconWalletExpenses,
  IconTotalDue,
  IconTotalDiscount,
} from "../../components/icons/CrmClientDetailStatIcons";
import CrmDocumentModal from "./CrmDocumentModal";
import PlusIcon from "../../components/icons/PlusIcon";
import { ActionsDropdown } from "../../components/OptionAction";
import {
  EyeIcon,
  DownloadIcon,
  TrashIcon,
} from "../../components/OptionAction/InvoiceActionIcons";

const CLIENT_DOCUMENT_ACTIONS = [
  { id: "visualiser", icon: EyeIcon, label: "Visualiser" },
  { id: "telecharger", icon: DownloadIcon, label: "Télécharger" },
  { id: "supprimer", icon: TrashIcon, label: "Supprimer", variant: "danger" },
];

const DETAIL_TABS = [
  { id: "billing", label: "Adresse de facturation" },
  { id: "shipping", label: "Adresse de livraison" },
  { id: "invoices", label: "Les factures" },
  { id: "dossier", label: "Dossier rattaché" },
];

const INVOICE_STATUT_VARIANT = {
  Payé: "success",
  Payée: "success",
  "En attente": "warning",
  Brouillon: "default",
  Refusée: "error",
};

/** Factures liées au client (clientId prioritaire, sinon rapprochement par nom). */
function facturesForClient(client, list) {
  if (!client || !list?.length) return [];
  const idStr = String(client.id);
  const names = new Set();
  const addName = (value) => {
    const key = String(value || "")
      .split("—")[0]
      .trim()
      .toLowerCase();
    if (key) names.add(key);
  };
  addName(client.nom);
  addName(getClientDisplayContactName(client));
  addName(client.crmExtended?.billing?.contactName);
  addName(client.crmExtended?.billing?.entreprise);

  const matched = list.filter((f) => {
    if (f.clientId != null && String(f.clientId) === idStr) return true;
    const fc = String(f.client || "")
      .trim()
      .toLowerCase();
    return Boolean(fc && names.has(fc));
  });

  return matched.sort((a, b) => {
    const ta = a.createdAt ? Date.parse(a.createdAt) : Number(a.id) || 0;
    const tb = b.createdAt ? Date.parse(b.createdAt) : Number(b.id) || 0;
    return tb - ta;
  });
}

function moneyLabel(amount) {
  return formatCurrency(
    Math.max(0, Number(amount) || 0),
    resolveCompanyCurrency(getFiscalConfig()),
  );
}

function Kv({ label, value }) {
  const v = value != null && String(value).trim() !== "" ? String(value) : "—";
  return (
    <div className="crm-detail-kv">
      <span className="crm-detail-kv-label">{label}</span>
      <span className="crm-detail-kv-value">{v}</span>
    </div>
  );
}

export default function DetailClient() {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const [client, setClient] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [factures, setFactures] = useState([]);
  const [tab, setTab] = useState("billing");
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addDocOpen, setAddDocOpen] = useState(false);
  const [deleteDocRow, setDeleteDocRow] = useState(null);

  const reloadClient = useCallback(() => {
    if (clientId == null || clientId === "") {
      setLoadError("missing");
      return;
    }
    setLoadError(null);
    getClientById(clientId)
      .then((c) => {
        setClient(c);
        setLoadError(null);
      })
      .catch(() => {
        setClient(null);
        setLoadError("notfound");
      });
  }, [clientId]);

  useEffect(() => {
    reloadClient();
  }, [reloadClient]);

  useEffect(() => {
    getFactures()
      .then((d) => setFactures(Array.isArray(d) ? d : []))
      .catch(() => setFactures([]));
  }, [clientId]);

  useEffect(() => {
    const onUpd = () => {
      getClientById(clientId)
        .then((c) => setClient(c))
        .catch(() => navigate("/admin/crm/clients", { replace: true }));
      getFactures()
        .then((d) => setFactures(Array.isArray(d) ? d : []))
        .catch(() => {});
    };
    window.addEventListener(CLIENTS_UPDATED_EVENT, onUpd);
    return () => window.removeEventListener(CLIENTS_UPDATED_EVENT, onUpd);
  }, [clientId, navigate]);

  const ex = client?.crmExtended;

  const linkedInvoices = useMemo(
    () => (client ? facturesForClient(client, factures) : []),
    [client, factures],
  );

  const invoiceStats = useMemo(() => {
    let paid = 0;
    let due = 0;
    let discount = 0;
    for (const f of linkedInvoices) {
      const statut = String(f.statut || "").trim();
      const isPaid = statut === "Payé" || statut === "Payée";
      const isPending = statut === "En attente";
      const isDraft = statut === "Brouillon";
      const isRefused = statut === "Refusée";

      if (isDraft || isRefused) continue;

      const amount = parseAmountFr(
        String(f.total || "").replace(/[^\d\s,.-]/g, ""),
      );
      const rabais = parseAmountFr(f.rabaisFcfa || "");

      if (isPaid) {
        paid += amount;
        discount += rabais;
      } else if (isPending) {
        due += amount;
        discount += rabais;
      }
    }
    return {
      /** Pas encore de portefeuille crédit : solde à 0 tant que non alimenté. */
      wallet: moneyLabel(0),
      /** Montants déjà réglés par le client. */
      expenses: moneyLabel(paid),
      /** Uniquement factures émises en attente de paiement. */
      totalDue: moneyLabel(due),
      /** Remises des factures émises (en attente + payées). */
      discount: moneyLabel(discount),
    };
  }, [linkedInvoices]);

  const stats = invoiceStats;

  const headerMatricule = useMemo(() => {
    if (!client) return "—";
    return formatClientMatricule(resolveBillingCountryIso2(client), client.id);
  }, [client]);

  const openInvoice = useCallback(
    async (facture) => {
      try {
        const detail = await getFactureById(facture.id);
        if (!detail) return;
        let entrepotLabel = "";
        if (client?.entrepotId) {
          try {
            const ents = await getEntrepots();
            entrepotLabel =
              ents.find((e) => e.id === client.entrepotId)?.label ?? "";
          } catch {
            entrepotLabel = "";
          }
        }
        navigate("/admin/gestion-factures/factures/visualiser", {
          state: {
            factureId: detail.id,
            clientName: detail.client || facture.client,
            selectedClient: client,
            entrepotLabel,
            rows: detail.lignes,
            description: detail.description || "",
            codePromo: detail.codePromo || "",
            rabaisFcfa: detail.rabaisFcfa || "",
            paiement: detail.paiement || null,
          },
        });
      } catch (e) {
        console.error(e);
      }
    },
    [client, navigate],
  );

  const invoiceColumns = useMemo(
    () => [
      { key: "facture", header: "N° facture", render: (row) => row.facture || "—" },
      { key: "date", header: "Date", render: (row) => row.date || "—" },
      { key: "total", header: "Montant", render: (row) => row.total || "—" },
      {
        key: "statut",
        header: "Statut",
        render: (row) => (
          <Badge variant={INVOICE_STATUT_VARIANT[row.statut] || "default"} size="sm">
            {row.statut || "—"}
          </Badge>
        ),
      },
      {
        key: "actions",
        header: "",
        render: (row) => (
          <button
            type="button"
            className="crm-btn-ghost"
            onClick={() => openInvoice(row)}
          >
            Voir
          </button>
        ),
      },
    ],
    [openInvoice],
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
    if (actionId === "supprimer") setDeleteDocRow(doc);
  }, []);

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
              actions={CLIENT_DOCUMENT_ACTIONS}
              item={row}
              onAction={handleDocumentAction}
              align="right"
            />
          </div>
        ),
      },
    ],
    [handleDocumentAction],
  );

  const dossierRows = ex?.documents && Array.isArray(ex.documents) ? ex.documents : [];

  if (loadError === "notfound" || loadError === "missing") {
    return (
      <div className="crm-detail-client">
        <BreadcrumbTrail
          items={[
            { label: "CRM", to: "/admin/crm/clients" },
            { label: "Liste des clients", to: "/admin/crm/clients" },
            { label: "Détails", current: true },
          ]}
        />
        <p className="crm-detail-notfound">Client introuvable.</p>
        <button type="button" className="crm-btn-ghost" onClick={() => navigate("/admin/crm/clients")}>
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="crm-detail-client crm-detail-loading">
        Chargement…
      </div>
    );
  }

  const bill = ex?.billing;
  const ship = ex?.shipping;

  return (
    <div className="crm-detail-client">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={async () => {
          try {
            await deleteClient(client.id);
            setDeleteOpen(false);
            navigate("/admin/crm/clients", { replace: true });
          } catch (e) {
            window.alert(e?.message || "Impossible de supprimer le client.");
          }
        }}
        ariaLabel="Supprimer le client"
        subjectType="client"
        message={`Supprimer ${getClientDisplayContactName(client)} ? Cette action est irréversible.`}
      />
      <ConfirmDangerModal
        open={!!deleteDocRow}
        onCancel={() => setDeleteDocRow(null)}
        onConfirm={async () => {
          if (!deleteDocRow || !client) return;
          try {
            const docs = (client.crmExtended?.documents || []).filter(
              (d) => String(d.id) !== String(deleteDocRow.id),
            );
            await updateClient(client.id, {
              ...client,
              crmExtended: { ...(client.crmExtended || {}), documents: docs },
            });
            setDeleteDocRow(null);
            reloadClient();
          } catch (e) {
            window.alert(e?.message || "Impossible de supprimer le document.");
          }
        }}
        ariaLabel="Supprimer le document"
        subjectType="document"
        message={`Supprimer « ${deleteDocRow?.name ?? ""} » ?`}
      />
      <CrmDocumentModal
        open={addDocOpen}
        onClose={() => setAddDocOpen(false)}
        title="Ajouter un document"
        onSave={async (doc) => {
          const payload = {
            id: doc.id,
            name: doc.name,
            type: doc.type,
            date: doc.date,
            fileDataUrl: doc.fileDataUrl || null,
          };
          const docs = [...(client.crmExtended?.documents || []), payload];
          await updateClient(client.id, {
            ...client,
            crmExtended: { ...(client.crmExtended || {}), documents: docs },
          });
          reloadClient();
        }}
      />

      <BreadcrumbTrail
        items={[
          { label: "CRM", to: "/admin/crm/clients" },
          { label: "Liste des clients", to: "/admin/crm/clients" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="crm-detail-title-row">
        <button type="button" className="crm-detail-back" onClick={() => navigate("/admin/crm/clients")} aria-label="Retour">
          <span aria-hidden>←</span>
        </button>
        <h1 className="crm-detail-page-title">Détail client</h1>
      </div>

      <section className="crm-detail-header-card">
        <div className="crm-detail-avatar-wrap">
          <ImagePreviewStub
            name={getClientDisplayContactName(client)}
            src={client.avatarUrl}
            className="crm-client-avatar"
          />
        </div>
        <div className="crm-detail-header-main">
          <div className="crm-detail-name-row">
            <h2 className="crm-detail-name">{getClientDisplayContactName(client)}</h2>
            <span className="crm-detail-id-pill" title={`Identifiant interne : ${client.id}`}>
              {headerMatricule !== "—" ? headerMatricule : `ID #${client.id}`}
            </span>
          </div>
          <p className="crm-detail-contact">
            <span>{client.telephone || "—"}</span>
            <span className="crm-detail-contact-sep" aria-hidden>
              |
            </span>
            <span>{client.email || "—"}</span>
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
                { key: "view", label: "Voir détails", icon: "eye", disabled: true },
                { key: "edit", label: "Modifier", icon: "edit" },
                { key: "mail", label: "Envoyez un mail", icon: "mail" },
                { key: "sms", label: "Envoyez un SMS", icon: "sms" },
                { key: "delete", label: "Supprimer", icon: "trash", danger: true },
              ]}
              onAction={(key) => {
                if (key === "delete") {
                  setMenuOpen(false);
                  setDeleteOpen(true);
                  return;
                }
                if (key === "edit") {
                  setMenuOpen(false);
                  navigate(`/admin/crm/clients/${client.id}/modifier`);
                  return;
                }
                if (key === "mail" && client.email) {
                  window.location.href = `mailto:${encodeURIComponent(client.email)}`;
                  return;
                }
                if (key === "sms") {
                  window.alert(`SMS (à brancher) : ${client.telephone || "—"}`);
                }
              }}
            />
          </div>
        </div>
      </section>

      <section className="crm-detail-stats" aria-label="Synthèse financière">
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
        <div className="crm-detail-tabs" role="tablist" aria-label="Sections fiche client">
          {DETAIL_TABS.map((t) => (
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
          {tab === "billing" && (
            <div className="crm-detail-kv-grid">
              {bill ? (
                <>
                  <Kv label="Entreprise" value={bill.entreprise} />
                  <Kv label="Numéro fiscal" value={bill.taxId} />
                  <Kv label="Adresse" value={bill.address} />
                  <Kv label="Ville" value={bill.city} />
                  <Kv label="Région" value={bill.region} />
                  <Kv label="Pays" value={formatBillingCountryDisplay(bill)} />
                  <Kv label="Boîte postale" value={bill.mailbox || ship?.mailbox} />
                  {bill.contactName ? <Kv label="Contact" value={bill.contactName} /> : null}
                </>
              ) : (
                <>
                  <Kv label="Adresse enregistrée" value={client.adresse} />
                  <Kv label="E-mail" value={client.email} />
                  <Kv label="Téléphone" value={client.telephone} />
                </>
              )}
            </div>
          )}

          {tab === "shipping" && (
            <div className="crm-detail-kv-grid">
              {ship ? (
                <>
                  <Kv label="Entreprise" value={ship.entreprise} />
                  <Kv label="Numéro fiscal" value={ship.taxId} />
                  <Kv label="Adresse" value={ship.address} />
                  <Kv label="Ville" value={ship.city} />
                  <Kv label="Région" value={ship.region} />
                  <Kv label="Pays" value={formatBillingCountryDisplay(ship)} />
                  <Kv label="Boîte postale" value={ship.mailbox} />
                  {ship.contactName ? <Kv label="Contact" value={ship.contactName} /> : null}
                  {ship.phone ? <Kv label="Téléphone" value={ship.phone} /> : null}
                  {ship.email ? <Kv label="E-mail" value={ship.email} /> : null}
                </>
              ) : (
                <p className="crm-detail-empty">Aucune adresse de livraison distincte enregistrée.</p>
              )}
            </div>
          )}

          {tab === "invoices" && (
            <div className="crm-detail-table-wrap">
              {linkedInvoices.length ? (
                <ZebraDataTable columns={invoiceColumns} rows={linkedInvoices} getRowKey={(r) => r.id} />
              ) : (
                <p className="crm-detail-empty">Aucune facture liée à ce client pour le moment.</p>
              )}
            </div>
          )}

          {tab === "dossier" && (
            <div className="crm-detail-table-wrap">
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setAddDocOpen(true)}
                >
                  <PlusIcon />
                  <span> Ajouter un document </span>
                </button>
              </div>
              {dossierRows.length ? (
                <ZebraDataTable columns={dossierColumns} rows={dossierRows} getRowKey={(r) => r.id} />
              ) : (
                <p className="crm-detail-empty">Aucun document enregistré pour ce client.</p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
