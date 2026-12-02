/**
 * Données de démonstration du tableau de bord super-admin.
 * Déterministes : un même périmètre (groupe + filiale) donne toujours les
 * mêmes chiffres. À remplacer par les agrégats GIE / Quitus quand l'API existera.
 */
import { ADMIN_BASE } from "../../../constants/routes";
import { formatMoney, formatMoneyParts } from "./formatters";

/** Taux indicatifs EUR → devise de la filiale (échelle des montants de démo). */
const TAUX = { EUR: 1, XOF: 655.957, GHS: 15, NGN: 1600 };

const MOIS = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

function creerAlea(cle) {
  let h = 1779033703 ^ cle.length;
  for (let i = 0; i < cle.length; i += 1) {
    h = Math.imul(h ^ cle.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a =
    (Math.imul(h ^ (h >>> 16), 2246822507) ^
      Math.imul(h ^ (h >>> 13), 3266489909)) >>>
    0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ACTIVITES = [
  "Journal de ventes comptabilisé",
  "Facture client validée",
  "Rapprochement bancaire terminé",
  "Nouvel employé ajouté (RH)",
  "Écritures de paie générées",
  "Export FEC généré",
  "Bon de commande fournisseur reçu",
];

/**
 * @param {object} params
 * @param {{ groupId: string, groupName: string, filialeCode: string, filialeName: string }} params.scope
 * @param {string} params.devise
 * @param {{ id: string, legalName: string, currencyCode?: string }[]} params.societes
 * @param {Set<string>} params.societesLiees ids déjà associés à une entreprise GIE
 * @param {number} params.demandesEnAttente demandes d'inscription réelles à examiner
 * @param {Date} [params.maintenant]
 */
export function genererTableauDeBord({
  scope,
  devise,
  societes,
  societesLiees,
  demandesEnAttente = 0,
  maintenant = new Date(),
}) {
  const alea = creerAlea(`${scope.groupId}|${scope.filialeCode}`);
  const taux = TAUX[devise] || 1;
  const taille = 0.6 + alea() * 1.4;
  const base = 90000 * taille * taux;
  const decalage = alea() * 12;

  const mois = Array.from({ length: 12 }, (_, i) => {
    const index = (maintenant.getMonth() - 11 + i + 12) % 12;
    const saison = 1 + 0.12 * Math.sin(((i + decalage) / 12) * Math.PI * 2);
    const croissance = 1 + i * 0.012;
    const produits = base * saison * croissance * (0.92 + alea() * 0.16);
    const charges = produits * (0.62 + alea() * 0.2);
    return {
      mois: MOIS[index],
      produits: Math.round(produits),
      charges: Math.round(charges),
      resultat: Math.round(produits - charges),
    };
  });

  const ca = mois.reduce((s, m) => s + m.produits, 0);
  const chargesTotales = mois.reduce((s, m) => s + m.charges, 0);
  const resultat = ca - chargesTotales;
  const signe = () => (alea() < 0.2 ? -1 : 1);

  const tresorerie = ca * (0.12 + alea() * 0.1);
  const creances = ca * (0.08 + alea() * 0.1);
  const facturesEnRetard = 3 + Math.floor(alea() * 14);
  const liees = societes.filter((s) => societesLiees.has(String(s.id))).length;

  const poids = [0.38, 0.27, 0.16, 0.1, 0.09].map((p) => p * (0.9 + alea() * 0.2));
  const somme = poids.reduce((s, p) => s + p, 0);
  const libelles = [
    "Salaires",
    "Achats de marchandises",
    "Services extérieurs",
    "Impôts et taxes",
    "Autres dépenses",
  ];
  const repartition = libelles.map((nom, i) => ({
    nom,
    valeur: Math.round((poids[i] / somme) * chargesTotales),
  }));

  /* Libellés simples : « ce que c'est » + « de combien ça a bougé sur un an ». */
  const kpis = [
    {
      id: "ca",
      titre: "Ventes",
      ...formatMoneyParts(ca, devise),
      montant: ca,
      devise,
      detail: "Total facturé aux clients sur les 12 derniers mois",
      variation: (0.02 + alea() * 0.18) * signe(),
    },
    {
      id: "resultat",
      titre: "Bénéfice",
      ...formatMoneyParts(resultat, devise),
      montant: resultat,
      devise,
      detail: `Ce qu'il reste après toutes les dépenses (${Math.round((resultat / ca) * 100)} % des ventes)`,
      variation: (0.01 + alea() * 0.14) * signe(),
    },
    {
      id: "tresorerie",
      titre: "Argent en banque",
      ...formatMoneyParts(tresorerie, devise),
      montant: tresorerie,
      devise,
      detail: "Somme disponible aujourd'hui sur les comptes bancaires",
      variation: (0.01 + alea() * 0.1) * signe(),
    },
    {
      id: "creances",
      titre: "Clients à encaisser",
      ...formatMoneyParts(creances, devise),
      montant: creances,
      devise,
      detail: `Factures pas encore payées, dont ${facturesEnRetard} en retard`,
      variation: (0.01 + alea() * 0.09) * -1,
      inverse: true,
    },
  ];
  const annee = maintenant.getFullYear();
  const lignesSocietes = societes.map((s) => ({
    id: String(s.id),
    nom: s.legalName,
    devise: s.currencyCode || devise,
    exercice: `01/01/${annee} – 31/12/${annee}`,
    ecritures: 120 + Math.floor(alea() * 2800),
    liee: societesLiees.has(String(s.id)),
    aCloturer: alea() < 0.35,
  }));

  const alertes = [];
  if (demandesEnAttente > 0) {
    alertes.push({
      id: "demandes",
      niveau: "warning",
      titre: `${demandesEnAttente} demande${demandesEnAttente > 1 ? "s" : ""} d'inscription`,
      detail: "À examiner par la plateforme",
      to: `${ADMIN_BASE}/demandes`,
    });
  }
  if (facturesEnRetard > 0) {
    alertes.push({
      id: "retards",
      niveau: "danger",
      titre: `${facturesEnRetard} factures en retard`,
      detail: `${formatMoney(creances * 0.4, devise, { compact: false })} à récupérer`,
    });
  }
  const nonLiees = societes.length - liees;
  if (nonLiees > 0) {
    alertes.push({
      id: "non-liees",
      niveau: "warning",
      titre: `${nonLiees} société${nonLiees > 1 ? "s" : ""} non liée${nonLiees > 1 ? "s" : ""} à GIE`,
      detail: "Associer pour consolider les données",
    });
  }
  const aCloturer = lignesSocietes.find((l) => l.aCloturer);
  if (aCloturer) {
    alertes.push({
      id: "cloture",
      niveau: "info",
      titre: `Clôture ${annee - 1} en attente`,
      detail: aCloturer.nom,
    });
  }
  alertes.push({
    id: "tva",
    niveau: "info",
    titre: "Déclaration de TVA à déposer",
    detail: "Avant le 15 du mois",
  });

  const minutes = [4, 18, 47, 95, 180, 360];
  const activite = minutes.map((m, i) => ({
    id: `act-${i}`,
    libelle: ACTIVITES[Math.floor(alea() * ACTIVITES.length)],
    lieu: societes.length
      ? societes[Math.floor(alea() * societes.length)].legalName
      : scope.filialeName,
    quand:
      m < 60
        ? `il y a ${m} min`
        : `il y a ${Math.round(m / 60)} h`,
  }));

  return { mois, kpis, repartition, chargesTotales, lignesSocietes, alertes, activite };
}




