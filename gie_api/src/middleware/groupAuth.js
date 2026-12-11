import { isHoldingAdmin } from "../utils/companyScope.js";

export async function requireHoldingAdmin(req, res, next) {
  if (!(await isHoldingAdmin(req.user))) {
    return res.status(403).json({
      message:
        "Accès réservé aux administrateurs du siège groupe ou d'une entreprise mère",
    });
  }
  return next();
}
