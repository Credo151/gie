import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

export const PROJECTS_UPDATED_EVENT = "gie-projects-updated";
export const COVER_URLS = [
  "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1200&q=75",
  "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=75",
  "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=75",
  "https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=1200&q=75",
  "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=75",
];

const DEFAULT_COLUMN_TITLES = {
  todo: "À faire",
  doing: "En cours",
  done: "Terminé",
};

function authHeaders() {
  return operationalScopeHeaders();
}

function notifyUpdated() {
  window.dispatchEvent(new Event(PROJECTS_UPDATED_EVENT));
}

export function normalizeProject(raw) {
  if (!raw || typeof raw !== "object") {
    return {
      id: "",
      name: "",
      status: "Actif",
      startDate: "",
      deadline: "",
      cover: 0,
      coverUrl: "",
      comments: 0,
      extraMembers: 0,
      visibleMembers: 0,
      desc: "",
      members: [],
      locked: false,
      columnTitles: {},
      archivedColumns: [],
      nextSessionAt: "",
      tasks: [],
    };
  }
  const members = Array.isArray(raw.members) ? raw.members : [];
  return {
    id: raw.id,
    name: String(raw.name || "").trim(),
    status: String(raw.status || "Actif").trim(),
    startDate: String(raw.startDate ?? raw.start_date ?? "").trim(),
    deadline: String(raw.deadline || "").trim(),
    cover: Number(raw.cover ?? raw.cover_index ?? 0) || 0,
    coverUrl: String(raw.coverUrl ?? raw.cover_url ?? "").trim(),
    comments: Number(raw.comments ?? raw.comments_count ?? 0) || 0,
    extraMembers: Number(raw.extraMembers ?? raw.extra_members ?? 0) || 0,
    visibleMembers: Number(raw.visibleMembers ?? raw.visible_members ?? 0) || 0,
    desc: String(raw.desc ?? raw.description ?? "").trim(),
    members,
    locked: Boolean(raw.locked),
    columnTitles:
      raw.columnTitles && typeof raw.columnTitles === "object"
        ? raw.columnTitles
        : {},
    archivedColumns: Array.isArray(raw.archivedColumns)
      ? raw.archivedColumns
      : [],
    nextSessionAt: String(raw.nextSessionAt || "").trim(),
    tasks: Array.isArray(raw.tasks) ? raw.tasks.map(normalizeTask) : [],
  };
}

/** Statut dérivé des dates : avant début → En attente ; après fin → Terminé ; sinon Actif. */
export const PROJECT_DATE_MIN = "2000-01-01";
export const PROJECT_DATE_MAX = "2100-12-31";

/** Date ISO AAAA-MM-JJ réelle (pas de 31/02) et dans la plage autorisée. */
export function isValidProjectDate(value) {
  const s = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return false;
  return s >= PROJECT_DATE_MIN && s <= PROJECT_DATE_MAX;
}

export function computeProjectStatusFromDates(startDate, endDate) {
  const today = new Date().toISOString().slice(0, 10);
  const start = String(startDate || "").trim();
  const end = String(endDate || "").trim();
  if (end && end < today) return "Terminé";
  if (start && start > today) return "En attente";
  return "Actif";
}

export function resolveProjectCoverUrl(project) {
  const custom = String(project?.coverUrl || "").trim();
  if (custom) return custom;
  const idx = Number(project?.cover) || 0;
  return COVER_URLS[idx % COVER_URLS.length];
}

export function normalizeTask(raw) {
  if (!raw || typeof raw !== "object") {
    return {
      id: "",
      columnKey: "todo",
      sortOrder: 0,
      priority: "Moyen",
      title: "",
      description: "",
      deadlineLine: "",
      commentsCount: 0,
      filesCount: 0,
      visibleAvatars: 0,
      extraAvatars: 0,
      tags: [],
      checklist: [],
      attachment: null,
    };
  }
  return {
    id: raw.id,
    projectId: raw.projectId ?? raw.project_id ?? null,
    columnKey: String(raw.columnKey ?? raw.column_key ?? "todo"),
    sortOrder: Number(raw.sortOrder ?? raw.sort_order ?? 0) || 0,
    priority: String(raw.priority || "Moyen"),
    title: String(raw.title || "").trim(),
    description: String(raw.description || "").trim(),
    deadlineLine: String(raw.deadlineLine ?? raw.deadline_line ?? "").trim(),
    commentsCount: Number(raw.commentsCount ?? raw.comments_count ?? 0) || 0,
    filesCount: Number(raw.filesCount ?? raw.files_count ?? 0) || 0,
    visibleAvatars: Number(raw.visibleAvatars ?? raw.visible_avatars ?? 0) || 0,
    extraAvatars: Number(raw.extraAvatars ?? raw.extra_avatars ?? 0) || 0,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    checklist: Array.isArray(raw.checklist) ? raw.checklist : [],
    attachment:
      raw.attachment && typeof raw.attachment === "object"
        ? raw.attachment
        : null,
  };
}

