import path from "path";
import { fileURLToPath } from "url";
import swaggerJsdoc from "swagger-jsdoc";
import {
  SWAGGER_TAG_DEFINITIONS,
  SWAGGER_TAG_GROUPS,
} from "./swaggerTags.js";
import {
  buildPermissionsMatrixMarkdown,
  getPermissionsMatrixResponse,
} from "./permissionsMatrix.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const baseSpec = swaggerJsdoc({
  definition: {
    openapi: "3.0.3",
    info: {
      title: "GIE API",
      version: "1.0.0",
      description:
        "Documentation REST — **3 niveaux** : rôle → module → endpoint.\n\n" +
        "### Comptes seed\n" +
        "| Portail | Login | Mot de passe |\n" +
        "|---|---|---|\n" +
        "| SUPER-ADMIN | `admin.gie@k-polygone.fr` | *(mot de passe seed)* |\n" +
        "| RH | `admin` | `admin123` |\n" +
        "| EMPLOYÉ | `employe` | `employe123` |\n\n" +
        "1. `POST /api/auth/login` → JWT\n" +
        "2. **Authorize** → `Bearer <token>`\n" +
        "3. Déplier le **rôle**, puis le **module**\n\n" +
        "### Matrice globale des permissions\n\n" +
        buildPermissionsMatrixMarkdown() +
        "\n\nJSON : [`GET /api/permissions/matrix`](/api/permissions/matrix)",
    },
    servers: [{ url: "/", description: "Serveur courant" }],
    tags: SWAGGER_TAG_DEFINITIONS,
    "x-tagGroups": SWAGGER_TAG_GROUPS,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "JWT obtenu via `/api/auth/login`.",
        },
      },
      responses: {
        Unauthorized: {
          description: "Token manquant, invalide ou expiré",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorMessage" },
            },
          },
        },
      },
      schemas: {
        ErrorMessage: {
          type: "object",
          required: ["message"],
          properties: { message: { type: "string" } },
        },
        User: {
          type: "object",
          required: ["id", "username", "email", "role", "fullName"],
          properties: {
            id: { type: "string", example: "1" },
            username: { type: "string", example: "admin" },
            email: {
              type: "string",
              format: "email",
              example: "admin@gie.local",
            },
            role: {
              type: "string",
              enum: [
                "super_admin",
                "company_admin",
                "admin",
                "rh_manager",
                "employee",
              ],
            },
            fullName: { type: "string", example: "Administrateur GIE" },
            companyId: {
              type: "integer",
              description: "Entreprise (absent pour super_admin)",
              example: 1,
            },
            employeeId: {
              type: "integer",
              description: "Présent uniquement pour un compte employé",
              example: 2,
            },
          },
        },
        Employe: {
          type: "object",
          required: ["id", "matricule", "fullName"],
          properties: {
            id: { type: "integer", example: 2 },
            matricule: { type: "string", example: "EMP-321876" },
            fullName: { type: "string", example: "Jeanne Dubois" },
            poste: { type: "string", nullable: true, example: "UX Designer" },
            departement: {
              type: "string",
              nullable: true,
              example: "Marketing",
            },
            contrat: { type: "string", nullable: true, example: "CDD" },
            statut: { type: "string", nullable: true, example: "Actif" },
            avatarUrl: { type: "string", nullable: true },
            formData: {
              type: "object",
              nullable: true,
              additionalProperties: true,
            },
          },
        },
        EmployeInput: {
          type: "object",
          required: ["fullName"],
          properties: {
            fullName: { type: "string" },
            matricule: { type: "string" },
            poste: { type: "string" },
            departement: { type: "string" },
            contrat: { type: "string" },
            statut: { type: "string" },
            formData: { type: "object", additionalProperties: true },
          },
        },
        Conge: {
          type: "object",
          required: ["id", "reference", "employeId", "typeConge", "nbJours", "statut"],
          properties: {
            id: { type: "integer" },
            reference: { type: "string" },
            employeId: { type: "integer" },
            fullName: { type: "string" },
            typeConge: { type: "string" },
            nbJours: { type: "integer" },
            statut: { type: "string" },
            dateDebut: { type: "string" },
            dateFin: { type: "string" },
            motif: { type: "string" },
            deduireCongeAnnuel: { type: "boolean" },
          },
        },
        CongeInput: {
          type: "object",
          required: ["typeConge", "nbJours"],
          properties: {
            employeId: { type: "integer" },
            fullName: { type: "string" },
            departement: { type: "string" },
            typeConge: { type: "string" },
            dateDebut: { type: "string" },
            dateFin: { type: "string" },
            dateDebutLabel: { type: "string" },
            dateFinLabel: { type: "string" },
            nbJours: { type: "integer" },
            motif: { type: "string" },
            statut: { type: "string" },
            reference: { type: "string" },
            deduireCongeAnnuel: {
              type: "boolean",
              description: "Imputer sur le congé annuel (types déductibles, ex. Permission)",
            },
          },
        },
      },
    },
  },
  apis: [
    path.join(__dirname, "../app.js"),
    path.join(__dirname, "../routes/**/*.js"),
  ],
});

export const openApiSpec = {
  ...baseSpec,
  tags: SWAGGER_TAG_DEFINITIONS,
  "x-tagGroups": SWAGGER_TAG_GROUPS,
};
