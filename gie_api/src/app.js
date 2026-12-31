import express from "express";
import cors from "cors";
import helmet from "helmet";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import swaggerUi from "swagger-ui-express";
import { config } from "./config.js";
import { openApiSpec } from "./docs/swagger.js";
import { TAG_ROLE_MAP } from "./docs/swaggerTags.js";
import { getPermissionsMatrixResponse } from "./docs/permissionsMatrix.js";
import authRoutes from "./routes/auth.js";
import employesRoutes from "./routes/rh/employes.js";
import congesRoutes from "./routes/rh/conges.js";
import entrepriseSettingsRoutes from "./routes/settings/entreprise.js";
import fiscalSettingsRoutes from "./routes/settings/fiscal.js";
import apparenceSettingsRoutes from "./routes/settings/apparence.js";
import organisationSettingsRoutes from "./routes/settings/organisation.js";
import paiementSettingsRoutes from "./routes/settings/paiement.js";
import { rolesRouter as companyRolesRoutes, usersRouter as companyUsersRoutes } from "./routes/settings/team.js";
import adminCompaniesRoutes from "./routes/admin/companies.js";
import adminPlatformRoutes from "./routes/admin/platform.js";
import employeeRoutes from "./routes/employee/index.js";
import accountNotificationsRoutes from "./routes/notifications.js";
import groupRoutes from "./routes/group/index.js";
import paieRoutes from "./routes/rh/paie.js";
import impotsRoutes from "./routes/impots/index.js";
import documentsRoutes from "./routes/rh/documents.js";
import documentsInternesRoutes from "./routes/administrations/documents.js";
import produitsRoutes from "./routes/produits/produits.js";
import fournisseursRoutes from "./routes/produits/fournisseurs.js";
import financesRoutes from "./routes/finances/index.js";
import departementsRoutes from "./routes/rh/departements.js";
import offresRoutes from "./routes/rh/offres.js";
import presencesRoutes from "./routes/rh/presences.js";
import evaluationsRoutes from "./routes/rh/evaluations.js";
import dashboardRoutes from "./routes/dashboard.js";
import facturesRoutes from "./routes/factures/factures.js";
import codesPromoRoutes from "./routes/factures/codesPromo.js";
import notesCreditRoutes from "./routes/factures/notesCredit.js";
import abonnementsRoutes from "./routes/factures/abonnements.js";
import clientsRoutes from "./routes/crm/clients.js";
import clientGroupsRoutes from "./routes/crm/clientGroups.js";
import entrepotsRoutes from "./routes/crm/entrepots.js";
import supportTicketsRoutes from "./routes/crm/supportTickets.js";
import contratsRoutes from "./routes/administrations/contrats.js";
import agendaRoutes from "./routes/administrations/agenda.js";
import projectsRoutes from "./routes/projets/projects.js";
import publicApplicationsRoutes from "./routes/public/applications.js";
import publicPlatformStatusRoutes from "./routes/public/platformStatus.js";
import publicPricingPlansRoutes from "./routes/public/pricingPlans.js";
import publicPaiementRoutes from "./routes/public/paiement.js";
import kppayRoutes from "./routes/paiement/kppay.js";
import adminApplicationsRoutes from "./routes/admin/applications.js";
import adminModuleRequestsRoutes from "./routes/admin/moduleRequests.js";
import exchangeRatesRoutes from "./routes/exchangeRates.js";
import demoResetRoutes from "./routes/demoReset.js";
import quitusComptabiliteRoutes from "./routes/quitus/comptabilite.js";
import quitusIngestRoutes from "./routes/internal/quitusIngest.js";
import { apiLimiter, publicFormLimiter } from "./middleware/rateLimits.js";
import { errorHandler, maskServerErrors } from "./middleware/errorHandling.js";
import { enforcePlatformMaintenance } from "./middleware/platformMaintenance.js";
import { requireCsrfHeader } from "./utils/session.js";

// Routes qui reçoivent des fichiers en base64 (5 × 5 Mo ≈ 34 Mo encodés).
const UPLOAD_ROUTES = [
  "/api/contrats",
  "/api/rh/documents",
  "/api/administrations/documents",
  "/api/rh/employes",
  "/api/rh/conges",
  "/api/employee/conges",
  "/api/clients",
  "/api/client-groups",
  "/api/admin/companies/:id/factures-recues/import",
  // Logo entreprise en data URL (base64) — au-delà de la limite JSON standard.
  "/api/settings/entreprise/profile",
  // KYC filiale / mère (PDF/images en data URL).
  "/api/group/subsidiaries",
  "/api/admin/companies",
];
const UPLOAD_BODY_LIMIT = "40mb";
const DEFAULT_BODY_LIMIT = "3mb";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const docsAssetsDir = path.join(__dirname, "docs");

