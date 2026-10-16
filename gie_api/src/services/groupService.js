import { one } from "../db/client.js";
import {
  createCompany,
  getCompanyById,
  isHoldingCompany,
  isSubsidiaryOf,
  listCompanies,
  updateCompanyStatus,
} from "./companiesService.js";
import { HOLDING, SUBSIDIARY } from "../constants/companyTypes.js";

export async function getGroupOverview(holdingId) {
  const holding = await getCompanyById(holdingId);
  if (!holding || holding.companyType !== HOLDING) {
    const err = new Error("Siège (holding) introuvable");
    err.status = 404;
    throw err;
  }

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
