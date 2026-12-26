/**
 * Client HTTP vers Quitus.
 *
 * Idée à retenir pour expliquer aux collègues :
 * - Quitus = source de vérité comptable
 * - Le chef se connecte à GIE ; c'est le SERVEUR GIE qui parle à Quitus
 * - Lecture : compte technique (QUITUS_EMAIL / QUITUS_PASSWORD)
 * - Envoi des tiers et factures : secret partagé QUITUS_INGEST_SECRET
 *   (header X-Gie-Quitus-Ingest-Secret), jamais exposé au navigateur
 *
 * Lecture :
 * 1) POST /api/common/sessions  → token Bearer
 * 2) GET  /api/plateforme/societes
 * 3) GET  /api/comptabilite/societes/{id}/resume-gie
 * 4) GET  /api/comptabilite/societes/{id}/resume-gie-tiers
 * 5) GET  /api/comptabilite/societes/{id}/tiers
 * Si 401 → on refait le login une fois, puis on réessaie.
 *
 * Envoi (docs Quitus : passation-gie-tiers.md) :
 * - POST /api/comptabilite/internal/gie/tiers
 * - POST /api/comptabilite/internal/gie/factures
 */

import { config } from "../config.js";
import { countryToIso2 } from "../utils/countryNames.js";

/** Cache mémoire du token Quitus (process Node). Suffisant en local / un serveur. */
let cachedToken = null;
let cachedExpiresAt = null; // Date ISO ou null

function assertConfigured() {
  const { apiUrl, email, password } = config.quitus;
  if (!apiUrl || !email || !password) {
    const err = new Error(
      "Quitus non configuré : définir QUITUS_API_URL, QUITUS_EMAIL et QUITUS_PASSWORD dans gie_api/.env",
    );
    err.status = 503;
    throw err;
  }
}

function tokenStillValid() {
  if (!cachedToken) return false;
  if (!cachedExpiresAt) return true;
  // Marge de 60 s pour éviter d'utiliser un token juste avant expiration
  return Date.parse(cachedExpiresAt) - Date.now() > 60_000;
}

/**
 * Ouvre une session Quitus avec le compte service.
 * @returns {Promise<string>} token Bearer
 */
