/**
 * Calcul des bulletins (src/domain/payroll.js) et modèles par pays. Sans API ni base.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { computePayroll, normalizeCotisations } from "../src/domain/payroll.js";
import { findFiscalPreset } from "../src/constants/fiscalPresets.js";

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
  assert.equal(findFiscalPreset("Pays inconnu"), null);
  assert.equal(findFiscalPreset(""), null);
});
