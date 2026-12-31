/**
 * Envoi des données GIE vers Quitus (passation-gie-tiers.md, partie 1).
 *
 * - Création / modification / suppression d'un client → le SERVEUR GIE appelle Quitus.
 * - Seulement si l'entreprise est reliée à Quitus (quitus_societe_id).
 * - Le client reste enregistré dans GIE quoi qu'il arrive : un échec Quitus ne bloque jamais la saisie.
 * - Demande « Quitus + GIE » après approbation GIE (kind `demande_quitus`) : même principe de file.
 * - 409 / 503 / Quitus injoignable → file d'attente `quitus_outbox`, relancée périodiquement.
 * - 401 / 404 / 422 → pas de relance automatique : l'erreur est renvoyée à l'écran.
 * - Exception : le changement d'e-mail admin (`email_admin_gie`) rejoue aussi un 404,
 *   le temps que Quitus déploie le point d'entrée.
 */

import { many, one, run } from "../db/client.js";
import { getCompanyQuitusLink } from "./companiesService.js";
import { listCrmGroupCompanyIds } from "./crmRegistry.js";
import { countryToIso2 } from "../utils/countryNames.js";
import {
  demanderSocieteQuitus,
  enregistrerTiersQuitus,
  envoyerFactureQuitus,
  isQuitusErreurRejouable,
  mettreAJourEmailAdminQuitus,
  notifierQuitusGie,
  retirerTiersQuitus,
} from "./quitusClient.js";

const KIND_TIERS = "tiers";
const KIND_DEMANDE = "demande_quitus";
const KIND_FACTURE = "facture";
const KIND_NOTIFICATION = "notification_gie";
const KIND_EMAIL_ADMIN = "email_admin_gie";
const KINDS_FILE = [
  KIND_TIERS,
  KIND_DEMANDE,
  KIND_FACTURE,
  KIND_NOTIFICATION,
  KIND_EMAIL_ADMIN,
];
const INTERVALLE_FILE_MS = 5 * 60_000;
const TAILLE_LOT_FILE = 100;

/** Entrepôts historiques → pays (pour les clients sans pays de facturation). */
const PAYS_PAR_ENTREPOT = {
  benin: "BJ",
  togo: "TG",
  "cote-ivoire": "CI",
  senegal: "SN",
};

function paysDuClient(client) {
  const billing = client.crmExtended?.billing || {};
  const iso = countryToIso2(billing.countryIso2 || billing.country);
  if (iso) return iso;
  return PAYS_PAR_ENTREPOT[client.entrepotId] || "";
}

/** Fiche envoyée à Quitus : identité du client + adresse de facturation. */
export function construireFicheTiers(client, quitusSocieteId) {
  const billing = client.crmExtended?.billing || {};
  return {
    action: "enregistrer",
    quitusSocieteId,
    gieId: String(client.id),
    type: "client",
    nom: client.nom || "",
    email: client.email || "",
    telephone: client.telephone || "",
    adresse: billing.address || client.adresse || "",
    ville: billing.city || "",
    region: billing.region || "",
    pays: paysDuClient(client),
    nif: billing.taxId || "",
  };
}

async function supprimerDeFile(companyId, kind, refId) {
  await run(
    `DELETE FROM quitus_outbox WHERE company_id = ? AND kind = ? AND ref_id = ?`,
    [companyId, kind, refId],
  );
}

async function mettreEnFile(companyId, kind, refId, payload, message) {
  await run(
    `INSERT INTO quitus_outbox (company_id, kind, ref_id, payload_json, attempts, last_error, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (company_id, kind, ref_id) DO UPDATE SET
       payload_json = excluded.payload_json,
       attempts = quitus_outbox.attempts + 1,
       last_error = excluded.last_error,
       updated_at = CURRENT_TIMESTAMP`,
    [companyId, kind, refId, JSON.stringify(payload), message],
  );
}

/** Envoie une fiche tiers (création, modification ou suppression). */
async function envoyerTiers(payload) {
  if (payload.action === "retirer") {
    return retirerTiersQuitus(payload);
  }
  return enregistrerTiersQuitus(payload);
}

