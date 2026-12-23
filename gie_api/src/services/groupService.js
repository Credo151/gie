import { many, one, run, tx } from "../db/client.js";
import {
  companyHasQuitus,
  createCompany,
  deleteCompany,
  getCompanyById,
  getEnabledModuleKeys,
  isGroupOperatorCompany,
  isHoldingCompany,
  isSubsidiaryOf,
  listCompanies,
  updateCompanyModules,
  updateCompanyQuitusOffer,
  updateCompanyStatus,
} from "./companiesService.js";
import { HOLDING, MOTHER, SUBSIDIARY } from "../constants/companyTypes.js";
import {
  DEFAULT_COMPANY_MODULES,
  sanitizeModulesForOffer,
} from "../constants/roles.js";
import { listQuitusSocietes } from "./quitusClient.js";
import { suggestMatriculePrefix } from "../utils/matricule.js";
import { nomPays } from "../utils/countryNames.js";
import { logActivity } from "./activityService.js";
import { countEmployees, getEmployeeUsage } from "./headcountService.js";
import {
  ensureCompanySettings,
  getCompanySettings,
  mergeSettingsDocuments,
  updateCompanyProfile,
} from "./companySettingsService.js";

function normalizeMereName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Mères GIE réelles uniquement — jamais de catalogue mock KP. */
function mergeMothersForPicker(mothersGie) {
  return (Array.isArray(mothersGie) ? mothersGie : []).map((m) => ({
    id: m.id,
    name: m.name,
    slug: m.slug || "",
    status: m.status,
    country: m.country || "",
    companyType: MOTHER,
    employesCount: m.employesCount ?? 0,
    usersCount: m.usersCount ?? 0,
    withQuitus: Boolean(m.withQuitus),
    quitusSocieteId: m.quitusSocieteId || null,
    source: "gie",
  }));
}

/**
 * Résout une mère GIE depuis un id numérique, un id catalogue ou un nom.
 * Matérialise / promeut si besoin.
 */
