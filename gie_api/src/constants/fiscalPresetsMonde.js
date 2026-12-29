/**
 * Modèles fiscaux 2026 : Canada (Québec), Centrafrique, Ghana, Guinée-Bissau, Inde,
 * Kenya, RDC, Togo, Zambie. Montants mensuels. Mêmes réserves que fiscalPresets.js :
 * taux de droit commun, à faire valider par le comptable. Les limites connues de
 * chaque pays sont notées au-dessus de son modèle.
 */

const taxe = (id, nom, taux, defaut = "Non") => ({ id, nom, taux, defaut, statut: "Actif" });

const taux = (id, nom, partSalariale, partPatronale, options = {}) => ({
  id,
  nom,
  nature: "cotisation",
  type: "taux",
  partSalariale,
  partPatronale,
  ...options,
});

const TAXE_SALAIRE = { nature: "impot" };

/** Barème progressif : [[plafond, taux], …, [null, taux]]. */
const bareme = (id, nom, tranches, options = {}) => ({
  id,
  nom,
  nature: "impot",
  type: "bareme",
  assiette: "brut_moins_cotisations",
  tranches: tranches.map(([jusqua, t]) => ({ jusqua, taux: t })),
  ...options,
});

/*
 * Revenu Québec (RRQ, RQAP, FSS, impôt : TP-1015), ARC (AE, impôt fédéral : T4127), CNESST.
 * Crédits d'impôt personnels de base rendus par une première tranche à 0 % ; impôt
 * fédéral réduit de l'abattement du Québec (16,5 %). Approximations : crédits liés aux
 * cotisations, exemptions pour personnes à charge et taux CNESST de l'employeur
 * (1,54 % = moyenne) non personnalisés.
 */
const CANADA_QUEBEC = {
  country: "Canada",
  aliases: ["CA"],
  devise: "CAD",
  arrondi: "2decimales",
  taxes: [
    taxe("ca-tps-tvq", "TPS + TVQ", "14.975", "Oui"),
    taxe("ca-tps", "TPS", "5"),
    taxe("ca-tvq", "TVQ", "9.975"),
    taxe("ca-exo", "Détaxé / exonéré", "0"),
  ],
  cotisations: [
    taux("ca-rrq", "RRQ", 6.3, 6.3, { plancher: 291.67, plafond: 6216.67 }),
    taux("ca-rrq2", "RRQ supplémentaire 2", 4, 4, { plancher: 6216.67, plafond: 7083.33 }),
    taux("ca-ae", "Assurance-emploi (AE)", 1.3, 1.82, { plafond: 5741.67 }),
    taux("ca-rqap", "RQAP", 0.43, 0.602, { plafond: 8583.33 }),
    taux("ca-fss", "Fonds des services de santé (FSS)", 0, 1.65),
    taux("ca-cnesst", "CNESST (taux moyen)", 0, 1.54, { plafond: 8583.33 }),
    taux("ca-normes", "Normes du travail", 0, 0.06, { plafond: 8583.33 }),
    bareme(
      "ca-impot-qc",
      "Impôt du Québec",
      [
        [1579.33, 0],
        [4528.75, 14],
        [9056.67, 19],
        [11020.42, 24],
        [null, 25.75],
      ],
      { assiette: "brut", plancher: 120.83 },
    ),
    bareme("ca-impot-fed", "Impôt fédéral", [
      [1496.08, 0],
      [4876.92, 11.69],
      [9753.75, 17.1175],
      [15120, 21.71],
      [21540.17, 24.215],
      [null, 27.555],
    ]),
  ],
};

/*
 * CNSS (plafond 600 000) ; CGI 2026 : IRPP sur le brut moins CNSS, abattement de 30 %,
 * CDS (contribution au développement social, art. 237-243), ACFPE. À confirmer par le
 * comptable : l'ordre CNSS / abattement de 30 % varie selon les sources (art. 38, 39, 86).
 * Charges de famille non prises en compte.
 */
