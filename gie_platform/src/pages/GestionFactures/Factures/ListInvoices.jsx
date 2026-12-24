import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Table, Badge, AddButton } from "../../../components/ui";
import Breadcrumb from "../../../components/navigation/Breadcrumb";
import { ExporterButton, ImporterButton } from "../../../components/shared";
import { ActionsDropdown, invoiceActions } from "../../../components/OptionAction";
import { getFactures, getFactureById, deleteFacture, updateFacture, createFacture, sendFactureRelance, relancerFacturesEnRetard, encaisserFacture, getEncaissements, decideEncaissement } from "../../../services/factureService";
import { parseAmountFr } from "../../../utils/invoiceAmounts";
import { getClients, getEntrepots } from "../../../services/clientService";
import { downloadInvoicePdf } from "../../../utils/invoicePdf";
import { ConfirmRelanceModal } from "../../../components/invoices/ConfirmRelanceModal";
import TablePagination from "../../../components/ui/TablePagination";
import RhListFilterToggle from "../../../components/features/ressources-humaines/RhListFilterToggle";
import EmptyState, { ListSkeleton } from "../../../components/ui/EmptyState";
import PlusIcon from "../../../components/icons/PlusIcon";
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

const SETTLED_STATUTS = ["Payé", "Créditée", "Partiellement payée"];
const PENDING_ENCAISSEMENTS = new Set(["déclaré", "en_attente"]);

