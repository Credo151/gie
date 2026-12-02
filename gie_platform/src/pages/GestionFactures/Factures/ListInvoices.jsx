import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Table, Badge, AddButton } from "../../../components/ui";
import Breadcrumb from "../../../components/navigation/Breadcrumb";
import { ExporterButton, ImporterButton } from "../../../components/shared";
import { ActionsDropdown, invoiceActions } from "../../../components/OptionAction";
import { getFactures, getFactureById, deleteFacture, updateFacture, createFacture, sendFactureLienPaiement } from "../../../services/factureService";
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
    "En attente": "warning",
    "Brouillon": "default",
    "Refusée": "error",
};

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
                        const next =
                            facture.statut === "Brouillon"
                                ? "En attente"
                                : facture.statut === "Payé"
                                  ? "En attente"
                                  : facture.statut === "En attente"
                                    ? "Refusée"
                                    : "Payé";
                        await updateFacture(facture.id, { statut: next });
                        reload();
                        break;
                    }
                    case "annuler": {
                        await updateFacture(facture.id, { statut: "Refusée" });
                        reload();
                        break;
                    }
                    case "payer": {
                        await updateFacture(facture.id, { statut: "Payé" });
                        reload();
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
                        <td className="ui-table-td">{item.total}</td>
                        <td className="ui-table-td">
                            <Badge variant={STATUT_VARIANT[item.statut] || "default"} size="md">
                                {item.statut}
                            </Badge>
                        </td>
                        <td className="ui-table-td ui-table-cell--center">
                            <ActionsDropdown
                                actions={invoiceActions}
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
        </div>
    );
}
