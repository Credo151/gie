/**
 * Modèles de fiche de paie — un format par pays (héritage filiale + override possible).
 * Les rubriques (calcul) restent dans la config fiscale ; ici = présentation seulement.
 */

export const DEFAULT_BULLETIN_TEMPLATE_ID = "generic-ohada";

/** @typedef {'ohada' | 'fr' | 'cd'} BulletinTemplateVariant */

/**
 * @typedef {object} BulletinTemplate
 * @property {string} id
 * @property {string} label
 * @property {string} description
 * @property {BulletinTemplateVariant} variant
 * @property {string} documentTitle
 * @property {string} modalTitle
 * @property {{ employee: string, matricule: string, poste: string, departement: string, periode: string, paymentDate: string, currency: string, status?: string }} labels
 * @property {{ employeeShare: string, employerShare: string, designation: string, base: string, rate: string, earning: string, deduction: string, amount: string }} columns
 * @property {{ net: string, employerCharges: string, totalCost: string }} summary
 * @property {string[]} countries  Pays (libellés FR) qui héritent ce template par défaut
 */

/** @type {Record<string, BulletinTemplate>} */
export const BULLETIN_TEMPLATES = {
  "bj-cnss": {
    id: "bj-cnss",
    label: "Bénin — CNSS / ITS",
    description: "Format fiche de paie Bénin (CNSS, ITS, VPS).",
    variant: "ohada",
    documentTitle: "FICHE DE PAIE",
    modalTitle: "Fiche de Paie",
    labels: {
      employee: "EMPLOYÉ",
      matricule: "N° MATRICULE",
      poste: "FONCTION",
      departement: "DÉPARTEMENT",
      periode: "PÉRIODE",
      paymentDate: "DATE DE PAIEMENT",
      currency: "MONNAIE",
      status: "STATUT",
    },
    columns: {
      employeeShare: "Part salarié",
      employerShare: "Part employeur",
      designation: "Désignation",
      base: "Base",
      rate: "Taux",
      earning: "Gain",
      deduction: "Retenue",
      amount: "Montant",
    },
    summary: {
      net: "Net à payer",
      employerCharges: "Charges patronales",
      totalCost: "Coût total employeur",
    },
    countries: ["Bénin"],
  },

  "fr-standard": {
    id: "fr-standard",
    label: "France — Bulletin de paie",
    description:
      "Bulletin simplifié France (Santé / Retraite / CSG, net social, PAS, cumuls).",
    variant: "fr",
    documentTitle: "BULLETIN DE SALAIRE",
    modalTitle: "Bulletin de salaire",
    labels: {
      employee: "Salarié",
      matricule: "Matricule",
      poste: "Emploi",
      departement: "Service",
      periode: "Période",
      paymentDate: "Date de paiement",
      currency: "Devise",
      status: "Statut",
    },
    columns: {
      employeeShare: "Part salariale",
      employerShare: "Charges patronales",
      designation: "Éléments de paie",
      base: "Base",
      rate: "Taux",
      earning: "À payer",
      deduction: "À déduire",
      amount: "Montant",
    },
    summary: {
      net: "Net payé",
      employerCharges: "Charges patronales",
      totalCost: "Coût global",
    },
    countries: ["France", "Belgique", "Luxembourg", "Monaco"],
  },

  "cd-inss": {
    id: "cd-inss",
    label: "RDC — INSS / IPR",
    description: "Bulletin RDC (INSS, IPR et charges locales).",
    variant: "cd",
    documentTitle: "BULLETIN DE PAIE",
    modalTitle: "Bulletin de paie",
    labels: {
      employee: "Agent",
      matricule: "N° matricule",
      poste: "Fonction",
      departement: "Direction / service",
      periode: "Période",
      paymentDate: "Date de paiement",
      currency: "Monnaie",
      status: "Statut",
    },
    columns: {
      employeeShare: "Part agent",
      employerShare: "Part employeur",
      designation: "Désignation",
      base: "Base",
      rate: "Taux",
      earning: "Gain",
      deduction: "Retenue",
      amount: "Montant",
    },
    summary: {
      net: "Net à payer",
      employerCharges: "Charges patronales",
      totalCost: "Coût total employeur",
    },
    countries: ["République démocratique du Congo"],
  },

  "generic-ohada": {
    id: "generic-ohada",
    label: "OHADA — générique",
    description: "Format générique Afrique OHADA (fallback).",
    variant: "ohada",
    documentTitle: "FICHE DE PAIE",
    modalTitle: "Fiche de Paie",
    labels: {
      employee: "EMPLOYÉ",
      matricule: "N° MATRICULE",
      poste: "FONCTION",
      departement: "DÉPARTEMENT",
      periode: "PÉRIODE",
      paymentDate: "DATE DE PAIEMENT",
      currency: "MONNAIE",
      status: "STATUT",
    },
    columns: {
      employeeShare: "Part salarié",
      employerShare: "Part employeur",
      designation: "Désignation",
      base: "Base",
      rate: "Taux",
      earning: "Gain",
      deduction: "Retenue",
      amount: "Montant",
    },
    summary: {
      net: "Net à payer",
      employerCharges: "Charges patronales",
      totalCost: "Coût total employeur",
    },
    countries: [
      "Burkina Faso",
      "Cameroun",
      "Congo",
      "Côte d'Ivoire",
      "Gabon",
      "Guinée-Bissau",
      "Guinée équatoriale",
      "Mali",
      "Niger",
      "République centrafricaine",
      "Sénégal",
      "Tchad",
      "Togo",
    ],
  },
};

/** Liste ordonnée pour les sélecteurs UI. */
export const BULLETIN_TEMPLATE_OPTIONS = Object.values(BULLETIN_TEMPLATES);

const COUNTRY_TO_TEMPLATE = (() => {
  /** @type {Record<string, string>} */
  const map = {};
  for (const template of BULLETIN_TEMPLATE_OPTIONS) {
    for (const pays of template.countries) {
      map[pays] = template.id;
    }
  }
  return map;
})();

/** Template par défaut pour un pays (héritage filiale). */
export function getDefaultBulletinTemplateIdForPays(pays) {
  if (!pays) return DEFAULT_BULLETIN_TEMPLATE_ID;
  return COUNTRY_TO_TEMPLATE[pays] || DEFAULT_BULLETIN_TEMPLATE_ID;
}

export function getBulletinTemplateById(id) {
  if (id && BULLETIN_TEMPLATES[id]) return BULLETIN_TEMPLATES[id];
  return BULLETIN_TEMPLATES[DEFAULT_BULLETIN_TEMPLATE_ID];
}

export function isValidBulletinTemplateId(id) {
  return Boolean(id && BULLETIN_TEMPLATES[id]);
}