/** Une facture émise est verrouillée : ni édition ni suppression, seulement annulation ou avoir. */
function isActionAvailable(actionId, facture) {
    const draft = facture.statut === "Brouillon";
    const cancelled = facture.statut === "Refusée";
    switch (actionId) {
        case "editer":
        case "supprimer":
            return draft;
        case "annuler":
            return !draft && !cancelled && !(Number(facture.totalEncaisse) > 0);
        case "changerStatut":
            return !SETTLED_STATUTS.includes(facture.statut);
        case "payer":
            if (draft || cancelled) return false;
            return Number(facture.paiementsDeclares) > 0
                || !(Number.isFinite(Number(facture.solde)) && Number(facture.solde) <= 0.009);
        case "relanceMail":
        case "relanceSms":
            if (draft || cancelled || ["Payé", "Créditée"].includes(facture.statut)) return false;
            return !(Number.isFinite(Number(facture.solde)) && Number(facture.solde) <= 0.009);
        default:
            return true;
    }
}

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
    const [bulkRelancing, setBulkRelancing] = useState(false);
    const [loading, setLoading] = useState(true);

    const overdueCount = useMemo(
        () => data.filter((f) => Boolean(f.enRetard)).length,
        [data],
    );

    const reload = useCallback(() => {
        getFactures()
            .then(setData)
            .catch(console.error)
            .finally(() => setLoading(false));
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
                const total = r.total || r.Total || "0";
                await createFacture({
                    nom: r.nom || r.Nom || `Facture${data.length + idx + 1}`,
                    facture: r.facture || r.Facture || "",
                    client: r.client || r.Client || "",
                    date: r.date || r.Date || "",
                    total,
                    statut: r.statut || r.Statut || "En attente",
                    lignes: [
                        { nom: "Montant importé", quantite: "1", prixUnitaire: String(parseAmountFr(total)), tva: "0" },
                    ],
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
        if (filtreStatut === "__RETARD__") {
            list = list.filter((f) => Boolean(f.enRetard));
        } else if (filtreStatut) {
            list = list.filter((f) => f.statut === filtreStatut);
        }
        return list;
    }, [data, recherche, filtreStatut]);

    const activeFilters = [recherche.trim(), filtreStatut].filter(Boolean).length;
    const resetFilters = () => {
        setRecherche("");
        setFiltreStatut("");
    };
    const openCreate = () => navigate("/admin/gestion-factures/factures/nouvelle", { state: {} });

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
                                date: detail.dateIso || detail.date || facture.date || "",
                                dateEcheance: detail.dateEcheance || facture.dateEcheance || "",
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
                                    dateFacture: detail.dateIso || detail.date || "",
                                    dateEcheance: detail.dateEcheance || "",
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
                            facture,
                            clientName: facture.client || "—",
                            contact: email,
                        });
                        break;
                    }
                    case "relanceSms": {
                        const tel = client?.telephone?.trim() || "—";
                        setRelance({
                            type: "sms",
                            facture,
                            clientName: facture.client || "—",
                            contact: tel,
                        });
                        break;
                    }
                    case "changerStatut": {
                        if (SETTLED_STATUTS.includes(facture.statut)) {
                            window.alert("Ce statut suit les encaissements et les avoirs.");
                            break;
                        }
                        const next = facture.statut === "Brouillon"
                            ? "En attente"
                            : facture.statut === "En attente"
                              ? "Refusée"
                              : "En attente";
                        if (next === "Refusée" && !window.confirm(`Annuler la facture ${facture.facture} ?`)) {
                            break;
                        }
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

    const confirmRelance = async ({ to, message } = {}) => {
        if (!relance?.facture?.id) {
            closeRelance();
            return;
        }
        const res = await sendFactureRelance(relance.facture.id, {
            canal: relance.type,
            to,
            message,
        });
        closeRelance();
        reload();
        const statut = res?.relance?.statut || "enregistrée";
        window.alert(
            relance.type === "sms"
                ? `Relance SMS enregistrée pour ${to} (${statut}).`
                : `Relance e-mail (${statut}) pour ${to}.`,
        );
    };

    const handleRelancerRetards = async () => {
        if (!overdueCount || bulkRelancing) return;
        if (!window.confirm(`Envoyer un e-mail de relance pour les ${overdueCount} facture(s) en retard ?`)) {
            return;
        }
        setBulkRelancing(true);
        try {
            const res = await relancerFacturesEnRetard();
            const details = [
                `${res.envoyeesCount || 0} relance(s) envoyée(s)`,
                ...(res.sansEmail ? [`${res.sansEmail} sans e-mail client`] : []),
                ...(res.dejaRelanceesAujourdhui ? [`${res.dejaRelanceesAujourdhui} déjà relancée(s) aujourd'hui`] : []),
            ];
            window.alert(details.join(" · "));
            reload();
        } catch (err) {
            window.alert(err?.message || "Relance groupée impossible.");
        } finally {
            setBulkRelancing(false);
        }
    };

    return (
        <div className="list-invoices-page">
            <ConfirmRelanceModal
                open={!!relance}
                type={relance?.type || "mail"}
                facture={relance?.facture || null}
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
                            activeCount={activeFilters}
                        />
                    </h1>

                    <div className="list-invoices-page__actions">
                        {overdueCount > 0 ? (
                            <button
                                type="button"
                                className="btn-outline"
                                disabled={bulkRelancing}
                                onClick={handleRelancerRetards}
                            >
                                {bulkRelancing ? "Relance…" : `Relancer les retards (${overdueCount})`}
                            </button>
                        ) : null}
                        <ExporterButton data={filtered} filename="factures.csv" className="btn-outline">
                            Exporter
                        </ExporterButton>
                        <ImporterButton onImport={handleImport} className="btn-outline">
                            Importer
                        </ImporterButton>
                        <AddButton label="une facture" onClick={openCreate} />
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
                            <option value="__RETARD__">En retard</option>
                            <option value="Refusée">Refusée</option>
                        </select>
                    </label>
                    <div className="rh-list-filter-reset">
                        <button type="button" className="btn-outline" onClick={resetFilters} disabled={!activeFilters}>
                            Réinitialiser
                        </button>
                    </div>
                </div>
            ) : null}

            {loading ? (
                <ListSkeleton label="Chargement des factures…" />
            ) : filtered.length === 0 ? (
                <EmptyState
                    icon="invoice"
                    filtered={data.length > 0}
                    onResetFilters={resetFilters}
                    title="Aucune facture"
                    hint="Créez votre première facture : elle sera numérotée automatiquement et vous pourrez l'envoyer, la relancer et suivre son encaissement."
                    actions={
                        <button type="button" className="btn-primary" onClick={openCreate}>
                            <PlusIcon />
                            <span>Nouvelle facture</span>
                        </button>
                    }
                />
            ) : (
                <>
                    <Table
                        className="list-invoices-table-wrap"
                        headers={HEADERS}
                        data={paginated}
                        renderRow={(item) => (
                            <>
                                <td className="ui-table-td">{item.nom}</td>
                                <td className="ui-table-td">{item.facture}</td>
                                <td className="ui-table-td">{item.client}</td>
                                <td className="ui-table-td">
                                    {item.date}
                                    {item.dateEcheanceAffiche && item.statut !== "Brouillon" ? (
                                        <span className={`list-invoices-solde${item.enRetard ? " list-invoices-solde--overdue" : ""}`}>
                                            Éch. {item.dateEcheanceAffiche}
                                        </span>
                                    ) : null}
                                </td>
                                <td className="ui-table-td">
                                    {item.total}
                                    {Number.isFinite(Number(item.solde)) && Number(item.solde) + 0.01 < Number(item.montantDu || 0) ? (
                                        <span className="list-invoices-solde">Solde {item.soldeAffiche}</span>
                                    ) : null}
                                </td>
                                <td className="ui-table-td">
                                    <div className="list-invoices-status-stack">
                                        <Badge variant={STATUT_VARIANT[item.statut] || "default"} size="md">
                                            {item.statut}
                                        </Badge>
                                        {item.enRetard ? (
                                            <Badge variant="error" size="sm">
                                                En retard{item.joursRetard ? ` (${item.joursRetard} j)` : ""}
                                            </Badge>
                                        ) : null}
                                    </div>
                                    {Number(item.paiementsDeclares) > 0 ? (
                                        <span className="list-invoices-solde">Paiement déclaré à valider</span>
                                    ) : null}
                                    {Number(item.relancesCount) > 0 ? (
                                        <span className="list-invoices-solde">
                                            Relancée {item.relancesCount} fois
                                        </span>
                                    ) : null}
                                </td>
                                <td className="ui-table-td ui-table-cell--center">
                                    <ActionsDropdown
                                        actions={invoiceActions.filter((action) => isActionAvailable(action.id, item))}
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
                </>
            )}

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
    const [pending, setPending] = useState([]);

    useEffect(() => {
        let ignore = false;
        getEncaissements(facture.id)
            .then((list) => {
                if (!ignore) setPending(list.filter((enc) => PENDING_ENCAISSEMENTS.has(enc.statut)));
            })
            .catch(() => {});
        return () => {
            ignore = true;
        };
    }, [facture.id]);

    const decide = async (enc, decision) => {
        if (saving) return;
        if (decision === "valider" && !window.confirm(
            `Confirmer la réception de ${enc.montant} (réf. ${enc.reference}) ? Le solde de la facture sera mis à jour.`,
        )) return;
        setSaving(true);
        setError("");
        try {
            await decideEncaissement(facture.id, enc.id, decision);
            onDone();
        } catch (err) {
            setError(err?.message || "Action impossible.");
            setSaving(false);
        }
    };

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
                {pending.length ? (
                    <div className="enc-pending">
                        <strong>Paiements à vérifier</strong>
                        {pending.map((enc) => (
                            <div key={enc.id} className="enc-pending__row">
                                <span>
                                    {enc.montant} {enc.devise || ""} · {enc.mode} · réf. {enc.reference}
                                    {enc.statut === "en_attente" ? " (passerelle, non confirmé)" : " (déclaré par le client)"}
                                </span>
                                <span className="enc-pending__actions">
                                    <button type="button" className="relance-modal__btn relance-modal__btn--primary" disabled={saving} onClick={() => decide(enc, "valider")}>
                                        Valider
                                    </button>
                                    <button type="button" className="relance-modal__btn relance-modal__btn--secondary" disabled={saving} onClick={() => decide(enc, "rejeter")}>
                                        Rejeter
                                    </button>
                                </span>
                            </div>
                        ))}
                    </div>
                ) : null}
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
