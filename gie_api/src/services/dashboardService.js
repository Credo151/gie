import { many, one } from "../db/client.js";
import { HOLDING, SUBSIDIARY } from "../constants/companyTypes.js";
import { countryToIso2 } from "../utils/countryNames.js";
import { getCompanyRecord } from "./companiesService.js";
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
const placeholders = (list) => list.map(() => "?").join(", ");

function entityRole(company) {
  if (company?.company_type === HOLDING) return "siege";
  if (company?.company_type === SUBSIDIARY) return "filiale";
  return "entreprise";
}

async function getActiveSubsidiaries(holdingId) {
  return many(
    `SELECT * FROM companies
     WHERE parent_id = ?
       AND company_type = 'subsidiary'
       AND status = 'active'
       AND deleted_at IS NULL
     ORDER BY name ASC`,
    [holdingId],
  );
}

function normalizeCountryCode(value) {
  return String(value || "")
    .trim()
    .toUpperCase();
}

function companyMatchesCountries(company, countryCodes) {
  if (!countryCodes?.length) return true;
  const iso = countryToIso2(company?.country);
  if (!iso) return false;
  return countryCodes.includes(iso);
}

/**
 * Siège sans filtre → siège + filiales actives (vue consolidée).
 * Entreprise mère (x-scope-countries) → filiales de ces pays.
 * Filiale (x-company-id) → cette entreprise seule.
 */
async function resolveDashboardScope(company, { countryCodes = [] } = {}) {
  if (!company) {
    return { root: null, companies: [], ids: [], consolidated: false, isHolding: false };
  }
  if (company.company_type !== HOLDING) {
    return {
      root: company,
      companies: [company],
      ids: [company.id],
      consolidated: false,
      isHolding: false,
    };
  }
  const active = await getActiveSubsidiaries(company.id);
  const codes = (countryCodes || []).map(normalizeCountryCode).filter(Boolean);

  if (codes.length) {
    const filtered = active.filter((c) => companyMatchesCountries(c, codes));
    const companies = filtered.length ? filtered : [];
    return {
      root: company,
      companies: companies.length ? companies : [company],
      ids: (companies.length ? companies : [company]).map((c) => c.id),
      consolidated: companies.length > 1,
      isHolding: true,
      motherScoped: true,
    };
  }

  const companies = [company, ...active];
  return {
    root: company,
    companies,
    ids: companies.map((c) => c.id),
    consolidated: active.length > 0,
    isHolding: true,
  };
}

/**
 * Indicateurs financiers de l'année civile, dans la devise du siège / de l'entité.
 * Montants HT ; bénéfice = CA − achats − coût employeur des bulletins (hors annulés).
 * Accepte une ou plusieurs entreprises (vue consolidée groupe).
 */