export function buildKanbanBoard(project, { sortBy = null } = {}) {
  if (!project) return null;
  const tasks = Array.isArray(project.tasks) ? [...project.tasks] : [];
  const archived = new Set(project.archivedColumns || []);
  const titles = { ...DEFAULT_COLUMN_TITLES, ...(project.columnTitles || {}) };

  const columns = ["todo", "doing", "done"]
    .filter((key) => !archived.has(key))
    .map((key) => {
      let colTasks = tasks.filter((t) => t.columnKey === key);
      if (sortBy === "priority") {
        const rank = { Élevé: 0, Moyen: 1, Faible: 2 };
        colTasks = [...colTasks].sort(
          (a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9),
        );
      } else if (sortBy === "title") {
        colTasks = [...colTasks].sort((a, b) =>
          a.title.localeCompare(b.title, "fr"),
        );
      } else {
        colTasks = [...colTasks].sort(
          (a, b) => a.sortOrder - b.sortOrder || Number(a.id) - Number(b.id),
        );
      }
      return {
        id: key,
        title: titles[key] || DEFAULT_COLUMN_TITLES[key],
        count: colTasks.length,
        tasks: colTasks,
        showAddSlot: key === "todo",
      };
    });

  return {
    project,
    backgroundImageUrl: resolveProjectCoverUrl(project),
    columns,
  };
}

export function buildTaskDetail(task, project) {
  if (!task) return null;
  const titles = {
    ...DEFAULT_COLUMN_TITLES,
    ...(project?.columnTitles || {}),
  };
  const members = Array.isArray(project?.members) ? project.members : [];
  return {
    id: task.id,
    columnKey: task.columnKey,
    columnTitle: titles[task.columnKey] || "Colonne",
    projectName: project?.name || "",
    projectId: project?.id,
    title: task.title,
    priority: task.priority,
    deadline: String(task.deadlineLine || "")
      .replace(/^Date limite\s*/i, "")
      .trim(),
    deadlineLine: task.deadlineLine || "",
    description: task.description || "",
    tags: task.tags || [],
    checklist: task.checklist || [],
    attachment: task.attachment,
    members: members.slice(0, 8).map((m, i) => ({
      photo: m.photo || "",
      initials: String(m.name || "?")
        .split(/\s+/)
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
      bg: ["#E8D4B8", "#C9D8F0", "#D8E8D4", "#E8D0E0"][i % 4],
      name: m.name,
    })),
    locked: Boolean(project?.locked),
    raw: task,
  };
}

export async function listProjects() {
  if (USE_MOCK_JSON) {
    const res = await fetch("/data/projets.json");
    if (!res.ok) throw new Error("Impossible de charger les projets");
    const data = await res.json();
    return (Array.isArray(data) ? data : []).map(normalizeProject);
  }
  const res = await fetch(`${API_BASE_URL}/projects`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Erreur API projets");
  return (await res.json()).map(normalizeProject);
}

export async function getProjectById(id) {
  if (USE_MOCK_JSON) {
    const list = await listProjects();
    return list.find((p) => String(p.id) === String(id)) || null;
  }
  const res = await fetch(`${API_BASE_URL}/projects/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Erreur API projet");
  return normalizeProject(await res.json());
}

export async function createProject(payload) {
  const res = await fetch(`${API_BASE_URL}/projects`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur création projet");
  }
  const project = normalizeProject(await res.json());
  notifyUpdated();
  return project;
}

export async function updateProject(id, payload) {
  const res = await fetch(`${API_BASE_URL}/projects/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur mise à jour projet");
  }
  const project = normalizeProject(await res.json());
  notifyUpdated();
  return project;
}

export async function deleteProject(id) {
  const res = await fetch(`${API_BASE_URL}/projects/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur suppression projet");
  }
  notifyUpdated();
  return res.json();
}

export async function createTask(projectId, payload) {
  const res = await fetch(
    `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/tasks`,
    {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur création tâche");
  }
  const task = normalizeTask(await res.json());
  notifyUpdated();
  return task;
}

export async function updateTask(projectId, taskId, payload) {
  const res = await fetch(
    `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur mise à jour tâche");
  }
  const task = normalizeTask(await res.json());
  notifyUpdated();
  return task;
}

export async function deleteTask(projectId, taskId) {
  const res = await fetch(
    `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur suppression tâche");
  }
  notifyUpdated();
  return res.json();
}
