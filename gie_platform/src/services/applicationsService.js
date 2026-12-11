import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";

const STORAGE_KEY = "gie_company_applications";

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

async function handleResponse(res, fallback = "Erreur API") {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: fallback }));
    throw new Error(error.message || fallback);
  }
  return res.json();
}

function readMock() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMock(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function sortApplications(list) {
  const rank = { pending: 0, approved: 1, rejected: 2 };
  return [...list].sort((a, b) => {
    const ra = rank[a.status] ?? 9;
    const rb = rank[b.status] ?? 9;
    if (ra !== rb) return ra - rb;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
}

export async function submitCompanyApplication(payload) {
  if (USE_MOCK_JSON) {
    const list = readMock();
    const email = String(payload.contactEmail || payload.email || "")
      .trim()
      .toLowerCase();
    if (
      list.some(
        (row) =>
          row.status === "pending" &&
          String(row.contactEmail || "").toLowerCase() === email,
      )
    ) {
      throw new Error("Une demande est déjà en cours d'examen pour cet email");
    }
    const created = {
      id: Date.now(),
      source: payload.source === "demo" ? "demo" : "registration",
      companyName: payload.companyName || payload.company || "",
      companyType: payload.companyType || "standalone",
      country: payload.country || "",
      city: payload.city || "",
      address: payload.address || "",
      companyPhone: payload.companyPhone || "",
      website: payload.website || "",
      employeeCount: payload.employeeCount || "",
      taxId: payload.taxId || "",
      withQuitus: Boolean(payload.withQuitus),
      requestedModules: payload.requestedModules || ["rh"],
      contactName: payload.contactName || payload.name || "",
      contactRole: payload.contactRole || payload.role || "",
      contactEmail: email,
      contactPhone: payload.contactPhone || "",
      message: payload.message || "",
      documents:
        payload.documents && typeof payload.documents === "object"
          ? payload.documents
          : {},
      status: "pending",
      reviewNote: "",
      reviewedAt: null,
      reviewedBy: null,
      companyId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    writeMock([created, ...list]);
    return {
      id: created.id,
      status: created.status,
      message:
        created.source === "demo"
          ? "Votre demande de démonstration a bien été transmise."
          : "Votre dossier a bien été transmis. L'équipe GIE l'examinera.",
    };
  }

  const res = await fetch(`${API_BASE_URL}/public/applications`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "Impossible d'envoyer la demande");
}

/** Importe les dossiers Quitus avec GIE actif dans la file Demandes. */
export async function syncApplicationsFromQuitus() {
  if (USE_MOCK_JSON) {
    return { imported: [], skipped: [], scanned: 0 };
  }
  const res = await apiFetch(`${API_BASE_URL}/admin/applications/sync-from-quitus`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  return handleResponse(res, "Import depuis Quitus impossible");
}

/** Nombre de dossiers encore en attente (badge menu Demandes). */
export async function getPendingApplicationsCount() {
  if (USE_MOCK_JSON) {
    return readMock().filter((row) => row.status === "pending").length;
  }
  try {
    const { getPlatformStats } = await import("./companiesService.js");
    const stats = await getPlatformStats();
    return Number(stats?.pendingApplications) || 0;
  } catch {
    const list = await getApplications({ status: "pending" });
    return Array.isArray(list) ? list.length : 0;
  }
}

export async function getApplications(filters = {}) {
  if (USE_MOCK_JSON) {
    let list = sortApplications(readMock());
    if (filters.status) {
      list = list.filter((row) => row.status === filters.status);
    }
    if (filters.source) {
      list = list.filter((row) => row.source === filters.source);
    }
    return list;
  }

  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.source) params.set("source", filters.source);
  const qs = params.toString();
  const res = await apiFetch(
    `${API_BASE_URL}/admin/applications${qs ? `?${qs}` : ""}`,
  );
  const data = await handleResponse(res, "Impossible de charger les demandes");
  return Array.isArray(data) ? data : [];
}

export async function getApplicationById(id) {
  if (USE_MOCK_JSON) {
    return readMock().find((row) => String(row.id) === String(id)) || null;
  }

  const res = await apiFetch(`${API_BASE_URL}/admin/applications/${id}`);
  if (res.status === 404) return null;
  return handleResponse(res, "Impossible de charger le dossier");
}

/**
 * @param {{ reasons: string[], message?: string, note?: string }} decision
 */
export async function rejectApplication(id, { reasons = [], message = "", note = "" } = {}) {
  if (USE_MOCK_JSON) {
    const list = readMock();
    const idx = list.findIndex((row) => String(row.id) === String(id));
    if (idx < 0) throw new Error("Demande introuvable");
    if (list[idx].status !== "pending") {
      throw new Error("Cette demande a déjà été traitée");
    }
    list[idx] = {
      ...list[idx],
      status: "rejected",
      rejectionReasons: reasons,
      candidateMessage: message,
      reviewNote: note || "",
      reviewedAt: new Date().toISOString(),
      reviewedBy: "Examen local",
      updatedAt: new Date().toISOString(),
    };
    writeMock(list);
    return { ...list[idx], emailSimulated: true };
  }

  const res = await apiFetch(`${API_BASE_URL}/admin/applications/${id}/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reasons, message, note }),
  });
  return handleResponse(res, "Impossible de refuser le dossier");
}

export async function approveApplication(
  id,
  { modules, note, message, withQuitus } = {},
) {
  if (USE_MOCK_JSON) {
    const list = readMock();
    const idx = list.findIndex((row) => String(row.id) === String(id));
    if (idx < 0) throw new Error("Demande introuvable");
    if (list[idx].status !== "pending") {
      throw new Error("Cette demande a déjà été traitée");
    }
    const temporaryPassword = `Gie-${Math.random().toString(36).slice(2, 8)}!`;
    list[idx] = {
      ...list[idx],
      status: "approved",
      requestedModules: modules || list[idx].requestedModules,
      withQuitus:
        withQuitus === undefined ? list[idx].withQuitus : Boolean(withQuitus),
      reviewNote: note || "",
      reviewedAt: new Date().toISOString(),
      reviewedBy: "Examen local",
      updatedAt: new Date().toISOString(),
    };
    writeMock(list);
    return {
      application: list[idx],
      company: { id: null, name: list[idx].companyName },
      adminAccount: {
        email: list[idx].contactEmail,
        username: list[idx].contactEmail.split("@")[0],
        temporaryPassword,
        fullName: list[idx].contactName,
        simulated: true,
      },
    };
  }

  const res = await apiFetch(`${API_BASE_URL}/admin/applications/${id}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ modules, note, message, withQuitus }),
  });
  return handleResponse(res, "Impossible d'approuver le dossier");
}
