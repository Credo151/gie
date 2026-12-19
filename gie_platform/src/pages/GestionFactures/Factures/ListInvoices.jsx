import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Table, Badge, AddButton } from "../../../components/ui";
import Breadcrumb from "../../../components/navigation/Breadcrumb";
import { ExporterButton, ImporterButton } from "../../../components/shared";
import { ActionsDropdown, invoiceActions } from "../../../components/OptionAction";
import { getFactures, getFactureById, deleteFacture, updateFacture, createFacture, sendFactureLienPaiement, encaisserFacture } from "../../../services/factureService";
import { parseAmountFr } from "../../../utils/invoiceAmounts";
import { getClients, getEntrepots } from "../../../services/clientService";
import { downloadInvoicePdf } from "../../../utils/invoicePdf";
import { ConfirmRelanceModal } from "../../../components/invoices/ConfirmRelanceModal";
import TablePagination from "../../../components/ui/TablePagination";
import RhListFilterToggle from "../../../components/features/ressources-humaines/RhListFilterToggle";
import "./list-invoices.css";

const HEADERS = [
    { key: "nom", label: "Nom", align: "left", minWidth: "112px" },
    { key: "facture", label: "Facture", align: "left" },
    { key: "client", label: "Client", align: "left" },
    { key: "date", label: "Date", align: "left" },
    { key: "total", label: "Total", align: "left" },
    { key: "statut", label: "Statut", align: "left", width: "100px" },
    { key: "actions", label: "Actions", align: "center", width: "80px" },
];

const STATUT_VARIANT = {
    "Payé": "success",
    "Créditée": "success",
    "Partiellement payée": "warning",
    "En attente": "warning",
    "Brouillon": "default",
    "Refusée": "error",
};

const MODES_ENCAISSEMENT = ["Virement", "Mobile Money", "Espèces", "Chèque", "Carte", "Autre"];

async function findClientForFacture(facture, clientsList) {
    if (facture.clientId != null) {
        const byId = clientsList.find((c) => String(c.id) === String(facture.clientId));
        if (byId) return byId;
    }
    const target = (facture.client || "").trim().toLowerCase();
    if (!target) return null;
    return clientsList.find((c) => (c.nom || "").trim().toLowerCase() === target) ?? null;
}

