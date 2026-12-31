import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { one, run } from "../db/client.js";
import { config } from "../config.js";
import {
  assertCompanyActive,
  companyHasQuitus,
  getCompanyQuitusLink,
  getCompanyRecord,
  getEnabledModuleKeys,
  hasGroupView,
  isSubsidiaryOf,
} from "../services/companiesService.js";
import {
  ACCESS_NONE,
  ACCESS_WRITE,
  COMPANY_USER,
  EMPLOYEE,
  PLATFORM_ADMIN_MODULE_KEYS,
  PLATFORM_FULL_ACCESS_ROLES,
  PLATFORM_STAFF_ROLES,
} from "../constants/roles.js";
import {
  checkSubsidiaryAdminEmailToken,
  confirmEmailChange,
  confirmSubsidiaryAdminEmailAndPassword,
  requestEmailChange,
} from "../services/accountEmailService.js";
import {
  getPlatformSettings,
  getUserPermissionsMap,
} from "../services/adminPlatformService.js";
import { getCompanyUserAccess } from "../services/companyTeamService.js";
import { getEmployeeAdminAccess } from "../services/employeeAccessService.js";
import { enrichUserWithCompanyType, isHoldingAdmin } from "../utils/companyScope.js";
import {
  IMPERSONATION_EXPIRES_IN,
  IMPERSONATION_MAX_AGE_MS,
} from "../utils/impersonation.js";
import { assertCanImpersonateUser } from "../services/groupAppointmentService.js";
import {
  loginAccountLimiter,
  loginIpLimiter,
  passwordChangeLimiter,
  passwordResetLimiter,
} from "../middleware/rateLimits.js";
import {
  checkPasswordResetToken,
  requestPasswordReset,
  resetPassword,
  verifyPasswordResetCode,
} from "../services/passwordResetService.js";
import { authenticate } from "../middleware/auth.js";
import {
  PASSWORD_MIN_LENGTH,
  checkPasswordStrength,
} from "../utils/password.js";
import { clearSessionCookie, setSessionCookie } from "../utils/session.js";
import { logActivity } from "../services/activityService.js";
import { verifyPasswordSetupToken } from "../utils/passwordSetupToken.js";

const router = Router();

// Compare même si l'identifiant est inconnu : temps de réponse identique.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("gie-timing-equalizer", 10);

/**
 * @param {object} row ligne `users`
 * @param {object|null} [imp] revendication `imp` du jeton (session « connecté en tant que »)
 */
async function buildUserResponse(row, imp = null) {
  const enriched = await enrichUserWithCompanyType(row);
  const response = {
    id: String(enriched.id),
    username: enriched.username,
    email: enriched.email,
    role: enriched.role,
    fullName: enriched.full_name,
    status: enriched.status || "active",
    mustChangePassword: imp ? false : Boolean(enriched.must_change_password),
    ...(imp
      ? {
          impersonation: {
            readOnly: true,
            byId: String(imp.by),
            byName: imp.byName || "",
            byEmail: imp.byEmail || "",
          },
        }
      : {}),
    ...(enriched.company_id != null ? { companyId: enriched.company_id } : {}),
    ...(enriched.employee_id != null ? { employeeId: enriched.employee_id } : {}),
    ...(enriched.company_type
      ? { companyType: enriched.company_type }
      : {}),
    ...(enriched.company_name ? { companyName: enriched.company_name } : {}),
    ...(enriched.parent_name ? { parentCompanyName: enriched.parent_name } : {}),
    ...(enriched.parent_id != null ? { parentId: enriched.parent_id } : {}),
  };

  if (PLATFORM_STAFF_ROLES.includes(enriched.role)) {
    if (PLATFORM_FULL_ACCESS_ROLES.includes(enriched.role)) {
      response.permissions = Object.fromEntries(
        PLATFORM_ADMIN_MODULE_KEYS.map((k) => [k, ACCESS_WRITE]),
      );
    } else {
      response.permissions = await getUserPermissionsMap(enriched.id);
    }
  }

  if (enriched.company_id != null) {
    response.modules = await getEnabledModuleKeys(enriched.company_id);
    response.hasGroupView = await hasGroupView(enriched.company_id);
    response.withQuitus = await companyHasQuitus(enriched.company_id);
    const quitus = await getCompanyQuitusLink(enriched.company_id);
    response.quitusSocieteId = quitus.societeId;
  }

  if (enriched.role === COMPANY_USER) {
    const access = await getCompanyUserAccess(enriched.id);
    response.companyRole = access.roleId
      ? { id: access.roleId, name: access.roleName, description: access.roleDescription }
      : access.appointment
        ? { id: null, name: access.roleName, description: "" }
        : null;
    response.companyPermissions = access.permissions;
    response.companyActions = access.actions;
    response.companyGrants = access.grants || {};
    response.modules = (response.modules || []).filter(
      (key) => access.permissions[key] && access.permissions[key] !== ACCESS_NONE,
    );
    response.appointment = access.appointment || null;
    response.hasGroupView = Boolean(access.appointment?.groupView);
  }

  if (enriched.role === EMPLOYEE) {
    const access = await getEmployeeAdminAccess(enriched.id);
    response.companyPermissions = access.permissions;
    response.companyActions = access.actions;
    response.companyGrants = {};
    response.modules = (response.modules || []).filter(
      (key) => access.permissions[key] && access.permissions[key] !== ACCESS_NONE,
    );
  }

  return response;
}

