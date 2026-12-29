/**
 * Calcul des bulletins (src/domain/payroll.js) et modèles par pays. Sans API ni base.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { computePayroll, normalizeCotisations } from "../src/domain/payroll.js";
import { FISCAL_PRESETS, findFiscalPreset } from "../src/constants/fiscalPresets.js";

const preset = (country) => normalizeCotisations(findFiscalPreset(country).cotisations);
const byName = (payroll) => Object.fromEntries(payroll.lines.map((l) => [l.nom, [l.montantSalarial, l.montantPatronal]]));
const its = (brut, cotisations) => computePayroll(brut, cotisations).lines.find((l) => l.nom === "ITS");

test("Bénin : bulletin K-Polygone de septembre 2026 retrouvé (hors caisse interne)", () => {
  const p = computePayroll(
    {
      salaireBase: 171263,
      elements: [{ type: "prime", libelle: "Sursalaire", montant: 57835 }],
    },
    preset("Bénin"),
  );
  assert.equal(p.salaireBrut, 229098);
  const itsLine = p.lines.find((l) => l.nom === "ITS");
  assert.equal(itsLine.base, 229000, "brut arrondi au millier inférieur");
  assert.deepEqual(byName(p), {
    "CNSS – Assurance vieillesse": [8248, 14662],
    "CNSS – Prestations familiales": [0, 20619],
    "CNSS – Risques professionnels": [0, 2291],
    ITS: [20850, 0],
    "Versement patronal sur salaire (VPS)": [0, 9164],
  });
  assert.equal(p.retenues, 29098);
  assert.equal(p.netAPayer, 200000);
  assert.equal(p.chargesPatronales, 46736);
  assert.equal(p.coutSalarialTotal, 229098 + 46736);
});

test("Côte d'Ivoire : 300 000 FCFA, 1 part → ITS 39 000, net 241 600 ; plafonds CNPS", () => {
  const p = computePayroll(300000, preset("Côte d'Ivoire"));
  const lines = byName(p);
  assert.deepEqual(lines["CNPS – Retraite"], [18900, 23100]);
  assert.deepEqual(lines["CNPS – Prestations familiales"], [0, 3750], "plafonné à 75 000");
  assert.deepEqual(lines.CMU, [500, 500]);
  assert.deepEqual(lines.ITS, [39000, 0]);
  assert.equal(p.netAPayer, 241600);

  const haut = computePayroll(4000000, preset("Côte d'Ivoire"));
  assert.deepEqual(byName(haut)["CNPS – Retraite"], [212625, 259875], "plafonné à 3 375 000");
});

test("France : 2 500 € → 20,84 % de cotisations salariales, CSG sur 98,25 %, centimes conservés", () => {
  const p = computePayroll(2500, preset("France"), { decimales: 2 });
  const lines = byName(p);
  assert.deepEqual(lines["Sécurité sociale – Vieillesse plafonnée"], [172.5, 213.75]);
  assert.deepEqual(lines["CSG déductible"], [167.03, 0]);
  assert.deepEqual(lines["CSG/CRDS non déductible"], [71.23, 0]);
  assert.deepEqual(lines["Retraite complémentaire T2"], [0, 0], "pas de tranche 2 sous le plafond");
  assert.equal(p.retenues, 521.01);
  assert.equal(p.netAPayer, 1978.99);

  const cadre = byName(computePayroll(5000, preset("France"), { decimales: 2 }));
  assert.deepEqual(cadre["Sécurité sociale – Vieillesse plafonnée"], [276.35, 342.43], "plafond 4 005 €");
  assert.deepEqual(cadre["Retraite complémentaire T2"], [85.97, 128.85], "tranche 4 005 → 32 040 €");
});

const calc = (country, brut) => {
  const { arrondi } = findFiscalPreset(country);
  return computePayroll(brut, preset(country), { decimales: arrondi === "2decimales" ? 2 : 0 });
};

test("Ghana : 5 000 GHS → SSNIT 275, PAYE 785,75 ; plafond SSNIT", () => {
  const p = calc("Ghana", 5000);
  assert.deepEqual(byName(p), { "SSNIT (Tier 1 et Tier 2)": [275, 650], PAYE: [785.75, 0] });
  assert.equal(p.netAPayer, 3939.25);
  assert.deepEqual(byName(calc("Ghana", 100000))["SSNIT (Tier 1 et Tier 2)"], [3795, 8970]);
});

test("Kenya : cotisations déduites du PAYE, plafond NSSF, NITA à la charge de l'employeur", () => {
  const lines = byName(calc("Kenya", 100000));
  assert.deepEqual(lines.NSSF, [6000, 6000]);
  assert.deepEqual(lines["SHIF – Assurance maladie"], [2750, 0]);
  assert.deepEqual(lines["Affordable Housing Levy"], [1500, 1500]);
  assert.deepEqual(lines["NITA – Formation"], [0, 50]);
  // 89 750 : 10 % × 24 000 + 25 % × 8 333 + 30 % × 57 417 − abattement 2 400
  assert.deepEqual(lines.PAYE, [19308.35, 0]);
  assert.deepEqual(byName(calc("Kenya", 200000)).NSSF, [6480, 6480]);
});

test("Zambie : PAYE sur le brut, NAPSA plafonnée", () => {
  const lines = byName(calc("Zambie", 10000));
  assert.deepEqual(lines["NAPSA – Pension"], [500, 500]);
  assert.deepEqual(lines.PAYE, [1326, 0]);
  assert.deepEqual(lines["Skills Development Levy"], [0, 50]);
  assert.deepEqual(byName(calc("Zambie", 50000))["NAPSA – Pension"], [1861.8, 1861.8]);
});

test("Inde : ESI jusqu'à 21 000 de brut, exonération 87A puis lissage", () => {
  const bas = byName(calc("Inde", 20000));
  assert.deepEqual(bas["EPF – Fonds de prévoyance"], [2400, 734]);
  assert.deepEqual(bas["ESI – Assurance maladie"], [150, 650]);
  assert.deepEqual(byName(calc("Inde", 21001))["ESI – Assurance maladie"], [0, 0]);
  const tds = (brut) => byName(calc("Inde", brut))["Impôt sur le revenu (TDS)"][0];
  assert.equal(tds(106250), 0, "12 lakh imposables par an : aucun impôt");
  assert.equal(tds(107250), 1000, "impôt limité au dépassement");
  // 18 lakh imposables par an : (20 000 + 40 000 + 60 000 + 40 000) × 1,04 / 12
  assert.equal(tds(156250), 13867);
});

test("Canada (Québec) : exemption et plafonds RRQ, RQAP, AE ; pas d'impôt sous les montants de base", () => {
  const lines = byName(calc("Canada", 5000));
  assert.deepEqual(lines.RRQ, [296.62, 296.62]);
  assert.deepEqual(lines["RRQ supplémentaire 2"], [0, 0]);
  assert.deepEqual(lines["Assurance-emploi (AE)"], [65, 91]);
  assert.deepEqual(lines.RQAP, [21.5, 30.1]);
  assert.ok(lines["Impôt du Québec"][0] > 0 && lines["Impôt fédéral"][0] > 0);
  const haut = byName(calc("Canada", 10000));
  assert.deepEqual(haut.RRQ, [373.28, 373.28], "salaire admissible plafonné");
  assert.deepEqual(haut["RRQ supplémentaire 2"], [34.67, 34.67]);
  const bas = byName(calc("Canada", 1400));
  assert.deepEqual([bas["Impôt du Québec"], bas["Impôt fédéral"]], [[0, 0], [0, 0]]);
});

test("RDC : IRPP sur le net de CNSS au millier inférieur, plafonné à 30 % du revenu", () => {
  const lines = byName(calc("RDC", 1000000));
  assert.deepEqual(lines["CNSS – Pensions"], [50000, 50000]);
  assert.deepEqual(lines.IRPP, [4860 + 118200, 0]);
  const haut = calc("RDC", 20000000).lines.find((l) => l.nom === "IRPP");
  assert.equal(haut.montantSalarial, haut.base * 0.3);
});

test("Togo : abattement de 28 % plafonné ; 1 000 000 F → IRPP 56 750", () => {
  const lines = byName(calc("Togo", 1000000));
  assert.deepEqual(lines.CNSS, [40000, 175000]);
  assert.deepEqual(lines["AMU – Assurance maladie"], [50000, 50000]);
  assert.deepEqual(lines.IRPP, [56750, 0]);
});

test("République centrafricaine : CNSS plafonnée, IRPP après abattement de 30 %", () => {
  const lines = byName(calc("République centrafricaine", 300000));
  assert.deepEqual(lines["CNSS – Pensions"], [9000, 12000]);
  assert.deepEqual(lines.IRPP, [18235, 0]);
  assert.deepEqual(lines["CDS (part patronale)"], [0, 30000]);
  assert.deepEqual(byName(calc("RCA", 900000))["CNSS – Pensions"], [18000, 24000]);
});

test("Guinée-Bissau : exemples officiels 200 000 et 250 000 F", () => {
  const visible = (brut) =>
    calc("Guinée-Bissau", brut).lines.filter((l) => l.montantSalarial > 0).map((l) => [l.nom, l.montantSalarial]);
  assert.deepEqual(visible(200000), [
    ["INSS", 16000],
    ["Imposto Profissional", 12250],
    ["Imposto de Selo", 600],
    ["Imposto de Democracia", 2000],
  ]);
  assert.deepEqual(visible(250000), [
    ["INSS", 20000],
    ["Imposto Profissional", 17083],
    ["Imposto de Selo", 750],
    ["Imposto de Democracia", 4000],
  ]);
});

test("modèles : tous valides, identifiants uniques, une seule taxe par défaut", () => {
  for (const { country, cotisations, taxes } of FISCAL_PRESETS) {
    const rubriques = normalizeCotisations(cotisations);
    assert.equal(new Set(rubriques.map((r) => r.id)).size, rubriques.length, country);
    assert.equal(taxes.filter((t) => t.defaut === "Oui").length, 1, country);
    assert.ok(computePayroll(500000, rubriques).netAPayer > 0, country);
    assert.deepEqual(normalizeCotisations(rubriques), rubriques, `${country} : réenregistrement sans perte`);
  }
});

test("éléments du salarié : primes soumises dans le brut, indemnités non soumises et retenues après le net", () => {
  const cotisations = normalizeCotisations([{ nom: "Retraite", partSalariale: 10, partPatronale: 5 }]);
  const p = computePayroll(
    {
      salaireBase: 100000,
      elements: [
        { type: "prime", montant: "20 000" },
        { type: "indemnite", libelle: "Transport", montant: 15000, soumis: false },
        { type: "retenue", libelle: "Avance", montant: 7000 },
        { type: "prime", montant: 0 },
        { type: "inconnu", montant: 1000 },
      ],
    },
    cotisations,
  );
  assert.equal(p.salaireBrut, 120000);
  assert.deepEqual(p.gains, [
    { type: "prime", libelle: "Prime", montant: 20000, soumis: true },
    { type: "indemnite", libelle: "Transport", montant: 15000, soumis: false },
  ]);
  assert.equal(p.retenues, 12000 + 7000);
  assert.equal(p.netAPayer, 120000 - 19000 + 15000);
  assert.equal(p.coutSalarialTotal, 120000 + 15000 + 6000);
});

test("barème : chaque tranche à son taux ; base après déduction des cotisations si demandé", () => {
  const tranches = [
    { jusqua: 60000, taux: 0 },
    { jusqua: 150000, taux: 10 },
    { jusqua: 250000, taux: 15 },
    { jusqua: 500000, taux: 19 },
    { jusqua: null, taux: 30 },
  ];
  const bareme = normalizeCotisations([{ nom: "ITS", type: "bareme", tranches }]);
  assert.equal(its(60001, bareme).montantSalarial, 0);
  assert.equal(its(150000, bareme).montantSalarial, 9000);
  assert.equal(its(500001, bareme).montantSalarial, 71500);
  assert.deepEqual(
    its(200000, bareme).tranches.map((t) => [t.de, t.jusqua, t.portion, t.montant]),
    [
      [0, 60000, 60000, 0],
      [60000, 150000, 90000, 9000],
      [150000, 250000, 50000, 7500],
    ],
  );

  const netDeCotisations = normalizeCotisations([
    { nom: "CNSS", partSalariale: 3.6 },
    { nom: "ITS", type: "bareme", assiette: "brut_moins_cotisations", tranches },
  ]);
  assert.equal(its(550000, netDeCotisations).base, 530200);
  assert.equal(its(550000, netDeCotisations).montantSalarial, 80560);
});

test("arrondi du net, montants fixes, rubriques inactives", () => {
  const cotisations = normalizeCotisations([
    { nom: "Mutuelle", type: "fixe", montantSalarial: 1234, montantPatronal: "2 000" },
    { nom: "Ancienne", partSalariale: 50, statut: "Inactif" },
  ]);
  const p = computePayroll(100000, cotisations, { arrondiNet: 100 });
  assert.equal(p.netAPayer, 98800);
  assert.equal(p.arrondi, 34);
  assert.equal(p.chargesPatronales, 2000);
  assert.equal(computePayroll(300000, []).netAPayer, 300000);
});

test("validation : pourcentages, plafonds, tranches ; anciennes cotisations relues", () => {
  assert.throws(() => normalizeCotisations([{ nom: "X", partSalariale: 120 }]), /entre 0 et 100/);
  assert.throws(() => normalizeCotisations([{ nom: "", partSalariale: 1 }]), /nom requis/);
  assert.throws(() => normalizeCotisations([{ nom: "ITS", type: "bareme", tranches: [] }]), /au moins une tranche/);
  assert.throws(() => normalizeCotisations([{ nom: "T2", plancher: 4005, plafond: 4000 }]), /supérieur au plancher/);
  assert.throws(() => normalizeCotisations([{ nom: "X", type: "fixe", montantSalarial: -5 }]), /montant positif/);
  assert.throws(() => normalizeCotisations([{ nom: "ESI", brutMin: 100, brutMax: 50 }]), /supérieur au brut minimum/);
  assert.throws(
    () =>
      normalizeCotisations([
        { nom: "ITS", type: "bareme", tranches: [{ jusqua: 100000, taux: 0 }, { jusqua: 50000, taux: 10 }, { taux: 20 }] },
      ]),
    /supérieur à 100/,
  );

  const [cnss, itsAncien] = normalizeCotisations([
    { id: "bj-cnss", nom: "CNSS", type: "taux", partSalariale: "3,6", partPatronale: 15.4 },
    { nom: "ITS", type: "bareme", tranches: [{ jusqua: "60 000", taux: "0" }, { jusqua: 999, taux: "12,5" }] },
  ]);
  assert.equal(cnss.nature, "cotisation");
  assert.equal(cnss.partSalariale, 3.6);
  assert.equal(cnss.tauxAssiette, 100);
  assert.equal(itsAncien.nature, "impot");
  assert.equal(itsAncien.arrondiBase, "aucun");
  assert.deepEqual(itsAncien.tranches, [
    { jusqua: 60000, taux: 0 },
    { jusqua: null, taux: 12.5 },
  ]);
});

test("modèles par pays : recherche sans accents ni casse ; pays inconnu → aucun modèle", () => {
  assert.equal(findFiscalPreset("benin")?.country, "Bénin");
  assert.equal(findFiscalPreset(" BÉNIN ")?.country, "Bénin");
  assert.equal(findFiscalPreset("cote d’ivoire")?.country, "Côte d'Ivoire");
  assert.equal(findFiscalPreset("RD Congo")?.country, "République démocratique du Congo");
  assert.equal(findFiscalPreset("Centrafrique")?.country, "République centrafricaine");
  assert.equal(findFiscalPreset("bj")?.country, "Bénin");
  assert.equal(findFiscalPreset("Congo"), null);
  assert.equal(findFiscalPreset("Pays inconnu"), null);
  assert.equal(findFiscalPreset(""), null);
});
