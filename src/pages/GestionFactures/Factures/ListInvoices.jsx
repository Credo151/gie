import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Table, Badge, AddButton } from "../../../components/ui";
import Breadcrumb from "../../../components/navigation/Breadcrumb";
import { ExporterButton, ImporterButton } from "../../../components/shared";
import { ActionsDropdown, invoiceActions } from "../../../components/OptionAction";
import { getFactures, getFactureById } from "../../../services/factureService";
import { getClients, getEntrepots } from "../../../services/clientService";
import { downloadInvoicePdf } from "../../../utils/invoicePdf";
import { ConfirmRelanceModal } from "../../../components/invoices/ConfirmRelanceModal";
import TablePagination from "../../../components/ui/TablePagination";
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
    "Refusée": "error",
};

async function findClientForFacture(facture, clientsList) {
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

    useEffect(() => {
        getFactures().then(setData).catch(console.error);
    }, []);

    useEffect(() => {
        getClients()
            .then(setClients)
            .catch(() => setClients([]));
    }, []);

    const breadcrumbItems = [
        { label: "Gestion des factures", href: "#" },
        { label: "Factures", active: true },
    ];

    const handleImport = (rows) => {
        if (!rows?.length) return;
        const parsed = rows.map((r, idx) => ({
            id: data.length + idx + 1,
            nom: r.nom || r.Nom || `Facture${data.length + idx + 1}`,
            facture: r.facture || r.Facture || "",
            client: r.client || r.Client || "",
            date: r.date || r.Date || "",
            total: r.total || r.Total || "",
            statut: r.statut || r.Statut || "En attente",
        }));
        setData((prev) => [...prev, ...parsed]);
    };

    const pageCount = Math.max(1, Math.ceil(data.length / perPage));

    useEffect(() => {
        setPage((p) => Math.min(Math.max(1, p), pageCount));
    }, [pageCount]);

    const paginated = useMemo(() => {
        const start = (page - 1) * perPage;
        return data.slice(start, start + perPage);
    }, [data, page]);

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
                        navigate("/gestion-factures/factures/visualiser", {
                            state: {
                                clientName: detail.client || facture.client,
                                selectedClient: client,
                                entrepotLabel,
                                rows: detail.lignes,
                                description: detail.description || "",
                            },
                        });
                        break;
                    }
                    case "telecharger": {
                        const detail = await getFactureById(facture.id);
                        if (detail) downloadInvoicePdf(detail, client);
                        break;
                    }
                    case "editer": {
                        const detail = await getFactureById(facture.id);
                        if (!detail) return;
                        navigate("/gestion-factures/factures/nouvelle", {
                            state: {
                                editInvoice: {
                                    factureId: detail.id,
                                    clientName: detail.client || facture.client || "",
                                    selectedClient: client,
                                    rows: detail.lignes,
                                    description: detail.description || "",
                                },
                            },
                        });
                        break;
                    }
                    case "relanceMail": {
                        const email = client?.email?.trim() || "—";
                        setRelance({
                            type: "mail",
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
                    default:
                        console.log(actionId, facture);
                }
            } catch (e) {
                console.error(e);
            }
        },
        [clients, navigate]
    );

    const closeRelance = () => setRelance(null);

    const confirmRelance = () => {
        if (relance?.type === "mail") {
            console.info("[relance mail] envoi simulé vers", relance.contact);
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
                    <h1 className="list-invoices-page__title">Liste des factures</h1>

                    <div className="list-invoices-page__actions">
                        <ExporterButton data={data} filename="factures.csv" className="btn-outline">
                            Exporter
                        </ExporterButton>
                        <ImporterButton onImport={handleImport} className="btn-outline">
                            Importer
                        </ImporterButton>
                        <AddButton
                            label="une facture"
                            onClick={() => navigate("/gestion-factures/factures/nouvelle", { state: {} })}
                        />
                    </div>
                </div>
            </div>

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
                totalItems={data.length}
                perPage={perPage}
                onPageChange={setPage}
                formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} factures`}
            />
        </div>
    );
}
