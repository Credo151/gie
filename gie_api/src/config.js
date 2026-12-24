import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const isProduction = process.env.NODE_ENV === "production";

const WEAK_JWT_SECRETS = new Set([
  "gie-dev-secret-change-me",
  "change-me-in-production",
  "secret",
  "changeme",
]);
const MIN_JWT_SECRET_LENGTH = 32;

function readBoolean(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === "") return fallback;
  return raw === "true" || raw === "1";
}

function resolveJwtSecret() {
  const secret = process.env.JWT_SECRET || "";
  const isWeak =
    secret.length < MIN_JWT_SECRET_LENGTH || WEAK_JWT_SECRETS.has(secret);

  if (isWeak && isProduction) {
    throw new Error(
      `JWT_SECRET absent ou trop faible (minimum ${MIN_JWT_SECRET_LENGTH} caractères). ` +
        "Générer : openssl rand -hex 32",
    );
  }
  if (isWeak) {
    console.warn(
      "[config] JWT_SECRET faible — acceptable en local uniquement (refusé si NODE_ENV=production).",
    );
  }
  return secret || "gie-dev-secret-change-me";
}

/** "8h", "30m", "7d", "3600" (secondes) → millisecondes. */
function durationToMs(raw) {
  const value = String(raw || "").trim();
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const match = /^(\d+)\s*([smhd])$/i.exec(value);
  if (!match) return 8 * 60 * 60 * 1000;
  const unit = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[match[2].toLowerCase()];
  return Number(match[1]) * unit;
}

function resolveSameSite(raw) {
  const value = String(raw || "lax").toLowerCase();
  return ["lax", "strict", "none"].includes(value) ? value : "lax";
}

function parseOrigins(raw) {
  return String(raw || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export const config = {
  isProduction,
  port: Number(process.env.PORT) || 3002,
  jwtSecret: resolveJwtSecret(),
  jwtAlgorithm: "HS256",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "8h",
  sessionCookie: {
    name: "gie_session",
    maxAgeMs: durationToMs(process.env.JWT_EXPIRES_IN || "8h"),
    secure: readBoolean("COOKIE_SECURE", isProduction),
    sameSite: resolveSameSite(process.env.COOKIE_SAMESITE),
    domain: process.env.COOKIE_DOMAIN || undefined,
  },
  // Jeton aussi renvoyé dans le JSON de /login (Swagger, scripts) — jamais en production.
  exposeTokenInBody: !isProduction && readBoolean("AUTH_TOKEN_IN_BODY", true),
  corsOrigins: parseOrigins(
    process.env.CORS_ORIGIN ||
      "http://localhost:5173,http://127.0.0.1:5173",
  ),
  enableApiDocs: readBoolean("ENABLE_API_DOCS", !isProduction),
  enableLoginEmail: readBoolean("ENABLE_LOGIN_EMAIL", false),
  loginRateLimit: {
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 3,
  },
  appPublicUrl: process.env.APP_PUBLIC_URL || "http://localhost:5173",
  // Mail : Resend (recommandé, même stack que Quitus) ou SMTP classique.
  mail: {
    provider: String(process.env.MAIL_PROVIDER || "").trim().toLowerCase(),
    resendApiKey: String(process.env.RESEND_API_KEY || "").trim(),
    from:
      String(process.env.MAIL_FROM || process.env.SMTP_FROM || "").trim() ||
      "GIE <noreply@gie-platform.com>",
    /** Délai entre l'accusé de réception et l'e-mail d'accès (création SA). */
    credentialsDelayMs: Math.max(
      0,
      Number(process.env.MAIL_CREDENTIALS_DELAY_MS) || 1 * 60 * 1000,
    ),
  },
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || "noreply@gie-platform.com",
  },
  databasePath:
    process.env.DATABASE_PATH ||
    path.join(__dirname, "..", "data", "gie.sqlite"),
  databaseUrl: process.env.DATABASE_URL || "",
  employesJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "employes.json",
  ),
  congesJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "conges.json",
  ),
  documentsJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "documents-rh.json",
  ),
  departementsJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "departements.json",
  ),
  offresJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "offres-emploi.json",
  ),
  presencesJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "presences.json",
  ),
  evaluationsJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "evaluations.json",
  ),
  facturesJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "factures.json",
  ),
  facturesDetailJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "factures-detail.json",
  ),
  codesPromoJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "codes-promo.json",
  ),
  clientsJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "clients.json",
  ),
  projetsJsonPath: path.join(
    __dirname,
    "..",
    "..",
    "gie_platform",
    "public",
    "data",
    "projets.json",
  ),
  // --- Intégration Quitus ---
  // Le serveur GIE lit Quitus avec un compte technique.
  // Le chef GIE n'utilise jamais ces identifiants dans le navigateur.
  quitus: {
    apiUrl: String(process.env.QUITUS_API_URL || "").replace(/\/+$/, ""),
    email: process.env.QUITUS_EMAIL || "",
    password: process.env.QUITUS_PASSWORD || "",
  },
  /** Secret partagé Quitus ↔ GIE (header X-Gie-Quitus-Ingest-Secret), dans les deux sens. */
  quitusIngestSecret: String(process.env.QUITUS_INGEST_SECRET || "").trim(),
  /**
   * Secret HMAC-SHA256 partagé avec la passerelle (header X-Kppay-Signature sur le corps brut).
   * Sans lui, le webhook est fermé : les paiements hébergés restent en attente de validation manuelle.
   */
  kppayWebhookSecret: String(process.env.KPPAY_WEBHOOK_SECRET || "").trim(),
};
