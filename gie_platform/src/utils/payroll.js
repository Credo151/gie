/**
 * Paie côté front : moteur partagé avec l'API (payrollEngine.js, mode démo sans API),
 * libellés des paramètres et construction du bulletin (aperçu et PDF).
 */
export {
  ARRONDIS_BASE,
  ARRONDIS_NET,
  RUBRIQUE_NATURES,
  RUBRIQUE_TYPES,
  computePayroll,
  normalizeCotisations,
  normalizeElements,
} from "./payrollEngine";

export const ASSIETTE_LABELS = {
  brut: "Salaire brut",
  brut_moins_cotisations: "Brut moins cotisations sociales salariales",
};

export const NATURE_LABELS = {
  cotisation: "Cotisation sociale",
  impot: "Impôt sur salaire",
  retenue: "Autre retenue",
};

export const TYPE_LABELS = {
  taux: "Taux fixe",
  bareme: "Barème progressif",
  fixe: "Montant fixe",
};

export const ARRONDI_BASE_LABELS = {
  aucun: "Aucun",
  dizaine: "À la dizaine inférieure",
  centaine: "À la centaine inférieure",
  millier: "Au millier inférieur",
};

const CURRENCY_SUFFIX = { XOF: "FCFA", XAF: "FCFA", EUR: "€", USD: "$" };

function toNumber(value) {
  const n = Number(String(value ?? "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

const formatNumber = (n, decimales = 0) =>
  Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });

export const formatPercent = (n) =>
  `${Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 4 })} %`;

export function currencyLabel(devise) {
  return CURRENCY_SUFFIX[devise] || devise || "FCFA";
}

export function formatMoney(value, devise = "XOF", decimales = 0) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return `${formatNumber(value, decimales)} ${currencyLabel(devise)}`;
}

/** Détail d'une tranche appliquée : « 10 % de 60 001 à 150 000 ». */
export function trancheLabel(tranche) {
  const from = tranche.de ? formatNumber(tranche.de + 1) : "0";
  return tranche.jusqua == null
    ? `${tranche.taux} % au-delà de ${formatNumber(tranche.de)}`
    : `${tranche.taux} % de ${from} à ${formatNumber(tranche.jusqua)}`;
}

/** Résumé d'un barème configuré : « 0 % ≤ 60 000 · 10 % ≤ 150 000 · 30 % au-delà ». */
export function baremeSummary(tranches = []) {
  return tranches
    .map((t) =>
      t.jusqua == null || t.jusqua === ""
        ? `${t.taux} % au-delà`
        : `${t.taux} % ≤ ${formatNumber(toNumber(t.jusqua))}`,
    )
    .join(" · ");
}

/** Base d'une rubrique configurée : « Brut · 98,25 % · plafond 4 005 · au millier inférieur ». */
export function rubriqueBaseSummary(rubrique) {
  if (!rubrique || rubrique.type === "fixe") return "Montant forfaitaire";
  const parts = [rubrique.assiette === "brut_moins_cotisations" ? "Brut − cotisations" : "Brut"];
  const tauxAssiette = toNumber(rubrique.tauxAssiette || 100);
  if (tauxAssiette !== 100) parts.push(`${formatPercent(tauxAssiette)} de la base`);
  const plancher = toNumber(rubrique.plancher);
  const hasPlafond = rubrique.plafond !== null && rubrique.plafond !== undefined && rubrique.plafond !== "";
  if (plancher > 0 && hasPlafond) {
    parts.push(`de ${formatNumber(plancher)} à ${formatNumber(toNumber(rubrique.plafond))}`);
  } else if (plancher > 0) {
    parts.push(`au-delà de ${formatNumber(plancher)}`);
  } else if (hasPlafond) {
    parts.push(`plafond ${formatNumber(toNumber(rubrique.plafond))}`);
  }
  if (rubrique.arrondiBase && rubrique.arrondiBase !== "aucun") {
    parts.push(ARRONDI_BASE_LABELS[rubrique.arrondiBase]?.toLowerCase());
  }
  return parts.filter(Boolean).join(" · ");
}

const PAYSLIP_GROUPS = [
  { nature: "cotisation", label: "Cotisations sociales" },
  { nature: "impot", label: "Impôts et taxes sur salaire" },
  { nature: "retenue", label: "Autres retenues" },
];

