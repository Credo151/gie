import { FISCAL_PRESETS_MONDE } from "./fiscalPresetsMonde.js";

/**
 * Modèles fiscaux par pays : point de départ d'une entreprise, entièrement
 * modifiable ensuite dans Paramètres › Configurations fiscales.
 * Ajouter un pays = ajouter une entrée (aucun code de calcul à changer) ; `aliases` :
 * autres libellés et code ISO sous lesquels le pays peut être enregistré.
 *
 * Taux de droit commun, à faire valider par le cabinet comptable de l'entreprise :
 * les taux d'accidents du travail dépendent de l'activité, certains régimes
 * (exonérations, conventions collectives) ne sont pas couverts.
 */
export const FISCAL_PRESETS = [
  {
    // CGI / Livre fiscal 2025 (ITS, VPS) ; CNSS : vieillesse 3,6 / 6,4 %, PF 9 %, RP 1 à 4 %.
    country: "Bénin",
    aliases: ["BJ"],
    devise: "XOF",
    arrondi: "entier",
    taxes: [
      { id: "bj-tva", nom: "TVA", taux: "18", defaut: "Oui", statut: "Actif" },
      { id: "bj-exo", nom: "Exonéré", taux: "0", defaut: "Non", statut: "Actif" },
    ],
    cotisations: [
      {
        id: "bj-cnss-av",
        nom: "CNSS – Assurance vieillesse",
        nature: "cotisation",
        type: "taux",
        partSalariale: 3.6,
        partPatronale: 6.4,
      },
      { id: "bj-cnss-pf", nom: "CNSS – Prestations familiales", nature: "cotisation", type: "taux", partPatronale: 9 },
      { id: "bj-cnss-rp", nom: "CNSS – Risques professionnels", nature: "cotisation", type: "taux", partPatronale: 1 },
      {
        id: "bj-its",
        nom: "ITS",
        nature: "impot",
        type: "bareme",
        assiette: "brut",
        arrondiBase: "millier",
        tranches: [
          { jusqua: 60000, taux: 0 },
          { jusqua: 150000, taux: 10 },
          { jusqua: 250000, taux: 15 },
          { jusqua: 500000, taux: 19 },
          { jusqua: null, taux: 30 },
        ],
      },
      { id: "bj-vps", nom: "Versement patronal sur salaire (VPS)", nature: "impot", type: "taux", partPatronale: 4 },
    ],
  },
  {
    // Ordonnance 2023-719 (ITS unique, hors réduction pour charges de famille) ;
    // CNPS : retraite plafonnée à 3 375 000, autres branches à 75 000 ; CMU 500 + 500.
    country: "Côte d'Ivoire",
    aliases: ["CI"],
    devise: "XOF",
    arrondi: "entier",
    taxes: [
      { id: "ci-tva", nom: "TVA", taux: "18", defaut: "Oui", statut: "Actif" },
      { id: "ci-tva-red", nom: "TVA taux réduit", taux: "9", defaut: "Non", statut: "Actif" },
      { id: "ci-exo", nom: "Exonéré", taux: "0", defaut: "Non", statut: "Actif" },
    ],
    cotisations: [
      {
        id: "ci-cnps-retraite",
        nom: "CNPS – Retraite",
        nature: "cotisation",
        type: "taux",
        partSalariale: 6.3,
        partPatronale: 7.7,
        plafond: 3375000,
      },
      {
        id: "ci-cnps-pf",
        nom: "CNPS – Prestations familiales",
        nature: "cotisation",
        type: "taux",
        partPatronale: 5,
        plafond: 75000,
      },
      {
        id: "ci-cnps-maternite",
        nom: "CNPS – Assurance maternité",
        nature: "cotisation",
        type: "taux",
        partPatronale: 0.75,
        plafond: 75000,
      },
      {
        id: "ci-cnps-at",
        nom: "CNPS – Accidents du travail",
        nature: "cotisation",
        type: "taux",
        partPatronale: 2,
        plafond: 75000,
      },
      { id: "ci-cmu", nom: "CMU", nature: "cotisation", type: "fixe", montantSalarial: 500, montantPatronal: 500 },
      {
        id: "ci-its",
        nom: "ITS",
        nature: "impot",
        type: "bareme",
        assiette: "brut",
        tranches: [
          { jusqua: 75000, taux: 0 },
          { jusqua: 240000, taux: 16 },
          { jusqua: 800000, taux: 21 },
          { jusqua: 2400000, taux: 24 },
          { jusqua: 8000000, taux: 28 },
          { jusqua: null, taux: 32 },
        ],
      },
      { id: "ci-ce", nom: "Contribution employeur", nature: "impot", type: "taux", partPatronale: 1.2 },
      { id: "ci-fdfp-ta", nom: "FDFP – Taxe d'apprentissage", nature: "impot", type: "taux", partPatronale: 0.4 },
      { id: "ci-fdfp-fpc", nom: "FDFP – Formation continue", nature: "impot", type: "taux", partPatronale: 1.2 },
    ],
  },
  {
    // Taux 2026 (Urssaf, Agirc-Arrco) : salarié non cadre, entreprise de moins de 50 salariés.
    // PMSS 4 005 € ; CSG/CRDS sur 98,25 % du brut. Prélèvement à la source et
    // réduction générale non calculés.
    country: "France",
    aliases: ["FR"],
    devise: "EUR",
    arrondi: "2decimales",
    taxes: [
      { id: "fr-tva-20", nom: "TVA", taux: "20", defaut: "Oui", statut: "Actif" },
      { id: "fr-tva-10", nom: "TVA intermédiaire", taux: "10", defaut: "Non", statut: "Actif" },
      { id: "fr-tva-55", nom: "TVA réduite", taux: "5.5", defaut: "Non", statut: "Actif" },
      { id: "fr-tva-21", nom: "TVA super réduite", taux: "2.1", defaut: "Non", statut: "Actif" },
    ],
    cotisations: [
      {
        id: "fr-maladie",
        nom: "Sécurité sociale – Maladie",
        nature: "cotisation",
        type: "taux",
        groupe: "Santé",
        partPatronale: 13,
      },
      {
        id: "fr-csa",
        nom: "Contribution solidarité autonomie",
        nature: "cotisation",
        type: "taux",
        groupe: "Santé",
        partPatronale: 0.3,
      },
      {
        id: "fr-at",
        nom: "Accidents du travail (taux notifié)",
        nature: "cotisation",
        type: "taux",
        groupe: "Accidents du travail & mal. professionnelles",
        partPatronale: 1,
      },
      {
        id: "fr-vieillesse-plaf",
        nom: "Sécurité sociale – Vieillesse plafonnée",
        nature: "cotisation",
        type: "taux",
        groupe: "Retraite",
        partSalariale: 6.9,
        partPatronale: 8.55,
        plafond: 4005,
      },
      {
        id: "fr-vieillesse-deplaf",
        nom: "Sécurité sociale – Vieillesse déplafonnée",
        nature: "cotisation",
        type: "taux",
        groupe: "Retraite",
        partSalariale: 0.4,
        partPatronale: 2.11,
      },
      {
        id: "fr-aa-t1",
        nom: "Retraite complémentaire T1",
        nature: "cotisation",
        type: "taux",
        groupe: "Retraite",
        partSalariale: 3.15,
        partPatronale: 4.72,
        plafond: 4005,
      },
      {
        id: "fr-ceg-t1",
        nom: "CEG T1",
        nature: "cotisation",
        type: "taux",
        groupe: "Retraite",
        partSalariale: 0.86,
        partPatronale: 1.29,
        plafond: 4005,
      },
      {
        id: "fr-aa-t2",
        nom: "Retraite complémentaire T2",
        nature: "cotisation",
        type: "taux",
        groupe: "Retraite",
        partSalariale: 8.64,
        partPatronale: 12.95,
        plancher: 4005,
        plafond: 32040,
      },
      {
        id: "fr-ceg-t2",
        nom: "CEG T2",
        nature: "cotisation",
        type: "taux",
        groupe: "Retraite",
        partSalariale: 1.08,
        partPatronale: 1.62,
        plancher: 4005,
        plafond: 32040,
      },
      {
        id: "fr-famille",
        nom: "Allocations familiales",
        nature: "cotisation",
        type: "taux",
        groupe: "Famille",
        partPatronale: 5.25,
      },
      {
        id: "fr-fnal",
        nom: "FNAL",
        nature: "cotisation",
        type: "taux",
        groupe: "Famille",
        partPatronale: 0.1,
        plafond: 4005,
      },
      {
        id: "fr-chomage",
        nom: "Assurance chômage",
        nature: "cotisation",
        type: "taux",
        groupe: "Assurance chômage",
        partPatronale: 4,
        plafond: 16020,
      },
      {
        id: "fr-ags",
        nom: "AGS",
        nature: "cotisation",
        type: "taux",
        groupe: "Assurance chômage",
        partPatronale: 0.25,
        plafond: 16020,
      },
      {
        id: "fr-dialogue",
        nom: "Contribution au dialogue social",
        nature: "cotisation",
        type: "taux",
        groupe: "Autres contributions dues par l'employeur",
        partPatronale: 0.016,
      },
      {
        id: "fr-csg-ded",
        nom: "CSG déductible",
        nature: "cotisation",
        type: "taux",
        groupe: "CSG/CRDS",
        partSalariale: 6.8,
        tauxAssiette: 98.25,
      },
      {
        id: "fr-csg-crds",
        nom: "CSG/CRDS non déductible",
        nature: "cotisation",
        type: "taux",
        groupe: "CSG/CRDS",
        partSalariale: 2.9,
        tauxAssiette: 98.25,
      },
    ],
  },
  ...FISCAL_PRESETS_MONDE,
].sort((a, b) => a.country.localeCompare(b.country, "fr"));

const countryKey = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "'")
    .trim()
    .toLowerCase();

export function findFiscalPreset(country) {
  const key = countryKey(country);
  if (!key) return null;
  return (
    FISCAL_PRESETS.find((preset) =>
      [preset.country, ...(preset.aliases || [])].some((name) => countryKey(name) === key),
    ) || null
  );
}
