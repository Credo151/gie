// Service d'authentification — mock JSON ou API backend

import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { ALL_MODULE_KEYS, LOGIN, LOGIN_DEMO } from "../constants/routes";
import { IS_LOCAL_API } from "./dataConfig";
import { resolveUserModules } from "../constants/sidebarModules";
import { clearCompanyScopedCaches } from "./sessionCleanup";

const LOGIN_SOURCE_KEY = "authLoginSource";
const LOGIN_SOURCE_DEMO = "demo";
const LOGIN_SOURCE_PRODUCTION = "production";

/** Profil mock super-admin — le mot de passe vient de VITE_MOCK_SUPER_ADMIN_PASSWORD (local only). */
const SUPER_ADMIN_CREDENTIALS = {
  username: "admin.gie",
  email: "admin.gie@k-polygone.fr",
  user: {
    id: "0",
    username: "admin.gie",
    email: "admin.gie@k-polygone.fr",
    role: "super_admin",
    fullName: "Super Administrateur GIE",
  },
};

const DEFAULT_CREDENTIALS = {
  username: "admin",
  password: "admin123",
  email: "admin@gie-platform.com",
};

const EMPLOYEE_CREDENTIALS = {
  username: "employe",
  password: "employe123",
  email: "jeanne@gmail.com",
  user: {
    id: "2",
    username: "employe",
    email: "jeanne@gmail.com",
    role: "employee",
    fullName: "Jeanne Dubois",
    employeeId: 2,
    companyId: 1,
  },
};

const USER_KEY = "user";
// Ancien stockage du jeton (avant les cookies HttpOnly) : purgé s'il traîne encore.
const LEGACY_TOKEN_KEYS = ["authToken", "tempToken"];

const sessionListeners = new Set();

function notifySessionChange() {
  sessionListeners.forEach((listener) => listener());
}

/**
 * Seul le profil (nom, rôle, modules) est gardé côté navigateur pour l'affichage.
 * La session elle-même est un cookie HttpOnly posé par l'API ; les droits sont
 * revérifiés côté serveur à chaque requête.
 */
function storeSession(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  LEGACY_TOKEN_KEYS.forEach((key) => localStorage.removeItem(key));
  notifySessionChange();
  return { user };
}

async function readError(response, fallback) {
  const error = await response.json().catch(() => ({ message: fallback }));
  return new Error(error.message || fallback);
}

async function postPublic(path, body, fallback) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await readError(response, fallback);
  return response.json();
}

function matchEmployeeLogin(email, password) {
  const login = String(email || "").trim().toLowerCase();
  const pwd = String(password || "");
  return login === EMPLOYEE_CREDENTIALS.email &&
    pwd === EMPLOYEE_CREDENTIALS.password
    ? EMPLOYEE_CREDENTIALS.user
    : null;
}

function matchSuperAdminLogin(email, password) {
  // Jamais de mot de passe super-admin en dur : uniquement variable locale non commitée.
  const expected = String(import.meta.env.VITE_MOCK_SUPER_ADMIN_PASSWORD || "");
  if (!expected) return null;

  const login = String(email || "").trim().toLowerCase();
  const pwd = String(password || "");
  return login === SUPER_ADMIN_CREDENTIALS.email && pwd === expected
    ? SUPER_ADMIN_CREDENTIALS.user
    : null;
}

function mockCompanyAdminLogin() {
  return storeSession({
    id: "1",
    username: "admin",
    email: DEFAULT_CREDENTIALS.email,
    role: "company_admin",
    companyId: 1,
    companyType: "standalone",
    fullName: "Administrateur Entreprise",
    modules: [...ALL_MODULE_KEYS],
  });
}