async function signToken(userRow, { imp = null, expiresIn = config.jwtExpiresIn } = {}) {
  const enriched = await enrichUserWithCompanyType(userRow);
  return jwt.sign(
    {
      sub: String(enriched.id),
      username: enriched.username,
      role: enriched.role,
      companyId: enriched.company_id ?? null,
      employeeId: enriched.employee_id ?? null,
      companyType: enriched.company_type ?? null,
      parentId: enriched.parent_id ?? null,
      tv: Number(enriched.token_version || 0),
      ...(imp ? { imp } : {}),
    },
    config.jwtSecret,
    { algorithm: config.jwtAlgorithm, expiresIn },
  );
}

/** Ouvre la session : cookie HttpOnly (+ jeton dans le JSON hors production). */
async function sendSession(res, userRow, extra = {}) {
  const token = await signToken(userRow);
  setSessionCookie(res, token);
  return res.json({
    ...extra,
    user: await buildUserResponse(userRow),
    ...(config.exposeTokenInBody ? { token } : {}),
  });
}

function findUserById(id) {
  return one("SELECT * FROM users WHERE id = ?", [Number(id)]);
}

function findUserByEmail(email) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return null;
  return one(`SELECT * FROM users WHERE lower(email) = ?`, [normalized]);
}

/** @deprecated alias — la connexion se fait uniquement par e-mail. */
function findUserByLogin(login) {
  return findUserByEmail(login);
}

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Authentification]
 *     summary: Connexion (e-mail + mot de passe)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [password]
 *             properties:
 *               email: { type: string, example: admin@gie-platform.com }
 *               username: { type: string, description: "Alias historique — traité comme e-mail" }
 *               password: { type: string, example: admin123 }
 *     responses:
 *       200:
 *         description: JWT et profil utilisateur
 *       401:
 *         description: E-mail ou mot de passe incorrect
 *       429:
 *         description: Trop de tentatives échouées
 */
router.post("/login", loginIpLimiter, loginAccountLimiter, async (req, res) => {
  const { email, username, password } = req.body || {};
  const loginEmail = String(email || username || "")
    .trim()
    .toLowerCase();

  if (!loginEmail || !password) {
    return res.status(400).json({ message: "E-mail et mot de passe requis" });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail)) {
    return res.status(400).json({ message: "Adresse e-mail invalide" });
  }

  const userRow = await findUserByEmail(loginEmail);
  const passwordOk = bcrypt.compareSync(
    String(password),
    userRow?.password_hash || DUMMY_PASSWORD_HASH,
  );
  if (!userRow || !passwordOk) {
    return res.status(401).json({ message: "E-mail ou mot de passe incorrect" });
  }

  if ((userRow.status || "active") === "disabled") {
    return res.status(403).json({ message: "Ce compte est désactivé" });
  }

  if (!PLATFORM_STAFF_ROLES.includes(userRow.role) && userRow.company_id) {
    try {
      await assertCompanyActive(userRow.company_id);
    } catch (err) {
      if (err.status === 404) {
        return res.status(401).json({
          message: "Compte introuvable",
          code: "ACCOUNT_NOT_FOUND",
        });
      }
      return res.status(err.status || 403).json({ message: err.message });
    }
  }

  return sendSession(res, userRow);
});