/** Ordre des rubriques France (bulletin simplifié). */
const FR_GROUP_ORDER = [
  "Santé",
  "Accidents du travail & mal. professionnelles",
  "Retraite",
  "Famille",
  "Assurance chômage",
  "Autres contributions dues par l'employeur",
  "CSG/CRDS",
  "Impôts et taxes sur salaire",
  "Autres retenues",
];

const FR_GROUPE_BY_ID = {
  "fr-maladie": "Santé",
  "fr-csa": "Santé",
  "fr-at": "Accidents du travail & mal. professionnelles",
  "fr-vieillesse-plaf": "Retraite",
  "fr-vieillesse-deplaf": "Retraite",
  "fr-aa-t1": "Retraite",
  "fr-aa-t2": "Retraite",
  "fr-ceg-t1": "Retraite",
  "fr-ceg-t2": "Retraite",
  "fr-famille": "Famille",
  "fr-fnal": "Famille",
  "fr-chomage": "Assurance chômage",
  "fr-ags": "Assurance chômage",
  "fr-dialogue": "Autres contributions dues par l'employeur",
  "fr-csg-ded": "CSG/CRDS",
  "fr-csg-crds": "CSG/CRDS",
};

const lineNature = (line) => line.nature || (line.type === "bareme" ? "impot" : "cotisation");
const positive = (value) => (toNumber(value) > 0 ? toNumber(value) : null);

function resolveFrGroupe(line) {
  if (line.groupe) return line.groupe;
  if (FR_GROUPE_BY_ID[line.id]) return FR_GROUPE_BY_ID[line.id];
  const nature = lineNature(line);
  if (nature === "impot") return "Impôts et taxes sur salaire";
  if (nature === "retenue") return "Autres retenues";
  return "Cotisations sociales";
}

function pushCotisationLine(push, l) {
  const isTaux = (l.type || "taux") === "taux";
  push({
    label: l.nom,
    base: l.base ?? null,
    taux: l.type === "bareme" ? "Barème" : isTaux && positive(l.partSalariale) ? formatPercent(l.partSalariale) : null,
    retenue: l.type === "bareme" ? toNumber(l.montantSalarial) : positive(l.montantSalarial),
    tauxPatronal: isTaux && positive(l.partPatronale) ? formatPercent(l.partPatronale) : null,
    montantPatronal: positive(l.montantPatronal),
  });
  if (l.type === "bareme") {
    (l.tranches || []).forEach((t) =>
      push({
        kind: "detail",
        label:
          t.jusqua == null
            ? `Tranche au-delà de ${formatNumber(t.de)}`
            : `Tranche ${t.de ? formatNumber(t.de + 1) : "0"} – ${formatNumber(t.jusqua)}`,
        base: toNumber(t.portion),
        taux: formatPercent(t.taux),
        retenue: toNumber(t.montant),
      }),
    );
  }
}

/**
 * Lignes du bulletin.
 * @param {object} bulletin
 * @param {{ variant?: string }} [options]  variant "fr" = bulletin simplifié France
 */
