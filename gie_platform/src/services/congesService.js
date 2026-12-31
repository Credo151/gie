import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { validateCongeAgainstSolde } from "./congesSolde";
import { getActiveLeaveTypes } from "./leaveTypesService";
import authService from "./authService";
import {
  createMyConge,
  getMyCongeById,
  getMyConges,
  deleteMyConge,
} from "./employeePortalService";
import { operationalScopeHeaders } from "./subsidiaryContext";

const CONGES_URL = "/data/conges.json";
const STORAGE_KEY = "gie_rh_conges_created";

export const DECISIONS_CONGE = ["En attente", "Validé", "Refusé"];

export const DEMI_JOURNEES = ["Non", "Oui"];

const CHRONO_ICONS = {
  sent: "sent",
  review: "review",
  approved: "approved",
  rejected: "rejected",
};

function authHeaders(companyId) {
  if (companyId != null && companyId !== "") {
    return { "x-company-id": String(companyId) };
  }
  return operationalScopeHeaders();
}

export function getCongeDisplayStatut(statut) {
  if (statut === "Validé") return "Approuvée";
  if (statut === "Refusé") return "Refusée";
  return statut || "—";
}

export function getCongeChronologie(conge) {
  if (Array.isArray(conge?.chronologie) && conge.chronologie.length) {
    return conge.chronologie;
  }

  const reviewer =
    conge.validePar && conge.validePar !== "—" ? conge.validePar : "Responsable RH";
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
      },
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
      },
    );
    if (conge.commentaireRh?.trim()) {
      events.push({
        etape: `Commentaire : ${conge.commentaireRh.trim()}`,
        par: reviewer,
        date: sentAt,
        type: CHRONO_ICONS.rejected,
      });
    }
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

