import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";

const MOCK_SUBSIDIARIES_KEY = "gie_rh_group_subsidiaries_created";

/** La topbar entreprise recharge la liste après une création ou un changement de statut. */
export const GROUP_CHANGED_EVENT = "gie:group-changed";

function notifyGroupChanged() {
  window.dispatchEvent(new CustomEvent(GROUP_CHANGED_EVENT));
}

const DEFAULT_MOCK_SUBSIDIARIES = [
  {
    id: 101,
    name: "K-Polygone Canada",
    slug: "k-polygone-ca",
    country: "Canada",
    status: "active",
    employesCount: 0,
    usersCount: 1,
  },
  {
    id: 102,
    name: "K-Polygone Bénin",
    slug: "k-polygone-bj",
    country: "Bénin",
    status: "active",
    employesCount: 0,
    usersCount: 1,
  },
];

function authHeaders() {
  return {};
}

async function handleResponse(res) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur API" }));
    throw new Error(error.message || "Erreur API");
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

  const res = await fetch(`${API_BASE_URL}/group/overview`, {
    headers: authHeaders(),
  });
  return handleResponse(res);
}

export async function getSubsidiaries() {
  if (USE_MOCK_JSON) {
    return buildMockOverview().subsidiaries;
  }

  const res = await fetch(`${API_BASE_URL}/group/subsidiaries`, {
    headers: authHeaders(),
  });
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
      status: "active",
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
        simulated: true,
      },
    };
  }

  const res = await fetch(`${API_BASE_URL}/group/subsidiaries`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  const created = await handleResponse(res);
  notifyGroupChanged();
  return created;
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

  const res = await fetch(
    `${API_BASE_URL}/group/subsidiaries/${subsidiaryId}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ status }),
    },
  );
  const updated = await handleResponse(res);
  notifyGroupChanged();
  return updated;
}

/** Contexte filiale pour les requêtes scopées (header x-company-id). */
export function subsidiaryContextHeaders(companyId) {
  if (!companyId) return authHeaders();
  return { ...authHeaders(), "x-company-id": String(companyId) };
}
