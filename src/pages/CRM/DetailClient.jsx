import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import { getClientById } from "../../services/clientService";
import {
  CLIENTS_UPDATED_EVENT,
  deleteClientFromUnifiedList,
  getClientDisplayContactName,
} from "../../services/unifiedClientRegistry";
import {
  formatBillingCountryDisplay,
  formatClientMatricule,
  resolveBillingCountryIso2,
} from "../../utils/countryIso";
import {
  IconWalletExpenses,
  IconTotalDue,
  IconTotalDiscount,
} from "../../components/icons/CrmClientDetailStatIcons";

const DETAIL_TABS = [
  { id: "billing", label: "Adresse de facturation" },
  { id: "shipping", label: "Adresse de livraison" },
  { id: "invoices", label: "Les factures" },
  { id: "dossier", label: "Dossier rattaché" },
];

/** Clé de rapprochement factures mock (nom client sur la facture). */
function facturesForClient(client, list) {
  if (!client || !list?.length) return [];
  const contact = client.crmExtended?.billing?.contactName;
  let key = "";
  if (contact != null && String(contact).trim() !== "") {
    key = String(contact).trim().toLowerCase();
  } else {
    key = String(client.nom || "")
      .split("—")[0]
      .trim()
      .toLowerCase();
  }
  if (!key) return [];
  return list.filter((f) => (f.client || "").trim().toLowerCase() === key);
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
    fetch("/data/factures.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => (Array.isArray(d) ? setFactures(d) : setFactures([])))
      .catch(() => setFactures([]));
  }, []);

  useEffect(() => {
    const onUpd = () => {
      getClientById(clientId)
        .then((c) => setClient(c))
        .catch(() => navigate("/crm/clients", { replace: true }));
    };
    window.addEventListener(CLIENTS_UPDATED_EVENT, onUpd);
    return () => window.removeEventListener(CLIENTS_UPDATED_EVENT, onUpd);
  }, [clientId, navigate]);

  const ex = client?.crmExtended;
  const stats = ex?.stats;

  const linkedInvoices = useMemo(
    () => (client ? facturesForClient(client, factures) : []),
    [client, factures]
  );

  const headerMatricule = useMemo(() => {
    if (!client) return "—";
    return formatClientMatricule(resolveBillingCountryIso2(client), client.id);
  }, [client]);

  const invoiceColumns = useMemo(
    () => [
      { key: "facture", header: "N° facture", render: (row) => row.facture },
      { key: "date", header: "Date", render: (row) => row.date },
      { key: "total", header: "Montant", render: (row) => row.total },
      {
        key: "statut",
        header: "Statut",
        render: (row) => <span className="crm-detail-invoice-stat">{row.statut}</span>,
      },
    ],
    []
  );

  const dossierColumns = useMemo(
    () => [
      { key: "name", header: "Document", render: (row) => row.name },
      { key: "type", header: "Type", render: (row) => row.type },
      { key: "date", header: "Date d'ajout", render: (row) => row.date },
    ],
    []
  );

  const dossierRows = ex?.documents && Array.isArray(ex.documents) ? ex.documents : [];

  if (loadError === "notfound" || loadError === "missing") {
    return (
      <div className="crm-detail-client">
        <BreadcrumbTrail
          items={[
            { label: "CRM", to: "/crm/clients" },
            { label: "Liste des clients", to: "/crm/clients" },
            { label: "Détails", current: true },
          ]}
        />
        <p className="crm-detail-notfound">Client introuvable.</p>
        <button type="button" className="crm-btn-ghost" onClick={() => navigate("/crm/clients")}>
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
        onConfirm={() => {
          deleteClientFromUnifiedList(client.id);
          setDeleteOpen(false);
          navigate("/crm/clients", { replace: true });
        }}
        ariaLabel="Supprimer le client"
        subjectType="client"
        message={`Supprimer ${getClientDisplayContactName(client)} ? Cette action est irréversible.`}
      />

      <BreadcrumbTrail
        items={[
          { label: "CRM", to: "/crm/clients" },
          { label: "Liste des clients", to: "/crm/clients" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="crm-detail-title-row">
        <button type="button" className="crm-detail-back" onClick={() => navigate("/crm/clients")} aria-label="Retour">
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
                  navigate(`/crm/clients/${client.id}/modifier`);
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
