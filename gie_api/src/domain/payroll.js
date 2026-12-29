/**
 * Calcul des bulletins à partir des rubriques configurées par l'entreprise
 * (Paramètres › Configurations fiscales › Paie). Aucune règle propre à un pays :
 * les pays sont des modèles de rubriques (constants/fiscalPresets.js).
 *
 * Fichier sans dépendance, copié tel quel côté front (gie_platform/src/utils/payrollEngine.js).
 *
 * Une rubrique a :
 *  - une nature : « cotisation » sociale, « impot » sur salaire, autre « retenue » ;
 *  - un mode de calcul : « taux » (parts salarié / employeur en %), « bareme »
 *    (progressif par tranches, à la charge du salarié) ou « fixe » (montants fixes) ;
 *  - une base : le brut, ou le brut diminué des cotisations sociales salariales,
 *    limitée à la tranche [plancher, plafond], prise à `tauxAssiette` % puis arrondie
 *    (`abattementMax` plafonne la part de la base ainsi écartée) ;
 *  - des conditions facultatives : `brutMin` / `brutMax` (rubrique due seulement si
 *    brutMin < brut ≤ brutMax) et, pour un barème, `exonerationJusqua` (aucun impôt
 *    jusqu'à cette base, puis impôt limité à ce qui la dépasse).
 *
 * Brut = salaire de base + primes et indemnités soumises. Les indemnités non soumises
 * et les retenues propres au salarié (avances…) s'ajoutent / se retirent après.
 */

export const RUBRIQUE_NATURES = ["cotisation", "impot", "retenue"];
export const RUBRIQUE_TYPES = ["taux", "bareme", "fixe"];
export const ASSIETTES = ["brut", "brut_moins_cotisations"];
export const ARRONDIS_BASE = { aucun: 0, dizaine: 10, centaine: 100, millier: 1000 };
export const ARRONDIS_NET = [0, 5, 10, 25, 50, 100];
export const ELEMENT_TYPES = ["prime", "indemnite", "retenue"];
const ELEMENT_LABELS = { prime: "Prime", indemnite: "Indemnité", retenue: "Retenue" };

const MAX_RUBRIQUES = 40;
const MAX_TRANCHES = 20;
const MAX_ELEMENTS = 30;
const MAX_AMOUNT = 1e12;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseNumber(value) {
  if (value === null || value === undefined || value === "") return NaN;
  return Number(String(value).replace(/\s/g, "").replace(",", "."));
}

function parsePercent(value, label) {
  const n = value === undefined || value === null || value === "" ? 0 : parseNumber(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    throw httpError(400, `${label} : pourcentage entre 0 et 100 attendu`);
  }
  return n;
}

function parseAmount(value, label, { optional = false } = {}) {
  if (value === undefined || value === null || String(value).trim() === "") {
    if (optional) return null;
    return 0;
  }
  const n = parseNumber(value);
  if (!Number.isFinite(n) || n < 0 || n > MAX_AMOUNT) throw httpError(400, `${label} : montant positif attendu`);
  return n;
}

function normalizeTranches(raw, nom) {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw httpError(400, `${nom} : le barème doit contenir au moins une tranche`);
  }
  if (raw.length > MAX_TRANCHES) throw httpError(400, `${nom} : ${MAX_TRANCHES} tranches maximum`);

  let previous = 0;
  return raw.map((tranche, index) => {
    const isLast = index === raw.length - 1;
    const taux = parsePercent(tranche?.taux, `${nom}, tranche ${index + 1}`);
    if (isLast) return { jusqua: null, taux };

    const jusqua = parseNumber(tranche?.jusqua);
    if (!Number.isFinite(jusqua) || jusqua <= previous) {
      throw httpError(
        400,
        `${nom}, tranche ${index + 1} : le plafond doit être supérieur à ${previous.toLocaleString("fr-FR")}`,
      );
    }
    previous = jusqua;
    return { jusqua, taux };
  });
}

