import { ADMIN_BASE } from "../../../constants/routes";
import { formatMoneyParts } from "../dashboard/formatters";

const DEVISE = "XOF";
const MOIS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

function moneyKpi(id, titre, montant, detail, variation = 0, inverse = false) {
  return {
    id,
    titre,
    ...formatMoneyParts(montant, DEVISE),
    montant,
    devise: DEVISE,
    detail,
    variation,
    inverse,
  };
}

/**
 * Finances plateforme à partir du parc réel uniquement (zéro si vide).
 * @param {{ companies?: number, activeCompanies?: number, withQuitus?: number, pendingApplications?: number }} [parc]
 */
export function buildGieFinanceData(parc = {}) {
  const entreprises = Number(parc.companies) || 0;
  const actives = Number(parc.activeCompanies) || 0;
  const avecQuitus = Number(parc.withQuitus) || 0;
  const gieSeul = Math.max(0, actives - avecQuitus);
  const demandes = Number(parc.pendingApplications) || 0;

  const contrats = [];
  const factures = [];
  const evolution = MOIS.map((mois) => ({
    mois,
    produits: 0,
    charges: 0,
    resultat: 0,
    gieSeul: 0,
    gieQuitus: 0,
  }));

  const alertes = [];
  if (demandes > 0) {
    alertes.push({
      id: "demandes",
      niveau: "info",
      titre: `${demandes} demande${demandes > 1 ? "s" : ""} d'inscription`,
      detail: "Peuvent générer de nouveaux contrats",
      to: `${ADMIN_BASE}/demandes`,
    });
  }

  return {
    demo: false,
    devise: DEVISE,
    parc: {
      entreprises,
      actives,
      avecQuitus,
      gieSeul,
      demandes,
    },
    kpis: [
      moneyKpi(
        "ca",
        "Revenus 12 mois",
        0,
        "Abonnements facturés aux entreprises inscrites sur GIE",
      ),
      moneyKpi(
        "creances",
        "Factures impayées",
        0,
        "0 facture · dont 0 en retard",
        0,
        true,
      ),
      moneyKpi("resultat", "MRR contrats", 0, "0 actif · 0 en retard"),
      {
        id: "tresorerie",
        titre: "Taux de recouvrement",
        nombre: "0",
        unite: "%",
        montant: 0,
        devise: "",
        detail: "0 payée / 0 facture",
        variation: 0,
      },
    ],
    contrats,
    factures,
    evolution,
    repartitionOffres: [
      { nom: "GIE + Quitus", valeur: 0 },
      { nom: "GIE seul", valeur: 0 },
    ],
    totaux: {
      revenus12m: 0,
      mrrActif: 0,
      montantPaye: 0,
      montantImpaye: 0,
      montantRetard: 0,
      tauxRecouvrement: 0,
      contratsActifs: 0,
      contratsRetard: 0,
      facturesPayees: 0,
      facturesImpayees: 0,
      facturesRetard: 0,
    },
    alertes,
    raccourcis: [
      {
        id: "contrats",
        label: "Contrats",
        detail: "0 actifs",
        to: `${ADMIN_BASE}/finances/contrats`,
      },
      {
        id: "factures",
        label: "Factures",
        detail: "0 impayées",
        to: `${ADMIN_BASE}/finances/factures`,
      },
      {
        id: "revenus",
        label: "Revenus & évolution",
        detail: "12 derniers mois",
        to: `${ADMIN_BASE}/finances/revenus`,
      },
    ],
  };
}
