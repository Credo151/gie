import { ALL_MODULE_KEYS } from "../constants/routes";
import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";

const MOCK_SUBSIDIARIES_KEY = "gie_rh_group_subsidiaries_created";

/** La topbar entreprise recharge la liste après une création ou un changement de statut. */
export const GROUP_CHANGED_EVENT = "gie:group-changed";

/** Cache mémoire des mères (sélecteur création filiale). */
let mothersCache = null;

export function peekGroupMothers() {
  return Array.isArray(mothersCache) ? mothersCache : null;
}

function rememberMothers(list) {
  mothersCache = Array.isArray(list) ? list : [];
  return mothersCache;
}

function notifyGroupChanged() {
  mothersCache = null;
  window.dispatchEvent(new CustomEvent(GROUP_CHANGED_EVENT));
}

const MOCK_HOLDING_MODULES = ALL_MODULE_KEYS.map((moduleKey) => ({
  moduleKey,
  enabled: true,
}));

function modulesFromKeys(keys) {
  const set = new Set((keys || []).map(String));
  return ALL_MODULE_KEYS.map((moduleKey) => ({
    moduleKey,
    enabled: set.has(moduleKey),
  }));
}

const DEFAULT_MOCK_SUBSIDIARIES = [
  {
    id: 101,
    name: "K-Polygone Canada",
    slug: "k-polygone-ca",
    country: "Canada",
    status: "active",
    withQuitus: true,
    quitusSocieteId: "",
    modules: modulesFromKeys(ALL_MODULE_KEYS),
    employesCount: 0,
    usersCount: 1,
  },
  {
    id: 102,
    name: "K-Polygone Bénin",
    slug: "k-polygone-bj",
    country: "Bénin",
    status: "active",
    withQuitus: true,
    quitusSocieteId: "",
    modules: modulesFromKeys(ALL_MODULE_KEYS),
    employesCount: 0,
    usersCount: 1,
  },
];

function findMockSubsidiary(subsidiaryId) {
  const created = readMockCreatedSubsidiaries();
  const fromCreated = created.find((s) => String(s.id) === String(subsidiaryId));
  if (fromCreated) return { list: "created", item: fromCreated, created };
  const fromDefault = DEFAULT_MOCK_SUBSIDIARIES.find(
    (s) => String(s.id) === String(subsidiaryId),
  );
  if (fromDefault) return { list: "default", item: fromDefault, created };
  return null;
}

function writeMockSubsidiary(found, patch) {
  if (!found) throw new Error("Filiale introuvable");
  const next = { ...found.item, ...patch };
  if (found.list === "created") {
    const list = found.created.map((s) =>
      String(s.id) === String(found.item.id) ? next : s,
    );
    writeMockCreatedSubsidiaries(list);
  } else {
    const idx = DEFAULT_MOCK_SUBSIDIARIES.findIndex(
      (s) => String(s.id) === String(found.item.id),
    );
    if (idx !== -1) DEFAULT_MOCK_SUBSIDIARIES[idx] = next;
  }
  notifyGroupChanged();
  return next;
}

function authHeaders(extra = {}) {
  return {
    "X-Requested-With": "XMLHttpRequest",
    ...extra,
  };
}