/**
 * @openapi
 * /api/auth/login-email:
 *   post:
 *     tags: [Authentification]
 *     summary: Connexion par e-mail sans mot de passe (dev uniquement, ENABLE_LOGIN_EMAIL=true)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200:
 *         description: JWT et profil utilisateur
 *       401:
 *         description: E-mail inconnu
 *       404:
 *         description: Fonctionnalité désactivée
 */
router.post("/login-email", loginIpLimiter, loginAccountLimiter, async (req, res) => {
  if (!config.enableLoginEmail || config.isProduction) {
    return res.status(404).json({ message: "Route introuvable" });
  }

  const { email } = req.body || {};
  const normalized = String(email || "").trim().toLowerCase();

  if (!normalized) {
    return res.status(400).json({ message: "Email invalide" });
  }

  const userRow = await findUserByLogin(normalized);
  if (!userRow) {
    return res.status(401).json({ message: "Email inconnu" });
  }

  if ((userRow.status || "active") === "disabled") {
    return res.status(403).json({ message: "Ce compte est désactivé" });
  }

  if (!PLATFORM_STAFF_ROLES.includes(userRow.role) && userRow.company_id) {
    try {
      await assertCompanyActive(userRow.company_id);
    } catch (err) {
      if (err.status === 404) {
        return res.status(401).json({
          message: "Compte introuvable",
          code: "ACCOUNT_NOT_FOUND",
        });
      }
      return res.status(err.status || 403).json({ message: err.message });
    }
  }

  return sendSession(res, userRow, { message: "Connexion email acceptée" });
});

/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     tags: [Authentification]
 *     summary: Profil de la session en cours (cookie HttpOnly)
 *     responses:
 *       200:
 *         description: Utilisateur connecté
 *       401:
 *         description: Pas de session valide
 */
router.get("/me", authenticate, async (req, res) => {
  const userRow = await findUserById(req.user.sub);
  if (!userRow) {
    return res.status(401).json({ message: "Session invalide ou expirée" });
  }
  return res.json({ user: await buildUserResponse(userRow, req.user.imp || null) });
});

/**
 * @openapi
 * /api/auth/logout:
 *   post:
 *     tags: [Authentification]
 *     summary: Déconnexion (supprime le cookie de session)
 *     responses:
 *       200:
 *         description: Session fermée
 */
router.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});

/**
 * @openapi
 * /api/auth/impersonate/companies/{companyId}:
 *   post:
 *     tags: [Authentification]
 *     summary: Se connecter en tant que l'admin d'une filiale (lecture seule)
 *     description: >
 *       Réservé à l'admin du siège / de l'entreprise mère. Ouvre pendant 1 h une
 *       session en lecture seule sur le compte admin de la filiale ciblée, même
 *       si elle est suspendue. Aucune modification n'est possible.
 *     parameters:
 *       - in: path
 *         name: companyId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Session de consultation ouverte
 *       403:
 *         description: Entreprise hors du groupe ou droits insuffisants
 *       404:
 *         description: Entreprise ou compte admin introuvable
 */
