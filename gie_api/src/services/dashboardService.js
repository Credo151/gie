import { many, one } from "../db/client.js";
import { HOLDING, SUBSIDIARY } from "../constants/companyTypes.js";
import {
  getCompanyRecord,
  listCompanies,
} from "./companiesService.js";
import { listClients } from "./clientsService.js";
import { listProjects } from "./projectsService.js";
import { listTickets } from "./supportTicketsService.js";
import { listBulletins } from "./paieService.js";
import {
  listEmittedInvoices,
  listReceivedInvoices,
  toEntity,
} from "./tvaControlService.js";

const MONTHS_FR = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

function formatMoney(amount, currency = "XOF") {
  const n = Math.round(Number(amount) || 0);
  const label = currency === "XOF" || currency === "XAF" ? "FCFA" : currency;
  return `${new Intl.NumberFormat("fr-FR").format(n)} ${label}`;
}

const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);
const horsTaxe = (row) => row.montant - (row.tva ?? 0);

/**
 * Indicateurs financiers de l'année civile, dans la devise de l'entreprise
 * (les factures dans une autre devise ne sont pas converties, donc ignorées).
 * Montants HT : la TVA collectée ou payée n'est ni un produit ni une charge.
 * Bénéfice = CA − factures reçues − coût employeur des bulletins (hors annulés).
 */
