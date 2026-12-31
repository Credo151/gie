import { isHoldingAdmin, isSiegeAdmin } from "../utils/companyScope.js";
import { getAppointmentByUserId } from "../services/groupAppointmentService.js";

export async function requireHoldingAdmin(req, res, next) {
  if (!(await isHoldingAdmin(req.user))) {
    return res.status(403).json({
      message:
        "Accès réservé aux administrateurs du siège groupe ou d'une entreprise mère",
    });
  }
  return next();
}

/** Modifier, suspendre ou supprimer une autre entité du groupe. */
export async function requireSiegeAdmin(req, res, next) {
  if (!(await isSiegeAdmin(req.user))) {
    return res.status(403).json({
      message: "Seul l'administrateur du siège peut modifier ou suspendre une entreprise du groupe",
    });
  }
  return next();
}

/** Vue groupe : admin du siège ou de la mère, ou compte nommé avec un périmètre. */
export async function requireGroupViewer(req, res, next) {
  if (await isHoldingAdmin(req.user)) return next();
  const appointment = await getAppointmentByUserId(req.user?.sub);
  if (appointment?.groupView) return next();
  return res.status(403).json({
    message: "Accès réservé aux administrateurs du groupe ou aux personnes nommées",
  });
}