router.post("/impersonate/companies/:companyId", authenticate, async (req, res) => {
  if (req.user.imp) {
    return res.status(403).json({
      message: "Revenez d'abord à votre compte avant de consulter une autre entreprise",
    });
  }
  if (!(await isHoldingAdmin(req.user))) {
    return res.status(403).json({
      message:
        "Accès réservé aux administrateurs du siège groupe ou d'une entreprise mère",
    });
  }

  const targetCompanyId = Number(req.params.companyId);
  if (!Number.isInteger(targetCompanyId) || targetCompanyId <= 0) {
    return res.status(400).json({ message: "Identifiant d'entreprise invalide" });
  }
  if (targetCompanyId === Number(req.user.companyId)) {
    return res.status(400).json({ message: "Vous êtes déjà connecté à cette entreprise" });
  }
  if (!(await isSubsidiaryOf(req.user.companyId, targetCompanyId))) {
    return res.status(403).json({ message: "Cette entreprise ne fait pas partie de votre groupe" });
  }

  const company = await getCompanyRecord(targetCompanyId);
  if (!company || company.deleted_at) {
    return res.status(404).json({ message: "Entreprise introuvable" });
  }

  // Compte admin principal de l'entreprise : le plus ancien compte admin actif.
  const target = await one(
    `SELECT * FROM users
     WHERE company_id = ? AND role IN ('company_admin', 'admin')
       AND COALESCE(status, 'active') != 'disabled'
     ORDER BY id ASC LIMIT 1`,
    [targetCompanyId],
  );
  if (!target) {
    return res.status(404).json({
      message: "Cette entreprise n'a pas de compte administrateur actif",
    });
  }

  const admin = await findUserById(req.user.sub);
  if (!admin) {
    return res.status(401).json({ message: "Session invalide ou expirée" });
  }

  const imp = {
    by: admin.id,
    byName: admin.full_name || admin.username,
    byEmail: admin.email || "",
    tv: Number(admin.token_version || 0),
  };
  const token = await signToken(target, { imp, expiresIn: IMPERSONATION_EXPIRES_IN });
  setSessionCookie(res, token, IMPERSONATION_MAX_AGE_MS);

  await logActivity({
    type: "impersonation_started",
    label: "Connexion en tant que (lecture seule)",
    detail: `${imp.byName} → ${company.name} (${target.email || target.username})`,
    actorId: admin.id,
    actorName: imp.byName,
    ipAddress: req.ip,
  });

  return res.json({
    user: await buildUserResponse(target, imp),
    ...(config.exposeTokenInBody ? { token } : {}),
  });
});

/**
 * @openapi
 * /api/auth/impersonate/users/{userId}:
 *   post:
 *     tags: [Authentification]
 *     summary: Se connecter en tant qu'un utilisateur (lecture seule)
 *     description: >
 *       Ouvre pendant 1 h une session en lecture seule sur le compte ciblé.
 *       Le siège consulte les grands postes, un directeur les responsables de
 *       son périmètre, l'admin d'entreprise les gestionnaires de son entreprise.
 */
router.post("/impersonate/users/:userId", authenticate, async (req, res) => {
  if (req.user.imp) {
    return res.status(403).json({
      message: "Revenez d'abord à votre compte avant de consulter un autre utilisateur",
    });
  }
  try {
    await assertCanImpersonateUser(req.user, req.params.userId);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }

  const target = await findUserById(req.params.userId);
  if (!target) return res.status(404).json({ message: "Utilisateur introuvable" });

  const admin = await findUserById(req.user.sub);
  if (!admin) return res.status(401).json({ message: "Session invalide ou expirée" });

  const imp = {
    by: admin.id,
    byName: admin.full_name || admin.username,
    byEmail: admin.email || "",
    tv: Number(admin.token_version || 0),
  };
  const token = await signToken(target, { imp, expiresIn: IMPERSONATION_EXPIRES_IN });
  setSessionCookie(res, token, IMPERSONATION_MAX_AGE_MS);

  await logActivity({
    type: "impersonation_started",
    label: "Connexion en tant que (lecture seule)",
    detail: `${imp.byName} → ${target.full_name || target.username} (${target.email || target.username})`,
    actorId: admin.id,
    actorName: imp.byName,
    ipAddress: req.ip,
  });

  return res.json({
    user: await buildUserResponse(target, imp),
    ...(config.exposeTokenInBody ? { token } : {}),
  });
});

/**
 * @openapi
 * /api/auth/impersonate/stop:
 *   post:
 *     tags: [Authentification]
 *     summary: Revenir à son propre compte après une consultation « connecté en tant que »
 *     responses:
 *       200:
 *         description: Session de l'admin d'origine rouverte
 *       400:
 *         description: La session en cours n'est pas une consultation
 */
router.post("/impersonate/stop", authenticate, async (req, res) => {
  const imp = req.user.imp;
  if (!imp) {
    return res.status(400).json({ message: "Aucune consultation en cours" });
  }
  const admin = await findUserById(imp.by);
  if (!admin || (admin.status || "active") === "disabled") {
    clearSessionCookie(res);
    return res.status(401).json({ message: "Session invalide ou expirée" });
  }

  const target = await findUserById(req.user.sub);
  await logActivity({
    type: "impersonation_stopped",
    label: "Fin de la connexion en tant que",
    detail: `${imp.byName || admin.username} ← ${target?.email || target?.username || req.user.sub}`,
    actorId: admin.id,
    actorName: imp.byName || admin.full_name || admin.username,
    ipAddress: req.ip,
  });

  return sendSession(res, admin);
});

