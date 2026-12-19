export const MOIS_LABELS = [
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

export function getPeriodeForMonth(mois, annee) {
  const m = Number(mois);
  const y = Number(annee);
  if (!m || !y) return { debut: "01", fin: "31", label: "—" };
  const lastDay = new Date(y, m, 0).getDate();
  const pad = (n) => String(n).padStart(2, "0");
  const debut = pad(1);
  const fin = pad(lastDay);
  return { debut, fin, label: `${debut} au ${fin}` };
}

export function getDateDisponibiliteForPeriod(mois, annee) {
  const m = Number(mois);
  const y = Number(annee);
  if (!m || !y) return null;
  let nextM = m + 1;
  let nextY = y;
  if (nextM > 12) {
    nextM = 1;
    nextY += 1;
  }
  return `${nextY}-${String(nextM).padStart(2, "0")}-01`;
}

export const BULLETIN_STATUTS = ["En attente", "Validé", "Payé", "Annulé"];

/** Statuts publiés : visibles dans l'espace employé après validation RH. */
export const BULLETIN_STATUTS_EMPLOYE = ["Validé", "Payé"];

export function isBulletinVisibleToEmployee(bulletin) {
  if (!bulletin) return false;
  return BULLETIN_STATUTS_EMPLOYE.includes(String(bulletin.statut || ""));
}

/** @deprecated Prefer isBulletinVisibleToEmployee — la date seule ne publie plus. */
export function isBulletinDisponible(bulletin, at = new Date()) {
  if (!isBulletinVisibleToEmployee(bulletin)) return false;
  const disponible =
    bulletin.dateDisponibilite ||
    getDateDisponibiliteForPeriod(bulletin.mois, bulletin.annee);
  if (!disponible) return true;
  const y = at.getFullYear();
  const m = String(at.getMonth() + 1).padStart(2, "0");
  const d = String(at.getDate()).padStart(2, "0");
  const today = `${y}-${m}-${d}`;
  return disponible <= today;
}

function parseDetails(json) {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    return parsed && Array.isArray(parsed.cotisations) ? parsed : null;
  } catch {
    return null;
  }
}

export function mapBulletinRow(row) {
  if (!row) return null;
  const details = parseDetails(row.details_json);

  const mois = Number(row.mois);
  const annee = Number(row.annee);
  const periode = getPeriodeForMonth(mois, annee);
  const dateDisponibilite =
    row.date_disponibilite || getDateDisponibiliteForPeriod(mois, annee);
  const periodeLabel =
    row.periode_label ||
    (mois >= 1 && mois <= 12 && annee
      ? `${MOIS_LABELS[mois - 1]} ${annee}`
      : "—");

  return {
    id: row.id,
    employeId: row.employe_id,
    matricule: row.matricule,
    fullName: row.full_name,
    email: row.email,
    departement: row.departement,
    poste: row.poste,
    mois,
    annee,
    periodeLabel,
    periodeDebut: row.periode_debut || periode.debut,
    periodeFin: row.periode_fin || periode.fin,
    periodeRange: row.periode_range || periode.label,
    dateDisponibilite,
    salaireBrut: row.salaire_brut,
    retenues: row.retenues,
    netAPayer: row.net_a_payer,
    devise: details?.devise || "XOF",
    chargesPatronales: details?.chargesPatronales ?? 0,
    coutSalarialTotal: details?.coutSalarialTotal ?? row.salaire_brut,
    fiscalSnapshot: details
      ? {
          cotisations: details.cotisations,
          salaireBase: details.salaireBase ?? row.salaire_brut,
          gains: details.gains || [],
          retenuesEmploye: details.retenuesEmploye || [],
          gainsNonSoumis: details.gainsNonSoumis || 0,
          arrondi: details.arrondi || 0,
          decimales: details.decimales || 0,
          devise: details.devise || "XOF",
        }
      : null,
    statut: row.statut,
    datePaiement: row.date_paiement,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
