const CONGES_URL = "/data/conges.json";
const STORAGE_KEY = "gie_rh_conges_created";

export const TYPES_CONGE = [
  "Congé annuel",
  "Congé maladie",
  "Permission",
  "Congé sans solde",
  "Congé maternité",
  "Congé paternité",
];

export const DECISIONS_CONGE = ["En attente", "Validé", "Refusé"];

const CHRONO_ICONS = {
  sent: "sent",
  review: "review",
  approved: "approved",
  rejected: "rejected",
};

/**
 * Libellé statut affiché sur la fiche détail (Figma).
 */
export function getCongeDisplayStatut(statut) {
  if (statut === "Validé") return "Approuvée";
  if (statut === "Refusé") return "Refusée";
  return statut || "—";
}

/**
 * Chronologie par défaut si absente du JSON.
 */
export function getCongeChronologie(conge) {
  if (Array.isArray(conge?.chronologie) && conge.chronologie.length) {
    return conge.chronologie;
  }

  const reviewer = conge.validePar && conge.validePar !== "—" ? conge.validePar : "Responsable RH";
  const sentAt = conge.dateDemande ? `${conge.dateDemande}, 10:30` : "—";
  const events = [
    {
      etape: "Demande envoyée",
      par: conge.fullName,
      date: sentAt,
      type: CHRONO_ICONS.sent,
    },
  ];

  if (conge.statut === "En attente") {
    events.push({
      etape: "En cours de révision",
      par: reviewer,
      date: sentAt,
      type: CHRONO_ICONS.review,
    });
  }

  if (conge.statut === "Validé") {
    events.push(
      {
        etape: "En cours de révision",
        par: reviewer,
        date: sentAt,
        type: CHRONO_ICONS.review,
      },
      {
        etape: "Approuvée",
        par: reviewer,
        date: sentAt,
        type: CHRONO_ICONS.approved,
      }
    );
  }

  if (conge.statut === "Refusé") {
    events.push(
      {
        etape: "En cours de révision",
        par: reviewer,
        date: sentAt,
        type: CHRONO_ICONS.review,
      },
      {
        etape: "Refusée",
        par: reviewer,
        date: sentAt,
        type: CHRONO_ICONS.rejected,
      }
    );
  }

  return events;
}

function readCreated() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCreated(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function formatDateLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR");
}

function diffDays(start, end) {
  const a = new Date(start);
  const b = new Date(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  const ms = b.getTime() - a.getTime();
  return Math.max(1, Math.floor(ms / (1000 * 60 * 60 * 24)) + 1);
}

/**
 * @returns {Promise<Array>}
 */
export async function getConges() {
  const res = await fetch(CONGES_URL);
  if (!res.ok) throw new Error("Impossible de charger les congés");
  const data = await res.json();
  const base = Array.isArray(data) ? data : [];
  return [...base, ...readCreated()].sort((a, b) => Number(b.id) - Number(a.id));
}

/**
 * @param {string|number} id
 */
export async function getCongeById(id) {
  const all = await getConges();
  return all.find((c) => String(c.id) === String(id)) || null;
}

/**
 * @param {object} form
 */
export function congeFromForm(form) {
  const nbJoursCalc = diffDays(form.dateDebut, form.dateFin);
  const nbJours = form.nbJours ? Number(form.nbJours) : nbJoursCalc;
  return {
    reference: form.reference || `CG-${Date.now()}`,
    employeId: form.employeId ? Number(form.employeId) : null,
    fullName: String(form.fullName || "").trim(),
    departement: String(form.departement || "").trim(),
    typeConge: form.typeConge || "Congé annuel",
    dateDebut: form.dateDebut,
    dateFin: form.dateFin,
    dateDebutLabel: formatDateLabel(form.dateDebut),
    dateFinLabel: formatDateLabel(form.dateFin),
    nbJours: Number.isFinite(nbJours) && nbJours > 0 ? nbJours : nbJoursCalc,
    motif: String(form.commentaires || form.motif || "").trim(),
    statut: form.decision || form.statut || "En attente",
    dateDemande: formatDateLabel(new Date().toISOString().slice(0, 10)),
    validePar: form.validePar || "—",
    commentaireRh: form.commentaireRh || "",
    avatarUrl: null,
  };
}

/**
 * @param {object} conge
 */
export function appendConge(conge) {
  const list = readCreated();
  const next = { ...conge, id: conge.id ?? Date.now() };
  list.push(next);
  writeCreated(list);
  return next;
}

/**
 * Met à jour le statut d'une demande (validation / refus).
 */
export function updateCongeStatut(id, { statut, validePar, commentaireRh }) {
  const list = readCreated();
  const idx = list.findIndex((c) => String(c.id) === String(id));
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      statut,
      validePar: validePar || list[idx].validePar,
      commentaireRh: commentaireRh ?? list[idx].commentaireRh,
    };
    writeCreated(list);
    return list[idx];
  }
  return null;
}
