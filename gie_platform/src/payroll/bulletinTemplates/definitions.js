/**
 * Modèles de fiche de paie — une seule mise en page pour tous les pays ; chaque
 * modèle ne porte que les champs propres à son pays (identifiants, lignes du net,
 * récapitulatif). Les rubriques (calcul) restent dans la configuration fiscale.
 */

export const DEFAULT_BULLETIN_TEMPLATE_ID = "generic-ohada";

/** @typedef {'intl' | 'fr'} BulletinTemplateVariant  règles de contenu (groupes, net) */

/**
 * @typedef {object} BulletinTemplate
 * @property {string} id
 * @property {string} label
 * @property {string} description
 * @property {BulletinTemplateVariant} variant
 * @property {string} documentTitle
 * @property {string} modalTitle
 * @property {{ matricule: string, socialNumber: string|null, poste: string, departement: string, periode: string, paymentDate: string, currency: string }} labels
 *   `socialNumber` : n° de sécurité sociale du salarié (null = jamais imprimé)
 * @property {{ key: 'numeroFiscal'|'codeNaf'|'urssaf', label: string }[]} employerIds
 *   `urssaf` contient le n° d'employeur auprès de l'organisme social du pays
 * @property {{ employerShare: string, designation: string, base: string, rate: string, earning: string, deduction: string, amount: string }} columns
 * @property {{ field: string, label: string, emptySuffix?: string, tone?: 'strong'|'paye' }[]} netRows
 * @property {{ rows: string[], columns: { field: string, label: string }[], note?: string }} recap
 * @property {string[]} countries  Pays (libellé FR, variantes, code ISO) qui utilisent ce modèle
 */

const BASE_LABELS = {
  matricule: "Matricule",
  socialNumber: "N° sécurité sociale",
  poste: "Emploi",
  departement: "Service",
  periode: "Période",
  paymentDate: "Date de paiement",
  currency: "Devise",
};

const COLUMNS = {
  employerShare: "Charges patronales",
  designation: "Éléments de paie",
  base: "Base",
  rate: "Taux",
  earning: "À payer",
  deduction: "À déduire",
  amount: "Montant",
};

const INTL_RECAP = {
  rows: ["Mensuel"],
  columns: [
    { field: "brut", label: "Salaire brut" },
    { field: "retenues", label: "Retenues salariales" },
    { field: "chargesPatronales", label: "Charges patronales" },
    { field: "coutSalarialTotal", label: "Coût total employeur" },
    { field: "net", label: "Net à payer" },
  ],
};

/** Modèle hors France : n° fiscal et n° d'employeur social libellés selon le pays. */
function intlTemplate({ fiscalId, employerId, socialNumber, labels, ...template }) {
  return {
    variant: "intl",
    documentTitle: "BULLETIN DE PAIE",
    modalTitle: "Bulletin de paie",
    columns: COLUMNS,
    netRows: [{ field: "net", label: "Net à payer", tone: "paye" }],
    recap: INTL_RECAP,
    ...template,
    labels: { ...BASE_LABELS, socialNumber, ...labels },
    employerIds: [
      { key: "numeroFiscal", label: fiscalId },
      { key: "urssaf", label: employerId },
    ],
  };
}