async function ensureMotherUnderHolding(holdingId, motherRef, withQuitus) {
  const ref = String(motherRef || "").trim();
  if (!ref) return null;
  // Anciens ids catalogue mock — ne jamais matérialiser.
  if (ref === "kp-group" || ref === "kp-property") return null;

  const asNum = Number(ref);
  if (Number.isFinite(asNum) && asNum > 0 && String(asNum) === ref) {
    const mere = await getCompanyById(asNum);
    if (
      mere &&
      mere.companyType === MOTHER &&
      Number(mere.parentId) === Number(holdingId)
    ) {
      return mere;
    }
  }

  const targetName = ref;
  const targetNorm = normalizeMereName(targetName);

  const mothers = await listCompanies({
    parentId: holdingId,
    companyType: MOTHER,
  });
  const existingMother = mothers.find(
    (m) => normalizeMereName(m.name) === targetNorm,
  );
  if (existingMother) return existingMother;

  // Ancienne filiale du même nom → promeut en entreprise mère.
  const subsidiaries = await listCompanies({
    parentId: holdingId,
    companyType: SUBSIDIARY,
  });
  const existingSub = subsidiaries.find(
    (s) => normalizeMereName(s.name) === targetNorm,
  );
  if (existingSub) {
    await run(
      `UPDATE companies
       SET company_type = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [MOTHER, existingSub.id],
    );
    return getCompanyById(existingSub.id);
  }

  // Matérialise une coquille mère (sans compte admin) pour rattacher la filiale.
  const slugBase = slugify(targetName);
  let slug = slugBase;
  let n = 1;
  while (await one("SELECT id FROM companies WHERE slug = ?", [slug])) {
    slug = `${slugBase}-${n}`;
    n += 1;
  }

  const created = await tx(async (db) => {
    const { id } = await db.run(
      `INSERT INTO companies (name, slug, status, company_type, parent_id, country, with_quitus)
       VALUES (?, ?, 'active', ?, ?, NULL, ?)`,
      [targetName, slug, MOTHER, holdingId, withQuitus ? 1 : 0],
    );
    const prefix = suggestMatriculePrefix(targetName);
    await db.run(
      `INSERT INTO company_settings (
         company_id, company_name, country, city, address, phone, email,
         matricule_prefix, matricule_next_seq
       ) VALUES (?, ?, '', '', '', '', '', ?, 1)`,
      [id, targetName, prefix],
    );
    for (const key of DEFAULT_COMPANY_MODULES) {
      await db.run(
        `INSERT INTO company_modules (company_id, module_key, enabled) VALUES (?, ?, 1)`,
        [id, key],
      );
    }
    await ensureCompanySettings(db, id);
    return id;
  });

  return getCompanyById(created);
}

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

async function aggregateSubsidiaryStats(subsidiaryIds) {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  let totalEmployes = 0;
  let pendingConges = 0;
  let masseSalarialeGroupe = 0;

  if (subsidiaryIds.length > 0) {
    const placeholders = subsidiaryIds.map(() => "?").join(", ");

    totalEmployes = await countEmployees(subsidiaryIds);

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
    totalEmployes,
    pendingConges,
    masseSalarialeGroupe,
    paieMois: currentMonth,
    paieAnnee: currentYear,
  };
}

/** Mères du siège, sans synchro Quitus — pour le sélecteur de création filiale. */
export async function listHoldingMothers(holdingId) {
  const root = await one(
    `SELECT id, company_type FROM companies
     WHERE id = ? AND deleted_at IS NULL`,
    [Number(holdingId)],
  );
  if (!root || root.company_type !== HOLDING) {
    const err = new Error("Réservé au siège du groupe");
    err.status = 403;
    throw err;
  }
  const rows = await many(
    `SELECT id, name, status
     FROM companies
     WHERE parent_id = ? AND company_type = ? AND deleted_at IS NULL
     ORDER BY name ASC`,
    [Number(holdingId), MOTHER],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name || "",
    status: row.status || "active",
  }));
}

export async function getGroupOverview(holdingId) {
  const root = await getCompanyById(holdingId);
  if (!root || (root.companyType !== HOLDING && root.companyType !== MOTHER)) {
    const err = new Error("Siège ou entreprise mère introuvable");
    err.status = 404;
    throw err;
  }

  // Entreprise mère : uniquement ses filiales.
  if (root.companyType === MOTHER) {
    const subsidiaries = await listCompanies({
      parentId: holdingId,
      companyType: SUBSIDIARY,
    });
    const stats = await aggregateSubsidiaryStats(subsidiaries.map((s) => s.id));
    const activeSubsidiaries = subsidiaries.filter((s) => s.status === "active");
    return {
      holding: {
        id: root.id,
        name: root.name,
        slug: root.slug,
        status: root.status,
        companyType: MOTHER,
        withQuitus: Boolean(root.withQuitus),
        quitusSocieteId: root.quitusSocieteId || null,
        modules: root.modules || [],
        employesCount: root.employesCount,
        usersCount: root.usersCount,
        parentId: root.parentId ?? null,
      },
      mothers: [],
      summary: {
        subsidiariesTotal: subsidiaries.length,
        subsidiariesActive: activeSubsidiaries.length,
        mothersTotal: 0,
        ...stats,
      },
      billing: await getEmployeeUsage(root.id),
      subsidiaries: subsidiaries.map((s) => ({
        ...s,
        companyType: SUBSIDIARY,
        motherId: root.id,
        motherName: root.name,
      })),
    };
  }

  await syncQuitusFiliales(root);

  const mothersGie = await listCompanies({
    parentId: holdingId,
    companyType: MOTHER,
  });
  const mothers = mergeMothersForPicker(mothersGie);
  const directSubs = await listCompanies({
    parentId: holdingId,
    companyType: SUBSIDIARY,
  });

  const nestedSubs = [];
  for (const mere of mothersGie) {
    const kids = await listCompanies({
      parentId: mere.id,
      companyType: SUBSIDIARY,
    });
    for (const kid of kids) {
      nestedSubs.push({
        ...kid,
        motherId: mere.id,
        motherName: mere.name,
      });
    }
  }

  const subsidiaries = [
    ...directSubs.map((s) => ({
      ...s,
      companyType: SUBSIDIARY,
      motherId: null,
      motherName: "",
    })),
    ...nestedSubs.map((s) => ({ ...s, companyType: SUBSIDIARY })),
  ];
  const stats = await aggregateSubsidiaryStats(subsidiaries.map((s) => s.id));
  const activeSubsidiaries = subsidiaries.filter((s) => s.status === "active");

  return {
    holding: {
      id: root.id,
      name: root.name,
      slug: root.slug,
      status: root.status,
      companyType: HOLDING,
      withQuitus: Boolean(root.withQuitus),
      quitusSocieteId: root.quitusSocieteId || null,
      modules: root.modules || [],
      employesCount: root.employesCount,
      usersCount: root.usersCount,
    },
    mothers,
    summary: {
      subsidiariesTotal: subsidiaries.length,
      subsidiariesActive: activeSubsidiaries.length,
      mothersTotal: mothers.length,
      ...stats,
    },
    billing: await getEmployeeUsage(root.id),
    subsidiaries,
  };
}

/**
 * Création depuis le siège ou une entreprise mère.
 * - siège + kind=mother → crée une entreprise mère
 * - siège + kind=subsidiary → filiale d'une mère (motherId requis)
 * - mère → filiale rattachée à elle-même
 */
export async function createSubsidiaryForHolding(holdingId, payload, audit = {}) {
  const root = await getCompanyById(holdingId);
  if (!root) {
    const err = new Error("Entreprise introuvable");
    err.status = 404;
    throw err;
  }

  const kind = String(payload?.kind || payload?.entityKind || "")
    .trim()
    .toLowerCase();
  const wantsMother =
    kind === "mother" ||
    payload?.companyType === MOTHER ||
    payload?.isMother === true;

  const parentHasQuitus = Boolean(root?.withQuitus);
  const parentModules = await getEnabledModuleKeys(holdingId);
  let modules = payload.modules;
  if (!Array.isArray(modules) || modules.length === 0) {
    modules = parentModules;
  } else {
    const allowed = new Set(parentModules);
    modules = modules.filter((key) => allowed.has(key));
    if (modules.length === 0) modules = parentModules;
  }

  const basePayload = {
    ...payload,
    modules,
    withQuitus: parentHasQuitus,
  };

  // Admin entreprise mère : uniquement des filiales sous elle.
  if (root.companyType === MOTHER) {
    if (wantsMother) {
      const err = new Error(
        "Une entreprise mère ne peut créer que des filiales",
      );
      err.status = 403;
      throw err;
    }
    return createCompany(
      {
        ...basePayload,
        companyType: SUBSIDIARY,
        parentId: holdingId,
      },
      audit,
    );
  }

  if (root.companyType !== HOLDING) {
    const err = new Error(
      "Seul le siège du groupe ou une entreprise mère peut créer des entités",
    );
    err.status = 403;
    throw err;
  }

  // Siège : créer une entreprise mère.
  if (wantsMother) {
    return createCompany(
      {
        ...basePayload,
        companyType: MOTHER,
        parentId: holdingId,
      },
      audit,
    );
  }

  // Siège : filiale rattachée à une mère (GIE ou catalogue SAS / PROPERTIES).
  if (!payload?.motherId && payload?.motherId !== 0) {
    const err = new Error(
      "Choisissez l'entreprise mère à laquelle rattacher cette filiale",
    );
    err.status = 400;
    throw err;
  }
  const mere = await ensureMotherUnderHolding(
    holdingId,
    payload.motherId,
    parentHasQuitus,
  );
  if (!mere || mere.companyType !== MOTHER) {
    const err = new Error("Entreprise mère introuvable pour ce siège");
    err.status = 404;
    throw err;
  }

  const motherModules = await getEnabledModuleKeys(mere.id);
  let filialeModules = modules;
  if (motherModules.length) {
    const allowed = new Set(motherModules);
    filialeModules = modules.filter((key) => allowed.has(key));
    if (filialeModules.length === 0) filialeModules = motherModules;
  }

  return createCompany(
    {
      ...basePayload,
      modules: filialeModules,
      withQuitus: Boolean(mere.withQuitus) || parentHasQuitus,
      companyType: SUBSIDIARY,
      parentId: mere.id,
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
  if (!(await isGroupOperatorCompany(holdingId))) {
    const err = new Error(
      "Seul le siège ou une entreprise mère peut gérer les modules des filiales",
    );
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
  if (!(await isGroupOperatorCompany(holdingId))) {
    const err = new Error(
      "Seul le siège ou une entreprise mère peut gérer ses filiales",
    );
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
  if (!(await isGroupOperatorCompany(holdingId))) {
    const err = new Error(
      "Seul le siège ou une entreprise mère peut supprimer ses filiales",
    );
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
 * Détail d'une société du périmètre opérateur (siège / mère / filiale).
 * Accepte aussi la société de l'opérateur elle-même (ex. fiche du holding).
 */
export async function getSubsidiaryDetail(holdingId, subsidiaryId) {
  if (!(await isGroupOperatorCompany(holdingId))) {
    const err = new Error(
      "Seul le siège ou une entreprise mère peut consulter ses filiales",
    );
    err.status = 403;
    throw err;
  }
  const operatorId = Number(holdingId);
  const targetId = Number(subsidiaryId);
  const inScope =
    operatorId === targetId ||
    (await isSubsidiaryOf(operatorId, targetId));
  if (!inScope) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }

  const company = await getCompanyById(targetId);
  const settings = await getCompanySettings(targetId);
  return {
    ...company,
    country: settings?.country || company?.country || "",
    city: settings?.city || "",
    address: settings?.address || "",
    phone: settings?.phone || "",
    companyPhone: settings?.companyPhone || settings?.phone || "",
    email: settings?.email || "",
    website: settings?.website || "",
    employeeCount: settings?.employeeCount || "",
    taxId: settings?.taxId || "",
    contactRole: settings?.contactRole || "",
    message: settings?.message || "",
    documents: settings?.documents || [],
    logoUrl: settings?.logoUrl || null,
  };
}

/**
 * Met à jour les infos d'une filiale ou de l'entité opératrice elle-même.
 */
export async function updateSubsidiaryProfile(
  holdingId,
  subsidiaryId,
  payload = {},
  audit = {},
) {
  if (!(await isGroupOperatorCompany(holdingId))) {
    const err = new Error(
      "Seul le siège ou une entreprise mère peut modifier ses filiales",
    );
    err.status = 403;
    throw err;
  }

  const operatorId = Number(holdingId);
  const id = Number(subsidiaryId);
  const isSelf = operatorId === id;

  if (!isSelf && !(await isSubsidiaryOf(holdingId, subsidiaryId))) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }

  // Si l'admin modifie sa propre entité (ex. siège), on passe par updateCompanyProfile
  // (le nom légal du siège reste réservé au super-admin).
  if (isSelf) {
    await updateCompanyProfile(id, payload);
    await logActivity({
      type: "company_profile_updated",
      label: "Fiche entreprise mise à jour",
      detail: `Entreprise #${id}`,
      actorId: audit.actorId,
      actorName: audit.actorName,
      ipAddress: audit.ipAddress,
    });
    return getSubsidiaryDetail(holdingId, id);
  }

  const hasKey = (key) => Object.prototype.hasOwnProperty.call(payload || {}, key);
  const name = String(payload.name || "").trim().slice(0, 160);
  if (!name) {
    const err = new Error("Le nom de la filiale est requis");
    err.status = 400;
    throw err;
  }
  const country = String(payload.country || "").trim().slice(0, 120);
  const city = String(payload.city || "").trim().slice(0, 120);
  const address = String(payload.address || "").trim().slice(0, 255);
  const phone = String(payload.phone ?? payload.companyPhone ?? "").trim().slice(0, 60);
  const companyPhone = String(payload.companyPhone ?? payload.phone ?? "").trim().slice(0, 60);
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
    const current = await ensureCompanySettings(db, id);
    const website = hasKey("website")
      ? String(payload.website || "").trim().slice(0, 200)
      : String(current?.website || "").trim();
    // L'effectif déclaré ne change que par une demande validée par l'équipe GIE.
    const employeeCount = String(current?.employeeCount || "").trim();
    const taxId = hasKey("taxId")
      ? String(payload.taxId || "").trim().slice(0, 80)
      : String(current?.taxId || "").trim();
    const contactRole = hasKey("contactRole")
      ? String(payload.contactRole || "").trim().slice(0, 120)
      : String(current?.contactRole || "").trim();
    const message = hasKey("message")
      ? String(payload.message || "").trim().slice(0, 2000)
      : String(current?.message || "").trim();
    const documentsJson = mergeSettingsDocuments(
      current?.documentsJson,
      payload?.documents,
    );

    await db.run(
      `UPDATE company_settings
       SET company_name = ?, country = ?, city = ?, address = ?,
           phone = ?, company_phone = ?, email = ?,
           website = ?, employee_count = ?, tax_id = ?,
           contact_role = ?, message = ?, documents_json = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE company_id = ? OR (company_id IS NULL AND id = ?)`,
      [
        name,
        country,
        city,
        address,
        phone,
        companyPhone,
        email,
        website,
        employeeCount,
        taxId,
        contactRole,
        message,
        documentsJson,
        id,
        id,
      ],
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
