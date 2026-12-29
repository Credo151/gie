/**
 * Étape 2 — appels front vers l'API GIE (pas vers Quitus directement).
 *
 * Le navigateur appelle :
 *   GET /api/quitus/societes
 *   GET /api/quitus/societes/:id/resume-gie
 *
 * C'est gie_api (quitusClient.js, étape 1) qui parle ensuite à Quitus.
 */

import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { getSubsidiaryContext } from "./subsidiaryContext";
// DÉMO FINANCE — données fictives de présentation (voir financeDemo.js pour les retirer).
import {
  FINANCE_DEMO,
  demoExercices,
  demoResume,
  demoSocietes,
  demoTiers,
} from "./financeDemo";

/** Cold start Render / réseau lent — au-delà, on arrête le spinner. */
const QUITUS_FETCH_TIMEOUT_MS = 20_000;

function authHeaders() {
  return { "Content-Type": "application/json" };
}

/**
 * Dossier Quitus de l'entreprise choisie dans le bandeau.
 * Une filiale ou une mère envoie son propre identifiant GIE.
 * La vue groupe laisse l'entreprise connectée.
 */
function financeScopeHeaders() {
  const headers = authHeaders();
  const ctx = getSubsidiaryContext();
  if (ctx?.level === "country" && ctx.companyId) {
    headers["x-company-id"] = String(ctx.companyId);
  } else if (ctx?.level === "mother" && ctx.motherId) {
    headers["x-company-id"] = String(ctx.motherId);
  }
  return headers;
}

function assertApiMode() {
  if (USE_MOCK_JSON) {
    throw new Error(
      "Mode mock actif : désactiver VITE_USE_MOCK_JSON et pointer VITE_API_BASE_URL vers gie_api.",
    );
  }
}

function messageErreurHttp(status, body) {
  const detail = body?.message || body?.detail;
  if (typeof detail === "string" && detail.trim()) return detail.trim();
  if (status === 401) {
    return "Session GIE expirée ou non autorisée. Reconnectez-vous puis réessayez.";
  }
  if (status === 403) {
    return "Droits insuffisants pour lire les données comptables Quitus.";
  }
  if (status === 404) {
    return "Société ou résumé introuvable côté Quitus.";
  }
  if (status === 503) {
    return "Quitus n’est pas configuré ou temporairement indisponible.";
  }
  if (status >= 500) {
    return "Service Quitus temporairement indisponible. Réessayez dans un instant.";
  }
  return `Impossible de récupérer les données Quitus (${status}).`;
}

async function fetchQuitusJson(path) {
  assertApiMode();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), QUITUS_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      headers: financeScopeHeaders(),
      credentials: "include",
      signal: ctrl.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(messageErreurHttp(res.status, body));
      err.status = res.status;
      throw err;
    }
    return body;
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error(
        "Quitus ne répond pas assez vite (délai dépassé). Réessayez — le serveur peut être en démarrage.",
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        "Impossible de joindre l’API GIE. Vérifiez que le serveur local tourne.",
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Liste des sociétés Quitus visibles par le compte service.
 * @returns {Promise<Array<{ id: string, legal_name?: string, currency_code?: string }>>}
 */
export async function listQuitusSocietes() {
  if (FINANCE_DEMO) return demoSocietes(); // DÉMO FINANCE
  const body = await fetchQuitusJson("/quitus/societes");
  return Array.isArray(body) ? body : body.items || body.societes || [];
}

function requeteExercice(exerciceId) {
  return exerciceId ? `?exerciceId=${encodeURIComponent(exerciceId)}` : "";
}

/**
 * Exercices du dossier Quitus lié, le plus récent en premier.
 * @param {string} societeId
 * @returns {Promise<Array<{ id: string, label: string, starts_on: string, ends_on: string, status: string }>>}
 */
export async function listQuitusExercices(societeId) {
  if (FINANCE_DEMO) return demoExercices(); // DÉMO FINANCE
  if (!societeId) {
    throw new Error("Identifiant de société Quitus manquant");
  }
  const body = await fetchQuitusJson(
    `/quitus/societes/${encodeURIComponent(societeId)}/exercices`,
  );
  return Array.isArray(body) ? body : [];
}

/**
 * Résumé comptable lecture seule pour une société Quitus.
 * @param {string} societeId
 * @param {string} [exerciceId] absent = exercice en cours (choisi par Quitus)
 */
export async function getResumeGie(societeId, exerciceId) {
  if (FINANCE_DEMO) return demoResume(exerciceId); // DÉMO FINANCE
  if (!societeId) {
    throw new Error("Identifiant de société Quitus manquant");
  }
  return fetchQuitusJson(
    `/quitus/societes/${encodeURIComponent(societeId)}/resume-gie${requeteExercice(exerciceId)}`,
  );
}

/**
 * Clients / fournisseurs + soldes pour une société Quitus.
 * @param {string} societeId
 * @param {string} [exerciceId] absent = exercice en cours (choisi par Quitus)
 */
export async function getResumeGieTiers(societeId, exerciceId) {
  if (FINANCE_DEMO) return demoTiers(exerciceId); // DÉMO FINANCE
  if (!societeId) {
    throw new Error("Identifiant de société Quitus manquant");
  }
  return fetchQuitusJson(
    `/quitus/societes/${encodeURIComponent(societeId)}/resume-gie-tiers${requeteExercice(exerciceId)}`,
  );
}

/** Affiche un montant entier (contrat resume-gie) avec la devise. */
export function formatMontantQuitus(value, devise = "XAF") {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: devise || "XAF",
      maximumFractionDigits: 0,
    }).format(n);
  } catch {
    return `${n.toLocaleString("fr-FR")} ${devise || ""}`.trim();
  }
}
