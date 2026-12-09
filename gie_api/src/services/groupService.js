import { one, tx } from "../db/client.js";
import {
  createCompany,
  getCompanyById,
  isHoldingCompany,
  isSubsidiaryOf,
  listCompanies,
  updateCompanyStatus,
} from "./companiesService.js";
import { HOLDING, SUBSIDIARY } from "../constants/companyTypes.js";
import { DEFAULT_COMPANY_MODULES } from "../constants/roles.js";
import { listQuitusSocietes } from "./quitusClient.js";
import { suggestMatriculePrefix } from "../utils/matricule.js";
import { nomPays } from "../utils/countryNames.js";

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
           company_id, company_name, country, city, address, phone,
           matricule_prefix, matricule_next_seq
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          companyId,
          name,
          countryLabel,
          city,
          address,
          phone,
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

  return createCompany(
    {
      ...payload,
      companyType: SUBSIDIARY,
      parentId: holdingId,
    },
    audit,
  );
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

export function listHoldings() {
  return listCompanies({ companyType: HOLDING });
}
