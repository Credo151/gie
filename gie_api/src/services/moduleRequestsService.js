import { many, one, run } from "../db/client.js";
import {
  DEFAULT_COMPANY_MODULES,
  QUITUS_DEPENDENT_MODULES,
} from "../constants/roles.js";
import {
  getCompanyQuitusLink,
  getEnabledModuleKeys,
  syncModulesFromQuitusGie,
  updateCompanyModules,
} from "./companiesService.js";
import { logActivity } from "./activityService.js";
import { transmettreNotificationQuitus } from "./quitusTiersSync.js";

/*
 * Demandes de modules complémentaires.
 * - GIE seul : validées par le super-admin GIE, qui fusionne les modules sans rien retirer.
 * - GIE + Quitus : le contrat est porté par Quitus. La demande est enregistrée ici puis
 *   transmise à Quitus (notification `modules_demandes_gie`) ; les modules s'activent quand
 *   Quitus les accorde (synchro GET /societes/{id}/gie) et la demande se clôt alors seule.
 * Une seule demande peut être en attente à la fois.
 */

const SELECT_DEMANDE = `
  SELECT r.id, r.company_id AS "companyId", c.name AS "companyName",
         r.requested_by AS "requestedBy", r.requested_by_name AS "requestedByName",
         r.modules, r.status, r.review_note AS "reviewNote",
         r.reviewed_by AS "reviewedBy", r.reviewed_at AS "reviewedAt",
         r.created_at AS "createdAt"
  FROM company_module_requests r
  JOIN companies c ON c.id = r.company_id`;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseModules(raw) {
  try {
    const list = JSON.parse(raw || "[]");
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

function mapDemande(row) {
  if (!row) return null;
  return {
    id: row.id,
    companyId: row.companyId,
    companyName: row.companyName ?? null,
    requestedBy: row.requestedBy ?? null,
    requestedByName: row.requestedByName ?? null,
    modules: parseModules(row.modules),
    status: row.status,
    reviewNote: row.reviewNote ?? null,
    reviewedBy: row.reviewedBy ?? null,
    reviewedAt: row.reviewedAt ?? null,
    createdAt: row.createdAt,
  };
}

/** Modules qu'une entreprise GIE seule peut demander. */
export function modulesDemandablesSansQuitus() {
  return DEFAULT_COMPANY_MODULES.filter((key) => !QUITUS_DEPENDENT_MODULES.includes(key));
}

/** Modules demandables selon l'offre (avec Quitus : tout le catalogue GIE). */
function modulesDemandables(withQuitus) {
  return withQuitus ? [...DEFAULT_COMPANY_MODULES] : modulesDemandablesSansQuitus();
}

/** Aligne les modules sur le contrat Quitus avant lecture ; ne bloque jamais l'écran. */
async function alignerSurQuitus(companyId, link) {
  if (!link.withQuitus || !link.societeId) return { ok: true, linked: false };
  try {
    const sync = await syncModulesFromQuitusGie(companyId);
    if (sync.reason === "quitus_error") return { ok: false, linked: true, message: sync.message };
    return { ok: true, linked: true };
  } catch (err) {
    return { ok: false, linked: true, message: err.message };
  }
}

/** Avec Quitus : une demande dont tous les modules sont désormais actifs est close (accordée par Quitus). */
async function clorDemandeAccordeeParQuitus(companyId, actifs) {
  const row = await one(
    `${SELECT_DEMANDE} WHERE r.company_id = ? AND r.status = 'pending' ORDER BY r.id DESC LIMIT 1`,
    [companyId],
  );
  const demande = mapDemande(row);
  if (!demande || !demande.modules.every((key) => actifs.includes(key))) return;
  await run(
    `UPDATE company_module_requests
     SET status = 'approved', review_note = ?, reviewed_by = ?, reviewed_at = ?
     WHERE id = ?`,
    ["Modules accordés dans Quitus", "Quitus", new Date().toISOString(), demande.id],
  );
}

/** État pour l'écran Paramètres : actifs, disponibles, demande en attente et dernière demande traitée. */
export async function lireEtatDemandesModules(companyId, { synchroniser = true } = {}) {
  const id = Number(companyId);
  const link = await getCompanyQuitusLink(id);
  const withQuitus = Boolean(link.withQuitus);
  const quitusSync = synchroniser ? await alignerSurQuitus(id, link) : { ok: true };
  const actifs = await getEnabledModuleKeys(id);
  if (withQuitus) await clorDemandeAccordeeParQuitus(id, actifs);

  const enAttente = await one(
    `${SELECT_DEMANDE} WHERE r.company_id = ? AND r.status = 'pending' ORDER BY r.id DESC LIMIT 1`,
    [id],
  );
  const derniere = await one(
    `${SELECT_DEMANDE} WHERE r.company_id = ? ORDER BY r.id DESC LIMIT 1`,
    [id],
  );
  return {
    withQuitus,
    quitusSync,
    modulesActifs: actifs,
    disponibles: modulesDemandables(withQuitus).filter((key) => !actifs.includes(key)),
    demandeEnAttente: mapDemande(enAttente),
    derniereDemande: mapDemande(derniere),
  };
}

export async function creerDemandeModules(companyId, modulesDemandes, audit = {}) {
  const id = Number(companyId);
  const link = await getCompanyQuitusLink(id);
  const withQuitus = Boolean(link.withQuitus);

  const actifs = await getEnabledModuleKeys(id);
  const demandables = modulesDemandables(withQuitus);
  const choisis = [
    ...new Set(
      (Array.isArray(modulesDemandes) ? modulesDemandes : [])
        .map((key) => String(key || "").trim()),
    ),
  ].filter((key) => demandables.includes(key) && !actifs.includes(key));

  if (choisis.length === 0) {
    throw httpError(400, "Sélectionnez au moins un module qui n’est pas encore actif.");
  }

  const enAttente = await one(
    "SELECT id FROM company_module_requests WHERE company_id = ? AND status = 'pending' LIMIT 1",
    [id],
  );
  if (enAttente) {
    throw httpError(409, "Une demande de modules est déjà en attente de validation.");
  }

  const demandeLe = new Date().toISOString();
  const { id: requestId } = await run(
    `INSERT INTO company_module_requests
       (company_id, requested_by, requested_by_name, modules, status, created_at)
     VALUES (?, ?, ?, ?, 'pending', ?)`,
    [
      id,
      audit.actorId != null ? String(audit.actorId) : null,
      audit.actorName || null,
      JSON.stringify(choisis),
      demandeLe,
    ],
  );

  let transmission = null;
  if (withQuitus && link.societeId) {
    const company = await one("SELECT name FROM companies WHERE id = ?", [id]);
    transmission = await transmettreNotificationQuitus(id, {
      notificationId: `modules_demandes_gie:${requestId}`,
      evenement: "modules_demandes_gie",
      gieCompanyId: String(id),
      quitusSocieteId: String(link.societeId),
      companyName: company?.name || "",
      modules: choisis,
      modulesActifs: actifs,
      demandePar: audit.actorName || null,
      demandeLe,
    });
  }

  await logActivity({
    type: "company_modules_requested",
    label: withQuitus ? "Demande de modules transmise à Quitus" : "Demande de modules GIE",
    detail: `Entreprise #${id} : ${choisis.join(", ")}${
      transmission ? ` (Quitus : ${transmission.etat})` : ""
    }`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return { ...(await lireEtatDemandesModules(id, { synchroniser: false })), transmission };
}

/** Demandes en attente, éventuellement limitées à une entreprise (fiche super-admin). */
export async function listerDemandesModulesEnAttente(companyId = null) {
  const params = [];
  let where = "WHERE r.status = 'pending'";
  if (companyId != null && companyId !== "") {
    where += " AND r.company_id = ?";
    params.push(Number(companyId));
  }
  const rows = await many(`${SELECT_DEMANDE} ${where} ORDER BY r.created_at ASC, r.id ASC`, params);
  return rows.map(mapDemande);
}

async function chargerDemande(requestId) {
  const row = await one(`${SELECT_DEMANDE} WHERE r.id = ?`, [Number(requestId)]);
  if (!row) throw httpError(404, "Demande de modules introuvable");
  return mapDemande(row);
}

/** Super-admin : accepte la demande et ajoute les modules à l'entreprise (fusion, rien ne se retire). */
export async function approuverDemandeModules(requestId, audit = {}, note = null) {
  const demande = await chargerDemande(requestId);
  if (demande.status !== "pending") {
    throw httpError(409, "Cette demande a déjà été traitée.");
  }
  const link = await getCompanyQuitusLink(demande.companyId);
  if (link.withQuitus) {
    throw httpError(
      409,
      "Entreprise avec l’offre GIE + Quitus : la demande se valide dans Quitus, les modules s’activent ensuite ici automatiquement.",
    );
  }

  const actifs = await getEnabledModuleKeys(demande.companyId);
  const demandables = modulesDemandablesSansQuitus();
  const ajoutes = demande.modules.filter(
    (key) => demandables.includes(key) && !actifs.includes(key),
  );
  const maintenant = new Date().toISOString();

  if (ajoutes.length > 0) {
    await updateCompanyModules(demande.companyId, [...actifs, ...ajoutes]);
    for (const key of ajoutes) {
      await run(
        "UPDATE company_modules SET source = 'demande', granted_at = ? WHERE company_id = ? AND module_key = ?",
        [maintenant, demande.companyId, key],
      );
    }
  }

  await run(
    `UPDATE company_module_requests
     SET status = 'approved', review_note = ?, reviewed_by = ?, reviewed_at = ?
     WHERE id = ?`,
    [String(note || "").trim() || null, audit.actorName || null, maintenant, demande.id],
  );

  await logActivity({
    type: "company_modules_request_approved",
    label: "Demande de modules approuvée",
    detail: `${demande.companyName} : ${ajoutes.length ? `+${ajoutes.join(", ")}` : "modules déjà actifs"}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return lireEtatDemandesModules(demande.companyId);
}

/** Super-admin : refuse la demande, avec un motif obligatoire. */
export async function refuserDemandeModules(requestId, motif, audit = {}) {
  const texte = String(motif || "").trim();
  if (!texte) throw httpError(400, "Indiquez un motif de refus.");
  const demande = await chargerDemande(requestId);
  if (demande.status !== "pending") {
    throw httpError(409, "Cette demande a déjà été traitée.");
  }

  await run(
    `UPDATE company_module_requests
     SET status = 'rejected', review_note = ?, reviewed_by = ?, reviewed_at = ?
     WHERE id = ?`,
    [texte, audit.actorName || null, new Date().toISOString(), demande.id],
  );

  await logActivity({
    type: "company_modules_request_rejected",
    label: "Demande de modules refusée",
    detail: `${demande.companyName} : ${texte}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return chargerDemande(demande.id);
}