/** Envoie une ligne de file selon son type. */
async function envoyerLigne(kind, payload) {
  if (kind === KIND_DEMANDE) {
    return demanderSocieteQuitus(payload);
  }
  if (kind === KIND_FACTURE) {
    return envoyerFactureQuitus(payload);
  }
  if (kind === KIND_NOTIFICATION) {
    return notifierQuitusGie(payload);
  }
  if (kind === KIND_EMAIL_ADMIN) {
    return mettreAJourEmailAdminQuitus(payload);
  }
  return envoyerTiers(payload);
}

/**
 * Prévient Quitus d'un événement GIE (suppression d'entité…). Ne lève jamais d'erreur.
 * Échec réessayable → file `notification_gie` ; Quitus doit être idempotent sur `notificationId`.
 * @param {number} companyId  entreprise GIE concernée (clé de file)
 * @param {{ notificationId: string, evenement: string }} notification
 */
export async function transmettreNotificationQuitus(companyId, notification) {
  const refId = String(notification.notificationId);
  try {
    await notifierQuitusGie(notification);
    await supprimerDeFile(companyId, KIND_NOTIFICATION, refId);
    return { etat: "envoyee" };
  } catch (err) {
    if (isQuitusErreurRejouable(err)) {
      await mettreEnFile(companyId, KIND_NOTIFICATION, refId, notification, err.message);
      return { etat: "file_attente", message: err.message, status: err.status ?? null };
    }
    return { etat: "erreur", message: err.message, status: err.status ?? null };
  }
}

/**
 * Prévient Quitus qu'un login administrateur a été confirmé dans GIE.
 * Ne lève jamais d'erreur. 404 / 409 / 503 / injoignable → file `email_admin_gie`.
 * @param {number} companyId
 * @param {object} payload
 */
export async function transmettreEmailAdminQuitus(companyId, payload) {
  const refId = String(payload.gieCompanyId || companyId);
  try {
    await mettreAJourEmailAdminQuitus(payload);
    await supprimerDeFile(companyId, KIND_EMAIL_ADMIN, refId);
    return { etat: "envoyee" };
  } catch (err) {
    if (isQuitusErreurRejouable(err)) {
      await mettreEnFile(companyId, KIND_EMAIL_ADMIN, refId, payload, err.message);
      return { etat: "file_attente", message: err.message, status: err.status ?? null };
    }
    return { etat: "erreur", message: err.message, status: err.status ?? null };
  }
}

/**
 * Si une demande de création Quitus est encore en file, aligne `contactEmail`
 * sur le login administrateur confirmé, pour ne pas recréer le compte avec l'ancienne adresse.
 */
export async function actualiserContactEmailDemandeEnFile(
  companyId,
  nouvelEmail,
  contactName = "",
) {
  const row = await one(
    `SELECT payload_json FROM quitus_outbox
     WHERE company_id = ? AND kind = ? AND ref_id = ?`,
    [companyId, KIND_DEMANDE, String(companyId)],
  );
  if (!row?.payload_json) return false;
  let payload;
  try {
    payload = JSON.parse(row.payload_json);
  } catch {
    return false;
  }
  payload.contactEmail = String(nouvelEmail || "")
    .trim()
    .toLowerCase();
  if (contactName) payload.contactName = String(contactName).trim();
  await run(
    `UPDATE quitus_outbox
     SET payload_json = ?, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? AND kind = ? AND ref_id = ?`,
    [JSON.stringify(payload), companyId, KIND_DEMANDE, String(companyId)],
  );
  return true;
}

/**
 * Retire de la file les envois devenus sans objet pour ces entreprises
 * (demandes, tiers, factures) ; les notifications et changements d'e-mail restent à transmettre.
 */
export async function purgerFileQuitus(companyIds = []) {
  const ids = [...new Set(companyIds.map(Number).filter((id) => id > 0))];
  if (!ids.length) return;
  await run(
    `DELETE FROM quitus_outbox
     WHERE company_id IN (${ids.map(() => "?").join(", ")})
       AND kind NOT IN (?, ?)`,
    [...ids, KIND_NOTIFICATION, KIND_EMAIL_ADMIN],
  );
}

