import { one, tx } from "../db/client.js";
import {
  companyHasQuitus,
  createCompany,
  deleteCompany,
  getCompanyById,
  getEnabledModuleKeys,
  isHoldingCompany,
  isSubsidiaryOf,
  listCompanies,
  updateCompanyModules,
  updateCompanyQuitusOffer,
  updateCompanyStatus,
} from "./companiesService.js";
import { HOLDING, SUBSIDIARY } from "../constants/companyTypes.js";
import {
  DEFAULT_COMPANY_MODULES,
  sanitizeModulesForOffer,
} from "../constants/roles.js";
import { listQuitusSocietes } from "./quitusClient.js";
import { suggestMatriculePrefix } from "../utils/matricule.js";
import { nomPays } from "../utils/countryNames.js";
import { logActivity } from "./activityService.js";
import {
  ensureCompanySettings,
  getCompanySettings,
} from "./companySettingsService.js";

function slugify(name) {
  return (
    String(name || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "filiale"
  );
}

function unwrapSocietesQuitus(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.societes)) return payload.societes;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

/**
 * Matérialise les filiales Quitus du siège lié en filiales GIE (sans compte admin).
 * Idempotent via quitus_societe_id.
 */
export async function syncQuitusFiliales(holding) {
  const quitusHoldingId = String(holding.quitusSocieteId || "").trim();
  if (!holding.withQuitus || !quitusHoldingId) return;

  let items = [];
  try {
    items = unwrapSocietesQuitus(await listQuitusSocietes());
  } catch {
    return;
  }

  const estHoldingQuitus = (s) => {
    if (!s) return false;
    const org = String(s.organization_type || s.organizationType || "").toLowerCase();
    const parent = s.parent_company_id || s.parentCompanyId;
    return org === "holding" && !parent;
  };

  // Même logique que la barre Quitus : filiales des sociétés opérationnelles
  // rattachées au holding (sinon la société opérationnelle elle-même).
  const racines = items.filter((s) => {
    const parent = String(s.parent_company_id || s.parentCompanyId || "");
    if (estHoldingQuitus(s)) return false;
    return !parent || parent === quitusHoldingId;
  });

  /** @type {any[]} */
  const aImporter = [];
  for (const racine of racines) {
    const racineId = String(racine.id || "");
    const filles = items.filter(
      (s) =>
        String(s.parent_company_id || s.parentCompanyId || "") === racineId &&
        !estHoldingQuitus(s),
    );
    if (filles.length > 0) aImporter.push(...filles);
    else if (String(racine.parent_company_id || racine.parentCompanyId || "") === quitusHoldingId) {
      aImporter.push(racine);
    }
  }

  if (aImporter.length === 0) return;

  const deja = await listCompanies({
    parentId: holding.id,
    companyType: SUBSIDIARY,
  });
  const connus = new Set(
    deja.map((s) => String(s.quitusSocieteId || "")).filter(Boolean),
  );

  const modulesHolding = Array.isArray(holding.modules)
    ? holding.modules
        .filter((m) => m && m.enabled !== false)
        .map((m) => m.moduleKey || m.key || m)
    : [...DEFAULT_COMPANY_MODULES];

  for (const enfant of aImporter) {
    const societeId = String(enfant.id || "").trim();
    if (!societeId || connus.has(societeId)) continue;

    const legalName = String(enfant.legal_name || enfant.legalName || "").trim();
    const countryCode = String(
      enfant.country_code || enfant.countryCode || "",
    ).trim();
    const countryLabel = nomPays(countryCode);
    const name = legalName || countryLabel;
    const city = String(enfant.city || "").trim();
    const address = String(enfant.address_line || enfant.address || "").trim();
    const phone = String(enfant.phone || "").trim();
    // E-mail société Quitus ; si absent, la fiche GIE le complétera via l'admin à la 1ʳᵉ lecture.
    const email = String(enfant.email || "").trim().toLowerCase();

    await tx(async (db) => {
      let slug = slugify(`${name}-${countryCode || societeId.slice(0, 8)}`);
      let n = 1;
      while (await db.one("SELECT id FROM companies WHERE slug = ?", [slug])) {
        slug = `${slugify(name)}-${n}`;
        n += 1;
      }

      const { id: companyId } = await db.run(
        `INSERT INTO companies (
           name, slug, status, company_type, parent_id, country,
           with_quitus, quitus_societe_id
         ) VALUES (?, ?, 'active', ?, ?, ?, 1, ?)`,
        [name, slug, SUBSIDIARY, holding.id, countryLabel, societeId],
      );

      await db.run(
        `INSERT INTO company_settings (
           company_id, company_name, country, city, address, phone, email,
           matricule_prefix, matricule_next_seq
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          companyId,
          name,
          countryLabel,
          city,
          address,
          phone,
          email,
          suggestMatriculePrefix(name),
        ],
      );

      for (const key of DEFAULT_COMPANY_MODULES) {
        await db.run(
          `INSERT INTO company_modules (company_id, module_key, enabled) VALUES (?, ?, ?)`,
          [companyId, key, modulesHolding.includes(key) ? 1 : 0],
        );
      }
    });
  }
}

export async function getGroupOverview(holdingId) {
  const holding = await getCompanyById(holdingId);
  if (!holding || holding.companyType !== HOLDING) {
    const err = new Error("Siège (holding) introuvable");
    err.status = 404;
    throw err;
  }

  await syncQuitusFiliales(holding);

  const subsidiaries = await listCompanies({ parentId: holdingId, companyType: SUBSIDIARY });
  const subsidiaryIds = subsidiaries.map((s) => s.id);
  const activeSubsidiaries = subsidiaries.filter((s) => s.status === "active");

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  let totalEmployes = 0;
  let pendingConges = 0;
  let masseSalarialeGroupe = 0;

  if (subsidiaryIds.length > 0) {
    const placeholders = subsidiaryIds.map(() => "?").join(", ");

    const employesRow = await one(
      `SELECT COUNT(*) AS n FROM employes WHERE company_id IN (${placeholders})`,
      subsidiaryIds,
    );
    totalEmployes = employesRow?.n ?? 0;

    const congesRow = await one(
      `SELECT COUNT(*) AS n FROM conges WHERE company_id IN (${placeholders}) AND statut = 'En attente'`,
      subsidiaryIds,
    );
    pendingConges = congesRow?.n ?? 0;

    const masseRow = await one(
      `SELECT COALESCE(SUM(salaire_brut), 0) AS total
       FROM bulletins_paie
       WHERE company_id IN (${placeholders}) AND mois = ? AND annee = ?`,
      [...subsidiaryIds, currentMonth, currentYear],
    );
    masseSalarialeGroupe = masseRow?.total ?? 0;
  }

  return {
    holding: {
      id: holding.id,
      name: holding.name,
      slug: holding.slug,
      status: holding.status,
      withQuitus: Boolean(holding.withQuitus),
      quitusSocieteId: holding.quitusSocieteId || null,
      modules: holding.modules || [],
      employesCount: holding.employesCount,
      usersCount: holding.usersCount,
    },
    summary: {
      subsidiariesTotal: subsidiaries.length,
      subsidiariesActive: activeSubsidiaries.length,
      totalEmployes,
      pendingConges,
      masseSalarialeGroupe,
      paieMois: currentMonth,
      paieAnnee: currentYear,
    },
    subsidiaries,
  };
}

export async function createSubsidiaryForHolding(holdingId, payload, audit = {}) {
  if (!(await isHoldingCompany(holdingId))) {
    const err = new Error("Seul un siège (holding) peut créer des filiales");
    err.status = 403;
    throw err;
  }

  const holding = await getCompanyById(holdingId);
  const parentHasQuitus = Boolean(holding?.withQuitus);
  const parentModules = await getEnabledModuleKeys(holdingId);

  // Modules : intersection avec le plafond du siège (ou héritage complet).
  let modules = payload.modules;
  if (!Array.isArray(modules) || modules.length === 0) {
    modules = parentModules;
  } else {
    const allowed = new Set(parentModules);
    modules = modules.filter((key) => allowed.has(key));
    if (modules.length === 0) modules = parentModules;
  }

  return createCompany(
    {
      ...payload,
      modules,
      // Offre Quitus héritée du siège (lien société Quitus reste à associer par filiale).
      withQuitus: parentHasQuitus,
      companyType: SUBSIDIARY,
      parentId: holdingId,
    },
    audit,
  );
}

/**
 * Active / suspend des modules d'une filiale, plafonnés par ceux du siège.
 * @returns {Promise<object>} filiale mise à jour
 */
export async function updateSubsidiaryModules(
  holdingId,
  subsidiaryId,
  modules,
  audit = {},
) {
  if (!(await isHoldingCompany(holdingId))) {
    const err = new Error("Seul un siège (holding) peut gérer les modules des filiales");
    err.status = 403;
    throw err;
  }

  if (!(await isSubsidiaryOf(holdingId, subsidiaryId))) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }

  const parentHasQuitus = await companyHasQuitus(holdingId);
  const parentModules = new Set(await getEnabledModuleKeys(holdingId));
  const requested = Array.isArray(modules) ? modules : [];
  const capped = sanitizeModulesForOffer(
    requested.filter((key) => parentModules.has(key)),
    parentHasQuitus,
  );

  // Aligne l'offre Quitus filiale sur le siège (sinon Factures/Produits/Finance filtrés).
  const subHasQuitus = await companyHasQuitus(subsidiaryId);
  if (parentHasQuitus && !subHasQuitus) {
    await updateCompanyQuitusOffer(subsidiaryId, true, audit, {
      propagateToSubsidiaries: false,
    });
  } else if (!parentHasQuitus && subHasQuitus) {
    await updateCompanyQuitusOffer(subsidiaryId, false, audit, {
      propagateToSubsidiaries: false,
    });
  }

  const updated = await updateCompanyModules(subsidiaryId, capped);

  await logActivity({
    type: "subsidiary_modules_updated",
    label: "Modules filiale mis à jour",
    detail: `Filiale #${subsidiaryId} ← siège #${holdingId}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return updated;
}

/**
 * Propage l'offre Quitus (+ modules plafond) du siège vers toutes ses filiales.
 */
export async function syncSubsidiariesFromHolding(holdingId, audit = {}) {
  if (!(await isHoldingCompany(holdingId))) {
    const err = new Error("Siège (holding) introuvable");
    err.status = 403;
    throw err;
  }

  const parentHasQuitus = await companyHasQuitus(holdingId);
  const parentModules = await getEnabledModuleKeys(holdingId);
  const subsidiaries = await listCompanies({
    parentId: holdingId,
    companyType: SUBSIDIARY,
  });

  const results = [];
  for (const sub of subsidiaries) {
    const subHasQuitus = Boolean(sub.withQuitus);
    if (parentHasQuitus !== subHasQuitus) {
      await updateCompanyQuitusOffer(sub.id, parentHasQuitus, audit, {
        propagateToSubsidiaries: false,
      });
    }

    const currentEnabled = (sub.modules || [])
      .filter((m) => m.enabled)
      .map((m) => m.moduleKey);
    // Conserve les modules déjà actifs qui restent dans le plafond ; sinon hérite tout.
    const parentSet = new Set(parentModules);
    let next = currentEnabled.filter((key) => parentSet.has(key));
    if (next.length === 0) next = [...parentModules];
    // Si le siège ouvre Quitus, assure les modules inclus / hérités disponibles.
    if (parentHasQuitus) {
      next = sanitizeModulesForOffer(
        [...new Set([...next, ...parentModules])],
        true,
      );
    } else {
      next = sanitizeModulesForOffer(next, false);
    }

    const updated = await updateCompanyModules(sub.id, next);
    results.push(updated);
  }

  await logActivity({
    type: "group_subsidiaries_synced",
    label: "Filiales synchronisées depuis le siège",
    detail: `Siège #${holdingId} · ${results.length} filiale(s)`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return { synced: results.length, subsidiaries: results };
}

export async function updateSubsidiaryStatus(holdingId, subsidiaryId, status) {
  if (!(await isHoldingCompany(holdingId))) {
    const err = new Error("Seul un siège (holding) peut gérer ses filiales");
    err.status = 403;
    throw err;
  }

  if (!(await isSubsidiaryOf(holdingId, subsidiaryId))) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }

  return updateCompanyStatus(subsidiaryId, status);
}

/**
 * Soft-delete d'une filiale du siège (hors liste groupe, comptes inaccessibles).
 */
export async function deleteSubsidiaryForHolding(
  holdingId,
  subsidiaryId,
  audit = {},
) {
  if (!(await isHoldingCompany(holdingId))) {
    const err = new Error("Seul un siège (holding) peut supprimer ses filiales");
    err.status = 403;
    throw err;
  }
  if (!(await isSubsidiaryOf(holdingId, subsidiaryId))) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }

  const company = await getCompanyById(subsidiaryId);
  const result = await deleteCompany(subsidiaryId);

  await logActivity({
    type: "subsidiary_deleted",
    label: "Filiale supprimée",
    detail: company?.name || `#${subsidiaryId}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return result;
}

/**
 * Détail filiale pour le siège : fiche company + coordonnées company_settings.
 */
export async function getSubsidiaryDetail(holdingId, subsidiaryId) {
  if (!(await isHoldingCompany(holdingId))) {
    const err = new Error("Seul un siège (holding) peut consulter ses filiales");
    err.status = 403;
    throw err;
  }
  if (!(await isSubsidiaryOf(holdingId, subsidiaryId))) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }

  const company = await getCompanyById(subsidiaryId);
  const settings = await getCompanySettings(subsidiaryId);
  return {
    ...company,
    city: settings?.city || "",
    address: settings?.address || "",
    phone: settings?.phone || "",
    email: settings?.email || "",
  };
}

/**
 * Met à jour les infos d'une filiale (nom, pays, coordonnées).
 */
export async function updateSubsidiaryProfile(
  holdingId,
  subsidiaryId,
  payload = {},
  audit = {},
) {
  if (!(await isHoldingCompany(holdingId))) {
    const err = new Error("Seul un siège (holding) peut modifier ses filiales");
    err.status = 403;
    throw err;
  }
  if (!(await isSubsidiaryOf(holdingId, subsidiaryId))) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }

  const id = Number(subsidiaryId);
  const name = String(payload.name || "").trim().slice(0, 160);
  if (!name) {
    const err = new Error("Le nom de la filiale est requis");
    err.status = 400;
    throw err;
  }
  const country = String(payload.country || "").trim().slice(0, 120);
  const city = String(payload.city || "").trim().slice(0, 120);
  const address = String(payload.address || "").trim().slice(0, 255);
  const phone = String(payload.phone || "").trim().slice(0, 60);
  const email = String(payload.email || "").trim().toLowerCase().slice(0, 160);

  const previous = await one("SELECT name, country FROM companies WHERE id = ?", [
    id,
  ]);

  await tx(async (db) => {
    await db.run(
      `UPDATE companies
       SET name = ?, country = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name, country || null, id],
    );
    await ensureCompanySettings(db, id);
    await db.run(
      `UPDATE company_settings
       SET company_name = ?, country = ?, city = ?, address = ?, phone = ?, email = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE company_id = ? OR (company_id IS NULL AND id = ?)`,
      [name, country, city, address, phone, email, id, id],
    );
  });

  await logActivity({
    type: "subsidiary_updated",
    label: "Filiale mise à jour",
    detail: `${previous?.name || `#${id}`} → ${name}${
      country ? ` · ${country}` : ""
    }`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return getSubsidiaryDetail(holdingId, id);
}

export function listHoldings() {
  return listCompanies({ companyType: HOLDING });
}