async function apiFetch(url, options = {}) {
  return fetch(url, {
    credentials: "include",
    ...options,
    headers: {
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });
}

async function handleResponse(res) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur API" }));
    const err = new Error(error.message || "Erreur API");
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function readMockCreatedSubsidiaries() {
  try {
    const raw = localStorage.getItem(MOCK_SUBSIDIARIES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMockCreatedSubsidiaries(list) {
  localStorage.setItem(MOCK_SUBSIDIARIES_KEY, JSON.stringify(list));
}

function slugify(value) {
  return String(value || "filiale")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function buildMockOverview() {
  const subsidiaries = [
    ...DEFAULT_MOCK_SUBSIDIARIES,
    ...readMockCreatedSubsidiaries(),
  ];
  const activeSubsidiaries = subsidiaries.filter((s) => s.status === "active");
  const totalEmployes = subsidiaries.reduce(
    (n, s) => n + (s.employesCount || 0),
    0,
  );

  return {
    holding: {
      id: 1,
      name: "K-POLYGONE Multinational",
      slug: "k-polygone",
      status: "active",
      withQuitus: true,
      quitusSocieteId: "",
      modules: MOCK_HOLDING_MODULES,
      employesCount: 14,
      usersCount: 2,
    },
    summary: {
      subsidiariesTotal: subsidiaries.length,
      subsidiariesActive: activeSubsidiaries.length,
      totalEmployes,
      pendingConges: 0,
      masseSalarialeGroupe: 0,
      paieMois: new Date().getMonth() + 1,
      paieAnnee: new Date().getFullYear(),
    },
    subsidiaries,
  };
}

export async function getGroupOverview() {
  if (USE_MOCK_JSON) {
    return buildMockOverview();
  }

  const res = await apiFetch(`${API_BASE_URL}/group/overview`);
  const data = await handleResponse(res);
  if (Array.isArray(data?.mothers)) rememberMothers(data.mothers);
  return data;
}

/** Liste légère des entreprises mères (sans la vue groupe ni Quitus). */
export async function listGroupMothers() {
  if (USE_MOCK_JSON) {
    return rememberMothers(buildMockOverview().mothers || []);
  }
  const cached = peekGroupMothers();
  const res = await apiFetch(`${API_BASE_URL}/group/mothers`);
  const data = await handleResponse(res);
  return rememberMothers(Array.isArray(data) ? data : cached || []);
}

export async function getSubsidiaries() {
  if (USE_MOCK_JSON) {
    return buildMockOverview().subsidiaries;
  }

  const res = await apiFetch(`${API_BASE_URL}/group/subsidiaries`);
  return handleResponse(res);
}

export async function createSubsidiary(payload) {
  if (USE_MOCK_JSON) {
    const list = readMockCreatedSubsidiaries();
    const nextId = Date.now();
    const name = String(payload?.name || "").trim();
    const subsidiary = {
      id: nextId,
      name,
      slug: slugify(name),
      country: String(payload?.country || "").trim(),
      city: String(payload?.city || "").trim(),
      address: String(payload?.address || "").trim(),
      phone: String(payload?.phone || "").trim(),
      email: String(payload?.email || "").trim().toLowerCase(),
      taxId: String(payload?.taxId || "").trim(),
      documents:
        payload?.documents && typeof payload.documents === "object"
          ? payload.documents
          : {},
      status: "active",
      withQuitus: true,
      quitusSocieteId: "",
      modules: modulesFromKeys(
        Array.isArray(payload?.modules) && payload.modules.length
          ? payload.modules
          : ALL_MODULE_KEYS,
      ),
      employesCount: 0,
      usersCount: 1,
    };
    list.push(subsidiary);
    writeMockCreatedSubsidiaries(list);
    notifyGroupChanged();

    const email = String(payload?.adminEmail || "").trim().toLowerCase();
    const username = email.split("@")[0] || "admin-filiale";

    return {
      company: subsidiary,
      adminAccount: {
        email,
        username,
        fullName: String(payload?.adminFullName || "").trim() || "Administrateur filiale",
        temporaryPassword: "Filiale2026!",
        emailSent: false,
        emailSimulated: true,
      },
    };
  }

  const res = await apiFetch(`${API_BASE_URL}/group/subsidiaries`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const created = await handleResponse(res);
  notifyGroupChanged();
  return created;
}

export async function getSubsidiaryDetail(subsidiaryId) {
  if (USE_MOCK_JSON) {
    const overview = buildMockOverview();
    const id = String(subsidiaryId);
    const holding = overview.holding;
    const mothers = overview.mothers || [];
    const found =
      (holding && String(holding.id) === id ? holding : null) ||
      mothers.find((m) => String(m.id) === id) ||
      overview.subsidiaries.find((s) => String(s.id) === id);
    if (!found) throw new Error("Filiale introuvable");
    return {
      ...found,
      companyType: found.companyType || (holding && String(holding.id) === id ? "holding" : undefined),
      city: found.city || "",
      address: found.address || "",
      phone: found.phone || "",
      email: found.email || "",
      adminEmail: found.adminEmail || found.email || "",
    };
  }
  const res = await apiFetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}`,
  );
  return handleResponse(res);
}

export async function updateSubsidiaryProfile(subsidiaryId, payload) {
  if (USE_MOCK_JSON) {
    const found = findMockSubsidiary(subsidiaryId);
    if (!found) throw new Error("Filiale introuvable");
    const phoneVal = String(payload?.companyPhone ?? payload?.phone ?? "").trim();
    const next = {
      name: String(payload?.name || found.item?.name || "").trim(),
      country: String(payload?.country ?? "").trim(),
      city: String(payload?.city ?? "").trim(),
      address: String(payload?.address ?? "").trim(),
      phone: phoneVal,
      companyPhone: phoneVal,
      email: String(payload?.email ?? "").trim().toLowerCase(),
      website: String(payload?.website ?? "").trim(),
      employeeCount: String(payload?.employeeCount ?? "").trim(),
      taxId: String(payload?.taxId ?? "").trim(),
      contactRole: String(payload?.contactRole ?? "").trim(),
      message: String(payload?.message ?? "").trim(),
      ...(payload?.documents !== undefined ? { documents: payload.documents } : {}),
    };
    if (!next.name) throw new Error("Le nom de la filiale est requis");
    const updated = writeMockSubsidiary(found, next);
    notifyGroupChanged();
    return updated;
  }

  const res = await apiFetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {}),
    },
  );
  const updated = await handleResponse(res);
  notifyGroupChanged();
  return updated;
}

/**
 * Envoie / relance la demande de création de la société Quitus d'une mère ou filiale.
 * `reactiver` : rétablit l'offre Quitus d'une entité dont la société a été supprimée côté Quitus.
 */
export async function requestSubsidiaryQuitus(subsidiaryId, { reactiver = false } = {}) {
  if (USE_MOCK_JSON) {
    return { etat: "envoyee", simulated: true };
  }
  const res = await apiFetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}/quitus-request`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reactiver }),
    },
  );
  const result = await handleResponse(res);
  notifyGroupChanged();
  return result;
}

/** Renvoie l'e-mail d'accès de l'administrateur d'une mère ou filiale (mot de passe pas encore défini). */
export async function resendSubsidiaryCredentials(subsidiaryId) {
  if (USE_MOCK_JSON) return { emailSent: false, emailSimulated: true };
  const res = await apiFetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}/resend-credentials`,
    { method: "POST" },
  );
  return handleResponse(res);
}

export async function updateSubsidiaryStatus(subsidiaryId, status) {
  if (USE_MOCK_JSON) {
    const list = readMockCreatedSubsidiaries();
    const idx = list.findIndex((s) => String(s.id) === String(subsidiaryId));
    if (idx !== -1) {
      list[idx] = { ...list[idx], status };
      writeMockCreatedSubsidiaries(list);
      notifyGroupChanged();
      return list[idx];
    }

    const defaultIdx = DEFAULT_MOCK_SUBSIDIARIES.findIndex(
      (s) => String(s.id) === String(subsidiaryId),
    );
    if (defaultIdx !== -1) {
      DEFAULT_MOCK_SUBSIDIARIES[defaultIdx] = {
        ...DEFAULT_MOCK_SUBSIDIARIES[defaultIdx],
        status,
      };
      notifyGroupChanged();
      return DEFAULT_MOCK_SUBSIDIARIES[defaultIdx];
    }

    throw new Error("Filiale introuvable");
  }

  const res = await apiFetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    },
  );
  const updated = await handleResponse(res);
  notifyGroupChanged();
  return updated;
}

/** Nombre d'entités rattachées supprimées avec celle-ci (tous niveaux). */
export async function getSubsidiaryDeletionImpact(subsidiaryId) {
  if (USE_MOCK_JSON) return { descendants: 0 };
  const res = await apiFetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}/deletion-impact`,
  );
  return handleResponse(res);
}