/**
 * Synchronise un client avec Quitus. Ne lève jamais d'erreur : le résultat décrit ce qui s'est passé.
 * @param {number} companyId
 * @param {{ id: number|string, nom?: string, email?: string, telephone?: string, adresse?: string,
 *           entrepotId?: string, crmExtended?: object }} client
 * @param {"enregistrer"|"retirer"} action
 * @returns {Promise<{ etat: string, code?: string|null, message?: string, status?: number|null }>}
 */
export async function synchroniserTiersQuitusGroupe(companyId, tiers, action = "enregistrer", type = "client") {
  const ids = await listCrmGroupCompanyIds(companyId);
  let origin = { etat: "non_relie" };
  for (const id of ids) {
    const resultat =
      type === "fournisseur"
        ? await synchroniserFournisseurQuitus(id, tiers, action)
        : await synchroniserTiersQuitus(id, tiers, action);
    if (Number(id) === Number(companyId)) origin = resultat;
  }
  return origin;
}

function construireFicheFournisseur(fournisseur, quitusSocieteId) {
  return {
    action: "enregistrer",
    quitusSocieteId,
    gieId: `fournisseur-${fournisseur.id}`,
    type: "fournisseur",
    nom: fournisseur.nom || "",
    email: fournisseur.email || "",
    telephone: fournisseur.telephone || "",
    adresse: fournisseur.adresse || "",
    ville: fournisseur.ville || "",
    region: "",
    pays: fournisseur.pays || "",
    nif: fournisseur.nif || "",
  };
}

export async function synchroniserFournisseurQuitus(companyId, fournisseur, action = "enregistrer") {
  try {
    const link = await getCompanyQuitusLink(companyId);
    if (!link.withQuitus || !link.societeId) {
      return { etat: "non_relie" };
    }

    const quitusSocieteId = String(link.societeId);
    const gieId = `fournisseur-${fournisseur.id}`;
    const payload =
      action === "retirer"
        ? { action: "retirer", quitusSocieteId, gieId }
        : construireFicheFournisseur(fournisseur, quitusSocieteId);

    try {
      const reponse = await envoyerTiers(payload);
      await supprimerDeFile(companyId, KIND_TIERS, gieId);
      return { etat: reponse.etat, code: reponse.code ?? null };
    } catch (err) {
      if (isQuitusErreurRejouable(err)) {
        await mettreEnFile(companyId, KIND_TIERS, gieId, payload, err.message);
        return { etat: "file_attente", message: err.message, status: err.status ?? null };
      }
      await supprimerDeFile(companyId, KIND_TIERS, gieId);
      return {
        etat: "erreur",
        message: err.message,
        status: err.status ?? null,
        detail: err.payload ?? null,
      };
    }
  } catch (err) {
    return { etat: "erreur", message: err.message, status: err.status ?? null };
  }
}

export async function synchroniserTiersQuitus(companyId, client, action = "enregistrer") {
  try {
    const link = await getCompanyQuitusLink(companyId);
    if (!link.withQuitus || !link.societeId) {
      return { etat: "non_relie" };
    }

    const quitusSocieteId = String(link.societeId);
    const gieId = String(client.id);
    const payload =
      action === "retirer"
        ? { action: "retirer", quitusSocieteId, gieId }
        : construireFicheTiers(client, quitusSocieteId);

    try {
      const reponse = await envoyerTiers(payload);
      await supprimerDeFile(companyId, KIND_TIERS, gieId);
      return { etat: reponse.etat, code: reponse.code ?? null };
    } catch (err) {
      if (isQuitusErreurRejouable(err)) {
        await mettreEnFile(companyId, KIND_TIERS, gieId, payload, err.message);
        return { etat: "file_attente", message: err.message, status: err.status ?? null };
      }
      // Refus définitif : on retire l'ancienne version en file, l'utilisateur doit corriger.
      await supprimerDeFile(companyId, KIND_TIERS, gieId);
      return {
        etat: "erreur",
        message: err.message,
        status: err.status ?? null,
        detail: err.payload ?? null,
      };
    }
  } catch (err) {
    return { etat: "erreur", message: err.message, status: err.status ?? null };
  }
}

