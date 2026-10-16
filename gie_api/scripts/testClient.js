/**
 * Client HTTP des tests : se comporte comme le navigateur (cookie de session
 * HttpOnly + en-tête anti-CSRF X-Requested-With).
 */
import assert from "node:assert/strict";

export const BASE = process.env.API_BASE_URL || "http://localhost:3001/api";
export const SESSION_COOKIE = "gie_session";

export function readSessionCookie(res) {
  const cookies = res.headers.getSetCookie?.() || [];
  const raw = cookies.find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  return raw || null;
}

export function sessionValue(rawCookie) {
  return rawCookie ? rawCookie.split(";")[0].slice(SESSION_COOKIE.length + 1) : null;
}

/**
 * @param {string} path
 * @param {{ method?: string, session?: string, body?: unknown, rawBody?: string,
 *   headers?: Record<string,string>, csrf?: boolean }} options
 */
export async function request(
  path,
  { method = "GET", session, body, rawBody, headers = {}, csrf = true } = {},
) {
  const allHeaders = { Accept: "application/json", ...headers };
  if (session) allHeaders.Cookie = `${SESSION_COOKIE}=${session}`;
  if (csrf) allHeaders["X-Requested-With"] = "XMLHttpRequest";
  if (body !== undefined || rawBody !== undefined) {
    allHeaders["Content-Type"] = "application/json";
  }
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: allHeaders,
    body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, setCookie: readSessionCookie(res) };
}

/** Connexion → { session, user, setCookie } (session = valeur du cookie). */
export async function login({ username, password }) {
  const res = await request("/auth/login", {
    method: "POST",
    body: { username, password },
  });
  assert.equal(res.status, 200, `login ${username} → ${res.status}`);
  const session = sessionValue(res.setCookie);
  assert.ok(session, `pas de cookie de session pour ${username}`);
  return { session, user: res.data.user, setCookie: res.setCookie };
}

/** Crée une entreprise de test ; renvoie son id et les identifiants temporaires de l'admin. */
export async function createTestCompany(superSession, label) {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const created = await request("/admin/companies", {
    method: "POST",
    session: superSession,
    body: {
      name: `${label} ${stamp}`,
      companyType: "standalone",
      adminEmail: `rh.${label.toLowerCase().replace(/\W+/g, "")}.${stamp}@example.com`,
      adminFullName: `RH ${label}`,
      modules: ["rh"],
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  return {
    companyId: created.data.company.id,
    account: {
      username: created.data.adminAccount.email,
      password: created.data.adminAccount.temporaryPassword,
    },
    stamp,
  };
}

/** Change le mot de passe (1re connexion) et renvoie la nouvelle session. */
export async function changePassword(session, currentPassword, newPassword) {
  const res = await request("/auth/change-password", {
    method: "POST",
    session,
    body: { currentPassword, newPassword, confirmPassword: newPassword },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return { session: sessionValue(res.setCookie), user: res.data.user };
}
