import { many } from "../db/client.js";

/**
 * Synthèse fiscale de la paie, sans règle propre à un pays : on agrège les lignes
 * déjà calculées et figées dans chaque bulletin (details_json.cotisations), telles
 * que configurées dans Paramètres › Configurations fiscales › Paie.
 *
 * - part employeur (montantPatronal) → charges sociales et patronales ;
 * - part salarié (montantSalarial)   → retenues à reverser (impôts et cotisations).
 *
 * Les montants restent séparés par devise : une filiale en XOF et une autre en EUR
 * ne sont jamais additionnées.
 */

const STATUTS_EXCLUS = ["Annulé"];
const NATURES = new Set(["cotisation", "impot", "retenue"]);

function parseDetails(json) {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    return parsed && Array.isArray(parsed.cotisations) ? parsed : null;
  } catch {
    return null;
  }
}

function emptyMonths() {
  return Array.from({ length: 12 }, () => 0);
}

function roundAmount(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function resolveAnnee(raw) {
  const annee = Number.parseInt(raw, 10);
  if (Number.isInteger(annee) && annee >= 2000 && annee <= 2100) return annee;
  return new Date().getFullYear();
}

/**
 * @param {number} companyId
 * @param {{ annee?: number|string }} [filters]
 */
export async function getPayrollTaxSummary(companyId, filters = {}) {
  const annee = resolveAnnee(filters.annee);
  const rows = await many(
    `SELECT mois, statut, salaire_brut AS "salaireBrut", details_json AS "detailsJson"
     FROM bulletins_paie
     WHERE company_id = ? AND annee = ?
       AND statut NOT IN (${STATUTS_EXCLUS.map(() => "?").join(", ")})`,
    [Number(companyId), annee, ...STATUTS_EXCLUS],
  );

  const parDevise = new Map();
  const deviseBucket = (devise) => {
    if (!parDevise.has(devise)) {
      parDevise.set(devise, {
        devise,
        bulletins: 0,
        bulletinsSansDetail: 0,
        brut: emptyMonths(),
        patronal: emptyMonths(),
        salarial: emptyMonths(),
        rubriques: new Map(),
      });
    }
    return parDevise.get(devise);
  };

  for (const row of rows) {
    const moisIndex = Number(row.mois) - 1;
    if (moisIndex < 0 || moisIndex > 11) continue;
    const details = parseDetails(row.detailsJson);
    const bucket = deviseBucket(String(details?.devise || "XOF").toUpperCase());

    bucket.bulletins += 1;
    bucket.brut[moisIndex] += Number(row.salaireBrut) || 0;
    if (!details) {
      bucket.bulletinsSansDetail += 1;
      continue;
    }

    for (const line of details.cotisations) {
      const patronal = Number(line?.montantPatronal) || 0;
      const salarial = Number(line?.montantSalarial) || 0;
      if (!patronal && !salarial) continue;

      const nom = String(line.nom || "Rubrique").trim() || "Rubrique";
      const key = String(line.id || nom);
      if (!bucket.rubriques.has(key)) {
        bucket.rubriques.set(key, {
          id: key,
          nom,
          nature: NATURES.has(line.nature) ? line.nature : "cotisation",
          patronal: emptyMonths(),
          salarial: emptyMonths(),
        });
      }
      const rubrique = bucket.rubriques.get(key);
      rubrique.patronal[moisIndex] += patronal;
      rubrique.salarial[moisIndex] += salarial;
      bucket.patronal[moisIndex] += patronal;
      bucket.salarial[moisIndex] += salarial;
    }
  }

  const sum = (list) => roundAmount(list.reduce((total, v) => total + v, 0));
  const roundMonths = (list) => list.map(roundAmount);

  const devises = [...parDevise.values()]
    .map((bucket) => ({
      devise: bucket.devise,
      bulletins: bucket.bulletins,
      bulletinsSansDetail: bucket.bulletinsSansDetail,
      mois: bucket.brut.map((brut, index) => ({
        mois: index + 1,
        brut: roundAmount(brut),
        patronal: roundAmount(bucket.patronal[index]),
        salarial: roundAmount(bucket.salarial[index]),
      })),
      totaux: {
        brut: sum(bucket.brut),
        patronal: sum(bucket.patronal),
        salarial: sum(bucket.salarial),
      },
      rubriques: [...bucket.rubriques.values()]
        .map((r) => ({
          id: r.id,
          nom: r.nom,
          nature: r.nature,
          patronal: roundMonths(r.patronal),
          salarial: roundMonths(r.salarial),
          totalPatronal: sum(r.patronal),
          totalSalarial: sum(r.salarial),
        }))
        .sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
    }))
    .sort((a, b) => b.bulletins - a.bulletins);

  return { annee, devises };
}