export default function ListInvoices() {
    const navigate = useNavigate();
    const [data, setData] = useState([]);
    const [clients, setClients] = useState([]);
    const [relance, setRelance] = useState(null);
    const [page, setPage] = useState(1);
    const perPage = 10;
    const [recherche, setRecherche] = useState("");
    const [filtreStatut, setFiltreStatut] = useState("");
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [encaissement, setEncaissement] = useState(null);

    const reload = useCallback(() => {
        getFactures().then(setData).catch(console.error);
    }, []);

    useEffect(() => {
        reload();
    }, [reload]);

    useEffect(() => {
        getClients()
            .then(setClients)
            .catch(() => setClients([]));
    }, []);

    const breadcrumbItems = [
        { label: "Gestion des factures", href: "#" },
        { label: "Factures", active: true },
    ];

    const handleImport = async (rows) => {
        if (!rows?.length) return;
        try {
            for (const [idx, r] of rows.entries()) {
                await createFacture({
                    nom: r.nom || r.Nom || `Facture${data.length + idx + 1}`,
                    facture: r.facture || r.Facture || "",
                    client: r.client || r.Client || "",
                    date: r.date || r.Date || "",
                    total: r.total || r.Total || "0",
                    statut: r.statut || r.Statut || "En attente",
                    lignes: [],
                });
            }
            reload();
        } catch (e) {
            console.error(e);
            window.alert(e?.message || "Import impossible.");
        }
    };

    const filtered = useMemo(() => {
        let list = data;
        const q = recherche.trim().toLowerCase();
        if (q) {
            list = list.filter(
                (f) =>
                    f.nom?.toLowerCase().includes(q) ||
                    f.facture?.toLowerCase().includes(q) ||
                    f.client?.toLowerCase().includes(q),
            );
        }
        if (filtreStatut) {
            list = list.filter((f) => f.statut === filtreStatut);
        }
        return list;
    }, [data, recherche, filtreStatut]);

    useEffect(() => {
        setPage(1);
    }, [recherche, filtreStatut]);

    const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));

    useEffect(() => {
        setPage((p) => Math.min(Math.max(1, p), pageCount));
    }, [pageCount]);

    const paginated = useMemo(() => {
        const start = (page - 1) * perPage;
        return filtered.slice(start, start + perPage);
    }, [filtered, page]);

    const handleInvoiceAction = useCallback(
        async (actionId, facture) => {
            try {
                const client = await findClientForFacture(facture, clients);

                switch (actionId) {
                    case "voir": {
                        const detail = await getFactureById(facture.id);
                        if (!detail) return;
                        let entrepotLabel = "";
                        if (client?.entrepotId) {
                            try {
                                const ents = await getEntrepots();
                                entrepotLabel = ents.find((e) => e.id === client.entrepotId)?.label ?? "";
                            } catch {
                                entrepotLabel = "";
                            }
                        }
                        navigate("/admin/gestion-factures/factures/visualiser", {
                            state: {
                                factureId: detail.id,
                                factureNumero: detail.facture || facture.facture || "",
                                reference: detail.nom || "",
                                date: detail.date || facture.date || "",
                                statut: detail.statut || facture.statut || "",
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
                        break;
                    }
                    case "telecharger": {
                        const detail = await getFactureById(facture.id);
                        if (detail) await downloadInvoicePdf(detail, client);
                        break;
                    }
                    case "editer": {
                        const detail = await getFactureById(facture.id);
                        if (!detail) return;
                        navigate("/admin/gestion-factures/factures/nouvelle", {
                            state: {
                                editInvoice: {
                                    factureId: detail.id,
                                    factureNumero: detail.facture || "",
                                    statut: detail.statut || facture.statut || "",
                                    clientName: detail.client || facture.client || "",
                                    selectedClient: client,
                                    rows: detail.lignes,
                                    description: detail.description || "",
                                    codePromo: detail.codePromo || "",
                                    rabaisFcfa: detail.rabaisFcfa || "",
                                    paiement: detail.paiement || null,
                                },
                            },
                        });
                        break;
                    }
                    case "relanceMail": {
                        const email = client?.email?.trim() || "—";
                        setRelance({
                            type: "mail",
                            factureId: facture.id,
                            clientName: facture.client || "—",
                            contact: email,
                        });
                        break;
                    }
                    case "relanceSms": {
                        const tel = client?.telephone?.trim() || "—";
                        setRelance({
                            type: "sms",
                            clientName: facture.client || "—",
                            contact: tel,
                        });
                        break;
                    }
                    case "changerStatut": {
                        if (["Payé", "Créditée", "Partiellement payée"].includes(facture.statut)) {
                            window.alert("Ce statut suit les encaissements et les avoirs.");
                            break;
                        }
                        const next = facture.statut === "Brouillon"
                            ? "En attente"
                            : facture.statut === "En attente"
                              ? "Refusée"
                              : "En attente";
                        await updateFacture(facture.id, { statut: next });
                        reload();
                        break;
                    }
                    case "annuler": {
                        if (Number(facture.totalEncaisse) > 0) {
                            window.alert("Cette facture a déjà été encaissée. Passez une note de crédit.");
                            break;
                        }
                        await updateFacture(facture.id, { statut: "Refusée" });
                        reload();
                        break;
                    }
                    case "payer": {
                        setEncaissement(facture);
                        break;
                    }
                    case "supprimer": {
                        if (!window.confirm(`Supprimer la facture ${facture.facture || facture.nom} ?`)) {
                            break;
                        }
                        await deleteFacture(facture.id);
                        reload();
                        break;
                    }
                    case "imprimer": {
                        const detail = await getFactureById(facture.id);
                        if (detail) {
                            await downloadInvoicePdf(detail, client, { mode: "print" });
                        }
                        break;
                    }
                    default:
                        console.log(actionId, facture);
                }
            } catch (e) {
                console.error(e);
                window.alert(e?.message || "Action impossible.");
            }
        },
        [clients, navigate, reload]
    );

    const closeRelance = () => setRelance(null);

    const confirmRelance = async () => {
        if (relance?.type === "mail") {
            try {
                await sendFactureLienPaiement(relance.factureId, {
                    to: relance.contact,
                    clientName: relance.clientName,
                });
                window.alert(
                  relance.contact && relance.contact !== "—"
                    ? `Lien de paiement envoyé à ${relance.contact}.`
                    : "Relance enregistrée (aucun e-mail client).",
                );
            } catch (err) {
                window.alert(err?.message || "Envoi impossible.");
            }
        } else if (relance?.type === "sms") {
            console.info("[relance SMS] envoi simulé vers", relance.contact);
        }
        closeRelance();
    };

    return (
        <div className="list-invoices-page">
            <ConfirmRelanceModal
                open={!!relance}
                type={relance?.type || "mail"}
                clientName={relance?.clientName || ""}
                contact={relance?.contact || "—"}
                onConfirm={confirmRelance}
                onCancel={closeRelance}
            />

            <div className="list-invoices-page__header-block">
                <Breadcrumb items={breadcrumbItems} />

                <div className="list-invoices-page__toolbar">
                    <h1 className="list-invoices-page__title list-page-header__title-row">
                        <span className="list-page-header__title-text">Liste des factures</span>
                        <RhListFilterToggle
                            open={filtersOpen}
                            onToggle={() => setFiltersOpen((o) => !o)}
                            controlsId="factures-list-filters"
                        />
                    </h1>

                    <div className="list-invoices-page__actions">
                        <ExporterButton data={filtered} filename="factures.csv" className="btn-outline">
                            Exporter
                        </ExporterButton>
                        <ImporterButton onImport={handleImport} className="btn-outline">
                            Importer
                        </ImporterButton>
                        <AddButton
                            label="une facture"
                            onClick={() => navigate("/admin/gestion-factures/factures/nouvelle", { state: {} })}
                        />
                    </div>
                </div>
            </div>

            {filtersOpen ? (
                <div id="factures-list-filters" className="rh-list-filters">
                    <label className="rh-list-filter rh-list-filter--search">
                        <span>Recherche</span>
                        <input
                            type="search"
                            className="crm-input"
                            value={recherche}
                            onChange={(e) => setRecherche(e.target.value)}
                            placeholder="Nom, n° facture, client…"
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
                            <option value="Brouillon">Brouillon</option>
                            <option value="Payé">Payé</option>
                            <option value="Partiellement payée">Partiellement payée</option>
                            <option value="Créditée">Créditée</option>
                            <option value="En attente">En attente</option>
                            <option value="Refusée">Refusée</option>
                        </select>
                    </label>
                    <div className="rh-list-filter-reset">
                        <button
                            type="button"
                            className="btn-outline"
                            onClick={() => {
                                setRecherche("");
                                setFiltreStatut("");
                            }}
                        >
                            Réinitialiser
                        </button>
                    </div>
                </div>
            ) : null}

            <Table
                className="list-invoices-table-wrap"
                headers={HEADERS}
                data={paginated}
                renderRow={(item) => (
                    <>
                        <td className="ui-table-td">{item.nom}</td>
                        <td className="ui-table-td">{item.facture}</td>
                        <td className="ui-table-td">{item.client}</td>
                        <td className="ui-table-td">{item.date}</td>
                        <td className="ui-table-td">
                            {item.total}
                            {Number.isFinite(Number(item.solde)) && Number(item.solde) + 0.01 < Number(item.montantDu || 0) ? (
                                <span className="list-invoices-solde">Solde {item.soldeAffiche}</span>
                            ) : null}
                        </td>
                        <td className="ui-table-td">
                            <Badge variant={STATUT_VARIANT[item.statut] || "default"} size="md">
                                {item.statut}
                            </Badge>
                        </td>
                        <td className="ui-table-td ui-table-cell--center">
                            <ActionsDropdown
                                actions={invoiceActions.filter((action) => {
                                    if (action.id !== "payer") return true;
                                    if (item.statut === "Brouillon" || item.statut === "Refusée") return false;
                                    return !(Number.isFinite(Number(item.solde)) && Number(item.solde) <= 0.009);
                                })}
                                item={item}
                                onAction={handleInvoiceAction}
                                align="right"
                            />
                        </td>
                    </>
                )}
            />

            <TablePagination
                page={page}
                pageCount={pageCount}
                totalItems={filtered.length}
                perPage={perPage}
                onPageChange={setPage}
                formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} factures`}
            />

            {encaissement ? (
                <EncaissementModal
                    facture={encaissement}
                    onClose={() => setEncaissement(null)}
                    onDone={() => {
                        setEncaissement(null);
                        reload();
                    }}
                />
            ) : null}
        </div>
    );
}

function EncaissementModal({ facture, onClose, onDone }) {
    const solde = Number(facture.solde);
    const [montant, setMontant] = useState(
        Number.isFinite(solde) && solde > 0 ? String(solde) : "",
    );
    const [mode, setMode] = useState(MODES_ENCAISSEMENT[0]);
    const [reference, setReference] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        if (saving) return;
        if (reference.trim().length < 4) {
            setError("Indiquez une référence (reçu, n° de transaction, au moins 4 caractères).");
            return;
        }
        if (parseAmountFr(montant) <= 0) {
            setError("Le montant doit être supérieur à zéro.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            await encaisserFacture(facture.id, {
                montant,
                mode,
                reference: reference.trim(),
            });
            onDone();
        } catch (err) {
            setError(err?.message || "Encaissement impossible.");
            setSaving(false);
        }
    };

    return (
        <div className="relance-modal-backdrop" role="presentation" onClick={onClose}>
            <form
                className="relance-modal"
                onClick={(event) => event.stopPropagation()}
                onSubmit={submit}
            >
                <h2 style={{ margin: "0 0 8px", fontSize: 18 }}>Encaisser la facture {facture.facture}</h2>
                <p className="relance-modal__text">
                    Solde ouvert : {facture.soldeAffiche || facture.total}. Le statut passe à Payé seulement quand ce solde est couvert.
                </p>
                <div className="enc-form">
                    <label>
                        Montant
                        <input className="crm-input" value={montant} onChange={(event) => setMontant(event.target.value)} />
                    </label>
                    <label>
                        Mode
                        <select className="crm-select" value={mode} onChange={(event) => setMode(event.target.value)}>
                            {MODES_ENCAISSEMENT.map((item) => (
                                <option key={item} value={item}>{item}</option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Référence
                        <input
                            className="crm-input"
                            value={reference}
                            placeholder="N° de virement, reçu, transaction"
                            onChange={(event) => setReference(event.target.value)}
                        />
                    </label>
                    {error ? <p style={{ margin: 0, color: "#9f2d1c" }}>{error}</p> : null}
                </div>
                <div className="relance-modal__actions">
                    <button type="button" className="relance-modal__btn relance-modal__btn--secondary" onClick={onClose}>
                        Annuler
                    </button>
                    <button type="submit" className="relance-modal__btn relance-modal__btn--primary" disabled={saving}>
                        {saving ? "Enregistrement…" : "Encaisser"}
                    </button>
                </div>
            </form>
        </div>
    );
}