/** Valide et normalise les rubriques de paie (erreur 400 explicite sinon). */
export function normalizeCotisations(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw httpError(400, "Cotisations : liste attendue");
  if (raw.length > MAX_RUBRIQUES) throw httpError(400, `${MAX_RUBRIQUES} rubriques maximum`);

  return raw.map((item, index) => {
    const nom = String(item?.nom || "").trim().slice(0, 80);
    if (!nom) throw httpError(400, `Cotisation ${index + 1} : nom requis`);
    const type = RUBRIQUE_TYPES.includes(item?.type) ? item.type : "taux";
    const defaultNature = type === "bareme" ? "impot" : "cotisation";
    const plancher = parseAmount(item?.plancher, `${nom} (plancher)`, { optional: true });
    const plafond = parseAmount(item?.plafond, `${nom} (plafond)`, { optional: true });
    if (plafond !== null && plafond <= (plancher ?? 0)) {
      throw httpError(400, `${nom} : le plafond doit être supérieur au plancher`);
    }
    const tauxAssiette =
      item?.tauxAssiette === undefined || item?.tauxAssiette === null || item?.tauxAssiette === ""
        ? 100
        : parsePercent(item.tauxAssiette, `${nom} (base retenue)`);
    if (tauxAssiette === 0) throw httpError(400, `${nom} : la base retenue ne peut pas être 0 %`);
    const abattementMax = parseAmount(item?.abattementMax, `${nom} (abattement maximal)`, { optional: true });
    const brutMin = parseAmount(item?.brutMin, `${nom} (brut minimum)`, { optional: true });
    const brutMax = parseAmount(item?.brutMax, `${nom} (brut maximum)`, { optional: true });
    if (brutMax !== null && brutMax <= (brutMin ?? 0)) {
      throw httpError(400, `${nom} : le brut maximum doit être supérieur au brut minimum`);
    }

    const groupe = String(item?.groupe || "").trim().slice(0, 80) || null;
    const common = {
      id: String(item?.id || `cot-${index + 1}`).slice(0, 64),
      nom,
      nature: RUBRIQUE_NATURES.includes(item?.nature) ? item.nature : defaultNature,
      type,
      groupe,
      assiette: ASSIETTES.includes(item?.assiette) ? item.assiette : "brut",
      tauxAssiette,
      abattementMax,
      plancher,
      plafond,
      brutMin,
      brutMax,
      arrondiBase: Object.hasOwn(ARRONDIS_BASE, item?.arrondiBase ?? "") ? item.arrondiBase : "aucun",
      statut: item?.statut === "Inactif" ? "Inactif" : "Actif",
    };
    if (type === "taux") {
      return {
        ...common,
        partSalariale: parsePercent(item?.partSalariale, `${nom} (part salarié)`),
        partPatronale: parsePercent(item?.partPatronale, `${nom} (part employeur)`),
      };
    }
    if (type === "fixe") {
      return {
        ...common,
        montantSalarial: parseAmount(item?.montantSalarial, `${nom} (montant salarié)`),
        montantPatronal: parseAmount(item?.montantPatronal, `${nom} (montant employeur)`),
      };
    }
    return {
      ...common,
      exonerationJusqua: parseAmount(item?.exonerationJusqua, `${nom} (exonération)`, { optional: true }),
      tranches: normalizeTranches(item?.tranches, nom),
    };
  });
}

/** Primes, indemnités et retenues propres au salarié (fiche employé › financier). */
export function normalizeElements(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_ELEMENTS).flatMap((item) => {
    const type = ELEMENT_TYPES.includes(item?.type) ? item.type : null;
    const montant = parseNumber(item?.montant);
    if (!type || !Number.isFinite(montant) || montant <= 0 || montant > MAX_AMOUNT) return [];
    const libelle = String(item?.libelle || "").trim().slice(0, 80) || ELEMENT_LABELS[type];
    if (type === "retenue") return [{ type, libelle, montant }];
    return [{ type, libelle, montant, soumis: item?.soumis !== false }];
  });
}

function moneyRounder(decimales) {
  const factor = 10 ** decimales;
  return (value) => Math.round(Number((value * factor).toFixed(6))) / factor;
}

function applyBareme(base, tranches, round) {
  let previous = 0;
  let total = 0;
  const detail = [];
  for (const tranche of tranches) {
    if (base <= previous) break;
    const upper = tranche.jusqua ?? Infinity;
    const portion = Math.min(base, upper) - previous;
    const montant = (portion * tranche.taux) / 100;
    detail.push({ de: previous, jusqua: tranche.jusqua, taux: tranche.taux, portion, montant: round(montant) });
    total += montant;
    previous = upper;
  }
  return { montant: round(total), detail };
}

function rubriqueBase(rubrique, assietteValue, round) {
  const portion = Math.max(0, Math.min(assietteValue, rubrique.plafond ?? Infinity) - (rubrique.plancher ?? 0));
  const base = Math.max(
    (portion * (rubrique.tauxAssiette ?? 100)) / 100,
    portion - (rubrique.abattementMax ?? Infinity),
  );
  const step = ARRONDIS_BASE[rubrique.arrondiBase] || 0;
  return step ? Math.floor(base / step) * step : round(base);
}

/** Exonération totale jusqu'au seuil, puis impôt plafonné à la part de base qui le dépasse. */
function applyExoneration(result, base, seuil, round) {
  if (seuil === null || seuil === undefined) return result;
  const max = round(Math.max(0, base - seuil));
  if (result.montant <= max) return result;
  return { montant: max, detail: [] };
}

