import { one } from "../db/client.js";
import { HOLDING, SUBSIDIARY } from "../constants/companyTypes.js";
import {
  getCompanyRecord,
  listCompanies,
} from "./companiesService.js";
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

/**
 * Stats du dashboard général entreprise.
 * Facturation, paie, RH et filiales : calculés depuis la base. Stock (module absent) → 0.
 */
export async function getCompanyDashboardStats(companyId) {
  const company = await getCompanyRecord(companyId);
  const employesActifs = await countActiveEmployes(companyId);
  const finances = await getFinancialSummary(company);

  let filialesActives = 0;
  let filialesSubtitle = "Aucune filiale";
  let filialesRoute;

  if (company?.company_type === HOLDING) {
    const active = await getActiveSubsidiaries(companyId);
    filialesActives = active.length;
    const countries = [
      ...new Set(
        active
          .map((s) => String(s.country || "").trim())
          .filter(Boolean),
      ),
    ];
    filialesSubtitle = countries.length
      ? countries.join(", ")
      : filialesActives > 0
        ? `${filialesActives} filiale${filialesActives > 1 ? "s" : ""} active${filialesActives > 1 ? "s" : ""}`
        : "Aucune filiale";
    filialesRoute = "/rh/vue-groupe";
  }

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