/** @type {Record<string, BulletinTemplate>} */
export const BULLETIN_TEMPLATES = {
  "bj-cnss": intlTemplate({
    id: "bj-cnss",
    label: "Bénin — CNSS / ITS",
    description: "Fiche de paie Bénin (CNSS, ITS, VPS).",
    documentTitle: "FICHE DE PAIE",
    modalTitle: "Fiche de paie",
    fiscalId: "N° IFU",
    employerId: "N° employeur CNSS",
    socialNumber: "N° CNSS",
    countries: ["Bénin", "BJ"],
  }),

  "ci-cnps": intlTemplate({
    id: "ci-cnps",
    label: "Côte d'Ivoire — CNPS / ITS",
    description: "Bulletin de paie Côte d'Ivoire (CNPS, CMU, ITS, FDFP).",
    fiscalId: "N° compte contribuable",
    employerId: "N° employeur CNPS",
    socialNumber: "N° CNPS",
    countries: ["Côte d'Ivoire", "CI"],
  }),

  "fr-standard": {
    id: "fr-standard",
    label: "France — Bulletin de paie",
    description: "Bulletin simplifié France (Santé / Retraite / CSG, net social, PAS, cumuls).",
    variant: "fr",
    documentTitle: "BULLETIN DE SALAIRE",
    modalTitle: "Bulletin de salaire",
    labels: { ...BASE_LABELS, socialNumber: "N° SS" },
    employerIds: [
      { key: "numeroFiscal", label: "Siret" },
      { key: "codeNaf", label: "Code Naf" },
      { key: "urssaf", label: "Urssaf/Msa" },
    ],
    columns: COLUMNS,
    netRows: [
      { field: "montantNetSocial", label: "Montant net social" },
      { field: "netAvantImpot", label: "Net à payer avant impôt sur le revenu", tone: "strong" },
      {
        field: "impotIr",
        label: "Impôt sur le revenu prélevé à la source",
        emptySuffix: " — Taux non personnalisé",
      },
      { field: "netPaye", label: "Net payé", tone: "paye" },
    ],
    recap: {
      rows: ["Mensuel", "Annuel"],
      columns: [
        { field: "heures", label: "Heures" },
        { field: "brut", label: "Brut" },
        { field: "netImposable", label: "Net imposable" },
        { field: "chargesPatronales", label: "Ch. patronales" },
        { field: "coutSalarialTotal", label: "Coût Global" },
        { field: "coutSalarialTotal", label: "Total versé" },
        { field: "allegements", label: "Allègements" },
      ],
      note:
        "Cumuls annuels = période courante tant que l'historique YTD n'est pas calculé. " +
        "PAS non personnalisé tant que le taux n'est pas renseigné.",
    },
    countries: ["France", "FR"],
  },

  "ca-qc": intlTemplate({
    id: "ca-qc",
    label: "Canada (Québec) — RRQ / RQAP / AE",
    description: "Bulletin de paie Québec (RRQ, RQAP, assurance-emploi, impôts provincial et fédéral).",
    fiscalId: "NEQ",
    employerId: "N° d'employeur",
    // Le NAS est confidentiel et n'a pas à figurer sur un bulletin de paie.
    socialNumber: null,
    countries: ["Canada", "CA"],
  }),

  "cd-inss": intlTemplate({
    id: "cd-inss",
    label: "RDC — CNSS / IRPP",
    description: "Bulletin de paie RDC (CNSS, INPP, ONEM, IRPP).",
    fiscalId: "N° impôt",
    employerId: "N° affiliation CNSS",
    socialNumber: "N° CNSS",
    countries: ["République démocratique du Congo", "RD Congo", "RDC", "Rep. Dem. Congo", "CD"],
  }),

  "cf-cnss": intlTemplate({
    id: "cf-cnss",
    label: "République centrafricaine — CNSS / IRPP",
    description: "Bulletin de paie Centrafrique (CNSS, IRPP, CDS, ACFPE).",
    fiscalId: "NIF",
    employerId: "N° employeur CNSS",
    socialNumber: "N° CNSS",
    countries: ["République centrafricaine", "Centrafrique", "RCA", "CF"],
  }),

  "gh-ssnit": intlTemplate({
    id: "gh-ssnit",
    label: "Ghana — SSNIT / PAYE",
    description: "Bulletin de paie Ghana (SSNIT, Tier 2, PAYE).",
    fiscalId: "TIN",
    employerId: "N° employeur SSNIT",
    socialNumber: "N° SSNIT",
    countries: ["Ghana", "GH"],
  }),

  "gw-inss": intlTemplate({
    id: "gw-inss",
    label: "Guinée-Bissau — INSS / Imposto Profissional",
    description: "Bulletin de paie Guinée-Bissau (INSS, Imposto Profissional, Selo, Democracia).",
    fiscalId: "NIF",
    employerId: "N° employeur INSS",
    socialNumber: "N° INSS",
    countries: ["Guinée-Bissau", "GW"],
  }),

  "in-epf": intlTemplate({
    id: "in-epf",
    label: "Inde — EPF / ESI / TDS",
    description: "Bulletin de paie Inde (EPF, ESI, impôt sur le revenu TDS).",
    fiscalId: "TAN",
    employerId: "Code établissement EPF",
    socialNumber: "UAN (EPF)",
    countries: ["Inde", "IN"],
  }),

  "ke-kra": intlTemplate({
    id: "ke-kra",
    label: "Kenya — NSSF / SHIF / PAYE",
    description: "Bulletin de paie Kenya (NSSF, SHIF, Housing Levy, PAYE).",
    fiscalId: "PIN KRA",
    employerId: "N° employeur NSSF",
    socialNumber: "N° NSSF",
    countries: ["Kenya", "KE"],
  }),

  "tg-cnss": intlTemplate({
    id: "tg-cnss",
    label: "Togo — CNSS / AMU / IRPP",
    description: "Bulletin de paie Togo (CNSS, AMU, IRPP).",
    fiscalId: "NIF",
    employerId: "N° employeur CNSS",
    socialNumber: "N° CNSS",
    countries: ["Togo", "TG"],
  }),

  "zm-napsa": intlTemplate({
    id: "zm-napsa",
    label: "Zambie — NAPSA / NHIMA / PAYE",
    description: "Bulletin de paie Zambie (NAPSA, NHIMA, PAYE).",
    fiscalId: "TPIN",
    employerId: "N° employeur NAPSA",
    socialNumber: "N° NAPSA",
    countries: ["Zambie", "ZM"],
  }),

  "generic-ohada": intlTemplate({
    id: "generic-ohada",
    label: "Générique",
    description: "Format commun aux pays sans modèle dédié.",
    fiscalId: "N° fiscal",
    employerId: "N° employeur",
    socialNumber: "N° sécurité sociale",
    countries: [],
  }),
};

/** Liste ordonnée pour les sélecteurs UI. */
export const BULLETIN_TEMPLATE_OPTIONS = Object.values(BULLETIN_TEMPLATES);

const paysKey = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/’/g, "'")
    .trim()
    .toLowerCase();

const COUNTRY_TO_TEMPLATE = new Map(
  BULLETIN_TEMPLATE_OPTIONS.flatMap((template) =>
    template.countries.map((pays) => [paysKey(pays), template.id]),
  ),
);

/** Modèle dédié au pays, ou null. */
export function getCountryBulletinTemplateId(pays) {
  return COUNTRY_TO_TEMPLATE.get(paysKey(pays)) || null;
}

/** Template par défaut pour un pays (héritage filiale). */
export function getDefaultBulletinTemplateIdForPays(pays) {
  return getCountryBulletinTemplateId(pays) || DEFAULT_BULLETIN_TEMPLATE_ID;
}

export function getBulletinTemplateById(id) {
  if (id && BULLETIN_TEMPLATES[id]) return BULLETIN_TEMPLATES[id];
  return BULLETIN_TEMPLATES[DEFAULT_BULLETIN_TEMPLATE_ID];
}

export function isValidBulletinTemplateId(id) {
  return Boolean(id && BULLETIN_TEMPLATES[id]);
}