const CENTRAFRIQUE = {
  country: "République centrafricaine",
  aliases: ["Centrafrique", "RCA", "CF"],
  devise: "XAF",
  arrondi: "entier",
  taxes: [
    taxe("cf-tva", "TVA", "19", "Oui"),
    taxe("cf-tva-red", "TVA taux réduit", "5"),
    taxe("cf-exo", "Exonéré", "0"),
  ],
  cotisations: [
    taux("cf-cnss-pensions", "CNSS – Pensions", 3, 4, { plafond: 600000 }),
    taux("cf-cnss-pf", "CNSS – Prestations familiales", 0, 12, { plafond: 600000 }),
    taux("cf-cnss-rp", "CNSS – Risques professionnels", 0, 3, { plafond: 600000 }),
    bareme(
      "cf-irpp",
      "IRPP",
      [
        [31500, 0],
        [140000, 8],
        [280000, 15],
        [420000, 28],
        [null, 40],
      ],
      { tauxAssiette: 70 },
    ),
    taux("cf-cds", "CDS (part patronale)", 0, 10, TAXE_SALAIRE),
    taux("cf-acfpe", "ACFPE", 0, 2, TAXE_SALAIRE),
  ],
};

/*
 * SSNIT / National Pensions Act 766 (13 % employeur + 5,5 % salarié, Tier 2 compris) ;
 * PAYE : Act 1178, barème mensuel en vigueur depuis le 1er septembre 2026.
 * Base légale SSNIT = salaire de base (ici le brut : identique sans primes).
 * VAT Act 1151 : TVA 15 % + NHIL 2,5 % + GETFund 2,5 % sur la même base.
 */
const GHANA = {
  country: "Ghana",
  aliases: ["GH"],
  devise: "GHS",
  arrondi: "2decimales",
  taxes: [
    taxe("gh-tva", "TVA + NHIL + GETFund", "20", "Oui"),
    taxe("gh-exo", "Exonéré", "0"),
  ],
  cotisations: [
    taux("gh-ssnit", "SSNIT (Tier 1 et Tier 2)", 5.5, 13, { plafond: 69000 }),
    bareme("gh-paye", "PAYE", [
      [588, 0],
      [668, 5],
      [768, 10],
      [3668, 17.5],
      [19668, 25],
      [50000, 30],
      [null, 35],
    ]),
  ],
};

/*
 * INSS 8 % / 14 % ; Imposto Profissional, Imposto de Selo et Imposto de Democracia
 * (montant fixe selon la tranche de salaire, étrangers exonérés) : tables DGCI,
 * vérifiées sur les exemples officiels à 200 000 et 250 000 F. IVA : Lei 4/2022.
 */
const GW_DEMOCRACIA = [
  [0, 41667, 500],
  [41667, 83333, 1000],
  [83333, 208333, 2000],
  [208333, 300000, 4000],
  [300000, 400500, 6000],
  [400500, 750000, 10000],
  [750000, 1100000, 15000],
  [1100000, 1500000, 17000],
  [1500000, null, 20000],
];

const GUINEE_BISSAU = {
  country: "Guinée-Bissau",
  aliases: ["GW"],
  devise: "XOF",
  arrondi: "entier",
  taxes: [
    taxe("gw-iva", "IVA", "19", "Oui"),
    taxe("gw-iva-red", "IVA taux réduit", "10"),
    taxe("gw-exo", "Exonéré", "0"),
  ],
  cotisations: [
    taux("gw-inss", "INSS", 8, 14),
    bareme(
      "gw-ip",
      "Imposto Profissional",
      [
        [41667, 1],
        [83333, 6],
        [208333, 8],
        [300000, 10],
        [400500, 12],
        [750000, 14],
        [1100000, 16],
        [1500000, 18],
        [null, 20],
      ],
      { assiette: "brut" },
    ),
    taux("gw-selo", "Imposto de Selo", 0.3, 0, TAXE_SALAIRE),
    ...GW_DEMOCRACIA.map(([brutMin, brutMax, montantSalarial], index) => ({
      id: `gw-democracia-${index + 1}`,
      nom: "Imposto de Democracia",
      nature: "impot",
      type: "fixe",
      montantSalarial,
      montantPatronal: 0,
      brutMin,
      brutMax,
    })),
  ],
};

