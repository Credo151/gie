import { ADMIN_BASE } from "../../../constants/routes";
import { formatMoneyParts } from "../dashboard/formatters";

const DEVISE = "XOF";
const MOIS = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

function moneyKpi(id, titre, montant, detail, variation, inverse = false) {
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
 * Jeu de démo — finances plateforme GIE (contrats / factures / revenus).
 * Enrichi avec le parc réel quand `parc` est fourni.
 * @param {{ companies?: number, activeCompanies?: number, withQuitus?: number, pendingApplications?: number }} [parc]
 */
export function buildGieFinanceDemo(parc = {}) {
  const entreprises = Number(parc.companies) || 12;
  const actives = Number(parc.activeCompanies) || Math.max(8, entreprises - 2);
  const avecQuitus = Number(parc.withQuitus) || Math.round(actives * 0.35);
  const gieSeul = Math.max(0, actives - avecQuitus);
  const demandes = Number(parc.pendingApplications) || 0;

  const contrats = [
    {
      id: "ct-1",
      entreprise: "K-POLYGONE GROUP",
      offre: "gie_quitus",
      offreLabel: "GIE + Quitus",
      statut: "actif",
      mrr: 185000,
      debut: "2025-03-01",
      prochainPaiement: "2026-04-01",
    },
    {
      id: "ct-2",
      entreprise: "Ezeck",
      offre: "gie",
      offreLabel: "GIE seul",
      statut: "actif",
      mrr: 75000,
      debut: "2026-01-15",
      prochainPaiement: "2026-04-15",
    },
    {
      id: "ct-3",
      entreprise: "Sahel Trade SA",
      offre: "gie_quitus",
      offreLabel: "GIE + Quitus",
      statut: "en_retard",
      mrr: 120000,
      debut: "2025-08-01",
      prochainPaiement: "2026-02-01",
    },
    {
      id: "ct-4",
      entreprise: "Nova Logistique",
      offre: "gie",
      offreLabel: "GIE seul",
      statut: "actif",
      mrr: 55000,
      debut: "2025-11-10",
      prochainPaiement: "2026-04-10",
    },
    {
      id: "ct-5",
      entreprise: "Horizon Pharma",
      offre: "gie",
      offreLabel: "GIE seul",
      statut: "resilie",
      mrr: 0,
      debut: "2024-06-01",
      prochainPaiement: null,
    },
    {
      id: "ct-6",
      entreprise: "Atlantic Services",
      offre: "gie_quitus",
      offreLabel: "GIE + Quitus",
      statut: "actif",
      mrr: 210000,
      debut: "2025-01-20",
      prochainPaiement: "2026-04-20",
    },
  ];

  const factures = [
    {
      id: "fa-101",
      numero: "GIE-2026-0101",
      entreprise: "K-POLYGONE GROUP",
      montant: 185000,
      statut: "payee",
      emiseLe: "2026-03-01",
      echeance: "2026-03-15",
      payeeLe: "2026-03-12",
    },
    {
      id: "fa-102",
      numero: "GIE-2026-0102",
      entreprise: "Ezeck",
      montant: 75000,
      statut: "payee",
      emiseLe: "2026-03-15",
      echeance: "2026-03-30",
      payeeLe: "2026-03-28",
    },
    {
      id: "fa-103",
      numero: "GIE-2026-0103",
      entreprise: "Sahel Trade SA",
      montant: 120000,
      statut: "impayee",
      emiseLe: "2026-02-01",
      echeance: "2026-02-15",
      payeeLe: null,
      enRetard: true,
    },
    {
      id: "fa-104",
      numero: "GIE-2026-0104",
      entreprise: "Nova Logistique",
      montant: 55000,
      statut: "impayee",
      emiseLe: "2026-03-10",
      echeance: "2026-04-10",
      payeeLe: null,
      enRetard: false,
    },
    {
      id: "fa-105",
      numero: "GIE-2026-0105",
      entreprise: "Atlantic Services",
      montant: 210000,
      statut: "payee",
      emiseLe: "2026-03-20",
      echeance: "2026-04-05",
      payeeLe: "2026-04-01",
    },
    {
      id: "fa-106",
      numero: "GIE-2026-0098",
      entreprise: "Sahel Trade SA",
      montant: 120000,
      statut: "impayee",
      emiseLe: "2026-01-01",
      echeance: "2026-01-15",
      payeeLe: null,
      enRetard: true,
    },
    {
      id: "fa-107",
      numero: "GIE-2026-0090",
      entreprise: "K-POLYGONE GROUP",
      montant: 185000,
      statut: "payee",
      emiseLe: "2026-02-01",
      echeance: "2026-02-15",
      payeeLe: "2026-02-10",
    },
  ];

  const baseMensuelle = [420, 445, 460, 480, 510, 535, 550, 570, 590, 610, 640, 680];
  const evolution = MOIS.map((mois, i) => {
    const gie = Math.round(baseMensuelle[i] * 1000 * (0.55 + (i % 3) * 0.02));
    const quitus = Math.round(baseMensuelle[i] * 1000 * (0.45 - (i % 3) * 0.01));
    return {
      mois,
      produits: gie + quitus,
      charges: Math.round((gie + quitus) * 0.22),
      resultat: Math.round((gie + quitus) * 0.78),
      gieSeul: gie,
      gieQuitus: quitus,
    };
  });

  const revenus12m = evolution.reduce((s, m) => s + m.produits, 0);
  const payees = factures.filter((f) => f.statut === "payee");
  const impayees = factures.filter((f) => f.statut === "impayee");
  const enRetard = impayees.filter((f) => f.enRetard);
  const montantPaye = payees.reduce((s, f) => s + f.montant, 0);
  const montantImpaye = impayees.reduce((s, f) => s + f.montant, 0);
  const montantRetard = enRetard.reduce((s, f) => s + f.montant, 0);
  const encaisseTotal = montantPaye + montantImpaye;
  const tauxRecouvrement = encaisseTotal
    ? Math.round((montantPaye / encaisseTotal) * 100)
    : 0;

  const contratsActifs = contrats.filter((c) => c.statut === "actif");
  const contratsRetard = contrats.filter((c) => c.statut === "en_retard");
  const mrrActif = [...contratsActifs, ...contratsRetard].reduce(
    (s, c) => s + (c.mrr || 0),
    0,
  );

  const repartitionOffres = [
    {
      nom: "GIE + Quitus",
      valeur: evolution.reduce((s, m) => s + m.gieQuitus, 0),
    },
    {
      nom: "GIE seul",
      valeur: evolution.reduce((s, m) => s + m.gieSeul, 0),
    },
  ];

  const kpis = [
    moneyKpi(
      "ca",
      "Revenus 12 mois",
      revenus12m,
      "Abonnements facturés aux entreprises inscrites sur GIE",
      0.176,
    ),
    moneyKpi(
      "creances",
      "Factures impayées",
      montantImpaye,
      `${impayees.length} facture${impayees.length > 1 ? "s" : ""} · dont ${enRetard.length} en retard`,
      -0.062,
      true,
    ),
    moneyKpi(
      "resultat",
      "MRR contrats",
      mrrActif,
      `${contratsActifs.length} actif${contratsActifs.length > 1 ? "s" : ""} · ${contratsRetard.length} en retard`,
      0.027,
    ),
    {
      id: "tresorerie",
      titre: "Taux de recouvrement",
      nombre: String(tauxRecouvrement),
      unite: "%",
      montant: tauxRecouvrement,
      devise: "",
      detail: `${payees.length} payée${payees.length > 1 ? "s" : ""} / ${factures.length} factures`,
      variation: 0.013,
    },
  ];

  const alertes = [];
  if (enRetard.length > 0) {
    alertes.push({
      id: "factures-retard",
      niveau: "danger",
      titre: `${enRetard.length} facture${enRetard.length > 1 ? "s" : ""} en retard`,
      detail: `${montantRetard.toLocaleString("fr-FR")} FCFA à récupérer`,
      to: `${ADMIN_BASE}/finances/factures`,
    });
  }
  if (contratsRetard.length > 0) {
    alertes.push({
      id: "contrats-retard",
      niveau: "warning",
      titre: `${contratsRetard.length} contrat${contratsRetard.length > 1 ? "s" : ""} en retard de paiement`,
      detail: contratsRetard.map((c) => c.entreprise).join(", "),
      to: `${ADMIN_BASE}/finances/contrats`,
    });
  }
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
    demo: true,
    devise: DEVISE,
    parc: {
      entreprises,
      actives,
      avecQuitus,
      gieSeul,
      demandes,
    },
    kpis,
    contrats,
    factures,
    evolution,
    repartitionOffres,
    totaux: {
      revenus12m,
      mrrActif,
      montantPaye,
      montantImpaye,
      montantRetard,
      tauxRecouvrement,
      contratsActifs: contratsActifs.length,
      contratsRetard: contratsRetard.length,
      facturesPayees: payees.length,
      facturesImpayees: impayees.length,
      facturesRetard: enRetard.length,
    },
    alertes,
    raccourcis: [
      {
        id: "contrats",
        label: "Contrats",
        detail: `${contratsActifs.length} actifs`,
        to: `${ADMIN_BASE}/finances/contrats`,
      },
      {
        id: "factures",
        label: "Factures",
        detail: `${impayees.length} impayées`,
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