export function diffDays(start, end) {
  const a = new Date(start);
  const b = new Date(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  const ms = b.getTime() - a.getTime();
  return Math.max(1, Math.floor(ms / (1000 * 60 * 60 * 24)) + 1);
}

function buildCongesQuery(filters = {}) {
  const params = new URLSearchParams();
  if (filters.employeId != null && filters.employeId !== "") {
    params.set("employeId", String(filters.employeId));
  }
  if (filters.statut) {
    params.set("statut", filters.statut);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/**
 * @param {{ employeId?: string|number, statut?: string, companyId?: string|number }} [filters]
 * @returns {Promise<Array>}
 */
export async function getConges(filters = {}) {
  const { companyId, ...apiFilters } = filters;

  if (USE_MOCK_JSON) {
    const res = await fetch(CONGES_URL);
    if (!res.ok) throw new Error("Impossible de charger les congés");
    const data = await res.json();
    const base = Array.isArray(data) ? data : [];
    let list = [...base, ...readCreated()].sort(
      (a, b) => Number(b.id) - Number(a.id),
    );

    if (companyId != null && companyId !== "") {
      list = list.filter(
        (c) =>
          c.companyId == null ||
          String(c.companyId) === String(companyId),
      );
    }
    if (apiFilters.employeId != null && apiFilters.employeId !== "") {
      list = list.filter(
        (c) => String(c.employeId) === String(apiFilters.employeId),
      );
    }
    if (apiFilters.statut) {
      list = list.filter((c) => String(c.statut) === String(apiFilters.statut));
    }

    return list;
  }

  const res = await fetch(
    `${API_BASE_URL}/rh/conges${buildCongesQuery(apiFilters)}`,
    { headers: authHeaders(companyId) },
  );
  if (!res.ok) throw new Error("Impossible de charger les congés");
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

/** Nombre de demandes de congé en attente (badges menu et cloche). */
export async function countCongesEnAttente() {
  const list = await getConges({ statut: "En attente" });
  return list.length;
}

export const CONGES_CHANGED_EVENT = "gie:conges-changed";

function notifyCongesChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CONGES_CHANGED_EVENT));
}

function isEmployeeApiSession() {
  return !USE_MOCK_JSON && authService.getUser()?.role === "employee";
}

export async function getCongesForEmploye(employeId) {
  if (isEmployeeApiSession()) {
    return getMyConges();
  }
  return getConges({ employeId });
}

export async function getCongeById(id) {
  if (USE_MOCK_JSON) {
    const all = await getConges();
    return all.find((c) => String(c.id) === String(id)) || null;
  }

  if (isEmployeeApiSession()) {
    return getMyCongeById(id);
  }

  const res = await fetch(`${API_BASE_URL}/rh/conges/${id}`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Impossible de charger la demande");
  return res.json();
}

export function congeFromForm(form) {
  const nbJoursCalc = diffDays(form.dateDebut, form.dateFin);
  const nbJours = form.nbJours ? Number(form.nbJours) : nbJoursCalc;
  const typeConge = String(form.typeConge || "").trim();
  return {
    reference: form.reference || `CG-${Date.now()}`,
    employeId: form.employeId ? Number(form.employeId) : null,
    fullName: String(form.fullName || "").trim(),
    departement: String(form.departement || "").trim(),
    typeConge,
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
    demiJournee: form.demiJournee === "Oui" ? "Oui" : "Non",
    deduireCongeAnnuel: form.deduireCongeAnnuel === true,
    ...(form.justificatif?.url
      ? {
          justificatif: {
            filename: String(
              form.justificatif.filename || form.justificatif.name || "justificatif",
            ).trim(),
            url: String(form.justificatif.url),
            ...(form.justificatif.mimeType
              ? { mimeType: form.justificatif.mimeType }
              : {}),
          },
        }
      : {}),
  };
}

export async function appendConge(conge) {
  const runSoldeCheck = async (congesList) => {
    const check = validateCongeAgainstSolde({
      types: await getActiveLeaveTypes(),
      employeId: conge.employeId,
      nbJours: conge.nbJours,
      typeConge: conge.typeConge,
      dateDebut: conge.dateDebut,
      deduireCongeAnnuel: conge.deduireCongeAnnuel === true,
      conges: congesList,
    });
    if (!check.ok) {
      const err = new Error(check.message);
      err.code = "SOLDE_INSUFFISANT";
      throw err;
    }
  };

  if (USE_MOCK_JSON) {
    const all = await getConges({ employeId: conge.employeId });
    await runSoldeCheck(all);

    const list = readCreated();
    const next = { ...conge, id: conge.id ?? Date.now() };
    list.push(next);
    writeCreated(list);
    return next;
  }

  if (isEmployeeApiSession()) {
    const all = await getMyConges();
    await runSoldeCheck(all);
    return createMyConge(conge);
  }

  const all = await getConges({ employeId: conge.employeId });
  await runSoldeCheck(all);

  const res = await fetch(`${API_BASE_URL}/rh/conges`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(conge),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur création congé" }));
    const err = new Error(error.message || "Erreur création congé");
    if (error.message?.includes("Solde insuffisant")) {
      err.code = "SOLDE_INSUFFISANT";
    }
    throw err;
  }

  const created = await res.json();
  notifyCongesChanged();
  return created;
}

export async function updateCongeStatut(id, { statut, validePar, commentaireRh, deduireCongeAnnuel }) {
  if (USE_MOCK_JSON) {
    if (statut === "Validé") {
      const all = await getConges();
      const conge = all.find((c) => String(c.id) === String(id));
      if (conge) {
        const check = validateCongeAgainstSolde({
          types: await getActiveLeaveTypes(),
          employeId: conge.employeId,
          nbJours: conge.nbJours,
          typeConge: conge.typeConge,
          dateDebut: conge.dateDebut,
          deduireCongeAnnuel: deduireCongeAnnuel ?? conge.deduireCongeAnnuel === true,
          conges: all,
          excludeCongeId: id,
          allowInactive: true,
        });
        if (!check.ok) {
          const err = new Error(check.message);
          err.code = "SOLDE_INSUFFISANT";
          throw err;
        }
      }
    }

    const list = readCreated();
    const idx = list.findIndex((c) => String(c.id) === String(id));
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        statut,
        validePar: validePar || list[idx].validePar,
        commentaireRh: commentaireRh ?? list[idx].commentaireRh,
        ...(typeof deduireCongeAnnuel === "boolean" ? { deduireCongeAnnuel } : {}),
      };
      writeCreated(list);
      return list[idx];
    }
    return null;
  }

  const res = await fetch(`${API_BASE_URL}/rh/conges/${id}/statut`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({ statut, validePar, commentaireRh, deduireCongeAnnuel }),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur mise à jour congé" }));
    const err = new Error(error.message || "Erreur mise à jour congé");
    if (error.message?.includes("Solde insuffisant")) {
      err.code = "SOLDE_INSUFFISANT";
    }
    throw err;
  }

  const updated = await res.json();
  notifyCongesChanged();
  return updated;
}

/** Annule une demande de congé (employé — statut « En attente » uniquement). */
export async function cancelCongeForEmploye(congeId) {
  if (USE_MOCK_JSON) {
    const all = await getConges();
    const conge = all.find((c) => String(c.id) === String(congeId));
    if (!conge) {
      throw new Error("Demande introuvable");
    }
    if (conge.statut !== "En attente") {
      throw new Error("Seules les demandes en attente peuvent être annulées.");
    }

    const list = readCreated();
    const idx = list.findIndex((c) => String(c.id) === String(congeId));
    if (idx >= 0) {
      list.splice(idx, 1);
      writeCreated(list);
      return { ok: true, id: congeId };
    }

    throw new Error("Cette demande ne peut pas être annulée depuis le portail.");
  }

  if (isEmployeeApiSession()) {
    return deleteMyConge(congeId);
  }

  throw new Error("Action réservée au portail employé.");
}