/**
 * Transmet à Quitus la demande « Quitus + GIE » d'une entreprise approuvée côté GIE.
 * Ne lève jamais d'erreur. Échec réessayable (Quitus indisponible, 503, 409) → file `demande_quitus`.
 * @param {number} companyId  identifiant de l'entreprise GIE (sert de clé de file)
 * @param {object} demande    corps attendu par Quitus (gieCompanyId, companyName, contactEmail, ...)
 * @returns {Promise<{ etat: string, demandeId?: string|null, message?: string, status?: number|null }>}
 */
export async function transmettreDemandeQuitus(companyId, demande) {
  const resultat = await envoyerDemandeQuitus(companyId, demande);
  await noterEtatDemande(companyId, resultat);
  return resultat;
}

/** Mémorise le dernier état de la demande pour la fiche entreprise. N'empêche jamais l'envoi. */
async function noterEtatDemande(companyId, { etat, message = "" }) {
  try {
    await run(`UPDATE companies SET quitus_demande_json = ? WHERE id = ?`, [
      JSON.stringify({ etat, message, date: new Date().toISOString() }),
      Number(companyId),
    ]);
  } catch (err) {
    console.warn(`[quitus] état de la demande non enregistré : ${err.message}`);
  }
}

async function envoyerDemandeQuitus(companyId, demande) {
  const refId = String(companyId);
  try {
    const reponse = await demanderSocieteQuitus(demande);
    await supprimerDeFile(companyId, KIND_DEMANDE, refId);
    return { etat: reponse.etat || "envoyee", demandeId: reponse.demandeId ?? null };
  } catch (err) {
    if (isQuitusErreurRejouable(err)) {
      await mettreEnFile(companyId, KIND_DEMANDE, refId, demande, err.message);
      return { etat: "file_attente", message: err.message, status: err.status ?? null };
    }
    await supprimerDeFile(companyId, KIND_DEMANDE, refId);
    return {
      etat: "erreur",
      message: err.message,
      status: err.status ?? null,
      detail: err.payload ?? null,
    };
  }
}

