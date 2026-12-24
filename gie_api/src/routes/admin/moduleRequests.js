import { Router } from "express";
import {
  authenticate,
  requirePlatformStaff,
  requireSuperAdmin,
} from "../../middleware/auth.js";
import {
  approuverDemandeModules,
  listerDemandesModulesEnAttente,
  refuserDemandeModules,
} from "../../services/moduleRequestsService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

const router = Router();

router.use(authenticate, requirePlatformStaff);

/** Demandes de modules en attente (filtrables par entreprise : ?companyId=). */
router.get("/", async (req, res) => {
  try {
    return res.json(await listerDemandesModulesEnAttente(req.query.companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/:id/approve", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(
      await approuverDemandeModules(req.params.id, await auditFromRequest(req), req.body?.note),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/:id/reject", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(
      await refuserDemandeModules(req.params.id, req.body?.motif, await auditFromRequest(req)),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