/**
 * @openapi
 * /api/auth/change-password:
 *   post:
 *     tags: [Authentification]
 *     summary: Changer son mot de passe (obligatoire à la 1re connexion)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword, confirmPassword]
 *             properties:
 *               currentPassword: { type: string }
 *               newPassword: { type: string }
 *               confirmPassword: { type: string }
 *     responses:
 *       200:
 *         description: Mot de passe changé, nouvelle session ouverte
 *       400:
 *         description: Mot de passe actuel incorrect ou nouveau mot de passe refusé
 *       429:
 *         description: Trop de tentatives
 */
/**
 * @openapi
 * /api/auth/set-password:
 *   post:
 *     tags: [Authentification]
 *     summary: Définir le mot de passe via le lien e-mail (sans connexion préalable)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, newPassword, confirmPassword]
 *             properties:
 *               token: { type: string }
 *               newPassword: { type: string }
 *               confirmPassword: { type: string }
 *     responses:
 *       200:
 *         description: Mot de passe défini, session ouverte
 *       400:
 *         description: Lien invalide ou mot de passe refusé
 */
router.post("/set-password", passwordChangeLimiter, async (req, res) => {
  const { token, newPassword, confirmPassword } = req.body || {};
  if (!token || !newPassword || !confirmPassword) {
    return res.status(400).json({ message: "Tous les champs sont requis" });
  }

  let payload;
  try {
    payload = verifyPasswordSetupToken(token);
  } catch (err) {
    return res.status(err.status || 400).json({
      code: err.code || "INVALID_SETUP_TOKEN",
      message: err.message || "Lien invalide",
    });
  }

  const userRow = await findUserById(payload.sub);
  if (!userRow || (userRow.status || "active") === "disabled") {
    return res.status(400).json({ message: "Compte introuvable ou désactivé" });
  }

  const email = String(userRow.email || "")
    .trim()
    .toLowerCase();
  if (payload.email && email && payload.email !== email) {
    return res.status(400).json({ message: "Lien invalide pour ce compte" });
  }
  if (Number(userRow.token_version || 0) !== Number(payload.tv || 0)) {
    return res.status(400).json({
      code: "SETUP_TOKEN_USED",
      message:
        "Ce lien a déjà été utilisé ou n'est plus valide. Connectez-vous ou demandez un nouvel e-mail d'accès.",
    });
  }
  if (!userRow.must_change_password) {
    return res.status(400).json({
      message: "Le mot de passe est déjà défini. Connectez-vous avec vos identifiants.",
    });
  }
  if (String(newPassword) !== String(confirmPassword)) {
    return res
      .status(400)
      .json({ message: "La confirmation ne correspond pas au nouveau mot de passe" });
  }
  if (bcrypt.compareSync(String(newPassword), userRow.password_hash)) {
    return res.status(400).json({
      message: "Le nouveau mot de passe doit être différent du mot de passe temporaire",
    });
  }

  let requireStrong = true;
  try {
    const settings = await getPlatformSettings();
    requireStrong = settings?.extras?.requireStrongPasswords !== false;
  } catch {
    requireStrong = true;
  }
  if (requireStrong) {
    const weakness = checkPasswordStrength(newPassword, {
      username: userRow.username,
      email: userRow.email,
    });
    if (weakness) {
      return res.status(400).json({ message: weakness });
    }
  } else if (String(newPassword).length < PASSWORD_MIN_LENGTH) {
    return res.status(400).json({
      message: `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`,
    });
  }

  await run(
    `UPDATE users SET
       password_hash = ?,
       must_change_password = 0,
       token_version = COALESCE(token_version, 0) + 1,
       password_changed_at = CURRENT_TIMESTAMP,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [bcrypt.hashSync(String(newPassword), 10), userRow.id],
  );

  await logActivity({
    type: "password_set_from_invite",
    label: "Mot de passe défini (lien e-mail)",
    detail: userRow.email || userRow.username,
    actorId: userRow.id,
    actorName: userRow.full_name || userRow.username,
    ipAddress: req.ip,
  });

  return sendSession(res, await findUserById(userRow.id), {
    message: "Mot de passe défini avec succès",
  });
});

function sendResetError(res, err, fallback) {
  return res.status(err.status || 500).json({
    ...(err.code ? { code: err.code } : {}),
    message: err.status ? err.message : fallback,
  });
}

/** Mot de passe oublié — réponse identique que le compte existe ou non. */
router.post("/forgot-password", passwordResetLimiter, async (req, res) => {
  try {
    await requestPasswordReset(req.body?.email, { ipAddress: req.ip });
    return res.json({
      ok: true,
      message:
        "Si cette adresse e-mail est associée à un compte, vous recevrez un code de vérification à 4 chiffres.",
    });
  } catch (err) {
    return sendResetError(res, err, "Impossible d'envoyer le code");
  }
});

router.post("/forgot-password/verify-code", passwordResetLimiter, async (req, res) => {
  try {
    return res.json(await verifyPasswordResetCode(req.body?.email, req.body?.code));
  } catch (err) {
    return sendResetError(res, err, "Impossible de vérifier le code");
  }
});

router.post("/forgot-password/check-token", passwordResetLimiter, async (req, res) => {
  try {
    return res.json({ ok: true, ...(await checkPasswordResetToken(req.body?.token)) });
  } catch (err) {
    return sendResetError(res, err, "Lien invalide");
  }
});

router.post("/forgot-password/reset", passwordResetLimiter, async (req, res) => {
  try {
    const { email } = await resetPassword(
      {
        token: req.body?.token,
        newPassword: req.body?.newPassword,
        confirmPassword: req.body?.confirmPassword,
      },
      { ipAddress: req.ip },
    );
    clearSessionCookie(res);
    return res.json({
      ok: true,
      email,
      message: "Mot de passe réinitialisé. Connectez-vous avec votre nouveau mot de passe.",
    });
  } catch (err) {
    return sendResetError(res, err, "Impossible de réinitialiser le mot de passe");
  }
});

router.post("/change-password", authenticate, passwordChangeLimiter, async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body || {};
  const userRow = await findUserById(req.user.sub);
  if (!userRow) {
    return res.status(401).json({ message: "Session invalide ou expirée" });
  }

  if (!currentPassword || !newPassword || !confirmPassword) {
    return res.status(400).json({ message: "Tous les champs sont requis" });
  }
  if (!bcrypt.compareSync(String(currentPassword), userRow.password_hash)) {
    res.locals.wrongCurrentPassword = true;
    const forced = Boolean(userRow.must_change_password);
    return res.status(400).json({
      code: "INVALID_CURRENT_PASSWORD",
      message: forced
        ? "Le mot de passe temporaire est incorrect. Recopiez exactement celui communiqué par le super-admin (sensible à la casse)."
        : "Le mot de passe actuel est incorrect",
    });
  }
  if (String(newPassword) !== String(confirmPassword)) {
    return res
      .status(400)
      .json({ message: "La confirmation ne correspond pas au nouveau mot de passe" });
  }
  if (String(newPassword) === String(currentPassword)) {
    return res
      .status(400)
      .json({ message: "Le nouveau mot de passe doit être différent de l'actuel" });
  }
  let requireStrong = true;
  try {
    const settings = await getPlatformSettings();
    requireStrong = settings?.extras?.requireStrongPasswords !== false;
  } catch {
    requireStrong = true;
  }
  if (requireStrong) {
    const weakness = checkPasswordStrength(newPassword, {
      username: userRow.username,
      email: userRow.email,
    });
    if (weakness) {
      return res.status(400).json({ message: weakness });
    }
  } else if (String(newPassword).length < PASSWORD_MIN_LENGTH) {
    return res.status(400).json({
      message: `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`,
    });
  }

  await run(
    `UPDATE users SET
       password_hash = ?,
       must_change_password = 0,
       token_version = COALESCE(token_version, 0) + 1,
       password_changed_at = CURRENT_TIMESTAMP,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [bcrypt.hashSync(String(newPassword), 10), userRow.id],
  );

  await logActivity({
    type: "password_changed",
    label: "Mot de passe modifié",
    detail: userRow.email || userRow.username,
    actorId: userRow.id,
    actorName: userRow.full_name || userRow.username,
    ipAddress: req.ip,
  });

  // Les autres sessions de ce compte sont invalidées (token_version) ; celle-ci est renouvelée.
  return sendSession(res, await findUserById(userRow.id), {
    message: "Mot de passe modifié avec succès",
  });
});

