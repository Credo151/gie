/** Affichage montants / évolution de salaire (paie réelle uniquement). */

const MOIS_COURTS = [
  "Jan",
  "Fév",
  "Mar",
  "Avr",
  "Mai",
  "Juin",
  "Jul",
  "Aoû",
  "Sep",
  "Oct",
  "Nov",
  "Déc",
];

const MOIS_LONGS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export function normalizeDevise(devise) {
  const raw = String(devise || "").trim().toUpperCase();
  if (raw === "EUR" || raw === "EURO" || raw === "€") return "EUR";
  if (raw === "USD" || raw === "$" || raw === "DOLLAR") return "USD";
  if (raw === "FCFA" || raw === "XOF" || raw === "CFA") return "FCFA";
  return raw || "FCFA";
}

export function deviseLabel(devise) {
  const d = normalizeDevise(devise);
  if (d === "EUR") return "EUR";
  if (d === "USD") return "USD";
  return "FCFA";
}

/**
 * @param {number|string} value
 * @param {string} [devise]
 */
export function formatMontantDevise(value, devise = "FCFA") {
  const n = Number(value);
  const amount = Number.isFinite(n) ? n : 0;
  const label = deviseLabel(devise);
  const formatted = amount.toLocaleString("fr-FR", {
    maximumFractionDigits: label === "EUR" || label === "USD" ? 2 : 0,
    minimumFractionDigits: 0,
  });
  return `${formatted} ${label}`;
}

function isBulletinPaid(bulletin) {
  const statut = String(bulletin?.statut || "").toLowerCase();
  if (!statut) return Number(bulletin?.netAPayer || bulletin?.salaireNet || 0) > 0;
  if (statut.includes("attente") || statut.includes("brouillon")) return false;
  if (statut.includes("annul")) return false;
  return (
    statut.includes("payé") ||
    statut.includes("paye") ||
    statut.includes("disponible") ||
    statut.includes("versé") ||
    statut.includes("verse") ||
    Number(bulletin?.netAPayer || bulletin?.salaireNet || 0) > 0
  );
}

function bulletinMonthKey(bulletin) {
  const mois = Number(bulletin?.mois);
  const annee = Number(bulletin?.annee);
  if (mois >= 1 && mois <= 12 && annee) {
    return `${annee}-${String(mois).padStart(2, "0")}`;
  }
  return null;
}

/**
 * Dernier salaire perçu (bulletin payé uniquement). Sinon 0 + devise employé.
 */
export function getDernierSalaireDisplay(bulletins, devise) {
  const paid = (bulletins || [])
    .filter(isBulletinPaid)
    .sort((a, b) => {
      const ka = bulletinMonthKey(a) || "";
      const kb = bulletinMonthKey(b) || "";
      return kb.localeCompare(ka);
    });

  const last = paid[0] || null;
  if (!last) {
    return {
      amount: formatMontantDevise(0, devise),
      date: "—",
      value: 0,
      hasPayment: false,
    };
  }

  const value = Number(last.netAPayer || last.salaireNet || 0) || 0;
  return {
    amount: formatMontantDevise(value, devise),
    date:
      last.periodeLabel ||
      (last.mois && last.annee
        ? `${MOIS_LONGS[Number(last.mois) - 1]} ${last.annee}`
        : "—"),
    value,
    hasPayment: true,
  };
}

/**
 * Points d'évolution : 6 derniers mois calendaires.
 * Valeur = bulletin payé du mois, sinon 0.
 * Le mois en cours reste à 0 tant qu'aucun bulletin payé n'existe
 * (salaires versés en fin de mois).
 *
 * @param {Array} bulletins
 * @param {{ monthCount?: number, now?: Date }} [options]
 */
export function buildSalaryEvolutionPoints(bulletins, options = {}) {
  const monthCount = options.monthCount || 6;
  const now = options.now || new Date();
  const paidByKey = {};

  for (const bulletin of bulletins || []) {
    if (!isBulletinPaid(bulletin)) continue;
    const key = bulletinMonthKey(bulletin);
    if (!key) continue;
    const net = Number(bulletin.netAPayer || bulletin.salaireNet || 0) || 0;
    paidByKey[key] = Math.max(paidByKey[key] || 0, net);
  }

  const points = [];
  for (let i = monthCount - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mois = d.getMonth() + 1;
    const annee = d.getFullYear();
    const key = `${annee}-${String(mois).padStart(2, "0")}`;
    const isCurrentMonth =
      mois === now.getMonth() + 1 && annee === now.getFullYear();

    let value = paidByKey[key] || 0;
    // Mois en cours sans bulletin payé → 0 (paie de fin de mois)
    if (isCurrentMonth && !paidByKey[key]) {
      value = 0;
    }

    points.push({
      label: MOIS_COURTS[mois - 1],
      fullLabel: `${MOIS_LONGS[mois - 1]} ${annee}`,
      mois,
      annee,
      value,
      isCurrent: isCurrentMonth,
    });
  }

  return points;
}
