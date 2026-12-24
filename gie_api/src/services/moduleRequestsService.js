import { many, one, run } from "../db/client.js";
import {
  DEFAULT_COMPANY_MODULES,
  QUITUS_DEPENDENT_MODULES,
} from "../constants/roles.js";
import {
  getCompanyQuitusLink,
  getEnabledModuleKeys,
  updateCompanyModules,
} from "./companiesService.js";
import { logActivity } from "./activityService.js";

/*
 * Demandes de modules complémentaires pour une entreprise GIE seule.
 * Une entreprise avec Quitus passe par l'offre GIE + Quitus (demande Quitus), pas par ici.
 * Une seule demande peut être en attente à la fois ; GIE fusionne les modules, sans rien retirer.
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

/** État pour l'écran Paramètres : actifs, disponibles, demande en attente et dernière demande traitée. */
export async function lireEtatDemandesModules(companyId) {
  const id = Number(companyId);
  const link = await getCompanyQuitusLink(id);
  const actifs = await getEnabledModuleKeys(id);
  const enAttente = await one(
    `${SELECT_DEMANDE} WHERE r.company_id = ? AND r.status = 'pending' ORDER BY r.id DESC LIMIT 1`,
    [id],
  );
  const derniere = await one(
    `${SELECT_DEMANDE} WHERE r.company_id = ? ORDER BY r.id DESC LIMIT 1`,
    [id],
  );
  return {
    withQuitus: Boolean(link.withQuitus),
    modulesActifs: actifs,
    disponibles: modulesDemandablesSansQuitus().filter((key) => !actifs.includes(key)),
    demandeEnAttente: mapDemande(enAttente),
    derniereDemande: mapDemande(derniere),
  };
}

export async function creerDemandeModules(companyId, modulesDemandes, audit = {}) {
  const id = Number(companyId);
  const link = await getCompanyQuitusLink(id);
  if (link.withQuitus) {
    throw httpError(
      403,
      "Votre entreprise a l’offre GIE + Quitus : les modules se demandent depuis le dossier Quitus.",
    );
  }

  const actifs = await getEnabledModuleKeys(id);
  const demandables = modulesDemandablesSansQuitus();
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

  await run(
    `INSERT INTO company_module_requests
       (company_id, requested_by, requested_by_name, modules, status, created_at)
     VALUES (?, ?, ?, ?, 'pending', ?)`,
    [
      id,
      audit.actorId != null ? String(audit.actorId) : null,
      audit.actorName || null,
      JSON.stringify(choisis),
      new Date().toISOString(),
    ],
  );

  await logActivity({
    type: "company_modules_requested",
    label: "Demande de modules GIE",
    detail: `Entreprise #${id} : ${choisis.join(", ")}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return lireEtatDemandesModules(id);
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