export async function loginQuitus() {
  assertConfigured();
  const { apiUrl, email, password } = config.quitus;

  const res = await fetch(`${apiUrl}/api/common/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      body.message || body.detail || `Login Quitus échoué (${res.status})`,
    );
    err.status = res.status === 401 ? 502 : res.status;
    throw err;
  }

  cachedToken = body.token;
  cachedExpiresAt = body.expires_at || null;
  if (!cachedToken) {
    const err = new Error("Login Quitus : réponse sans token");
    err.status = 502;
    throw err;
  }
  return cachedToken;
}

/** Invalide le cache (après un 401). */
export function clearQuitusSession() {
  cachedToken = null;
  cachedExpiresAt = null;
}

async function getToken() {
  if (tokenStillValid()) return cachedToken;
  return loginQuitus();
}

/**
 * Appel authentifié vers Quitus, avec un retry automatique si 401.
 * @param {string} path - ex. "/api/plateforme/societes"
 * @param {RequestInit} [options]
 */
async function quitusFetch(path, options = {}) {
  assertConfigured();
  const url = `${config.quitus.apiUrl}${path}`;

  const doFetch = async (token) =>
    fetch(url, {
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });

  let token = await getToken();
  let res = await doFetch(token);

  // Token expiré côté Quitus → nouveau login + 1 seul nouvel essai
  if (res.status === 401) {
    clearQuitusSession();
    token = await loginQuitus();
    res = await doFetch(token);
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      body.message || body.detail || `Quitus ${path} → ${res.status}`,
    );
    err.status = res.status;
    err.payload = body;
    throw err;
  }
  return body;
}

/** Liste des sociétés visibles par le compte service Quitus. */
export async function listQuitusSocietes() {
  return quitusFetch("/api/plateforme/societes");
}

/**
 * État GIE côté Quitus (active + modules autorisés).
 * @param {string|number} societeId
 * @returns {Promise<{ active: boolean, source?: string|null, gie_modules?: string[], company_id?: string }>}
 */
export async function getQuitusGieStatus(societeId) {
  const id = encodeURIComponent(String(societeId));
  return quitusFetch(`/api/plateforme/societes/${id}/gie`);
}

/** "?exerciceId=…" ou "" : sans exercice, Quitus prend l'exercice en cours. */
function requeteExercice(exerciceId) {
  const valeur = texte(exerciceId);
  return valeur ? `?exerciceId=${encodeURIComponent(valeur)}` : "";
}

/**
 * Exercices comptables d'une société Quitus (ouverts et clôturés).
 * @param {string|number} societeId
 */
export async function getQuitusExercices(societeId) {
  const id = encodeURIComponent(String(societeId));
  return quitusFetch(`/api/comptabilite/societes/${id}/exercices`);
}

/**
 * Résumé comptable lecture seule pour une société Quitus.
 * @param {string|number} societeId
 * @param {string} [exerciceId]
 */
export async function getResumeGie(societeId, exerciceId) {
  const id = encodeURIComponent(String(societeId));
  return quitusFetch(`/api/comptabilite/societes/${id}/resume-gie${requeteExercice(exerciceId)}`);
}

/**
 * Clients / fournisseurs + soldes (contrat resume-gie-tiers).
 * @param {string|number} societeId
 * @param {string} [exerciceId]
 */
export async function getResumeGieTiers(societeId, exerciceId) {
  const id = encodeURIComponent(String(societeId));
  return quitusFetch(`/api/comptabilite/societes/${id}/resume-gie-tiers${requeteExercice(exerciceId)}`);
}

/**
 * Fiches tiers Quitus. Chaque ligne porte `origine` :
 * "quitus" → affichage seul dans GIE ; "gie" → modifiable dans GIE.
 * @param {string|number} societeId
 */
export async function getQuitusTiers(societeId) {
  const id = encodeURIComponent(String(societeId));
  return quitusFetch(`/api/comptabilite/societes/${id}/tiers`);
}

// --- Envoi GIE → Quitus (secret partagé) ---

const INGEST_HEADER = "X-Gie-Quitus-Ingest-Secret";

/** Statuts Quitus à rejouer plus tard (file d'attente côté GIE). */
const STATUTS_REJOUABLES = new Set([409, 503]);

function assertIngestConfigured() {
  if (!config.quitus.apiUrl || !config.quitusIngestSecret) {
    const err = new Error(
      "Envoi vers Quitus non configuré : définir QUITUS_API_URL et QUITUS_INGEST_SECRET dans gie_api/.env",
    );
    err.status = 503;
    err.retryable = true;
    throw err;
  }
}

/**
 * POST authentifié par le secret partagé. Pas de retry automatique :
 * l'appelant décide de mettre en file selon `err.retryable`.
 */
async function quitusIngestFetch(path, payload) {
  assertIngestConfigured();
  let res;
  try {
    res = await fetch(`${config.quitus.apiUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        [INGEST_HEADER]: config.quitusIngestSecret,
      },
      body: JSON.stringify(payload),
    });
  } catch (cause) {
    const err = new Error(`Quitus injoignable (${path})`);
    err.status = 503;
    err.retryable = true;
    err.cause = cause;
    throw err;
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body.detail === "string" ? body.detail : null;
    const err = new Error(body.message || detail || `Quitus ${path} → ${res.status}`);
    err.status = res.status;
    err.payload = body;
    err.retryable = STATUTS_REJOUABLES.has(res.status);
    throw err;
  }
  return body;
}

/** Vrai si l'envoi doit rester en file d'attente et être relancé plus tard. */
export function isQuitusErreurRejouable(err) {
  return Boolean(err?.retryable);
}

/**
 * Forme attendue par Quitus : "+" puis 8 à 15 chiffres, sans espaces.
 * "+229 01 66 65 86 81" → "+2290166658681". Renvoie "" si vide.
 */
export function compactTelephone(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return raw.startsWith("+") || raw.startsWith("00")
    ? `+${raw.startsWith("00") ? digits.slice(2) : digits}`
    : `+${digits}`;
}

function texte(value) {
  return value == null ? "" : String(value).trim();
}

