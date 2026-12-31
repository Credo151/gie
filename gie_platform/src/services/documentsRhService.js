import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";
import { assertDocumentFiles } from "../utils/documentUpload";

const DATA_URL = "/data/documents-rh.json";
const CREATED_DOSSIERS_KEY = "gie_rh_documents_dossiers_created";
const CREATED_FICHIERS_KEY = "gie_rh_documents_fichiers_created";
const HIDDEN_DOSSIERS_KEY = "gie_rh_documents_dossiers_hidden";
const HIDDEN_FICHIERS_KEY = "gie_rh_documents_fichiers_hidden";
const OVERRIDES_KEY = "gie_rh_documents_overrides";

function authHeaders() {
  return operationalScopeHeaders();
}

async function handleResponse(res, fallbackMessage) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: fallbackMessage }));
    throw new Error(error.message || fallbackMessage);
  }
  return res.json();
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : fallback;
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function readOverrides() {
  try {
    const raw = localStorage.getItem(OVERRIDES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      dossiers:
        parsed.dossiers && typeof parsed.dossiers === "object"
          ? parsed.dossiers
          : {},
      fichiers:
        parsed.fichiers && typeof parsed.fichiers === "object"
          ? parsed.fichiers
          : {},
    };
  } catch {
    return { dossiers: {}, fichiers: {} };
  }
}

function writeOverrides(overrides) {
  localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
}

function applyDossierOverride(dossier, overrides) {
  const patch = overrides.dossiers[String(dossier.id)];
  return patch ? { ...dossier, ...patch } : dossier;
}

function applyFichierOverride(fichier, overrides) {
  const patch = overrides.fichiers[String(fichier.id)];
  const merged = patch ? { ...fichier, ...patch } : fichier;
  return { ...merged, url: merged.dataUrl || merged.url || "" };
}

async function loadBaseData() {
  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error("Impossible de charger les documents RH");
  const data = await res.json();
  return {
    dossiers: Array.isArray(data.dossiers) ? data.dossiers : [],
    fichiers: Array.isArray(data.fichiers) ? data.fichiers : [],
  };
}

function mergeDossiers(baseDossiers, overrides) {
  const hidden = new Set(readJson(HIDDEN_DOSSIERS_KEY, []).map(String));
  const created = readJson(CREATED_DOSSIERS_KEY, []);
  return [...baseDossiers, ...created]
    .map((d) => applyDossierOverride(d, overrides))
    .filter((d) => !hidden.has(String(d.id)));
}

function mergeFichiers(baseFichiers, overrides) {
  const hidden = new Set(readJson(HIDDEN_FICHIERS_KEY, []).map(String));
  const created = readJson(CREATED_FICHIERS_KEY, []);
  return [...baseFichiers, ...created]
    .map((f) => applyFichierOverride(f, overrides))
    .filter((f) => !hidden.has(String(f.id)));
}

function documentsBase(options = {}) {
  return options?.base || "/rh/documents";
}

export async function getDossiers(options = {}) {
  const tous = options?.tous === true;
  const parentId = options?.parentId || null;
  if (!USE_MOCK_JSON) {
    const params = new URLSearchParams();
    if (tous) params.set("tous", "1");
    else if (parentId) params.set("parentId", String(parentId));
    const query = params.toString();
    const res = await fetch(
      `${API_BASE_URL}${documentsBase(options)}/dossiers${query ? `?${query}` : ""}`,
      { headers: authHeaders() },
    );
    const data = await handleResponse(res, "Impossible de charger les dossiers");
    return Array.isArray(data) ? data : [];
  }

  const base = await loadBaseData();
  const overrides = readOverrides();
  const fichiers = mergeFichiers(base.fichiers, overrides);
  const dossiers = mergeDossiers(base.dossiers, overrides)
    .map((d) => ({
      ...d,
      parentId: d.parentId || null,
      fichiers: fichiers.filter((f) => String(f.dossierId) === String(d.id)).length,
    }))
    .sort((a, b) => Number(a.id) - Number(b.id));
  if (tous) return dossiers;
  return dossiers.filter((dossier) =>
    parentId
      ? String(dossier.parentId) === String(parentId)
      : !dossier.parentId,
  );
}