const isDue = (rubrique, brut) =>
  brut > (rubrique.brutMin ?? -Infinity) && brut <= (rubrique.brutMax ?? Infinity);

function computeLine(rubrique, assietteValue, round, brut) {
  const line = {
    id: rubrique.id,
    nom: rubrique.nom,
    nature: rubrique.nature || (rubrique.type === "bareme" ? "impot" : "cotisation"),
    type: rubrique.type || "taux",
    groupe: rubrique.groupe || null,
    assiette: rubrique.assiette || "brut",
  };
  if (!isDue(rubrique, brut)) {
    return {
      ...line,
      ...(line.type === "bareme" ? { tranches: [] } : {}),
      base: null,
      partSalariale: null,
      partPatronale: null,
      montantSalarial: 0,
      montantPatronal: 0,
    };
  }
  if (line.type === "fixe") {
    return {
      ...line,
      base: null,
      partSalariale: null,
      partPatronale: null,
      montantSalarial: round(Number(rubrique.montantSalarial) || 0),
      montantPatronal: round(Number(rubrique.montantPatronal) || 0),
    };
  }
  const base = rubriqueBase(rubrique, assietteValue, round);
  if (line.type === "bareme") {
    const { montant, detail } = applyExoneration(
      applyBareme(base, rubrique.tranches || [], round),
      base,
      rubrique.exonerationJusqua,
      round,
    );
    return {
      ...line,
      base,
      tranches: detail,
      partSalariale: null,
      partPatronale: null,
      montantSalarial: montant,
      montantPatronal: 0,
    };
  }
  const partSalariale = Number(rubrique.partSalariale) || 0;
  const partPatronale = Number(rubrique.partPatronale) || 0;
  return {
    ...line,
    base,
    partSalariale,
    partPatronale,
    montantSalarial: round((base * partSalariale) / 100),
    montantPatronal: round((base * partPatronale) / 100),
  };
}

const sum = (list, key) => list.reduce((total, item) => total + (Number(item[key]) || 0), 0);

/**
 * @param {number | { salaireBase: number, elements?: object[] }} input salaire de base seul, ou avec ses éléments
 * @param {ReturnType<typeof normalizeCotisations>} cotisations
 * @param {{ decimales?: number, arrondiNet?: number }} [options]
 */
export function computePayroll(input, cotisations = [], options = {}) {
  const decimales = options.decimales === 2 ? 2 : 0;
  const round = moneyRounder(decimales);
  const source = typeof input === "object" && input !== null ? input : { salaireBase: input };
  const salaireBase = Math.max(0, round(Number(source.salaireBase) || 0));
  const elements = normalizeElements(source.elements);

  const gains = elements.filter((e) => e.type !== "retenue").map((e) => ({ ...e, montant: round(e.montant) }));
  const retenuesEmploye = elements.filter((e) => e.type === "retenue").map((e) => ({ ...e, montant: round(e.montant) }));
  const brut = round(salaireBase + sum(gains.filter((g) => g.soumis), "montant"));
  const gainsNonSoumis = round(sum(gains.filter((g) => !g.soumis), "montant"));

  const active = cotisations.filter((c) => c.statut !== "Inactif");
  const computed = new Map();
  for (const rubrique of active) {
    if (rubrique.assiette !== "brut_moins_cotisations") computed.set(rubrique, computeLine(rubrique, brut, round, brut));
  }
  const cotisationsSociales = [...computed.values()]
    .filter((l) => l.nature === "cotisation")
    .reduce((total, l) => total + l.montantSalarial, 0);
  for (const rubrique of active) {
    if (!computed.has(rubrique)) {
      computed.set(rubrique, computeLine(rubrique, Math.max(0, brut - cotisationsSociales), round, brut));
    }
  }
  const lines = active.map((rubrique) => computed.get(rubrique));

  const retenues = round(sum(lines, "montantSalarial") + sum(retenuesEmploye, "montant"));
  const netAvantArrondi = Math.max(0, round(brut - retenues + gainsNonSoumis));
  const step = ARRONDIS_NET.includes(Number(options.arrondiNet)) ? Number(options.arrondiNet) : 0;
  const netAPayer = step ? Math.round(netAvantArrondi / step) * step : netAvantArrondi;
  const chargesPatronales = round(sum(lines, "montantPatronal"));

  return {
    salaireBase,
    gains,
    retenuesEmploye,
    salaireBrut: brut,
    gainsNonSoumis,
    retenues,
    arrondi: round(netAPayer - netAvantArrondi),
    netAPayer,
    chargesPatronales,
    coutSalarialTotal: round(brut + gainsNonSoumis + chargesPatronales),
    decimales,
    lines,
  };
}