/*
 * EPFO (plafond 25 000 depuis le 17/09/2026), ESIC (brut ≤ 21 000), Income-tax Act,
 * nouveau régime : déduction standard 75 000/an, rebate 87A jusqu'à 12 lakh avec
 * lissage, cess de 4 % inclus dans les taux. Non couverts : professional tax (propre
 * à chaque État), surcharge au-delà de 50 lakh, ancien régime. Base EPF = brut.
 */
const INDE = {
  country: "Inde",
  aliases: ["India", "IN"],
  devise: "INR",
  arrondi: "entier",
  taxes: [
    taxe("in-gst-18", "GST", "18", "Oui"),
    taxe("in-gst-5", "GST taux réduit", "5"),
    taxe("in-gst-40", "GST luxe", "40"),
    taxe("in-exo", "Exonéré", "0"),
  ],
  cotisations: [
    taux("in-epf", "EPF – Fonds de prévoyance", 12, 3.67, { plafond: 25000 }),
    taux("in-eps", "EPS – Pension", 0, 8.33, { plafond: 25000 }),
    taux("in-edli", "EDLI – Assurance décès", 0, 0.5, { plafond: 25000 }),
    taux("in-epf-frais", "EPF – Frais de gestion", 0, 0.5, { plafond: 25000 }),
    taux("in-esi", "ESI – Assurance maladie", 0.75, 3.25, { brutMax: 21000 }),
    bareme(
      "in-tds",
      "Impôt sur le revenu (TDS)",
      [
        [33333.33, 0],
        [66666.67, 5.2],
        [100000, 10.4],
        [133333.33, 15.6],
        [166666.67, 20.8],
        [200000, 26],
        [null, 31.2],
      ],
      { assiette: "brut", plancher: 6250, exonerationJusqua: 100000 },
    ),
  ],
};

/*
 * NSSF (plafond 108 000 depuis février 2026), SHA/SHIF, Affordable Housing Act, NITA ;
 * PAYE : barème KRA, abattement personnel de 2 400 rendu par la première tranche à 0 %.
 * Non géré : minimum SHIF de 300 KES (bruts inférieurs à 10 909 KES).
 */
const KENYA = {
  country: "Kenya",
  aliases: ["KE"],
  devise: "KES",
  arrondi: "2decimales",
  taxes: [
    taxe("ke-tva", "TVA", "16", "Oui"),
    taxe("ke-tva-red", "TVA taux réduit", "8"),
    taxe("ke-exo", "Exonéré", "0"),
  ],
  cotisations: [
    taux("ke-nssf", "NSSF", 6, 6, { plafond: 108000 }),
    taux("ke-shif", "SHIF – Assurance maladie", 2.75, 0),
    taux("ke-ahl", "Affordable Housing Levy", 1.5, 1.5),
    {
      id: "ke-nita",
      nom: "NITA – Formation",
      nature: "cotisation",
      type: "fixe",
      montantSalarial: 0,
      montantPatronal: 50,
    },
    bareme("ke-paye", "PAYE", [
      [24000, 0],
      [32333, 25],
      [500000, 30],
      [800000, 32.5],
      [null, 35],
    ]),
  ],
};

/*
 * CNSS (loi 16/009), INPP 3,5 % (1 à 50 salariés ; 2,5 % puis 1,5 % au-delà), ONEM ;
 * IRPP 2026 : barème mensuel sur le brut moins CNSS, au millier inférieur. La dernière
 * tranche à 30 % traduit le plafond légal de l'impôt (30 % du revenu).
 * Réduction pour personnes à charge (2 % chacune) non calculée.
 */