export async function deleteSubsidiary(subsidiaryId) {
  if (USE_MOCK_JSON) {
    const list = readMockCreatedSubsidiaries();
    const next = list.filter((s) => String(s.id) !== String(subsidiaryId));
    if (next.length !== list.length) {
      writeMockCreatedSubsidiaries(next);
      notifyGroupChanged();
      return { id: String(subsidiaryId), deleted: true };
    }
    const defaultIdx = DEFAULT_MOCK_SUBSIDIARIES.findIndex(
      (s) => String(s.id) === String(subsidiaryId),
    );
    if (defaultIdx !== -1) {
      DEFAULT_MOCK_SUBSIDIARIES.splice(defaultIdx, 1);
      notifyGroupChanged();
      return { id: String(subsidiaryId), deleted: true };
    }
    throw new Error("Filiale introuvable");
  }

  const res = await apiFetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}`,
    { method: "DELETE" },
  );
  const deleted = await handleResponse(res);
  notifyGroupChanged();
  return deleted;
}

/**
 * Active / suspend les modules d'une filiale (plafond = modules du siège).
 * @param {string|number} subsidiaryId
 * @param {string[]} modules — clés activées
 */
export async function updateSubsidiaryModules(subsidiaryId, modules) {
  const keys = Array.isArray(modules) ? modules.map(String) : [];

  if (USE_MOCK_JSON) {
    const found = findMockSubsidiary(subsidiaryId);
    return writeMockSubsidiary(found, {
      modules: modulesFromKeys(keys),
    });
  }

  const res = await apiFetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}/modules`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modules: keys }),
    },
  );
  const updated = await handleResponse(res);
  notifyGroupChanged();
  return updated;
}

/**
 * Propage offre Quitus + modules plafond du siège vers toutes les filiales.
 */
export async function syncSubsidiariesFromHolding() {
  if (USE_MOCK_JSON) {
    const overview = buildMockOverview();
    const holdingWithQuitus = Boolean(overview.holding?.withQuitus);
    const parentKeys = (overview.holding?.modules || [])
      .filter((m) => m.enabled !== false)
      .map((m) => m.moduleKey || m.key || m)
      .filter(Boolean);
    const synced = [];
    for (const sub of overview.subsidiaries) {
      const found = findMockSubsidiary(sub.id);
      if (!found) continue;
      synced.push(
        writeMockSubsidiary(found, {
          withQuitus: holdingWithQuitus,
          modules: modulesFromKeys(parentKeys),
        }),
      );
    }
    return { synced: synced.length, subsidiaries: synced };
  }

  const res = await apiFetch(`${API_BASE_URL}/group/sync-subsidiaries`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const result = await handleResponse(res);
  notifyGroupChanged();
  return result;
}

/** Contexte filiale pour les requêtes scopées (header x-company-id). */
export function subsidiaryContextHeaders(companyId) {
  if (!companyId) return authHeaders();
  return { ...authHeaders(), "x-company-id": String(companyId) };
}
