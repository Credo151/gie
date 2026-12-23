import { assertCompanyActive } from "../../services/companiesService.js";

/**
 * Résout l'entreprise d'un employé uniquement depuis son jeton JWT
 * (ignore tout en-tête `x-company-id` ou paramètre `?companyId`).
 */
export async function resolveEmployeeCompanyId(req, res) {
  try {
    const companyId = Number(req.user?.companyId);
    if (!companyId || Number.isNaN(companyId)) {
      res.status(403).json({ message: "Entreprise non associée au compte" });
      return null;
    }
    await assertCompanyActive(companyId);
    return companyId;
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
    return null;
  }
}

export async function resolveEmployeeContext(req, res) {
  const companyId = await resolveEmployeeCompanyId(req, res);
  if (companyId == null) return null;
  const employeeId = Number(req.user?.employeeId);
  if (!employeeId || Number.isNaN(employeeId)) {
    res.status(403).json({ message: "Fiche employé non liée au compte" });
    return null;
  }
  return { companyId, employeeId };
}