/**
 * Crée ou met à jour un client / fournisseur dans Quitus.
 * Ne pas envoyer de numéro de compte ni de compte collectif : Quitus les gère.
 * `pays` accepte un code ISO2 ou un libellé (« Bénin » → "BJ") ; un pays
 * non reconnu part vide, car Quitus refuse toute la fiche sur un pays invalide.
 * @param {{
 *   quitusSocieteId: string, gieId: string, type: "client"|"fournisseur",
 *   nom: string, email?: string, telephone?: string, adresse?: string,
 *   ville?: string, region?: string, pays?: string, nif?: string,
 * }} tiers
 * @returns {Promise<{ etat: "cree"|"mis_a_jour"|"en_attente", tiersId?: string, code: string|null }>}
 */
export async function enregistrerTiersQuitus(tiers) {
  return quitusIngestFetch("/api/comptabilite/internal/gie/tiers", {
    quitusSocieteId: texte(tiers.quitusSocieteId),
    gieId: texte(tiers.gieId),
    type: tiers.type,
    nom: texte(tiers.nom),
    email: texte(tiers.email),
    telephone: compactTelephone(tiers.telephone),
    adresse: texte(tiers.adresse),
    ville: texte(tiers.ville),
    region: texte(tiers.region),
    pays: countryToIso2(tiers.pays),
    nif: texte(tiers.nif),
    action: "enregistrer",
  });
}

/**
 * Met le tiers en sommeil dans Quitus (ou vide sa file d'attente).
 * @param {{ quitusSocieteId: string, gieId: string }} tiers
 * @returns {Promise<{ etat: "retire" }>}
 */
export async function retirerTiersQuitus({ quitusSocieteId, gieId }) {
  return quitusIngestFetch("/api/comptabilite/internal/gie/tiers", {
    quitusSocieteId: texte(quitusSocieteId),
    gieId: texte(gieId),
    action: "retirer",
  });
}

/**
 * GIE → Quitus : vérification préalable (lecture seule) avant de créer une mère ou une filiale.
 * Retourne true si l'e-mail est libre côté Quitus, false s'il a déjà un compte actif,
 * ou null si Quitus est injoignable / en erreur.
 */
const DELAI_VERIFICATION_EMAIL_MS = 8000;

export async function emailDisponibleQuitus(email) {
  const propre = texte(email).toLowerCase();
  if (!propre) return false;
  if (!config.quitus.apiUrl || !config.quitusIngestSecret) {
    console.warn("[quitus] vérification e-mail impossible : QUITUS_API_URL ou QUITUS_INGEST_SECRET non configuré");
    return null;
  }
  try {
    const url = `${config.quitus.apiUrl}/api/plateforme/internal/gie/email-disponible?email=${encodeURIComponent(propre)}`;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        [INGEST_HEADER]: config.quitusIngestSecret,
      },
      signal: AbortSignal.timeout(DELAI_VERIFICATION_EMAIL_MS),
    });
    if (!res.ok) {
      const cause =
        res.status === 401 || res.status === 403
          ? "secret partagé refusé (vérifier QUITUS_INGEST_SECRET des deux côtés)"
          : `réponse HTTP ${res.status}`;
      console.warn(`[quitus] vérification e-mail refusée : ${cause}`);
      return null;
    }
    const body = await res.json().catch(() => null);
    if (typeof body?.disponible !== "boolean") {
      console.warn("[quitus] vérification e-mail : réponse illisible");
      return null;
    }
    return body.disponible;
  } catch (err) {
    const cause =
      err?.name === "TimeoutError"
        ? `pas de réponse en ${DELAI_VERIFICATION_EMAIL_MS / 1000} s`
        : err?.message || "erreur réseau";
    console.warn(`[quitus] vérification e-mail injoignable : ${cause}`);
    return null;
  }
}

/**
 * GIE → Quitus : demande « Quitus + GIE » après approbation côté GIE.
 * Quitus la place dans sa file d'inscriptions ; la société est reliée (lien) à l'approbation Quitus.
 * Réponse : { etat: "creee" | "deja_connue", demandeId }.
 */
export async function demanderSocieteQuitus(demande) {
  return quitusIngestFetch("/api/plateforme/internal/gie/demandes", demande);
}

/**
 * GIE → Quitus : notification d'un événement GIE (ex. `entite_supprimee_gie`).
 * Quitus l'affiche à ses administrateurs sans rien supprimer.
 * Idempotent côté Quitus sur `notificationId`.
 */