const RDC = {
  country: "République démocratique du Congo",
  aliases: ["RD Congo", "RDC", "Rep. Dem. Congo", "Congo-Kinshasa", "CD"],
  devise: "CDF",
  arrondi: "entier",
  taxes: [
    taxe("cd-tva", "TVA", "16", "Oui"),
    taxe("cd-tva-8", "TVA première nécessité", "8"),
    taxe("cd-tva-5", "TVA taux réduit", "5"),
    taxe("cd-tva-1", "TVA taux super réduit", "1"),
    taxe("cd-exo", "Exonéré", "0"),
  ],
  cotisations: [
    taux("cd-cnss-pensions", "CNSS – Pensions", 5, 5),
    taux("cd-cnss-pf", "CNSS – Prestations familiales", 0, 6.5),
    taux("cd-cnss-rp", "CNSS – Risques professionnels", 0, 1.5),
    bareme(
      "cd-irpp",
      "IRPP",
      [
        [162000, 3],
        [1800000, 15],
        [3600000, 30],
        [6494400, 40],
        [null, 30],
      ],
      { arrondiBase: "millier" },
    ),
    taux("cd-inpp", "INPP (1 à 50 salariés)", 0, 3.5, TAXE_SALAIRE),
    taux("cd-onem", "ONEM", 0, 0.5, TAXE_SALAIRE),
  ],
};

/*
 * CNSS 4 % / 17,5 %, AMU 5 % / 5 % ; IRPP (CGI) sur le brut moins cotisations, abattement
 * de 28 % plafonné à 2 800 000 par an. Charges de famille non prises en compte.
 */
const TOGO = {
  country: "Togo",
  aliases: ["TG"],
  devise: "XOF",
  arrondi: "entier",
  taxes: [taxe("tg-tva", "TVA", "18", "Oui"), taxe("tg-exo", "Exonéré", "0")],
  cotisations: [
    taux("tg-cnss", "CNSS", 4, 17.5),
    taux("tg-amu", "AMU – Assurance maladie", 5, 5),
    bareme(
      "tg-irpp",
      "IRPP",
      [
        [75000, 0],
        [250000, 3],
        [500000, 10],
        [750000, 15],
        [1000000, 20],
        [1250000, 25],
        [1666666.67, 30],
        [null, 35],
      ],
      { tauxAssiette: 72, abattementMax: 233333.33 },
    ),
  ],
};

/*
 * NAPSA (plafond 37 236 par mois), NHIMA, Skills Development Levy ; PAYE ZRA sur le
 * brut (cotisation NAPSA non déductible). Base légale NHIMA = salaire de base.
 */
const ZAMBIE = {
  country: "Zambie",
  aliases: ["Zambia", "ZM"],
  devise: "ZMW",
  arrondi: "2decimales",
  taxes: [taxe("zm-tva", "TVA", "16", "Oui"), taxe("zm-exo", "Exonéré", "0")],
  cotisations: [
    taux("zm-napsa", "NAPSA – Pension", 5, 5, { plafond: 37236 }),
    taux("zm-nhima", "NHIMA – Assurance maladie", 1, 1),
    bareme(
      "zm-paye",
      "PAYE",
      [
        [5100, 0],
        [7100, 20],
        [9200, 30],
        [null, 37],
      ],
      { assiette: "brut" },
    ),
    taux("zm-sdl", "Skills Development Levy", 0, 0.5, TAXE_SALAIRE),
  ],
};

export const FISCAL_PRESETS_MONDE = [
  CANADA_QUEBEC,
  CENTRAFRIQUE,
  GHANA,
  GUINEE_BISSAU,
  INDE,
  KENYA,
  RDC,
  TOGO,
  ZAMBIE,
];