async function getFinancialSummary(companies, now = new Date()) {
  const list = Array.isArray(companies) ? companies.filter(Boolean) : [companies].filter(Boolean);
  if (list.length === 0) {
    const year = String(now.getFullYear());
    return {
      year,
      currency: "XOF",
      chiffreAffaires: 0,
      encaisse: 0,
      benefice: 0,
      ventesDuMois: 0,
      moisLabel: MONTHS_FR[now.getMonth()],
    };
  }

  const entities = await Promise.all(
    list.map((company) => toEntity(company, entityRole(company))),
  );
  const currency = entities[0].currency;
  const year = String(now.getFullYear());
  const month = `${year}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const inYear = (row) => row.date?.startsWith(year) && row.devise === currency;

  const emitted = await listEmittedInvoices(entities);
  const ventes = emitted.filter(inYear);
  const achats = (await listReceivedInvoices(entities)).filter(inYear);

  const bulletinsNested = await Promise.all(
    list.map((company) => listBulletins(company.id, { annee: year })),
  );
  const bulletins = bulletinsNested.flat().filter((b) => b.statut !== "Annulé");

  const chiffreAffaires = sum(ventes, horsTaxe);
  const encaisse = sum(ventes.filter((row) => row.statut === "Payé"), horsTaxe);
  const coutPaie = sum(bulletins, (b) => Number(b.coutSalarialTotal) || 0);
  const benefice = chiffreAffaires - sum(achats, horsTaxe) - coutPaie;

  return {
    year,
    currency,
    chiffreAffaires,
    encaisse,
    benefice,
    ventesDuMois: emitted.filter((row) => row.date?.startsWith(month)).length,
    moisLabel: MONTHS_FR[now.getMonth()],
  };
}

async function countActiveEmployes(companyIds) {
  const ids = (Array.isArray(companyIds) ? companyIds : [companyIds]).filter(
    (id) => id != null,
  );
  if (ids.length === 0) return 0;
  const row = await one(
    `SELECT COUNT(*) AS n FROM employes
     WHERE company_id IN (${placeholders(ids)})
       AND deleted_at IS NULL
       AND statut = 'Actif'`,
    ids,
  );
  return row?.n ?? 0;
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
 * Holding : vue consolidée (siège + filiales). Filiale : stats de cette entité seule.
 */
export async function getCompanyDashboardStats(companyId) {
  const company = await getCompanyRecord(companyId);
  const scope = await resolveDashboardScope(company);
  const employesActifs = await countActiveEmployes(scope.ids);
  const finances = await getFinancialSummary(scope.companies);
  const {
    actives: filialesActives,
    subtitle: filialesSubtitle,
    route: filialesRoute,
  } = await getSubsidiariesSummary(scope.root, scope.root?.id);

  const cards = [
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
  ];

  if (scope.isHolding) {
    cards.push({
      title: "Nombre de filiales",
      value: String(filialesActives),
      subtitle: filialesSubtitle,
      iconKey: null,
      ...(filialesRoute ? { route: filialesRoute } : {}),
    });
  }

  cards.push(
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
  );

  return cards;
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

/** Facturé et encaissé (HT) par mois — une ou plusieurs entreprises. */
async function getMonthlySales(companies, now) {
  const list = Array.isArray(companies) ? companies.filter(Boolean) : [companies].filter(Boolean);
  if (list.length === 0) {
    return MOIS_COURTS.map((label) => ({ mois: label, facture: 0, encaisse: 0 }));
  }

  const entities = await Promise.all(
    list.map((company) => toEntity(company, entityRole(company))),
  );
  const currency = entities[0].currency;
  const year = String(now.getFullYear());
  const rows = (await listEmittedInvoices(entities)).filter(
    (row) => row.date?.startsWith(year) && row.devise === currency,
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

/** Effectif consolidé sur une ou plusieurs entreprises. */
async function getTeamSummary(companyIds) {
  const ids = (Array.isArray(companyIds) ? companyIds : [companyIds]).filter(
    (id) => id != null,
  );
  if (ids.length === 0) {
    return { actifs: 0, enConge: 0, congesEnAttente: 0, parDepartement: [] };
  }

  const rows = await many(
    `SELECT departement, statut, COUNT(*) AS n FROM employes
     WHERE company_id IN (${placeholders(ids)}) AND deleted_at IS NULL
     GROUP BY departement, statut`,
    ids,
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
    `SELECT COUNT(*) AS n FROM conges
     WHERE company_id IN (${placeholders(ids)}) AND statut = 'En attente'`,
    ids,
  );
  return {
    actifs,
    enConge,
    congesEnAttente: Number(conges?.n) || 0,
    parDepartement: principaux,
  };
}

/** Projets consolidés sur une ou plusieurs entreprises. */
async function getProjectsSummary(companyIds) {
  const ids = (Array.isArray(companyIds) ? companyIds : [companyIds]).filter(
    (id) => id != null,
  );
  if (ids.length === 0) {
    return {
      actifs: 0,
      enAttente: 0,
      termines: 0,
      taches: { aFaire: 0, enCours: 0, terminees: 0 },
    };
  }

  const projetsNested = await Promise.all(ids.map((id) => listProjects(id)));
  const projets = projetsNested.flat();
  const compte = (statut) => projets.filter((p) => p.status === statut).length;
  const taches = await many(
    `SELECT t.column_key AS colonne, COUNT(*) AS n
     FROM project_tasks t
     JOIN projects p ON p.id = t.project_id
     WHERE p.company_id IN (${placeholders(ids)})
       AND p.deleted_at IS NULL AND t.deleted_at IS NULL
     GROUP BY t.column_key`,
    ids,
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

/** Clients et tickets consolidés. */
async function getCrmSummary(companyIds, now) {
  const ids = (Array.isArray(companyIds) ? companyIds : [companyIds]).filter(
    (id) => id != null,
  );
  if (ids.length === 0) {
    return {
      clients: 0,
      nouveauxClients: 0,
      ticketsOuverts: 0,
      ticketsUrgents: 0,
      ticketsParStatut: [
        { nom: "Ouvert", valeur: 0 },
        { nom: "En cours", valeur: 0 },
        { nom: "Résolu", valeur: 0 },
        { nom: "Fermé", valeur: 0 },
      ],
    };
  }

  const [clientsNested, ticketsNested] = await Promise.all([
    Promise.all(ids.map((id) => listClients(id))),
    Promise.all(ids.map((id) => listTickets(id))),
  ]);
  const clients = clientsNested.flat();
  const tickets = ticketsNested.flat();
  const mois = cleMois(now);
  const nouveaux = clients.filter((c) => cleMois(c.createdAt) === mois).length;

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
 * Santé brève par entité (siège + filiales) pour la vue groupe.
 * @returns {Promise<object[]>}
 */
async function getGroupEntitiesHealth(scope, now = new Date()) {
  if (!scope?.isHolding || !scope.companies?.length) return [];

  const ids = scope.ids;
  const year = String(now.getFullYear());

  const [employesRows, congesRows] = await Promise.all([
    many(
      `SELECT company_id AS "companyId",
              SUM(CASE WHEN statut = 'Actif' THEN 1 ELSE 0 END) AS actifs,
              SUM(CASE WHEN statut = 'En congé' THEN 1 ELSE 0 END) AS enConge,
              COUNT(*) AS total
       FROM employes
       WHERE company_id IN (${placeholders(ids)}) AND deleted_at IS NULL
       GROUP BY company_id`,
      ids,
    ),
    many(
      `SELECT company_id AS "companyId", COUNT(*) AS n
       FROM conges
       WHERE company_id IN (${placeholders(ids)}) AND statut = 'En attente'
       GROUP BY company_id`,
      ids,
    ),
  ]);

  const employesById = Object.fromEntries(
    employesRows.map((r) => [String(r.companyId), r]),
  );
  const congesById = Object.fromEntries(
    congesRows.map((r) => [String(r.companyId), Number(r.n) || 0]),
  );

  // CA HT par entité (année) — best-effort, une requête par société via toEntity.
  const caById = {};
  await Promise.all(
    scope.companies.map(async (c) => {
      try {
        const finances = await getFinancialSummary([c], now);
        caById[String(c.id)] = {
          ca: finances.chiffreAffaires,
          currency: finances.currency,
        };
      } catch {
        caById[String(c.id)] = { ca: 0, currency: "XOF" };
      }
    }),
  );

  return scope.companies.map((c) => {
    const id = String(c.id);
    const isSiege = c.company_type === HOLDING || Number(c.id) === Number(scope.root?.id);
    const emp = employesById[id] || {};
    const actifs = Number(emp.actifs) || 0;
    const enConge = Number(emp.enConge) || 0;
    const congesAttente = congesById[id] || 0;
    const status = c.status || "active";
    const caInfo = caById[id] || { ca: 0, currency: "XOF" };

    let sante = "ok";
    let santeLabel = "Opérationnel";
    if (status !== "active") {
      sante = "critique";
      santeLabel = "Suspendue";
    } else if (congesAttente > 0) {
      sante = "attention";
      santeLabel = `${congesAttente} congé${congesAttente > 1 ? "s" : ""} en attente`;
    } else if (actifs === 0 && !isSiege) {
      sante = "neutre";
      santeLabel = "Sans effectif";
    }

    return {
      id: c.id,
      nom: c.name,
      role: isSiege ? "siege" : "filiale",
      pays: isSiege ? "Siège" : String(c.country || "").trim() || "—",
      status,
      sante,
      santeLabel,
      employesActifs: actifs,
      enConge,
      congesEnAttente: congesAttente,
      chiffreAffaires: Math.round(caInfo.ca || 0),
      chiffreAffairesLabel: formatMoney(caInfo.ca || 0, caInfo.currency),
      annee: year,
    };
  });
}

/**
 * Résumé du tableau de bord entreprise : cartes, graphiques et points à traiter.
 * Holding sans x-company-id → consolidé (siège + filiales).
 * Filiale (pays choisi) → stats de cette filiale uniquement.
 */
export async function getCompanyDashboardResume(
  companyId,
  now = new Date(),
  { countryCodes = [] } = {},
) {
  const company = await getCompanyRecord(companyId);
  const scope = await resolveDashboardScope(company, { countryCodes });

  const [finances, mensuel, equipe, projets, crm, filiales, entites] =
    await Promise.all([
      getFinancialSummary(scope.companies, now),
      getMonthlySales(scope.companies, now),
      getTeamSummary(scope.ids),
      getProjectsSummary(scope.ids),
      getCrmSummary(scope.ids, now),
      getSubsidiariesSummary(scope.root, scope.root?.id),
      getGroupEntitiesHealth(scope, now),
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
  ];

  if (scope.isHolding) {
    cartes.push({
      id: "filiales",
      title: "Filiales actives",
      value: String(filiales.actives),
      subtitle: filiales.subtitle,
      cible: filiales.route ? "filiales" : undefined,
    });
  }

  cartes.push(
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
  );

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
    consolide: scope.consolidated,
    vueGroupe: scope.isHolding,
    holdingNom: scope.root?.name || "",
    entites: entites,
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