export async function notifierQuitusGie(notification) {
  return quitusIngestFetch("/api/plateforme/internal/gie/notifications", notification);
}

/**
 * Envoie une facture émise (vente) ou reçue (achat). Quitus crée l'écriture en brouillon.
 * Idempotent sur `gieFactureId` : un renvoi répond `deja_importe`.
 * Envoyer le tiers avant sa facture.
 * @param {{
 *   quitusSocieteId: string, gieFactureId: string, sens: "vente"|"achat",
 *   numero: string, dateEmission: string, dateEcheance?: string,
 *   tiersCode?: string, tiersNom: string,
 *   totalHt: number, totalTva: number, totalTtc: number, libelle?: string,
 * }} facture
 * @returns {Promise<{ etat: "cree"|"deja_importe", journalCode?: string, journalCree?: boolean, periodeId?: string, lignesCreees?: number }>}
 */
export async function envoyerFactureQuitus(facture) {
  const payload = {
    quitusSocieteId: texte(facture.quitusSocieteId),
    gieFactureId: texte(facture.gieFactureId),
    sens: facture.sens,
    numero: texte(facture.numero),
    dateEmission: texte(facture.dateEmission),
    tiersNom: texte(facture.tiersNom),
    totalHt: Number(facture.totalHt),
    totalTva: Number(facture.totalTva),
    totalTtc: Number(facture.totalTtc),
  };
  if (texte(facture.dateEcheance)) payload.dateEcheance = texte(facture.dateEcheance);
  if (texte(facture.tiersCode)) payload.tiersCode = texte(facture.tiersCode);
  if (texte(facture.libelle)) payload.libelle = texte(facture.libelle);
  return quitusIngestFetch("/api/comptabilite/internal/gie/factures", payload);
}

/**
 * GIE → Quitus : le login administrateur d'une société reliée a été confirmé
 * dans GIE. Quitus met à jour le compte et renvoie l'invitation à la nouvelle adresse.
 * Idempotent sur `gieCompanyId` + `nouvelEmail`.
 * @param {{
 *   gieCompanyId: string|number,
 *   quitusSocieteId?: string|null,
 *   ancienEmail: string,
 *   nouvelEmail: string,
 *   contactName?: string,
 *   renvoyerInvitation?: boolean,
 *   notificationId?: string,
 * }} payload
 */
export async function mettreAJourEmailAdminQuitus(payload) {
  const body = {
    gieCompanyId: texte(payload.gieCompanyId),
    ancienEmail: texte(payload.ancienEmail).toLowerCase(),
    nouvelEmail: texte(payload.nouvelEmail).toLowerCase(),
    renvoyerInvitation: payload.renvoyerInvitation !== false,
  };
  if (texte(payload.quitusSocieteId)) body.quitusSocieteId = texte(payload.quitusSocieteId);
  if (texte(payload.contactName)) body.contactName = texte(payload.contactName);
  if (texte(payload.notificationId)) body.notificationId = texte(payload.notificationId);
  try {
    return await quitusIngestFetch("/api/plateforme/internal/gie/administrateurs/email", body);
  } catch (err) {
    // Tant que Quitus n'a pas déployé le point d'entrée, GIE rejoue (file d'attente).
    if (err?.status === 404) err.retryable = true;
    throw err;
  }
}

/**
 * GIE → Quitus : synchronise l'identité de l'entreprise (nom, téléphone, e-mail, NIF)
 * lorsqu'elle est modifiée dans GIE. Le pays ne change pas après création.
 * @param {{ gieCompanyId: string|number, companyName?: string, companyPhone?: string, companyEmail?: string, taxId?: string }} identite
 */
export async function synchroniserIdentiteQuitus(identite) {
  const payload = {
    gieCompanyId: texte(identite.gieCompanyId),
  };
  if (texte(identite.companyName)) payload.companyName = texte(identite.companyName);
  if (texte(identite.companyPhone)) payload.companyPhone = compactTelephone(identite.companyPhone);
  if (texte(identite.companyEmail)) payload.companyEmail = texte(identite.companyEmail);
  if (texte(identite.taxId)) payload.taxId = texte(identite.taxId);
  return quitusIngestFetch("/api/plateforme/internal/gie/societes/identite", payload);
}
