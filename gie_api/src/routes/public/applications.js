import { Router } from "express";
import { createApplication } from "../../services/applicationsService.js";
import { getPlatformSettings } from "../../services/adminPlatformService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

const router = Router();

/**
 * @openapi
 * /api/public/applications:
 *   post:
 *     tags: [Inscription]
 *     summary: Soumettre une demande d'inscription ou de démo
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [companyName, contactName, contactEmail]
 *             properties:
 *               source:
 *                 type: string
 *                 enum: [registration, demo]
 *               companyName: { type: string }
 *               companyType: { type: string, enum: [standalone, holding] }
 *               country: { type: string }
 *               city: { type: string }
 *               address: { type: string }
 *               companyPhone: { type: string }
 *               website: { type: string }
 *               employeeCount: { type: string }
 *               taxId: { type: string }
 *               requestedModules:
 *                 type: array
 *                 items: { type: string }
 *               contactName: { type: string }
 *               contactRole: { type: string }
 *               contactEmail: { type: string }
 *               contactPhone: { type: string }
 *               message: { type: string }
 *     responses:
 *       201:
 *         description: Demande enregistrée
 *       400:
 *         description: Champs invalides
 *       409:
 *         description: Demande déjà en cours, ou compte GIE actif existant, pour cet email
 */
router.post("/", async (req, res) => {
  try {
    const source = req.body?.source === "demo" ? "demo" : "registration";
    if (source === "registration") {
      const settings = await getPlatformSettings();
      if (settings?.extras?.allowPublicRegistration === false) {
        return res.status(403).json({
          code: "REGISTRATION_CLOSED",
          message:
            "Les inscriptions publiques sont temporairement fermées. Contactez le support.",
        });
      }
    }
    const created = await createApplication(
      req.body || {},
      source,
      await auditFromRequest(req),
    );
    return res.status(201).json({
      id: created.id,
      status: created.status,
      withQuitus: created.withQuitus,
      requestedModules: created.requestedModules,
      message:
        source === "demo"
          ? "Votre demande de démonstration a bien été transmise."
          : "Votre dossier a bien été transmis. L'équipe GIE l'examinera.",
    });
  } catch (err) {
    return res
      .status(err.status || 500)
      .json({ message: err.message, ...(err.status && err.code ? { code: err.code } : {}) });
  }
});

export default router;