function mountApiDocs(app) {
  app.get("/api/openapi.json", (_req, res) => {
    res.json(openApiSpec);
  });

  app.get("/api/permissions/matrix", (_req, res) => {
    res.json(getPermissionsMatrixResponse());
  });

  app.get("/api/docs/swagger-custom.css", (_req, res) => {
    res.type("text/css");
    res.sendFile(path.join(docsAssetsDir, "swagger-custom.css"));
  });

  app.get("/api/docs/swagger-custom.js", (_req, res) => {
    res.type("application/javascript");
    const template = fs.readFileSync(
      path.join(docsAssetsDir, "swagger-custom.js"),
      "utf8",
    );
    const injected = template.replace(
      /const TAG_ROLE_MAP = \/\*GIE_TAG_ROLE_MAP\*\/[\s\S]*?;/,
      `const TAG_ROLE_MAP = /*GIE_TAG_ROLE_MAP*/ ${JSON.stringify(TAG_ROLE_MAP)};`,
    );
    res.send(injected);
  });

  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec, {
      customSiteTitle: "GIE API — Documentation",
      customCss: "/* GIE swagger overrides */",
      customCssUrl: "/api/docs/swagger-custom.css",
      customJs: "/api/docs/swagger-custom.js",
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        docExpansion: "none",
        filter: true,
        operationsSorter: "alpha",
      },
    }),
  );
}

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(
    helmet({
      // API JSON + Swagger UI (scripts inline) : CSP gérée côté front / Nginx.
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
    }),
  );
  app.use(maskServerErrors);
  app.use(UPLOAD_ROUTES, express.json({ limit: UPLOAD_BODY_LIMIT }));
  app.use(
    express.json({
      limit: DEFAULT_BODY_LIMIT,
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use("/api", apiLimiter);
  app.use("/api", requireCsrfHeader);
  app.use("/api", enforcePlatformMaintenance);

  app.get("/", (_req, res) => {
    if (config.enableApiDocs) return res.redirect("/api/docs");
    return res.json({ status: "ok" });
  });

  if (config.enableApiDocs) {
    mountApiDocs(app);
  }

  /**
   * @openapi
   * /api/health:
   *   get:
   *     tags: [Santé]
   *     summary: Santé de l'API
   *     description: Vérifie que le serveur répond.
   *     responses:
   *       200:
   *         description: API disponible
   *         content:
   *           application/json:
   *             example:
   *               status: ok
   */
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Reseed démo : jamais monté en production (NODE_ENV=production).
  if (!config.isProduction) {
    app.use("/api/demo", demoResetRoutes);
  }

  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/public/applications", publicFormLimiter, publicApplicationsRoutes);
  app.use("/api/public/platform-status", publicPlatformStatusRoutes);
  app.use("/api/public/pricing-plans", publicPricingPlansRoutes);
  app.use("/api/public", publicPaiementRoutes);
  app.use("/api/paiement/kppay", kppayRoutes);
  app.use("/api/admin/companies", adminCompaniesRoutes);
  app.use("/api/admin/applications", adminApplicationsRoutes);
  app.use("/api/admin/module-requests", adminModuleRequestsRoutes);
  // Pont Quitus → file Demandes GIE (secret partagé, pas de cookie session).
  app.use("/api/internal/quitus", quitusIngestRoutes);
  app.use("/api/admin/platform", adminPlatformRoutes);
  app.use("/api/group", groupRoutes);
  app.use("/api/employee", employeeRoutes);
  app.use("/api/notifications", accountNotificationsRoutes);
  app.use("/api/rh/employes", employesRoutes);
  app.use("/api/rh/conges", congesRoutes);
  app.use("/api/rh/paie", paieRoutes);
  app.use("/api/impots", impotsRoutes);
  app.use("/api/rh/documents", documentsRoutes);
  app.use("/api/administrations/documents", documentsInternesRoutes);
  app.use("/api/rh/departements", departementsRoutes);
  app.use("/api/rh/offres", offresRoutes);
  app.use("/api/rh/presences", presencesRoutes);
  app.use("/api/rh/evaluations", evaluationsRoutes);
  app.use("/api/settings/entreprise", entrepriseSettingsRoutes);
  app.use("/api/settings/fiscal", fiscalSettingsRoutes);
  app.use("/api/settings/apparence", apparenceSettingsRoutes);
  app.use("/api/settings/organisation", organisationSettingsRoutes);
  app.use("/api/settings/paiement", paiementSettingsRoutes);
  app.use("/api/settings/roles", companyRolesRoutes);
  app.use("/api/settings/users", companyUsersRoutes);
  app.use("/api/exchange-rates", exchangeRatesRoutes);
  app.use("/api/factures/codes-promo", codesPromoRoutes);
  app.use("/api/factures/notes-credit", notesCreditRoutes);
  app.use("/api/factures/abonnements", abonnementsRoutes);
  app.use("/api/factures", facturesRoutes);
  app.use("/api/produits", produitsRoutes);
  app.use("/api/fournisseurs", fournisseursRoutes);
  app.use("/api/finances", financesRoutes);
  app.use("/api/clients", clientsRoutes);
  app.use("/api/client-groups", clientGroupsRoutes);
  app.use("/api/entrepots", entrepotsRoutes);
  app.use("/api/support-tickets", supportTicketsRoutes);
  app.use("/api/contrats", contratsRoutes);
  app.use("/api/agenda", agendaRoutes);
  // Alias FR (sidebar CRM)
  app.use("/api/tickets-assistance", supportTicketsRoutes);
  app.use("/api/projects", projectsRoutes);
  app.use("/api/projets", projectsRoutes);
  // Pont lecture seule vers Quitus (compte technique côté serveur).
  app.use("/api/quitus", quitusComptabiliteRoutes);

  app.use((_req, res) => {
    res.status(404).json({ message: "Route introuvable" });
  });
  app.use(errorHandler);

  return app;
}