class AuthService {
  async login(emailOrUsername, password) {
    const email = String(emailOrUsername || "")
      .trim()
      .toLowerCase();
    if (!USE_MOCK_JSON) {
      let response;
      try {
        response = await fetch(`${API_BASE_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
      } catch {
        throw new Error(
          "Impossible de joindre l'API. Vérifiez que gie_api tourne sur le port 3002.",
        );
      }

      if (!response.ok) {
        throw await readError(response, "Erreur de connexion");
      }

      const data = await response.json();
      return storeSession(data.user);
    }

    const superAdmin = matchSuperAdminLogin(email, password);
    if (superAdmin) {
      return storeSession(superAdmin);
    }

    const employeeUser = matchEmployeeLogin(email, password);
    if (employeeUser) {
      return storeSession(employeeUser);
    }

    if (
      email === DEFAULT_CREDENTIALS.email &&
      password === DEFAULT_CREDENTIALS.password
    ) {
      return mockCompanyAdminLogin();
    }

    throw new Error("E-mail ou mot de passe incorrect");
  }

  /**
   * Vérifie le cookie de session auprès de l'API et rafraîchit le profil
   * (modules, obligation de changer le mot de passe…). Renvoie null si la
   * session n'est plus valide.
   */
  async refreshSession() {
    LEGACY_TOKEN_KEYS.forEach((key) => localStorage.removeItem(key));
    if (USE_MOCK_JSON) return this.getUser();
    if (!this.getUser()) return null;

    try {
      const response = await fetch(`${API_BASE_URL}/auth/me`);
      if (response.status === 401) {
        const body = await response.clone().json().catch(() => null);
        if (body?.code === "ACCOUNT_NOT_FOUND" && body?.message) {
          this.stashLoginNotice(body.message);
        }
        this.clearLocalSession();
        return null;
      }
      if (!response.ok) return this.getUser();
      const data = await response.json();
      storeSession(data.user);
      return data.user;
    } catch {
      // API injoignable : on garde le profil, les appels suivants trancheront.
      return this.getUser();
    }
  }

  /**
   * Admin du groupe : ouvre, en lecture seule, le compte admin d'une filiale.
   * La session du navigateur devient celle de ce compte (cookie posé par l'API).
   */
  async impersonate(companyId) {
    if (USE_MOCK_JSON) {
      throw new Error("« Se connecter en tant que » nécessite l'API GIE.");
    }
    const response = await fetch(`${API_BASE_URL}/auth/impersonate/companies/${companyId}`, {
      method: "POST",
    });
    if (!response.ok) {
      throw await readError(response, "Impossible d'ouvrir ce compte");
    }
    const data = await response.json();
    // Évite les fuites de scope (filiale, Quitus) entre le compte d'origine et la filiale.
    clearCompanyScopedCaches();
    return storeSession(data.user);
  }

  /** Consultation en lecture seule du compte d'un utilisateur. */
  async impersonateUser(userId) {
    if (USE_MOCK_JSON) {
      throw new Error("« Se connecter en tant que » nécessite l'API GIE.");
    }
    const response = await fetch(`${API_BASE_URL}/auth/impersonate/users/${userId}`, {
      method: "POST",
    });
    if (!response.ok) {
      throw await readError(response, "Impossible d'ouvrir ce compte");
    }
    const data = await response.json();
    clearCompanyScopedCaches();
    return storeSession(data.user);
  }

  /** Fin de la consultation : retour à la session de l'admin d'origine. */
  async stopImpersonation() {
    const response = await fetch(`${API_BASE_URL}/auth/impersonate/stop`, {
      method: "POST",
    });
    if (!response.ok) {
      // Session de consultation expirée ou révoquée : retour à la connexion.
      this.clearLocalSession();
      throw await readError(response, "La consultation est terminée, reconnectez-vous");
    }
    const data = await response.json();
    clearCompanyScopedCaches();
    return storeSession(data.user);
  }

  /** Profil de la consultation en cours (« connecté en tant que »), sinon null. */
  getImpersonation() {
    return this.getUser()?.impersonation || null;
  }

  async changePassword({ currentPassword, newPassword, confirmPassword }) {
    if (USE_MOCK_JSON) {
      if (newPassword !== confirmPassword) {
        throw new Error("La confirmation ne correspond pas au nouveau mot de passe");
      }
      const user = { ...this.getUser(), mustChangePassword: false };
      storeSession(user);
      return { user, message: "Mot de passe modifié avec succès" };
    }

    const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });
    if (!response.ok) {
      throw await readError(response, "Impossible de changer le mot de passe");
    }
    const data = await response.json();
    storeSession(data.user);
    return data;
  }

  /**
   * Tous rôles : demande de changement d'e-mail de connexion. L'API envoie un
   * lien de confirmation à la NOUVELLE adresse (et une alerte à l'ancienne) ;
   * l'e-mail actuel reste valable tant que le lien n'est pas ouvert.
   * @returns {Promise<{ pendingEmail: string, message: string, confirmationUrl?: string }>}
   */
  async changeEmail({ currentPassword, newEmail, confirmEmail }) {
    if (USE_MOCK_JSON) {
      if (newEmail !== confirmEmail) {
        throw new Error("La confirmation ne correspond pas au nouvel e-mail");
      }
      const pendingEmail = String(newEmail).trim().toLowerCase();
      return {
        pendingEmail,
        message: `Un e-mail de confirmation a été envoyé à ${pendingEmail} (simulation).`,
      };
    }

    const response = await fetch(`${API_BASE_URL}/auth/change-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newEmail, confirmEmail }),
    });
    if (!response.ok) {
      throw await readError(response, "Impossible de changer l'e-mail");
    }
    return response.json();
  }

  /** Lien reçu sur la nouvelle adresse : applique le changement (sessions révoquées). */
  async confirmEmailChange(token) {
    if (USE_MOCK_JSON) {
      return { ok: true, message: "Adresse e-mail confirmée (simulation)." };
    }

    const response = await fetch(`${API_BASE_URL}/auth/confirm-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!response.ok) {
      throw await readError(response, "Impossible de confirmer l'e-mail");
    }
    const data = await response.json();
    // Les sessions de ce compte sont révoquées côté API : on repart d'une session propre.
    this.clearLocalSession();
    return data;
  }

  /** Vérifie le lien de confirmation d'un nouveau login admin filiale (sans consommer le jeton). */
  async checkAdminEmailChangeToken(token) {
    if (USE_MOCK_JSON) {
      return { ok: true, email: "admin@filiale.com", companyName: "Filiale" };
    }
    const response = await fetch(
      `${API_BASE_URL}/auth/confirm-admin-email?token=${encodeURIComponent(token)}`,
    );
    if (!response.ok) {
      throw await readError(response, "Lien invalide ou expiré");
    }
    return response.json();
  }

  /** Confirme la nouvelle adresse e-mail du login admin filiale et définit son mot de passe. */
  async confirmAdminEmailAndPassword({ token, newPassword, confirmPassword }) {
    if (USE_MOCK_JSON) {
      if (newPassword !== confirmPassword) {
        throw new Error(
          "La confirmation ne correspond pas au nouveau mot de passe",
        );
      }
      return {
        ok: true,
        email: "admin@filiale.com",
        message: "Adresse confirmée et mot de passe enregistré (simulation).",
      };
    }
    const response = await fetch(`${API_BASE_URL}/auth/confirm-admin-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, newPassword, confirmPassword }),
    });
    if (!response.ok) {
      throw await readError(response, "Impossible de confirmer l'accès");
    }
    const data = await response.json();
    const current = this.getUser();
    if (current && data?.userId && String(current.id) === String(data.userId)) {
      this.clearLocalSession();
    }
    return data;
  }

  /** Définir le mot de passe via le jeton du lien e-mail, puis ouvrir la session. */
  async setPasswordFromInvite({ token, newPassword, confirmPassword }) {
    if (USE_MOCK_JSON) {
      if (newPassword !== confirmPassword) {
        throw new Error("La confirmation ne correspond pas au nouveau mot de passe");
      }
      const user = {
        ...(this.getUser() || { id: "mock", role: "company_admin" }),
        mustChangePassword: false,
      };
      storeSession(user);
      return { user, message: "Mot de passe défini avec succès" };
    }

    const response = await fetch(`${API_BASE_URL}/auth/set-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, newPassword, confirmPassword }),
    });
    if (!response.ok) {
      throw await readError(response, "Impossible de définir le mot de passe");
    }
    const data = await response.json();
    storeSession(data.user);
    return data;
  }

  async requestPasswordReset(email) {
    if (USE_MOCK_JSON) return { ok: true };
    return postPublic("/auth/forgot-password", { email }, "Impossible d'envoyer le code");
  }

  async verifyPasswordResetCode(email, code) {
    if (USE_MOCK_JSON) return { resetToken: "mock-reset-token" };
    return postPublic(
      "/auth/forgot-password/verify-code",
      { email, code },
      "Impossible de vérifier le code",
    );
  }

  async checkPasswordResetToken(token) {
    if (USE_MOCK_JSON) return { ok: true };
    return postPublic("/auth/forgot-password/check-token", { token }, "Lien invalide");
  }

  async resetPassword({ token, newPassword, confirmPassword }) {
    if (USE_MOCK_JSON) return { ok: true };
    const data = await postPublic(
      "/auth/forgot-password/reset",
      { token, newPassword, confirmPassword },
      "Impossible de réinitialiser le mot de passe",
    );
    this.clearLocalSession();
    return data;
  }

  /** L'API a signalé un mot de passe temporaire à changer. */
  markPasswordChangeRequired() {
    const user = this.getUser();
    if (user && !user.mustChangePassword) {
      storeSession({ ...user, mustChangePassword: true });
    }
  }

  /** Marque la page de connexion utilisée (conservée après logout). */
  setLoginSource(source) {
    const value =
      source === LOGIN_SOURCE_DEMO
        ? LOGIN_SOURCE_DEMO
        : LOGIN_SOURCE_PRODUCTION;
    localStorage.setItem(LOGIN_SOURCE_KEY, value);
  }

  isDemoLoginSession() {
    return localStorage.getItem(LOGIN_SOURCE_KEY) === LOGIN_SOURCE_DEMO;
  }

  /** Route de retour après déconnexion / session expirée. */
  getLoginPath() {
    if (IS_LOCAL_API) return LOGIN;
    return this.isDemoLoginSession() ? LOGIN_DEMO : LOGIN;
  }

  /** Message affiché une fois sur la page de connexion (compte d'une entreprise supprimée). */
  stashLoginNotice(message) {
    const text = String(message || "").trim();
    if (!text) return;
    try {
      sessionStorage.setItem("gie_login_notice", text);
    } catch {
      /* ignore */
    }
  }

  consumeLoginNotice() {
    try {
      const text = sessionStorage.getItem("gie_login_notice") || "";
      sessionStorage.removeItem("gie_login_notice");
      return text;
    } catch {
      return "";
    }
  }

  /** Supprime le profil local sans appeler l'API (session déjà expirée). */
  clearLocalSession() {
    localStorage.removeItem(USER_KEY);
    LEGACY_TOKEN_KEYS.forEach((key) => localStorage.removeItem(key));
    // Évite les fuites de scope Quitus / filiale entre entreprises.
    clearCompanyScopedCaches();
    notifySessionChange();
  }

  /** Profil brut stocké : instantané stable pour useSyncExternalStore. */
  getStoredUserRaw() {
    return localStorage.getItem(USER_KEY);
  }

  /**
   * Prévient à chaque connexion / déconnexion, y compris depuis un autre onglet.
   * @returns {() => void} désabonnement
   */
  subscribe(listener) {
    const onStorage = (event) => {
      if (event.key === null || event.key === USER_KEY) listener();
    };
    // Page restaurée par le bouton « Retour » après une déconnexion.
    const onPageShow = (event) => {
      if (event.persisted) listener();
    };
    sessionListeners.add(listener);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      sessionListeners.delete(listener);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
    };
  }

  logout() {
    if (!USE_MOCK_JSON) {
      // keepalive : la requête part même si la page est quittée juste après.
      fetch(`${API_BASE_URL}/auth/logout`, { method: "POST", keepalive: true }).catch(
        () => {},
      );
    }
    this.clearLocalSession();
  }

  isAuthenticated() {
    return Boolean(this.getUser());
  }

  getUser() {
    try {
      const user = localStorage.getItem(USER_KEY);
      return user ? JSON.parse(user) : null;
    } catch {
      return null;
    }
  }

  getEnabledModules() {
    return resolveUserModules(this.getUser());
  }
}

export default new AuthService();