/**
 * Demande de changement d'e-mail (tous les rôles). Rien n'est modifié tant que
 * la nouvelle adresse n'est pas confirmée : un lien part vers cette adresse et
 * une alerte vers l'ancienne. La session courante reste valide.
 */
router.post("/change-email", authenticate, passwordChangeLimiter, async (req, res) => {
  try {
    const userRow = await findUserById(req.user.sub);
    if (!userRow) {
      return res.status(401).json({ message: "Session invalide ou expirée" });
    }
    if (userRow.company_id != null) {
      await assertCompanyActive(userRow.company_id);
    }

    const result = await requestEmailChange(userRow, {
      currentPassword: req.body?.currentPassword,
      newEmail: req.body?.newEmail,
      confirmEmail: req.body?.confirmEmail,
    });

    await logActivity({
      type: "email_change_requested",
      label: "Changement d'e-mail demandé",
      detail: `${userRow.email} → ${result.pendingEmail}`,
      actorId: userRow.id,
      actorName: userRow.full_name || userRow.username,
      ipAddress: req.ip,
    });

    return res.json({
      ...result,
      message: `Un e-mail de confirmation a été envoyé à ${result.pendingEmail}. Le changement sera appliqué après confirmation.`,
    });
  } catch (err) {
    if (err.code === "INVALID_CURRENT_PASSWORD") {
      res.locals.wrongCurrentPassword = true;
    }
    return res.status(err.status || 500).json({
      ...(err.code ? { code: err.code } : {}),
      message: err.message || "Impossible de changer l'e-mail",
    });
  }
});

