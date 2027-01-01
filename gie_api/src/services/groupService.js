import { many, one, run, tx } from "../db/client.js";
import {
  companyHasQuitus,
  countCompanyDescendants,
  createCompany,
  deleteCompany,
  getCompanyById,
  getCompanyQuitusLink,
  getEnabledModuleKeys,
  isGroupOperatorCompany,
  isHoldingCompany,
  isSubsidiaryOf,
  listCompanies,
  resendCompanyCredentials,
  updateCompanyModules,
  updateCompanyQuitusOffer,
  updateCompanyStatus,
} from "./companiesService.js";
import { HOLDING, MOTHER, SUBSIDIARY } from "../constants/companyTypes.js";
import {
  COMPANY_ADMIN_ROLES,
  DEFAULT_COMPANY_MODULES,
  sanitizeModulesForOffer,
} from "../constants/roles.js";
import { logActivity } from "./activityService.js";
import { requestSubsidiaryAdminEmailChange } from "./accountEmailService.js";
import { countEmployees, getEmployeeUsage } from "./headcountService.js";
import { compactTelephone, emailDisponibleQuitus } from "./quitusClient.js";
import { transmettreDemandeQuitus } from "./quitusTiersSync.js";
import {
  allocateMatriculePrefix,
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
    quitusArchivedAt: m.quitusArchivedAt || null,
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
    const prefix = await allocateMatriculePrefix(db, {
      name: targetName,
      companyType: MOTHER,
      country: "",
    });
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

export async function aggregateSubsidiaryStats(subsidiaryIds) {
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

const QUITUS_DEMANDE_KIND = "demande_quitus";

/** Demande en file d'attente (Quitus injoignable) pour une entité, sinon null. */
async function lireDemandeQuitusEnFile(companyId) {
  const row = await one(
    `SELECT attempts, last_error, updated_at FROM quitus_outbox
     WHERE company_id = ? AND kind = ?
     ORDER BY id DESC LIMIT 1`,
    [Number(companyId), QUITUS_DEMANDE_KIND],
  );
  if (!row) return null;
  return {
    attempts: Number(row.attempts) || 0,
    lastError: row.last_error || "",
    updatedAt: row.updated_at || null,
  };
}

/**
 * Demande à Quitus de créer la société d'une mère / filiale sous la société de son parent.
 * Le siège étant déjà validé par Quitus, la demande est marquée `autoApprove`.
 * Ne lève jamais d'erreur : le résultat décrit ce qui s'est passé.
 */
export async function demanderQuitusPourEntite(companyId, audit = {}) {
  try {
    const company = await getCompanyById(companyId);
    if (!company) return { etat: "introuvable" };
    if (company.companyType !== MOTHER && company.companyType !== SUBSIDIARY) {
      return { etat: "non_concerne" };
    }
    if (company.quitusArchivedAt) return { etat: "supprimee_cote_quitus" };
    if (!company.withQuitus) return { etat: "sans_quitus" };
    if (company.quitusSocieteId) {
      return { etat: "deja_relie", quitusSocieteId: company.quitusSocieteId };
    }

    const parent = company.parentId ? await getCompanyById(company.parentId) : null;
    if (!parent) return { etat: "parent_introuvable" };
    const parentLink = await getCompanyQuitusLink(parent.id);
    if (!parentLink.societeId) {
      // Relancée automatiquement quand le parent sera relié à Quitus.
      return { etat: "parent_non_relie" };
    }

    const groupeId =
      parent.companyType === HOLDING ? parent.id : parent.parentId || parent.id;
    const groupeLink =
      groupeId === parent.id ? parentLink : await getCompanyQuitusLink(groupeId);

    const settings = await getCompanySettings(company.id);
    const admin = await findCompanyPrimaryAdmin(company.id);

    const demande = {
      gieCompanyId: String(company.id),
      companyName: company.name,
      companyType: company.companyType,
      country: settings?.country || company.country || "",
      city: settings?.city || "",
      companyPhone: compactTelephone(settings?.companyPhone || settings?.phone),
      contactPhone: compactTelephone(settings?.phone),
      taxId: settings?.taxId || "",
      contactName: admin?.full_name || company.name,
      contactEmail: String(admin?.email || settings?.email || "")
        .trim()
        .toLowerCase(),
      gieModules: await getEnabledModuleKeys(company.id),
      parentGieCompanyId: String(parent.id),
      parentQuitusSocieteId: String(parentLink.societeId),
      groupeGieCompanyId: String(groupeId),
      groupeQuitusSocieteId: String(groupeLink?.societeId || ""),
      autoApprove: true,
    };

    const result = await transmettreDemandeQuitus(company.id, demande);

    await logActivity({
      type: "subsidiary_quitus_requested",
      label: "Demande Quitus envoyée pour une entité du groupe",
      detail: `${company.name} → société Quitus parente ${parentLink.societeId} (${result.etat})`,
      actorId: audit.actorId,
      actorName: audit.actorName,
      ipAddress: audit.ipAddress,
    });

    return result;
  } catch (err) {
    return { etat: "erreur", message: err.message || "Demande Quitus impossible" };
  }
}

/**
 * Demande d'approbation à Quitus pour un siège ou une entreprise autonome.
 * Sans `autoApprove` : Quitus la place dans sa file, comme après une inscription approuvée.
 * Mère / filiale : passe par la demande rattachée au parent.
 * Ne lève jamais d'erreur : le résultat décrit ce qui s'est passé.
 */
export async function demanderQuitusPourEntreprise(companyId, audit = {}) {
  try {
    const company = await getCompanyById(companyId);
    if (!company) return { etat: "introuvable" };
    if (company.companyType === MOTHER || company.companyType === SUBSIDIARY) {
      return await demanderQuitusPourEntite(companyId, audit);
    }
    if (!company.withQuitus) return { etat: "sans_quitus" };
    if (company.quitusSocieteId) {
      return { etat: "deja_relie", quitusSocieteId: company.quitusSocieteId };
    }

    const settings = await getCompanySettings(company.id);
    const admin = await findCompanyPrimaryAdmin(company.id);
    const result = await transmettreDemandeQuitus(company.id, {
      gieCompanyId: String(company.id),
      companyName: company.name,
      companyType: company.companyType || "",
      country: settings?.country || company.country || "",
      city: settings?.city || "",
      companyPhone: compactTelephone(settings?.companyPhone || settings?.phone),
      contactPhone: compactTelephone(settings?.phone),
      taxId: settings?.taxId || "",
      contactName: admin?.full_name || company.name,
      contactEmail: String(admin?.email || settings?.email || "")
        .trim()
        .toLowerCase(),
      gieModules: await getEnabledModuleKeys(company.id),
    });

    await logActivity({
      type: "company_quitus_requested",
      label: "Demande d'approbation Quitus",
      detail: `${company.name} (${result.etat})`,
      actorId: audit.actorId,
      actorName: audit.actorName,
      ipAddress: audit.ipAddress,
    });

    return result;
  } catch (err) {
    return { etat: "erreur", message: err.message || "Demande Quitus impossible" };
  }
}

/**
 * Création par le super-admin GIE. Avec l'offre « GIE + Quitus », Quitus reçoit la demande
 * d'approbation. Quitus injoignable ne bloque pas la création : la demande part en file.
 */
export async function createCompanyByPlatform(payload = {}, audit = {}) {
  const adminEmail = String(payload.adminEmail || "").trim().toLowerCase();
  if (payload.withQuitus && adminEmail && (await emailDisponibleQuitus(adminEmail)) === false) {
    const err = new Error(
      "Cet e-mail a déjà un compte ou une demande en cours dans Quitus : utilisez une autre adresse.",
    );
    err.status = 409;
    err.code = "QUITUS_EMAIL_TAKEN";
    throw err;
  }

  const result = await createCompany(payload, audit);
  result.quitusDemande = await demanderQuitusPourEntreprise(result.company.id, audit);
  return result;
}

/**
 * Fiche super-admin : (r)envoie à Quitus la demande de création de la société.
 * Une demande déjà reçue n'est pas doublée : Quitus répond `deja_connue`.
 */
export async function relancerDemandeQuitusPlateforme(companyId, audit = {}) {
  const company = await getCompanyById(companyId);
  if (!company) {
    const err = new Error("Entreprise introuvable");
    err.status = 404;
    throw err;
  }
  if (!company.withQuitus) {
    const err = new Error("Activez d'abord l'offre GIE + Quitus pour cette entreprise.");
    err.status = 409;
    throw err;
  }
  const quitusDemande = await demanderQuitusPourEntreprise(company.id, audit);
  return { ...(await getCompanyById(company.id)), quitusDemande };
}

/** Offre Quitus changée par l'équipe GIE : l'activer envoie aussi la demande à Quitus. */
export async function changerOffreQuitusPlateforme(companyId, withQuitus, audit = {}) {
  const updated = await updateCompanyQuitusOffer(companyId, withQuitus, audit);
  return withQuitus ? relancerDemandeQuitusPlateforme(companyId, audit) : updated;
}

/**
 * Renvoie l'e-mail d'accès de l'administrateur d'une mère ou filiale du groupe
 * (tant qu'il n'a pas défini son mot de passe). Le mot de passe n'est jamais transmis.
 */
export async function resendSubsidiaryCredentials(holdingId, subsidiaryId, audit = {}) {
  if (!(await isGroupOperatorCompany(holdingId))) {
    const err = new Error("Seul le siège ou une entreprise mère peut gérer ses filiales");
    err.status = 403;
    throw err;
  }
  if (!(await isSubsidiaryOf(holdingId, subsidiaryId))) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }
  const { email, emailSent, emailSimulated, emailError } = await resendCompanyCredentials(
    subsidiaryId,
    {},
    audit,
  );
  return { email, emailSent, emailSimulated, emailError };
}

/** Mères et filiales du groupe (filiales directes du siège + filiales des mères). */
async function listGroupEntities(holdingId) {
  const mothers = await listCompanies({ parentId: holdingId, companyType: MOTHER });
  const directSubs = await listCompanies({
    parentId: holdingId,
    companyType: SUBSIDIARY,
  });
  const nestedSubs = [];
  for (const mere of mothers) {
    nestedSubs.push(
      ...(await listCompanies({ parentId: mere.id, companyType: SUBSIDIARY })),
    );
  }
  return { mothers, subsidiaries: [...directSubs, ...nestedSubs] };
}

/**
 * Envoie une demande Quitus pour les enfants directs d'une entité qui vient d'être reliée
 * (siège → mères + filiales directes ; mère → ses filiales).
 */
export async function demanderQuitusPourEnfants(parentId, audit = {}) {
  const children = [
    ...(await listCompanies({ parentId, companyType: MOTHER })),
    ...(await listCompanies({ parentId, companyType: SUBSIDIARY })),
  ];
  const results = [];
  for (const child of children) {
    if (!child.withQuitus || child.quitusSocieteId) continue;
    results.push({
      companyId: child.id,
      ...(await demanderQuitusPourEntite(child.id, audit)),
    });
  }
  return results;
}

/**
 * Rattrapage : demande Quitus pour toutes les mères / filiales du groupe
 * avec l'offre Quitus mais sans société Quitus. Les mères passent avant leurs filiales.
 */
export async function demanderQuitusPourGroupe(holdingId, audit = {}) {
  const { mothers, subsidiaries } = await listGroupEntities(holdingId);
  const results = [];
  for (const entite of [...mothers, ...subsidiaries]) {
    if (!entite.withQuitus || entite.quitusSocieteId) continue;
    results.push({
      companyId: entite.id,
      name: entite.name,
      ...(await demanderQuitusPourEntite(entite.id, audit)),
    });
  }
  return {
    total: results.length,
    envoyees: results.filter((r) =>
      ["envoyee", "creee", "deja_connue"].includes(r.etat),
    ).length,
    enFile: results.filter((r) => r.etat === "file_attente").length,
    enAttenteParent: results.filter((r) => r.etat === "parent_non_relie").length,
    erreurs: results.filter((r) => r.etat === "erreur").length,
    results,
  };
}

/**
 * Relance manuelle depuis la fiche d'une entité (siège ou mère opérateur).
 * `reactiver` : entité dont la société a été supprimée côté Quitus → l'offre Quitus est
 * rétablie (modules inclus compris) puis une nouvelle demande est envoyée.
 */
export async function requestSubsidiaryQuitus(
  holdingId,
  subsidiaryId,
  audit = {},
  { reactiver = false } = {},
) {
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
  const entite = await getCompanyById(subsidiaryId);
  if (entite?.quitusArchivedAt) {
    if (!reactiver) {
      return {
        etat: "supprimee_cote_quitus",
        quitusDemandeEnFile: null,
      };
    }
    if (!(await companyHasQuitus(holdingId))) {
      const err = new Error(
        "Réactivation impossible : votre entreprise n'a pas l'offre Quitus",
      );
      err.status = 422;
      throw err;
    }
    await updateCompanyQuitusOffer(subsidiaryId, true, audit, {
      propagateToSubsidiaries: false,
    });
    await logActivity({
      type: "subsidiary_quitus_reactivated",
      label: "Offre Quitus réactivée après suppression côté Quitus",
      detail: entite.name,
      actorId: audit.actorId,
      actorName: audit.actorName,
      ipAddress: audit.ipAddress,
    });
  }
  const result = await demanderQuitusPourEntite(subsidiaryId, audit);
  return {
    ...result,
    quitusDemandeEnFile: await lireDemandeQuitusEnFile(subsidiaryId),
  };
}

/**
 * Création depuis le siège ou une entreprise mère, puis demande Quitus automatique
 * (le siège étant déjà validé côté Quitus).
 */
export async function createSubsidiaryForHolding(holdingId, payload, audit = {}) {
  const result = await creerEntiteGroupe(holdingId, payload, audit);
  if (result?.company?.id) {
    result.quitusDemande = await demanderQuitusPourEntite(result.company.id, audit);
  }
  return result;
}

/**
 * - siège + kind=mother → crée une entreprise mère
 * - siège + kind=subsidiary → filiale d'une mère (motherId requis) ou du siège (attachTo=group)
 * - mère → filiale rattachée à elle-même
 */
async function creerEntiteGroupe(holdingId, payload, audit = {}) {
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
  if (parentHasQuitus) {
    const adminEmail = String(payload?.adminEmail || "").trim().toLowerCase();
    if (adminEmail) {
      const disponible = await emailDisponibleQuitus(adminEmail);
      if (disponible === false) {
        const err = new Error(
          "Cet e-mail a déjà un compte Quitus : choisissez un autre e-mail.",
        );
        err.status = 422;
        throw err;
      }
      if (disponible === null) {
        const err = new Error(
          "Quitus est injoignable : la création n'a pas été effectuée. Réessayez plus tard.",
        );
        err.status = 503;
        throw err;
      }
    }
  }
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

  // Siège : filiale rattachée directement au groupe (sans entreprise mère).
  const attachTo = String(payload?.attachTo || "").trim().toLowerCase();
  if (attachTo === "group") {
    return createCompany(
      {
        ...basePayload,
        companyType: SUBSIDIARY,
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
  const { mothers, subsidiaries: groupSubsidiaries } =
    await listGroupEntities(holdingId);
  const subsidiaries = [...mothers, ...groupSubsidiaries];

  const results = [];
  for (const sub of subsidiaries) {
    // Société supprimée côté Quitus : reste sans Quitus tant que le siège ne la réactive pas.
    const offreQuitus = parentHasQuitus && !sub.quitusArchivedAt;
    const subHasQuitus = Boolean(sub.withQuitus);
    if (offreQuitus !== subHasQuitus) {
      await updateCompanyQuitusOffer(sub.id, offreQuitus, audit, {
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
    if (offreQuitus) {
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

  const quitus = parentHasQuitus
    ? await demanderQuitusPourGroupe(holdingId, audit)
    : null;

  return { synced: results.length, subsidiaries: results, quitus };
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
  const cascade = Math.max(0, (result.deletedIds?.length || 1) - 1);

  await logActivity({
    type: "subsidiary_deleted",
    label: "Filiale supprimée",
    detail:
      (company?.name || `#${subsidiaryId}`) +
      (cascade ? ` + ${cascade} entité(s) rattachée(s)` : ""),
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return result;
}

export async function getSubsidiaryDeletionImpact(holdingId, subsidiaryId) {
  if (!(await isSubsidiaryOf(holdingId, subsidiaryId))) {
    const err = new Error("Filiale introuvable pour ce siège");
    err.status = 404;
    throw err;
  }
  return { descendants: await countCompanyDescendants(subsidiaryId) };
}

async function findCompanyPrimaryAdmin(companyId) {
  const placeholders = COMPANY_ADMIN_ROLES.map(() => "?").join(", ");
  return one(
    `SELECT * FROM users
     WHERE company_id = ? AND role IN (${placeholders})
     ORDER BY CASE WHEN COALESCE(status, 'active') = 'active' THEN 0 ELSE 1 END, id ASC
     LIMIT 1`,
    [Number(companyId), ...COMPANY_ADMIN_ROLES],
  );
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

  const [company, settings, adminUser, quitusDemandeEnFile] = await Promise.all([
    getCompanyById(targetId),
    getCompanySettings(targetId),
    findCompanyPrimaryAdmin(targetId),
    lireDemandeQuitusEnFile(targetId),
  ]);
  return {
    ...company,
    country: settings?.country || company?.country || "",
    city: settings?.city || "",
    address: settings?.address || "",
    phone: settings?.phone || "",
    companyPhone: settings?.companyPhone || settings?.phone || "",
    email: settings?.email || "",
    adminEmail: String(adminUser?.email || "").trim().toLowerCase(),
    adminLoginLocked: Boolean(adminUser && !adminUser.must_change_password),
    website: settings?.website || "",
    employeeCount: settings?.employeeCount || "",
    taxId: settings?.taxId || "",
    contactRole: settings?.contactRole || "",
    message: settings?.message || "",
    documents: settings?.documents || [],
    logoUrl: settings?.logoUrl || null,
    quitusDemandeEnFile,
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

  // Seul le parent (!isSelf) peut déclencher le changement du login admin de la filiale.
  // Validation + envoi de l'e-mail AVANT l'écriture SQL pour ne rien enregistrer à moitié en cas d'erreur.
  let adminEmailChange = null;
  if (hasKey("adminEmail")) {
    const adminUser = await findCompanyPrimaryAdmin(id);
    const currentAdminEmail = String(adminUser?.email || "")
      .trim()
      .toLowerCase();
    const nextAdminEmail = String(payload.adminEmail || "")
      .trim()
      .toLowerCase();

    if (currentAdminEmail && !nextAdminEmail) {
      const err = new Error(
        "L'e-mail de connexion administrateur ne peut pas être vide",
      );
      err.status = 400;
      throw err;
    }
    if (nextAdminEmail && nextAdminEmail !== currentAdminEmail) {
      if (!adminUser) {
        const err = new Error(
          "Aucun compte administrateur trouvé pour cette entité",
        );
        err.status = 404;
        throw err;
      }
      if (!adminUser.must_change_password) {
        const err = new Error(
          "Le login d'un compte administrateur déjà en service ne peut plus être modifié",
        );
        err.status = 409;
        throw err;
      }
      const parentCompany = await getCompanyById(operatorId);
      adminEmailChange = await requestSubsidiaryAdminEmailChange({
        adminUser,
        companyName: name,
        parentName: parentCompany?.name || "",
        newEmail: nextAdminEmail,
      });
    }
  }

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

  if (adminEmailChange) {
    await logActivity({
      type: "subsidiary_admin_email_change_requested",
      label: "Changement du login administrateur demandé par le parent",
      detail: `${name} → ${adminEmailChange.pendingEmail}`,
      actorId: audit.actorId,
      actorName: audit.actorName,
      ipAddress: audit.ipAddress,
    });
  }

  const detail = await getSubsidiaryDetail(holdingId, id);
  return adminEmailChange ? { ...detail, adminEmailChange } : detail;
}

export function listHoldings() {
  return listCompanies({ companyType: HOLDING });
}