async function getFinancialSummary(company, now = new Date()) {
  const entity = await toEntity(company, "entreprise");
  const year = String(now.getFullYear());
  const month = `${year}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const inYear = (row) => row.date?.startsWith(year) && row.devise === entity.currency;

  const emitted = await listEmittedInvoices([entity]);
  const ventes = emitted.filter(inYear);
  const achats = (await listReceivedInvoices([entity])).filter(inYear);
  const bulletins = (await listBulletins(company.id, { annee: year })).filter(
    (b) => b.statut !== "Annulé",
  );

  const chiffreAffaires = sum(ventes, horsTaxe);
  const encaisse = sum(ventes.filter((row) => row.statut === "Payé"), horsTaxe);
  const coutPaie = sum(bulletins, (b) => Number(b.coutSalarialTotal) || 0);
  const benefice = chiffreAffaires - sum(achats, horsTaxe) - coutPaie;

  return {
    year,
    currency: entity.currency,
    chiffreAffaires,
    encaisse,
    benefice,
    ventesDuMois: emitted.filter((row) => row.date?.startsWith(month)).length,
    moisLabel: MONTHS_FR[now.getMonth()],
  };
}

async function countActiveEmployes(companyId) {
  const row = await one(
    `SELECT COUNT(*) AS n FROM employes
     WHERE company_id = ?
       AND deleted_at IS NULL
       AND statut = 'Actif'`,
    [companyId],
  );
  return row?.n ?? 0;
}

async function getActiveSubsidiaries(holdingId) {
  const subsidiaries = await listCompanies({
    parentId: holdingId,
    companyType: SUBSIDIARY,
  });
  return subsidiaries.filter((s) => s.status === "active");
}

/** Filiales actives d'une holding : nombre, texte d'aide et présence d'une vue groupe. */
async function getSubsidiariesSummary(company, companyId) {
  if (company?.company_type !== HOLDING) {
    return { actives: 0, subtitle: "Aucune filiale", route: undefined };
  }
  const active = await getActiveSubsidiaries(companyId);
  const countries = [
    ...new Set(
      active.map((s) => String(s.country || "").trim()).filter(Boolean),
    ),
  ];
  const subtitle = countries.length
    ? countries.join(", ")
    : active.length > 0
      ? `${active.length} filiale${active.length > 1 ? "s" : ""} active${active.length > 1 ? "s" : ""}`
      : "Aucune filiale";
  return { actives: active.length, subtitle, route: "/rh/vue-groupe" };
}

/**
 * Stats du dashboard général entreprise.
 * Facturation, paie, RH et filiales : calculés depuis la base. Stock (module absent) → 0.
 */
export async function getCompanyDashboardStats(companyId) {
  const company = await getCompanyRecord(companyId);
  const employesActifs = await countActiveEmployes(companyId);
  const finances = await getFinancialSummary(company);
  const {
    actives: filialesActives,
    subtitle: filialesSubtitle,
    route: filialesRoute,
  } = await getSubsidiariesSummary(company, companyId);

  return [
    {
      title: "Chiffre d'affaires global",
      value: formatMoney(finances.chiffreAffaires, finances.currency),
      subtitle: `${finances.year} (HT) · dont ${formatMoney(finances.encaisse, finances.currency)} encaissés`,
      iconKey: null,
      route: "/gestion-factures/factures/gerer",
    },
    {
      title: "Bénéfice net",
      value: formatMoney(finances.benefice, finances.currency),
      subtitle: `${finances.year} · CA − achats − masse salariale`,
      iconKey: "benefice",
    },
    {
      title: "Employés actifs",
      value: String(employesActifs),
      subtitle: "Liste des employés",
      iconKey: "employees",
      route: "/rh/employes",
    },
    {
      title: "Filiales actives",
      value: String(filialesActives),
      subtitle: filialesSubtitle,
      iconKey: null,
      ...(filialesRoute ? { route: filialesRoute } : {}),
    },
    {
      title: "Ventes du mois",
      value: String(finances.ventesDuMois),
      subtitle: `factures émises en ${finances.moisLabel}`,
      iconKey: "ventes",
    },
    {
      title: "Alertes stock",
      value: "0",
      subtitle: "produits en rupture",
      iconKey: "alertes",
    },
  ];
}

// ---------------------------------------------------------------------------
// Résumé de l'entreprise : CRM, RH, projets et chiffre d'affaires
// ---------------------------------------------------------------------------

const MOIS_COURTS = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

const plural = (n, un, plusieurs) => (n > 1 ? plusieurs : un);

/** « 2026-12 » à partir d'une date SQLite (texte) ou PostgreSQL (Date). */
function cleMois(valeur) {
  if (!valeur) return "";
  const date = valeur instanceof Date ? valeur : new Date(String(valeur).replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 7);
}

/** Facturé et encaissé (HT) par mois de l'année civile, dans la devise de l'entreprise. */
async function getMonthlySales(company, now) {
  const entity = await toEntity(company, "entreprise");
  const year = String(now.getFullYear());
  const rows = (await listEmittedInvoices([entity])).filter(
    (row) => row.date?.startsWith(year) && row.devise === entity.currency,
  );
  const mois = MOIS_COURTS.map((label) => ({ mois: label, facture: 0, encaisse: 0 }));
  rows.forEach((row) => {
    const index = Number(row.date.slice(5, 7)) - 1;
    if (!(index >= 0 && index < 12)) return;
    const ht = horsTaxe(row);
    mois[index].facture += ht;
    if (row.statut === "Payé") mois[index].encaisse += ht;
  });
  mois.forEach((m) => {
    m.facture = Math.round(m.facture);
    m.encaisse = Math.round(m.encaisse);
  });
  return mois;
}

/** Effectif par département et statuts, sur les employés non supprimés. */
async function getTeamSummary(companyId) {
  const rows = await many(
    `SELECT departement, statut, COUNT(*) AS n FROM employes
     WHERE company_id = ? AND deleted_at IS NULL
     GROUP BY departement, statut`,
    [companyId],
  );
  let actifs = 0;
  let enConge = 0;
  const parDepartement = new Map();
  rows.forEach((row) => {
    const n = Number(row.n) || 0;
    if (row.statut === "Actif") actifs += n;
    if (row.statut === "En congé") enConge += n;
    if (row.statut === "Actif" || row.statut === "En congé") {
      const nom = String(row.departement || "").trim() || "Non affecté";
      parDepartement.set(nom, (parDepartement.get(nom) || 0) + n);
    }
  });

  const tries = [...parDepartement].sort((a, b) => b[1] - a[1]);
  const principaux = tries.slice(0, 4).map(([nom, valeur]) => ({ nom, valeur }));
  const autres = tries.slice(4).reduce((total, [, valeur]) => total + valeur, 0);
  if (autres > 0) principaux.push({ nom: "Autres", valeur: autres });

  const conges = await one(
    "SELECT COUNT(*) AS n FROM conges WHERE company_id = ? AND statut = 'En attente'",
    [companyId],
  );
  return {
    actifs,
    enConge,
    congesEnAttente: Number(conges?.n) || 0,
    parDepartement: principaux,
  };
}

/** Projets par statut et avancement des tâches. */
async function getProjectsSummary(companyId) {
  const projets = await listProjects(companyId);
  const compte = (statut) => projets.filter((p) => p.status === statut).length;
  const taches = await many(
    `SELECT t.column_key AS colonne, COUNT(*) AS n
     FROM project_tasks t
     JOIN projects p ON p.id = t.project_id
     WHERE p.company_id = ? AND p.deleted_at IS NULL AND t.deleted_at IS NULL
     GROUP BY t.column_key`,
    [companyId],
  );
  const parColonne = Object.fromEntries(taches.map((t) => [t.colonne, Number(t.n) || 0]));
  return {
    actifs: compte("Actif"),
    enAttente: compte("En attente"),
    termines: compte("Terminé"),
    taches: {
      aFaire: parColonne.todo || 0,
      enCours: parColonne.doing || 0,
      terminees: parColonne.done || 0,
    },
  };
}

/** Clients et tickets d'assistance. */
async function getCrmSummary(companyId, now) {
  const clients = await listClients(companyId);
  const mois = cleMois(now);
  const nouveaux = clients.filter((c) => cleMois(c.createdAt) === mois).length;

  const tickets = await listTickets(companyId);
  const statut = (s) => tickets.filter((t) => t.status === s).length;
  const ouverts = tickets.filter((t) => t.status === "Ouvert" || t.status === "En cours");
  const urgents = ouverts.filter((t) => t.priority === "Haute" || t.priority === "Urgente");
  return {
    clients: clients.length,
    nouveauxClients: nouveaux,
    ticketsOuverts: ouverts.length,
    ticketsUrgents: urgents.length,
    ticketsParStatut: [
      { nom: "Ouvert", valeur: statut("Ouvert") },
      { nom: "En cours", valeur: statut("En cours") },
      { nom: "Résolu", valeur: statut("Résolu") },
      { nom: "Fermé", valeur: statut("Fermé") },
    ],
  };
}

/**
 * Résumé du tableau de bord entreprise : cartes, graphiques et points à traiter.
 * Les routes (`cible`) sont des clés : le front choisit les adresses.
 */
export async function getCompanyDashboardResume(companyId, now = new Date()) {
  const company = await getCompanyRecord(companyId);
  const [finances, mensuel, equipe, projets, crm, filiales] = await Promise.all([
    getFinancialSummary(company, now),
    getMonthlySales(company, now),
    getTeamSummary(companyId),
    getProjectsSummary(companyId),
    getCrmSummary(companyId, now),
    getSubsidiariesSummary(company, companyId),
  ]);

  const cartes = [
    {
      id: "ca",
      title: "Chiffre d'affaires",
      value: formatMoney(finances.chiffreAffaires, finances.currency),
      subtitle: `${finances.year} (HT) · dont ${formatMoney(finances.encaisse, finances.currency)} encaissés`,
      cible: "factures",
    },
    {
      id: "clients",
      title: "Clients",
      value: String(crm.clients),
      subtitle: crm.nouveauxClients
        ? `${crm.nouveauxClients} ${plural(crm.nouveauxClients, "nouveau", "nouveaux")} ce mois-ci`
        : "Aucun nouveau client ce mois-ci",
      cible: "clients",
    },
    {
      id: "support",
      title: "Support client",
      value: String(crm.ticketsOuverts),
      subtitle: crm.ticketsUrgents
        ? `${crm.ticketsUrgents} ${plural(crm.ticketsUrgents, "urgent", "urgents")} · tickets ouverts`
        : "tickets ouverts, aucun urgent",
      cible: "tickets",
    },
    {
      id: "employees",
      title: "Employés actifs",
      value: String(equipe.actifs),
      subtitle: `${equipe.enConge} en congé · ${equipe.congesEnAttente} ${plural(equipe.congesEnAttente, "demande", "demandes")} en attente`,
      cible: "employes",
    },
    {
      id: "projets",
      title: "Projets en cours",
      value: String(projets.actifs),
      subtitle: `${projets.enAttente} en attente · ${projets.termines} ${plural(projets.termines, "terminé", "terminés")}`,
      cible: "projets",
    },
    {
      id: "filiales",
      title: "Filiales actives",
      value: String(filiales.actives),
      subtitle: filiales.subtitle,
      cible: filiales.route ? "filiales" : undefined,
    },
  ];

  const aTraiter = [];
  if (equipe.congesEnAttente > 0) {
    aTraiter.push({
      id: "conges",
      niveau: "warning",
      titre: `${equipe.congesEnAttente} ${plural(equipe.congesEnAttente, "demande de congé", "demandes de congé")} à valider`,
      detail: "Ressources humaines",
      cible: "conges",
    });
  }
  if (crm.ticketsUrgents > 0) {
    aTraiter.push({
      id: "tickets-urgents",
      niveau: "danger",
      titre: `${crm.ticketsUrgents} ${plural(crm.ticketsUrgents, "ticket urgent ouvert", "tickets urgents ouverts")}`,
      detail: "Support client",
      cible: "tickets",
    });
  }
  if (projets.enAttente > 0) {
    aTraiter.push({
      id: "projets-attente",
      niveau: "info",
      titre: `${projets.enAttente} ${plural(projets.enAttente, "projet", "projets")} en attente`,
      detail: "Gestion de projets",
      cible: "projets",
    });
  }

  return {
    devise: finances.currency,
    deviseLabel: finances.currency === "XOF" || finances.currency === "XAF" ? "FCFA" : finances.currency,
    annee: finances.year,
    cartes,
    graphiques: {
      chiffreAffaires: mensuel,
      effectifs: equipe.parDepartement,
      projets: {
        parStatut: [
          { nom: "En cours", valeur: projets.actifs },
          { nom: "En attente", valeur: projets.enAttente },
          { nom: "Terminés", valeur: projets.termines },
        ],
        taches: projets.taches,
      },
      tickets: crm.ticketsParStatut,
    },
    aTraiter,
  };
}