function dateVersIso(valeur) {
  const s = String(valeur || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const fr = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (fr) return `${fr[3]}-${fr[2]}-${fr[1]}`;
  return new Date().toISOString().slice(0, 10);
}

function parseMontantFacture(s) {
  if (s == null || s === "") return 0;
  const t = String(s).replace(/[^\d.,-]/g, "").replace(/,/g, ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Envoie une facture GIE validée vers Quitus (écriture en brouillon dans VENTES).
 * Ne lève jamais d'erreur. 409/503/réseau → file d'attente `quitus_outbox` (`facture`).
 */
export async function synchroniserFactureQuitus(companyId, facture) {
  try {
    const link = await getCompanyQuitusLink(companyId);
    if (!link.withQuitus || !link.societeId) {
      return { etat: "non_relie" };
    }

    const lignes = Array.isArray(facture.lignes) ? facture.lignes : [];
    let totalTva = 0;
    let totalTtc = 0;
    if (lignes.length > 0) {
      let htBrut = 0;
      for (const row of lignes) {
        const ht = parseMontantFacture(row.quantite) * parseMontantFacture(row.prixUnitaire ?? row.prix);
        const tvaPct = parseMontantFacture(row.tva ?? row.taxe);
        htBrut += ht;
        totalTva += ht * (tvaPct / 100);
      }
      const rabais = parseMontantFacture(facture.rabaisFcfa);
      totalTtc = Math.max(0, htBrut + totalTva - rabais);
    } else {
      totalTtc = Math.max(0, parseMontantFacture(facture.total));
    }

    totalTtc = Math.round(totalTtc * 100) / 100;
    totalTva = Math.round(totalTva * 100) / 100;
    const totalHt = Math.round((totalTtc - totalTva) * 100) / 100;
    if (totalTtc <= 0) {
      return { etat: "ignoree_montant_nul" };
    }

    const gieFactureId = `fac-${facture.id}`;
    const payload = {
      quitusSocieteId: String(link.societeId),
      gieFactureId,
      sens: "vente",
      numero: String(facture.facture || facture.nom || gieFactureId),
      dateEmission: dateVersIso(facture.date),
      tiersNom: String(facture.client || "Client GIE"),
      totalHt,
      totalTva,
      totalTtc,
      libelle: String(facture.description || facture.nom || "").trim() || undefined,
    };

    try {
      const reponse = await envoyerFactureQuitus(payload);
      await supprimerDeFile(companyId, KIND_FACTURE, gieFactureId);
      return reponse;
    } catch (err) {
      if (isQuitusErreurRejouable(err)) {
        await mettreEnFile(companyId, KIND_FACTURE, gieFactureId, payload, err.message);
        return { etat: "file_attente", message: err.message, status: err.status ?? null };
      }
      await supprimerDeFile(companyId, KIND_FACTURE, gieFactureId);
      return {
        etat: "erreur",
        message: err.message,
        status: err.status ?? null,
        detail: err.payload ?? null,
      };
    }
  } catch (err) {
    return { etat: "erreur", message: err.message, status: err.status ?? null };
  }
}

/**
 * Relance les envois en attente (tous les clients, ou une seule entreprise).
 * Les lignes qui échouent restent en file avec leur dernière erreur.
 * @returns {Promise<{ envoyes: number, en_attente: number }>}
 */
export async function viderFileQuitus(companyId = null) {
  const marqueurs = KINDS_FILE.map(() => "?").join(", ");
  const filtreEntreprise = companyId == null ? "" : " AND company_id = ?";
  const paramsFiltre = companyId == null ? [...KINDS_FILE] : [...KINDS_FILE, companyId];

  const lignes = await many(
    `SELECT * FROM quitus_outbox WHERE kind IN (${marqueurs})${filtreEntreprise} ORDER BY id ASC LIMIT ${TAILLE_LOT_FILE}`,
    paramsFiltre,
  );

  let envoyes = 0;
  for (const ligne of lignes) {
    if (ligne.kind !== KIND_NOTIFICATION && ligne.kind !== KIND_EMAIL_ADMIN) {
      const entreprise = await one(
        `SELECT deleted_at, quitus_archived_at FROM companies WHERE id = ?`,
        [ligne.company_id],
      );
      if (!entreprise || entreprise.deleted_at || entreprise.quitus_archived_at) {
        await run(`DELETE FROM quitus_outbox WHERE id = ?`, [ligne.id]);
        continue;
      }
    }
    const payload = JSON.parse(ligne.payload_json);
    try {
      const reponse = await envoyerLigne(ligne.kind, payload);
      await run(`DELETE FROM quitus_outbox WHERE id = ?`, [ligne.id]);
      if (ligne.kind === KIND_DEMANDE) {
        await noterEtatDemande(ligne.company_id, { etat: reponse?.etat || "envoyee" });
      }
      envoyes += 1;
    } catch (err) {
      if (ligne.kind === KIND_DEMANDE) {
        await noterEtatDemande(ligne.company_id, { etat: "file_attente", message: err.message });
      }
      await run(
        `UPDATE quitus_outbox
         SET attempts = attempts + 1, last_error = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [err.message, ligne.id],
      );
    }
  }

  const restant = await one(
    `SELECT COUNT(*) AS n FROM quitus_outbox WHERE kind IN (${marqueurs})${filtreEntreprise}`,
    paramsFiltre,
  );
  return { envoyes, en_attente: Number(restant?.n || 0) };
}

/** Relance la file au démarrage puis toutes les 5 minutes. */
export function demarrerFileQuitus() {
  const relancer = () => {
    viderFileQuitus().catch((err) => {
      console.warn(`[quitus] relance de la file impossible : ${err.message}`);
    });
  };
  relancer();
  const minuteur = setInterval(relancer, INTERVALLE_FILE_MS);
  minuteur.unref();
  return minuteur;
}