export async function getDossierById(id, options = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}${documentsBase(options)}/dossiers/${id}`, {
      headers: authHeaders(),
    });
    if (res.status === 404) return null;
    return handleResponse(res, "Dossier introuvable");
  }
  const dossiers = await getDossiers({ tous: true });
  return dossiers.find((d) => String(d.id) === String(id)) || null;
}

export async function getFichiersByDossierId(dossierId, options = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(
      `${API_BASE_URL}${documentsBase(options)}/dossiers/${dossierId}/fichiers`,
      { headers: authHeaders() },
    );
    const data = await handleResponse(res, "Impossible de charger les fichiers");
    return Array.isArray(data) ? data : [];
  }

  const base = await loadBaseData();
  const overrides = readOverrides();
  return mergeFichiers(base.fichiers, overrides)
    .filter((f) => String(f.dossierId) === String(dossierId))
    .sort((a, b) => Number(a.id) - Number(b.id));
}

export async function createDossier(nom, parentId = null, options = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}${documentsBase(options)}/dossiers/new`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ nom, parentId: parentId || null }),
    });
    return handleResponse(res, "Impossible de créer le dossier");
  }

  const list = readJson(CREATED_DOSSIERS_KEY, []);
  const next = {
    id: Date.now(),
    nom: String(nom || "").trim() || "Nouveau dossier",
    parentId: parentId || null,
  };
  list.push(next);
  writeJson(CREATED_DOSSIERS_KEY, list);
  return next;
}

export async function renameDossier(id, nom, options = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}${documentsBase(options)}/dossiers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ nom }),
    });
    return handleResponse(res, "Impossible de renommer le dossier");
  }

  const trimmed = String(nom || "").trim();
  if (!trimmed) return null;
  const created = readJson(CREATED_DOSSIERS_KEY, []);
  const idx = created.findIndex((d) => String(d.id) === String(id));
  if (idx !== -1) {
    created[idx] = { ...created[idx], nom: trimmed };
    writeJson(CREATED_DOSSIERS_KEY, created);
    return created[idx];
  }
  const overrides = readOverrides();
  overrides.dossiers[String(id)] = {
    ...(overrides.dossiers[String(id)] || {}),
    nom: trimmed,
  };
  writeOverrides(overrides);
  return { id, nom: trimmed };
}

export async function deleteDossier(id, options = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}${documentsBase(options)}/dossiers/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    await handleResponse(res, "Impossible de supprimer le dossier");
    return true;
  }

  const idStr = String(id);
  const created = readJson(CREATED_DOSSIERS_KEY, []);
  if (created.some((d) => String(d.id) === idStr)) {
    writeJson(
      CREATED_DOSSIERS_KEY,
      created.filter((d) => String(d.id) !== idStr),
    );
  } else {
    const hidden = readJson(HIDDEN_DOSSIERS_KEY, []);
    if (!hidden.includes(idStr)) {
      writeJson(HIDDEN_DOSSIERS_KEY, [...hidden, idStr]);
    }
  }
  const fichiersCreated = readJson(CREATED_FICHIERS_KEY, []);
  writeJson(
    CREATED_FICHIERS_KEY,
    fichiersCreated.filter((f) => String(f.dossierId) !== idStr),
  );
  return true;
}

export async function moveDossierContent(sourceId, targetId, options = {}) {
  if (String(sourceId) === String(targetId)) return false;

  if (!USE_MOCK_JSON) {
    const res = await fetch(
      `${API_BASE_URL}${documentsBase(options)}/dossiers/${sourceId}/move`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ targetId }),
      },
    );
    await handleResponse(res, "Impossible de déplacer le dossier");
    return true;
  }

  const base = await loadBaseData();
  const overrides = readOverrides();
  const created = readJson(CREATED_FICHIERS_KEY, []);
  created.forEach((f, idx) => {
    if (String(f.dossierId) === String(sourceId)) {
      created[idx] = { ...f, dossierId: targetId };
    }
  });
  writeJson(CREATED_FICHIERS_KEY, created);
  base.fichiers.forEach((f) => {
    if (String(f.dossierId) === String(sourceId)) {
      overrides.fichiers[String(f.id)] = {
        ...(overrides.fichiers[String(f.id)] || {}),
        dossierId: targetId,
      };
    }
  });
  writeOverrides(overrides);
  await deleteDossier(sourceId);
  return true;
}

export async function shareDossierLink(dossierId) {
  const dossier = await getDossierById(dossierId);
  if (!dossier) return null;
  const link = `${window.location.origin}/rh/documents-rh?dossier=${dossierId}`;
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(link);
  }
  return { link, nom: dossier.nom };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        nom: file.name,
        mimeType: file.type || "application/pdf",
        dataUrl: reader.result,
        url: reader.result,
      });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function uploadFichiers(dossierId, files, options = {}) {
  assertDocumentFiles(files);
  const prepared = [];
  for (let i = 0; i < files.length; i += 1) {
    prepared.push(await readFileAsDataUrl(files[i]));
  }

  if (!USE_MOCK_JSON) {
    const res = await fetch(
      `${API_BASE_URL}${documentsBase(options)}/dossiers/${dossierId}/fichiers/new`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          fichiers: prepared.map((f) => ({
            nom: f.nom,
            mimeType: f.mimeType,
            url: f.url,
          })),
        }),
      },
    );
    return handleResponse(res, "Impossible d'ajouter les fichiers");
  }

  const list = readJson(CREATED_FICHIERS_KEY, []);
  const uploaded = prepared.map((stored, i) => ({
    id: Date.now() + i,
    dossierId: Number(dossierId) || dossierId,
    ...stored,
  }));
  writeJson(CREATED_FICHIERS_KEY, [...list, ...uploaded]);
  return uploaded;
}

