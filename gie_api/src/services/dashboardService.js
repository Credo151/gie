import { many, one } from "../db/client.js";
import { HOLDING, MOTHER, SUBSIDIARY } from "../constants/companyTypes.js";
import { countryToIso2 } from "../utils/countryNames.js";
import { getCompanyRecord } from "./companiesService.js";
import { listClients } from "./clientsService.js";
import { listProjects } from "./projectsService.js";
import { listTickets } from "./supportTicketsService.js";
import { listBulletins } from "./paieService.js";
import { mapBulletinRow } from "../utils/paieHelpers.js";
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
  if (company?.company_type === MOTHER) return "mere";
  if (company?.company_type === SUBSIDIARY) return "filiale";
  return "entreprise";
}

async function listActiveChildren(parentId, companyType) {
  return many(
    `SELECT * FROM companies
     WHERE parent_id = ?
       AND company_type = ?
       AND status = 'active'
       AND deleted_at IS NULL
     ORDER BY name ASC`,
    [parentId, companyType],
  );
}

/**
 * Hiérarchie siège → entreprises mères → filiales (directes + nested).
 * Aligné sur getGroupOverview.
 */
async function loadHoldingHierarchy(holdingId) {
  const mothers = await many(
    `SELECT * FROM companies
     WHERE parent_id = ?
       AND company_type = ?
       AND deleted_at IS NULL
     ORDER BY name ASC`,
    [holdingId, MOTHER],
  );
  const directSubs = await listActiveChildren(holdingId, SUBSIDIARY);
  const nestedSubs = [];
  for (const mere of mothers) {
    const kids = await listActiveChildren(mere.id, SUBSIDIARY);
    for (const kid of kids) {
      nestedSubs.push({
        ...kid,
        _motherId: mere.id,
        _motherName: mere.name,
      });
    }
  }
  return {
    mothers,
    subsidiaries: [
      ...directSubs.map((s) => ({
        ...s,
        _motherId: null,
        _motherName: "",
      })),
      ...nestedSubs,
    ],
  };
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

function scopeIds(companies) {
  return companies.map((c) => c.id);
}

/**
 * Siège sans filtre → siège + mères + filiales (vue consolidée).
 * Entreprise mère (x-mother-id / x-scope-countries) → filiales de cette mère.
 * Filiale (x-company-id) → cette entreprise seule.
 */
async function resolveDashboardScope(
  company,
  { countryCodes = [], motherId = null } = {},
) {
  if (!company) {
    return {
      root: null,
      companies: [],
      ids: [],
      mothers: [],
      subsidiaries: [],
      consolidated: false,
      isHolding: false,
      motherScoped: false,
    };
  }
  if (company.company_type !== HOLDING) {
    return {
      root: company,
      companies: [company],
      ids: [company.id],
      mothers: [],
      subsidiaries: [],
      consolidated: false,
      isHolding: false,
      motherScoped: false,
    };
  }

  const { mothers, subsidiaries } = await loadHoldingHierarchy(company.id);
  const codes = (countryCodes || []).map(normalizeCountryCode).filter(Boolean);
  const motherKey =
    motherId != null && motherId !== "" ? String(motherId) : null;

  if (motherKey || codes.length) {
    let scoped = subsidiaries;
    // motherId prime : évite de perdre des filiales dont le pays n'est pas mappé ISO.
    if (motherKey) {
      scoped = scoped.filter((s) => String(s._motherId) === motherKey);
    } else if (codes.length) {
      scoped = scoped.filter((c) => companyMatchesCountries(c, codes));
    }
    const motherRow = motherKey
      ? mothers.find((m) => String(m.id) === motherKey)
      : null;
    // Stats = filiales de la mère ; si aucune, la mère seule (pas le siège).
    const companies = scoped.length ? scoped : motherRow ? [motherRow] : [];
    return {
      root: company,
      companies,
      ids: scopeIds(companies),
      mothers: motherRow ? [motherRow] : mothers,
      subsidiaries: scoped,
      consolidated: scoped.length > 1,
      isHolding: true,
      motherScoped: true,
      motherId: motherKey,
    };
  }

  const companies = [company, ...mothers, ...subsidiaries];
  return {
    root: company,
    companies,
    ids: scopeIds(companies),
    mothers,
    subsidiaries,
    consolidated: subsidiaries.length > 0 || mothers.length > 0,
    isHolding: true,
    motherScoped: false,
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

/** Filiales actives du périmètre (groupe ou mère). */
function getSubsidiariesSummary(scope) {
  if (!scope?.isHolding) {
    return { actives: 0, subtitle: "Aucune filiale", route: undefined };
  }
  const active = Array.isArray(scope.subsidiaries) ? scope.subsidiaries : [];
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

/** Entreprises mères du siège (carte vue groupe uniquement). */
function getMothersSummary(scope) {
  if (!scope?.isHolding || scope.motherScoped) {
    return { actives: 0, subtitle: "Aucune entreprise mère", route: undefined };
  }
  const meres = Array.isArray(scope.mothers) ? scope.mothers : [];
  const names = meres
    .map((m) => String(m.name || "").trim())
    .filter(Boolean)
    .slice(0, 3);
  const rest = meres.length - names.length;
  const subtitle = meres.length
    ? rest > 0
      ? `${names.join(", ")} · +${rest}`
      : names.join(", ") ||
        `${meres.length} entreprise${meres.length > 1 ? "s" : ""} mère${meres.length > 1 ? "s" : ""}`
    : "Aucune entreprise mère";
  return {
    actives: meres.length,
    subtitle,
    route: "/rh/vue-groupe",
  };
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
  } = getSubsidiariesSummary(scope);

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

const SYSCOHADA_DEVISES = ["XOF", "XAF"];

/**
 * Écritures de paie SYSCOHADA d'une période : constatation des salaires (661 = net + retenues)
 * et charges patronales, puis les montants à reverser.
 */
function buildPayrollEntries(bulletins) {
  const t = {
    remunerations: 0,
    net: 0,
    cnssSalarie: 0,
    impotsSalarie: 0,
    retenues: 0,
    cnssEmployeur: 0,
    taxesEmployeur: 0,
  };
  for (const b of bulletins) {
    const snapshot = b.fiscalSnapshot;
    t.net += Number(b.netAPayer) || 0;
    if (!snapshot) {
      t.remunerations += (Number(b.netAPayer) || 0) + (Number(b.retenues) || 0);
      t.retenues += Number(b.retenues) || 0;
      continue;
    }
    t.remunerations +=
      (Number(b.salaireBrut) || 0) +
      (Number(snapshot.gainsNonSoumis) || 0) +
      (Number(snapshot.arrondi) || 0);
    for (const line of snapshot.cotisations || []) {
      const salarie = Number(line.montantSalarial) || 0;
      const employeur = Number(line.montantPatronal) || 0;
      if (line.nature === "impot") {
        t.impotsSalarie += salarie;
        t.taxesEmployeur += employeur;
      } else if (line.nature === "retenue") {
        t.retenues += salarie;
        t.cnssEmployeur += employeur;
      } else {
        t.cnssSalarie += salarie;
        t.cnssEmployeur += employeur;
      }
    }
    for (const retenue of snapshot.retenuesEmploye || []) {
      t.retenues += Number(retenue.montant) || 0;
    }
  }

  const ligne = (compte, libelle, debit, credit) => ({ compte, libelle, debit, credit });
  const nonNulles = (lignes) => lignes.filter((l) => l.debit || l.credit);
  return {
    ecritures: [
      {
        id: "salaires",
        libelle: "Constatation des salaires",
        lignes: nonNulles([
          ligne("661", "Rémunérations directes versées au personnel", t.remunerations, 0),
          ligne("431", "Sécurité sociale (CNSS) — part salariale", 0, t.cnssSalarie),
          ligne("4472", "État, impôts retenus à la source (ITS)", 0, t.impotsSalarie),
          ligne("421", "Personnel, retenues et avances sur salaire", 0, t.retenues),
          ligne("422", "Personnel, rémunérations dues", 0, t.net),
        ]),
      },
      {
        id: "charges",
        libelle: "Charges patronales",
        lignes: nonNulles([
          ligne("664", "Charges sociales (CNSS employeur)", t.cnssEmployeur, 0),
          ligne("6413", "Taxes sur appointements et salaires (VPS)", t.taxesEmployeur, 0),
          ligne("431", "Sécurité sociale (CNSS) — part patronale", 0, t.cnssEmployeur),
          ligne("447", "État, impôts et taxes sur salaires", 0, t.taxesEmployeur),
        ]),
      },
    ],
    reversements: [
      { id: "net", libelle: "Salaires nets à virer", compte: "422", montant: t.net },
      {
        id: "cnss",
        libelle: "CNSS (salarié + employeur)",
        compte: "431",
        montant: t.cnssSalarie + t.cnssEmployeur,
      },
      {
        id: "impots",
        libelle: "Impôts sur salaires (ITS + VPS)",
        compte: "4472 · 447",
        montant: t.impotsSalarie + t.taxesEmployeur,
      },
    ].filter((r) => r.montant),
  };
}

/** Bulletins à valider, puis brut, net et écritures de la dernière période générée. */
async function getPayrollSummary(companyIds) {
  const ids = (Array.isArray(companyIds) ? companyIds : [companyIds]).filter(
    (id) => id != null,
  );
  const vide = { enAttente: 0, dernierePeriode: null, totaux: [], comptabilite: null };
  if (ids.length === 0) return vide;
  const row = await one(
    `SELECT SUM(CASE WHEN statut = 'En attente' THEN 1 ELSE 0 END) AS "enAttente",
            MAX(annee * 100 + mois) AS periode
     FROM bulletins_paie
     WHERE company_id IN (${placeholders(ids)}) AND statut <> 'Annulé'`,
    ids,
  );
  const periode = Number(row?.periode) || 0;
  if (!periode) return { ...vide, enAttente: Number(row?.enAttente) || 0 };

  const mois = periode % 100;
  const annee = Math.floor(periode / 100);
  const bulletins = (
    await many(
      `SELECT * FROM bulletins_paie
       WHERE company_id IN (${placeholders(ids)}) AND annee = ? AND mois = ? AND statut <> 'Annulé'`,
      [...ids, annee, mois],
    )
  ).map(mapBulletinRow);

  const parDevise = new Map();
  for (const b of bulletins) {
    const devise = String(b.devise || b.fiscalSnapshot?.devise || "XOF").toUpperCase();
    const total = parDevise.get(devise) || { devise, brut: 0, net: 0, bulletins: [] };
    total.brut += Number(b.salaireBrut) || 0;
    total.net += Number(b.netAPayer) || 0;
    total.bulletins.push(b);
    parDevise.set(devise, total);
  }
  const totaux = [...parDevise.values()];
  const unique = totaux.length === 1 ? totaux[0] : null;

  return {
    enAttente: Number(row?.enAttente) || 0,
    dernierePeriode: `${MONTHS_FR[mois - 1]} ${annee}`,
    enAttentePeriode: bulletins.filter((b) => b.statut === "En attente").length,
    totaux: totaux.map(({ devise, brut, net }) => ({ devise, brut, net })),
    comptabilite:
      unique && SYSCOHADA_DEVISES.includes(unique.devise)
        ? { devise: unique.devise, ...buildPayrollEntries(unique.bulletins) }
        : null,
  };
}

const ECHEANCE_JOURS = 60;

/** Date de fin du contrat d'après la fiche employé (CDD sans date : un an après l'embauche). */
function finDeContrat(pro) {
  if (pro?.dateFinContrat) return String(pro.dateFinContrat).slice(0, 10);
  if (pro?.typeContrat === "CDD" && pro?.dateEmbauche) {
    const d = new Date(pro.dateEmbauche);
    if (!Number.isNaN(d.getTime())) {
      d.setFullYear(d.getFullYear() + 1);
      return d.toISOString().slice(0, 10);
    }
  }
  return "";
}

/** Contrats de travail échus ou arrivant à échéance dans les 60 jours. */
async function getContractsDue(companyIds, now) {
  const ids = (Array.isArray(companyIds) ? companyIds : [companyIds]).filter(
    (id) => id != null,
  );
  if (ids.length === 0) return { total: 0, echus: 0, prochain: null };
  const limite = new Date(now.getTime() + ECHEANCE_JOURS * 86400000).toISOString().slice(0, 10);
  const aujourdHui = now.toISOString().slice(0, 10);

  const [employes, contrats] = await Promise.all([
    many(
      `SELECT full_name, form_data FROM employes
       WHERE company_id IN (${placeholders(ids)}) AND deleted_at IS NULL
         AND statut IN ('Actif', 'En congé')`,
      ids,
    ),
    many(
      `SELECT societe, expire_le FROM contrats
       WHERE company_id IN (${placeholders(ids)}) AND deleted_at IS NULL
         AND type = 'Employé' AND statut = 'Actif' AND expire_le IS NOT NULL AND expire_le <> ''`,
      ids,
    ),
  ]);

  const parNom = new Map();
  const ajouter = (nom, fin) => {
    if (!fin || fin > limite) return;
    const cle = String(nom || "").trim().toLowerCase();
    const actuel = parNom.get(cle);
    if (!actuel || fin < actuel.fin) parNom.set(cle, { nom: String(nom || "").trim(), fin });
  };
  for (const e of employes) {
    let formData = null;
    try {
      formData = JSON.parse(e.form_data || "null");
    } catch {
      formData = null;
    }
    ajouter(e.full_name, finDeContrat(formData?.professionnel));
  }
  for (const c of contrats) {
    const fin = c.expire_le instanceof Date ? c.expire_le.toISOString() : String(c.expire_le);
    ajouter(c.societe, fin.slice(0, 10));
  }

  const liste = [...parNom.values()].sort((a, b) => a.fin.localeCompare(b.fin));
  return {
    total: liste.length,
    echus: liste.filter((c) => c.fin < aujourdHui).length,
    prochain: liste.find((c) => c.fin >= aujourdHui) || null,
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

async function loadHealthMetrics(companies, now = new Date()) {
  const list = (companies || []).filter(Boolean);
  if (!list.length) {
    return { employesById: {}, congesById: {}, caById: {} };
  }
  const ids = list.map((c) => c.id);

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

  const caById = {};
  await Promise.all(
    list.map(async (c) => {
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

  return { employesById, congesById, caById };
}

function buildHealthCard(c, metrics, { role, year, extras = {} } = {}) {
  const id = String(c.id);
  const emp = metrics.employesById[id] || {};
  const actifs = Number(emp.actifs) || 0;
  const enConge = Number(emp.enConge) || 0;
  const congesAttente = metrics.congesById[id] || 0;
  const status = c.status || "active";
  const caInfo = metrics.caById[id] || { ca: 0, currency: "XOF" };
  const isSiege = role === "siege";
  const isMere = role === "mere";

  let sante = "ok";
  let santeLabel = "Opérationnel";
  if (status !== "active") {
    sante = "critique";
    santeLabel = "Suspendue";
  } else if (congesAttente > 0) {
    sante = "attention";
    santeLabel = `${congesAttente} congé${congesAttente > 1 ? "s" : ""} en attente`;
  } else if (actifs === 0 && !isSiege && !isMere) {
    sante = "neutre";
    santeLabel = "Sans effectif";
  } else if (isMere && (extras.filialesGie ?? 0) === 0) {
    sante = "neutre";
    santeLabel = "Sans filiale";
  }

  return {
    id: c.id,
    nom: c.name,
    role,
    pays: isSiege
      ? "Siège"
      : isMere
        ? "Entreprise mère"
        : String(c.country || "").trim() || "—",
    status,
    sante,
    santeLabel,
    employesActifs: actifs,
    enConge,
    congesEnAttente: congesAttente,
    chiffreAffaires: Math.round(caInfo.ca || 0),
    chiffreAffairesLabel: formatMoney(caInfo.ca || 0, caInfo.currency),
    annee: year,
    ...extras,
  };
}

/**
 * Santé brève :
 * - vue groupe → siège + entreprises mères
 * - vue mère → filiales du périmètre
 * @returns {Promise<object[]>}
 */
async function getGroupEntitiesHealth(scope, now = new Date()) {
  if (!scope?.isHolding) return [];

  const year = String(now.getFullYear());

  // Vue entreprise mère : cartes filiales du périmètre.
  if (scope.motherScoped) {
    const filiales = Array.isArray(scope.subsidiaries) ? scope.subsidiaries : [];
    if (!filiales.length) return [];
    const metrics = await loadHealthMetrics(filiales, now);
    return filiales.map((c) =>
      buildHealthCard(c, metrics, { role: "filiale", year }),
    );
  }

  const root = scope.root;
  if (!root) return [];
  const mothers = Array.isArray(scope.mothers) ? scope.mothers : [];
  const subsidiaries = Array.isArray(scope.subsidiaries) ? scope.subsidiaries : [];

  const metricsPool = await loadHealthMetrics(
    [root, ...mothers, ...subsidiaries],
    now,
  );

  const siegeCard = buildHealthCard(root, metricsPool, {
    role: "siege",
    year,
  });

  const mereCards = mothers.map((mere) => {
    const kids = subsidiaries.filter(
      (s) => String(s._motherId) === String(mere.id),
    );
    const paysLies = [
      ...new Set(
        kids.map((k) => String(k.country || "").trim()).filter(Boolean),
      ),
    ];
    const countryCodes = [
      ...new Set(
        kids
          .map((k) => countryToIso2(k.country))
          .filter(Boolean)
          .map(normalizeCountryCode),
      ),
    ];

    // Agrégats sur la mère + ses filiales.
    let actifs = Number(metricsPool.employesById[String(mere.id)]?.actifs) || 0;
    let enConge = Number(metricsPool.employesById[String(mere.id)]?.enConge) || 0;
    let congesAttente = metricsPool.congesById[String(mere.id)] || 0;
    let ca = Number(metricsPool.caById[String(mere.id)]?.ca) || 0;
    let currency =
      metricsPool.caById[String(mere.id)]?.currency ||
      metricsPool.caById[String(root.id)]?.currency ||
      "XOF";

    for (const kid of kids) {
      const id = String(kid.id);
      actifs += Number(metricsPool.employesById[id]?.actifs) || 0;
      enConge += Number(metricsPool.employesById[id]?.enConge) || 0;
      congesAttente += metricsPool.congesById[id] || 0;
      ca += Number(metricsPool.caById[id]?.ca) || 0;
    }

    const syntheticMetrics = {
      employesById: {
        [String(mere.id)]: { actifs, enConge },
      },
      congesById: { [String(mere.id)]: congesAttente },
      caById: { [String(mere.id)]: { ca, currency } },
    };

    return buildHealthCard(mere, syntheticMetrics, {
      role: "mere",
      year,
      extras: {
        motherId: mere.id,
        paysCouverts: paysLies.length || countryCodes.length,
        filialesGie: kids.length,
        paysLies,
        countryCodes,
      },
    });
  });

  return [siegeCard, ...mereCards];
}

/**
 * Résumé du tableau de bord entreprise : cartes, graphiques et points à traiter.
 * Holding sans filtre → consolidé (siège + mères + filiales).
 * Mère (x-mother-id / x-scope-countries) → filiales de la mère.
 * Filiale (x-company-id) → stats de cette filiale uniquement.
 */
export async function getCompanyDashboardResume(
  companyId,
  now = new Date(),
  { countryCodes = [], motherId = null, modules = null, actions = null } = {},
) {
  const company = await getCompanyRecord(companyId);
  const scope = await resolveDashboardScope(company, { countryCodes, motherId });
  const has = (key) => !Array.isArray(modules) || modules.includes(key);
  const voitFinances = has("factures") || has("finances");
  const voitRh = has("rh");
  const voitSalaires = !actions || Boolean(actions.salaires_voir);
  const voitCrm = has("crm");
  const voitProjets = has("projets");

  const [finances, mensuel, equipe, paie, contratsEcheance, projets, crm, entites] =
    await Promise.all([
      voitFinances ? getFinancialSummary(scope.companies, now) : null,
      voitFinances ? getMonthlySales(scope.companies, now) : null,
      getTeamSummary(scope.ids),
      voitSalaires && (voitRh || voitFinances) ? getPayrollSummary(scope.ids) : null,
      voitRh ? getContractsDue(scope.ids, now) : null,
      voitProjets ? getProjectsSummary(scope.ids) : null,
      voitCrm ? getCrmSummary(scope.ids, now) : null,
      getGroupEntitiesHealth(scope, now),
    ]);

  const filiales = getSubsidiariesSummary(scope);
  const meres = getMothersSummary(scope);

  const cartes = [];
  if (finances) {
    cartes.push({
      id: "ca",
      title: "Chiffre d'affaires",
      value: formatMoney(finances.chiffreAffaires, finances.currency),
      subtitle: `${finances.year} (HT) · dont ${formatMoney(finances.encaisse, finances.currency)} encaissés`,
      cible: "factures",
    });
  }
  // Vue groupe (siège, sans filtre mère/pays) : pas de cartes clients, filiales, congés ni bulletins.
  const vueGroupe = scope.isHolding && !scope.motherScoped;
  if (crm && !vueGroupe) {
    cartes.push({
      id: "clients",
      title: "Clients",
      value: String(crm.clients),
      subtitle: crm.nouveauxClients
        ? `${crm.nouveauxClients} ${plural(crm.nouveauxClients, "nouveau", "nouveaux")} ce mois-ci`
        : "Aucun nouveau client ce mois-ci",
      cible: "clients",
    });
  }

  // Vue groupe : mères puis filiales. Vue mère : filiales uniquement.
  if (scope.isHolding && !scope.motherScoped) {
    cartes.push({
      id: "meres",
      title: "Entreprises mères",
      value: String(meres.actives),
      subtitle: meres.subtitle,
      cible: meres.route ? "meres" : undefined,
    });
  }

  if (scope.isHolding && !vueGroupe) {
    cartes.push({
      id: "filiales",
      title: "Filiales actives",
      value: String(filiales.actives),
      subtitle: filiales.subtitle,
      cible: filiales.route ? "filiales" : undefined,
    });
  }

  if (voitRh) {
    const effectif = equipe.actifs + equipe.enConge;
    cartes.push({
      id: "employees",
      title: "Employés actifs",
      value: String(equipe.actifs),
      subtitle: `${effectif} ${plural(effectif, "personne", "personnes")} dans l'effectif`,
      cible: "employes",
    });
    if (!vueGroupe) {
      cartes.push({
        id: "conges",
        title: "Congés",
        value: String(equipe.enConge),
        subtitle: `en congé · ${equipe.congesEnAttente} ${plural(equipe.congesEnAttente, "demande", "demandes")} à valider`,
        cible: "conges",
      });
    }
    if (paie) {
      if (!vueGroupe) cartes.push({
        id: "paie",
        title: "Bulletins à valider",
        value: String(paie.enAttente),
        subtitle: paie.dernierePeriode
          ? `dernière paie : ${paie.dernierePeriode}`
          : "aucun bulletin généré",
        cible: "paie",
      });
      if (paie.totaux.length) {
        cartes.push({
          id: "masse",
          title: "Masse salariale brute",
          value: paie.totaux.map((t) => formatMoney(t.brut, t.devise)).join(" + "),
          subtitle: `${paie.dernierePeriode} · net ${paie.totaux
            .map((t) => formatMoney(t.net, t.devise))
            .join(" + ")}`,
          cible: "paie",
        });
      }
    }
    cartes.push({
      id: "contrats",
      title: "Contrats à échéance",
      value: String(contratsEcheance.total),
      subtitle: contratsEcheance.prochain
        ? `prochain : ${contratsEcheance.prochain.nom} le ${contratsEcheance.prochain.fin
            .split("-")
            .reverse()
            .join("/")}`
        : contratsEcheance.echus
          ? `${contratsEcheance.echus} déjà ${plural(contratsEcheance.echus, "échu", "échus")}`
          : `aucun dans les ${ECHEANCE_JOURS} jours`,
      cible: "employes",
    });
  }
  if (projets) {
    cartes.push({
      id: "projets",
      title: "Projets en cours",
      value: String(projets.actifs),
      subtitle: `${projets.enAttente} en attente · ${projets.termines} ${plural(projets.termines, "terminé", "terminés")}`,
      cible: "projets",
    });
  }

  const aTraiter = [];
  if (voitRh && equipe.congesEnAttente > 0) {
    aTraiter.push({
      id: "conges",
      niveau: "warning",
      titre: `${equipe.congesEnAttente} ${plural(equipe.congesEnAttente, "demande de congé", "demandes de congé")} à valider`,
      detail: "Ressources humaines",
      cible: "conges",
    });
  }
  if (contratsEcheance?.total > 0) {
    aTraiter.push({
      id: "contrats",
      niveau: contratsEcheance.echus > 0 ? "danger" : "warning",
      titre: contratsEcheance.echus
        ? `${contratsEcheance.total} ${plural(contratsEcheance.total, "contrat échu ou", "contrats échus ou")} à échéance sous ${ECHEANCE_JOURS} jours`
        : `${contratsEcheance.total} ${plural(contratsEcheance.total, "contrat arrive", "contrats arrivent")} à échéance sous ${ECHEANCE_JOURS} jours`,
      detail: "Ressources humaines",
      cible: "employes",
    });
  }
  if (voitRh && paie?.enAttente > 0) {
    aTraiter.push({
      id: "paie",
      niveau: "warning",
      titre: `${paie.enAttente} ${plural(paie.enAttente, "bulletin de paie", "bulletins de paie")} à valider`,
      detail: "Ressources humaines",
      cible: "paie",
    });
  }
  if (crm?.ticketsUrgents > 0) {
    aTraiter.push({
      id: "tickets-urgents",
      niveau: "danger",
      titre: `${crm.ticketsUrgents} ${plural(crm.ticketsUrgents, "ticket urgent ouvert", "tickets urgents ouverts")}`,
      detail: "Support client",
      cible: "tickets",
    });
  }
  if (projets?.enAttente > 0) {
    aTraiter.push({
      id: "projets-attente",
      niveau: "info",
      titre: `${projets.enAttente} ${plural(projets.enAttente, "projet", "projets")} en attente`,
      detail: "Gestion de projets",
      cible: "projets",
    });
  }

  const devise = finances?.currency || "XOF";
  return {
    devise,
    deviseLabel: devise === "XOF" || devise === "XAF" ? "FCFA" : devise,
    annee: finances?.year || String(now.getFullYear()),
    consolide: scope.consolidated,
    vueGroupe: scope.isHolding,
    holdingNom: scope.root?.name || "",
    entites: entites,
    cartes,
    graphiques: {
      chiffreAffaires: mensuel,
      effectifs: voitRh ? equipe.parDepartement : null,
      projets: projets
        ? {
            parStatut: [
              { nom: "En cours", valeur: projets.actifs },
              { nom: "En attente", valeur: projets.enAttente },
              { nom: "Terminés", valeur: projets.termines },
            ],
            taches: projets.taches,
          }
        : null,
      tickets: crm ? crm.ticketsParStatut : null,
    },
    comptabilitePaie:
      voitFinances && paie?.comptabilite
        ? {
            periode: paie.dernierePeriode,
            enAttente: paie.enAttentePeriode,
            ...paie.comptabilite,
          }
        : null,
    aTraiter,
  };
}
