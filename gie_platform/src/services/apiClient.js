/**
 * Toutes les requêtes vers l'API passent par ce fetch : la session voyage dans
 * un cookie HttpOnly (illisible par le JavaScript), et l'en-tête
 * X-Requested-With sert de protection anti-CSRF côté API.
 */
import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";

const PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";

// Réponses 401 attendues (identifiants faux, vérification de session) : pas de redirection.
const NO_REDIRECT_ON_401 = ["/auth/login", "/auth/login-email", "/auth/me", "/auth/logout"];

let installed = false;

function requestUrl(input) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input?.url || "";
}

function isApiUrl(url) {
  if (!API_BASE_URL) return false;
  if (url.startsWith(API_BASE_URL)) return true;
  try {
    const absolute = new URL(API_BASE_URL, window.location.origin).href;
    return new URL(url, window.location.origin).href.startsWith(absolute);
  } catch {
    return false;
  }
}

function apiPath(url) {
  const base = new URL(API_BASE_URL, window.location.origin).pathname.replace(/\/$/, "");
  return new URL(url, window.location.origin).pathname.slice(base.length);
}

/**
 * @param {{ onUnauthorized?: () => void, onPasswordChangeRequired?: () => void }} handlers
 */
export function installApiFetch({ onUnauthorized, onPasswordChangeRequired } = {}) {
  if (installed || USE_MOCK_JSON || typeof window === "undefined") return;
  installed = true;

  const nativeFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const url = requestUrl(input);
    if (!isApiUrl(url)) return nativeFetch(input, init);

    const headers = new Headers(
      init.headers || (input instanceof Request ? input.headers : undefined),
    );
    headers.set("X-Requested-With", "XMLHttpRequest");

    const response = await nativeFetch(input, {
      ...init,
      headers,
      credentials: "include",
    });

    if (response.status === 401 && !NO_REDIRECT_ON_401.includes(apiPath(url))) {
      const body = await response.clone().json().catch(() => null);
      onUnauthorized?.(body);
    } else if (response.status === 403) {
      const body = await response.clone().json().catch(() => null);
      if (body?.code === PASSWORD_CHANGE_REQUIRED) onPasswordChangeRequired?.();
    }
    return response;
  };
}