/**
 * Confirmation du changement d'e-mail via le lien reçu sur la nouvelle adresse
 * (public : le jeton signé fait foi). Toutes les sessions du compte sont
 * révoquées ; l'utilisateur se reconnecte avec sa nouvelle adresse.
 */
router.post("/confirm-email", passwordChangeLimiter, async (req, res) => {
  const token = String(req.body?.token || "").trim();
  if (!token) {
    return res.status(400).json({ message: "Lien invalide" });
  }
  try {
    const { email } = await confirmEmailChange(token, { ipAddress: req.ip });
    clearSessionCookie(res);
    return res.json({
      ok: true,
      email,
      message: "Adresse e-mail confirmée. Connectez-vous avec votre nouvelle adresse.",
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      ...(err.code ? { code: err.code } : {}),
      message: err.message || "Impossible de confirmer l'e-mail",
    });
  }
});

/**
 * Vérification du lien de confirmation du nouveau login administrateur d'une filiale
 * (initié par l'entreprise parente), sans consommer le jeton.
 */
router.get("/confirm-admin-email", passwordChangeLimiter, async (req, res) => {
  const token = String(req.query?.token || "").trim();
  if (!token) {
    return res.status(400).json({ message: "Lien invalide" });
  }
  try {
    const info = await checkSubsidiaryAdminEmailToken(token);
    return res.json({ ok: true, ...info });
  } catch (err) {
    return res.status(err.status || 500).json({
      ...(err.code ? { code: err.code } : {}),
      message: err.message || "Lien invalide ou expiré",
    });
  }
});

/**
 * Confirme la nouvelle adresse e-mail du login administrateur de la filiale
 * et définit son nouveau mot de passe en une seule étape.
 */
router.post("/confirm-admin-email", passwordChangeLimiter, async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const newPassword = req.body?.newPassword;
  const confirmPassword = req.body?.confirmPassword;
  if (!token) {
    return res.status(400).json({ message: "Lien invalide" });
  }
  try {
    const { email, userId } = await confirmSubsidiaryAdminEmailAndPassword(
      { token, newPassword, confirmPassword },
      { ipAddress: req.ip },
    );
    return res.json({
      ok: true,
      email,
      userId: String(userId),
      message:
        "Adresse e-mail confirmée et mot de passe enregistré. Vous pouvez maintenant vous connecter.",
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      ...(err.code ? { code: err.code } : {}),
      message: err.message || "Impossible de confirmer l'accès",
    });
  }
});

export default router;