export function buildPayslip(bulletin, options = {}) {
  const variant = options.variant || "ohada";
  const snapshot = bulletin?.fiscalSnapshot || {};
  const lines = Array.isArray(snapshot.cotisations) ? snapshot.cotisations : [];
  const gains = Array.isArray(snapshot.gains) ? snapshot.gains : [];
  const retenuesEmploye = Array.isArray(snapshot.retenuesEmploye) ? snapshot.retenuesEmploye : [];
  const gainsSoumis = gains.filter((g) => g.soumis !== false);
  const gainsNonSoumis = gains.filter((g) => g.soumis === false);

  const brut = toNumber(bulletin?.salaireBrut);
  const retenues = toNumber(bulletin?.retenues);
  const arrondi = toNumber(snapshot.arrondi);
  const salaireBase =
    snapshot.salaireBase != null
      ? toNumber(snapshot.salaireBase)
      : brut - gainsSoumis.reduce((total, g) => total + toNumber(g.montant), 0);

  const rows = [];
  const push = (row) => rows.push({ key: `r${rows.length}`, kind: "line", ...row });

  push({ label: "Salaire de base", gain: salaireBase });
  gainsSoumis.forEach((g) => push({ label: g.libelle, gain: toNumber(g.montant) }));
  push({ kind: "subtotal", label: "Salaire brut", gain: brut });

  if (variant === "fr") {
    const visible = lines.filter(
      (l) => l.type === "bareme" || positive(l.montantSalarial) || positive(l.montantPatronal),
    );
    const byGroupe = new Map();
    visible.forEach((l) => {
      const g = resolveFrGroupe(l);
      if (!byGroupe.has(g)) byGroupe.set(g, []);
      byGroupe.get(g).push(l);
    });
    if (retenuesEmploye.length) {
      const g = "Autres retenues";
      if (!byGroupe.has(g)) byGroupe.set(g, []);
    }
    const ordered = [
      ...FR_GROUP_ORDER.filter((g) => byGroupe.has(g)),
      ...[...byGroupe.keys()].filter((g) => !FR_GROUP_ORDER.includes(g)),
    ];
    ordered.forEach((label) => {
      const groupLines = byGroupe.get(label) || [];
      const extras = label === "Autres retenues" ? retenuesEmploye : [];
      if (!groupLines.length && !extras.length) return;
      push({ kind: "group", label });
      groupLines.forEach((l) => pushCotisationLine(push, l));
      extras.forEach((r) => push({ label: r.libelle, retenue: toNumber(r.montant) }));
    });
  } else {
    PAYSLIP_GROUPS.forEach(({ nature, label }) => {
      const groupLines = lines.filter(
        (l) =>
          lineNature(l) === nature &&
          (l.type === "bareme" || positive(l.montantSalarial) || positive(l.montantPatronal)),
      );
      const extra = nature === "retenue" ? retenuesEmploye : [];
      if (!groupLines.length && !extra.length) return;

      push({ kind: "group", label });
      groupLines.forEach((l) => pushCotisationLine(push, l));
      extra.forEach((r) => push({ label: r.libelle, retenue: toNumber(r.montant) }));
    });
  }

  if (!lines.length && !retenuesEmploye.length && retenues > 0) {
    push({ label: "Retenues", retenue: retenues });
  }

  if (gainsNonSoumis.length) {
    push({ kind: "group", label: "Éléments non soumis" });
    gainsNonSoumis.forEach((g) => push({ label: g.libelle, gain: toNumber(g.montant) }));
  }

  if (arrondi) {
    push({ label: "Arrondi du net", gain: arrondi > 0 ? arrondi : null, retenue: arrondi < 0 ? -arrondi : null });
  }

  const chargesPatronales = toNumber(
    bulletin?.chargesPatronales || lines.reduce((total, l) => total + toNumber(l.montantPatronal), 0),
  );
  const totalGains =
    brut + gainsNonSoumis.reduce((total, g) => total + toNumber(g.montant), 0) + Math.max(arrondi, 0);
  const totalRetenues = retenues + Math.max(-arrondi, 0);

  if (variant === "fr") {
    push({
      kind: "total",
      label: "Total des cotisations et contributions",
      retenue: totalRetenues || null,
      montantPatronal: chargesPatronales || null,
    });
  } else {
    push({
      kind: "total",
      label: "Total",
      gain: totalGains,
      retenue: totalRetenues,
      montantPatronal: chargesPatronales || null,
    });
  }

  const net = toNumber(bulletin?.netAPayer) || Math.max(0, totalGains - retenues);
  // PAS non calculé pour l'instant : net social / net avant IR ≈ net à payer.
  const impotIr = toNumber(bulletin?.impotIr ?? snapshot.impotIr);
  const netAvantImpot = toNumber(bulletin?.netAvantImpot ?? snapshot.netAvantImpot) || net + impotIr;
  const montantNetSocial =
    toNumber(bulletin?.montantNetSocial ?? snapshot.montantNetSocial) || netAvantImpot;
  const netPaye = Math.max(0, netAvantImpot - impotIr);

  return {
    variant,
    devise: snapshot.devise || (variant === "fr" ? "EUR" : "XOF"),
    decimales: toNumber(snapshot.decimales) === 2 || variant === "fr" ? 2 : 0,
    rows,
    brut,
    retenues,
    net: variant === "fr" ? netPaye : net,
    netAvantImpot,
    montantNetSocial,
    impotIr,
    netPaye,
    chargesPatronales,
    coutSalarialTotal: toNumber(bulletin?.coutSalarialTotal) || brut + chargesPatronales,
    heures: toNumber(bulletin?.heures ?? snapshot.heures) || null,
    netImposable: toNumber(bulletin?.netImposable ?? snapshot.netImposable) || null,
    allegements: toNumber(bulletin?.allegements ?? snapshot.allegements) || null,
  };
}

/** Montant d'une cellule du bulletin (vide si absent). */
export function payslipAmount(value, decimales = 0) {
  return value === null || value === undefined ? "" : formatNumber(value, decimales);
}