export async function moveFichiers(dossierId, ids, targetDossierId, options = {}) {
  const fichierIds = (Array.isArray(ids) ? ids : []).map((id) => Number(id)).filter((id) => id > 0);
  if (!USE_MOCK_JSON) {
    const res = await fetch(
      `${API_BASE_URL}${documentsBase(options)}/dossiers/${dossierId}/fichiers/deplacer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ ids: fichierIds, dossierId: Number(targetDossierId) }),
      },
    );
    return handleResponse(res, "Impossible de déplacer les fichiers");
  }

  const idSet = new Set(fichierIds.map(String));
  const created = readJson(CREATED_FICHIERS_KEY, []);
  writeJson(
    CREATED_FICHIERS_KEY,
    created.map((fichier) =>
      idSet.has(String(fichier.id))
        ? { ...fichier, dossierId: Number(targetDossierId) || targetDossierId }
        : fichier,
    ),
  );
  const overrides = readOverrides();
  idSet.forEach((id) => {
    overrides.fichiers[id] = {
      ...(overrides.fichiers[id] || {}),
      dossierId: Number(targetDossierId) || targetDossierId,
    };
  });
  writeOverrides(overrides);
  return { ok: true, moved: idSet.size };
}

export async function deleteFichier(dossierId, id, options = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(
      `${API_BASE_URL}${documentsBase(options)}/dossiers/${dossierId}/fichiers/${id}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    );
    await handleResponse(res, "Impossible de supprimer le fichier");
    return true;
  }

  const idStr = String(id);
  const created = readJson(CREATED_FICHIERS_KEY, []);
  if (created.some((f) => String(f.id) === idStr)) {
    writeJson(
      CREATED_FICHIERS_KEY,
      created.filter((f) => String(f.id) !== idStr),
    );
    return true;
  }
  const hidden = readJson(HIDDEN_FICHIERS_KEY, []);
  if (!hidden.includes(idStr)) {
    writeJson(HIDDEN_FICHIERS_KEY, [...hidden, idStr]);
  }
  return true;
}

export async function renameFichier(dossierId, id, nom, options = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(
      `${API_BASE_URL}${documentsBase(options)}/dossiers/${dossierId}/fichiers/${id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ nom }),
      },
    );
    return handleResponse(res, "Impossible de renommer le fichier");
  }

  const trimmed = String(nom || "").trim();
  if (!trimmed) return null;
  const created = readJson(CREATED_FICHIERS_KEY, []);
  const idx = created.findIndex((f) => String(f.id) === String(id));
  if (idx !== -1) {
    created[idx] = { ...created[idx], nom: trimmed };
    writeJson(CREATED_FICHIERS_KEY, created);
    return created[idx];
  }
  const overrides = readOverrides();
  overrides.fichiers[String(id)] = {
    ...(overrides.fichiers[String(id)] || {}),
    nom: trimmed,
  };
  writeOverrides(overrides);
  return { id, nom: trimmed };
}

export async function archiverDossier(dossierId, options = {}) {
  if (USE_MOCK_JSON) {
    throw new Error("L'archivage manuel n'est pas disponible hors ligne");
  }
  const res = await fetch(
    `${API_BASE_URL}${documentsBase(options)}/dossiers/${dossierId}/archiver`,
    { method: "POST", headers: authHeaders() },
  );
  return handleResponse(res, "Impossible d'archiver le dossier");
}

export async function archiverFichiers(dossierId, ids, options = {}) {
  const fichierIds = (Array.isArray(ids) ? ids : [ids])
    .map((id) => Number(id))
    .filter((id) => id > 0);
  if (USE_MOCK_JSON) {
    throw new Error("L'archivage manuel n'est pas disponible hors ligne");
  }
  const res = await fetch(
    `${API_BASE_URL}${documentsBase(options)}/dossiers/${dossierId}/fichiers/archiver`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ ids: fichierIds }),
    },
  );
  return handleResponse(res, "Impossible d'archiver les documents");
}
