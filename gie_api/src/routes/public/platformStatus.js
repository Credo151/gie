import { Router } from "express";
import { getPlatformSettings } from "../../services/adminPlatformService.js";

const router = Router();

/**
 * @openapi
 * /api/public/platform-status:
 *   get:
 *     tags: [Inscription]
 *     summary: Statut public de la plateforme (inscription / maintenance)
 *     responses:
 *       200:
 *         description: Drapeaux publics
 */
router.get("/", async (_req, res) => {
  try {
    const settings = await getPlatformSettings();
    return res.json({
      platformName: settings.platformName,
      supportEmail: settings.supportEmail,
      allowPublicRegistration: settings.extras?.allowPublicRegistration !== false,
      maintenanceMode: Boolean(settings.extras?.maintenanceMode),
      maintenanceMessage: settings.extras?.maintenanceMessage || "",
      locale: settings.extras?.locale || "fr-FR",
      defaultCurrency: settings.extras?.defaultCurrency || "XOF",
    });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
