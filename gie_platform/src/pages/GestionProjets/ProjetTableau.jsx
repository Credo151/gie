import React, { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { BoiteReceptionModal } from "../../components/features/projects/boite-reception";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import { TaskDetailModal } from "../../components/features/projects/task-detail";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import {
  getProjectById,
  buildKanbanBoard,
  buildTaskDetail,
  createTask,
  updateTask,
  deleteTask,
  updateProject,
  PROJECTS_UPDATED_EVENT,
} from "../../services/projetService";
import useProjectInbox from "../../components/features/projects/boite-reception/useProjectInbox";
import {
  getInboxThreads,
  markProjectActivityRead,
} from "../../services/projectMessagesService";
import TaskFormModal from "./TaskFormModal";
import "../../styles/projet-tableau.css";

const AVATAR_PALETTE = ["#E8D4B8", "#C9D8F0", "#D8E8D4", "#E8D0E0", "#D4E4EE", "#F0E0C4"];
const COLUMN_CYCLE = ["todo", "doing", "done"];

function makeAvatars(seed, count) {
  const initials = ["AK", "ML", "JP", "SB", "TN", "RC", "VD", "HF"];
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      initials: initials[(seed + i) % initials.length],
      bg: AVATAR_PALETTE[(seed + i) % AVATAR_PALETTE.length],
    });
  }
  return out;
}

function commentairesLabel(n) {
  if (n === 1) return "1 commentaire";
  return `${n} commentaires`;
}

function fichiersLabel(n) {
  if (n === 1) return "1 fichier";
  return `${n} fichiers`;
}

export function IconInbox() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden className="projet-tableau__inbox-icon">
      <path
        d="M16.25 2.5H3.75C3.41848 2.5 3.10054 2.6317 2.86612 2.86612C2.6317 3.10054 2.5 3.41848 2.5 3.75V16.25C2.5 16.5815 2.6317 16.8995 2.86612 17.1339C3.10054 17.3683 3.41848 17.5 3.75 17.5H16.25C16.5815 17.5 16.8995 17.3683 17.1339 17.1339C17.3683 16.8995 17.5 16.5815 17.5 16.25V3.75C17.5 3.41848 17.3683 3.10054 17.1339 2.86612C16.8995 2.6317 16.5815 2.5 16.25 2.5ZM16.25 3.75V11.875H14.0078C13.8437 11.8746 13.6812 11.9068 13.5297 11.9696C13.3781 12.0325 13.2406 12.1249 13.125 12.2414L11.6164 13.75H8.38359L6.875 12.2414C6.75935 12.1248 6.62168 12.0324 6.46999 11.9695C6.3183 11.9066 6.15562 11.8745 5.99141 11.875H3.75V3.75H16.25ZM16.25 16.25H3.75V13.125H5.99141L7.5 14.6336C7.61565 14.7502 7.75332 14.8426 7.90501 14.9055C8.0567 14.9684 8.21938 15.0005 8.38359 15H11.6164C11.7806 15.0005 11.9433 14.9684 12.095 14.9055C12.2467 14.8426 12.3843 14.7502 12.5 14.6336L14.0086 13.125H16.25V16.25Z"
        fill="var(--Couleurs-Primaire-950, #1E3A8A)"
      />
    </svg>
  );
}

function IconFile() {
  return (
    <svg width="14" height="16" viewBox="0 0 14 16" fill="none" aria-hidden>
      <path
        d="M8.5 1H2.5A1.5 1.5 0 001 2.5v11A1.5 1.5 0 002.5 15h9a1.5 1.5 0 001.5-1.5V5L8.5 1z"
        stroke="currentColor"
        strokeWidth="1.1"
        fill="none"
      />
      <path d="M8.5 1v4h4" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
  );
}

function IconBubbleSmall() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M4 4h12a2 2 0 012 2v6a2 2 0 01-2 2H9l-3.5 3.5V14H4a2 2 0 01-2-2V6a2 2 0 012-2z"
        stroke="currentColor"
        strokeWidth="1.2"
        fill="none"
      />
    </svg>
  );
}

export function nextColumn(current) {
  const i = COLUMN_CYCLE.indexOf(current);
  return COLUMN_CYCLE[(i + 1) % COLUMN_CYCLE.length];
}

const TASK_MENU_ITEMS = [
  { key: "edit", label: "Modifier la tâche", icon: "edit" },
  { key: "move", label: "Déplacer", icon: "refresh" },
  { key: "delete", label: "Supprimer", icon: "trash", danger: true },
];

/** Bouton « Boîte de réception » avec le nombre de messages non lus du projet. */
export function InboxButton({ unread = 0, onClick }) {
  return (
    <button type="button" className="projet-tableau__inbox" onClick={onClick}>
      <IconInbox />
      Boîte de réception
      {unread > 0 ? (
        <span
          className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-5 text-white"
          aria-label={`${unread} message${unread > 1 ? "s" : ""} non lu${unread > 1 ? "s" : ""}`}
        >
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
    </button>
  );
}

export function KanbanTaskCard({
  task,
  menuOpenId,
  setMenuOpenId,
  onOpen,
  onEdit,
  onMove,
  onDelete,
  locked,
  menuItems = TASK_MENU_ITEMS,
}) {
  const avatars = makeAvatars(task.title.length + String(task.id).length, task.visibleAvatars);

  return (
    <div
      className="kanban-task-card"
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(task)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen?.(task);
        }
      }}
    >
      <div className="kanban-task-card__top">
        <span className="kanban-task-card__priority" data-p={task.priority}>
          {task.priority}
        </span>
        <div className="kanban-task-card__menu" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <RowActionsMenu
            open={menuOpenId === task.id}
            onOpenChange={(v) => setMenuOpenId(v ? task.id : null)}
            triggerLabel="..."
            triggerClassName="products-actions-trigger"
            panelClassName="gestion-projets-actions-panel"
            items={menuItems}
            onAction={(key) => {
              setMenuOpenId(null);
              if (locked) {
                window.alert("Projet verrouillé.");
                return;
              }
              if (key === "edit") onEdit?.(task);
              else if (key === "move") onMove?.(task);
              else if (key === "delete") onDelete?.(task);
            }}
          />
        </div>
      </div>
      <h3 className="kanban-task-card__title">{task.title}</h3>
      <p className="kanban-task-card__desc">{task.description}</p>
      {task.tags?.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
          {task.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 999,
                background: "rgba(142,59,18,0.1)",
                color: "#8e3b12",
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}
      <div className="kanban-task-card__deadline">{task.deadlineLine}</div>
      <div className="kanban-task-card__footer">
        <div className="kanban-task-card__avatars">
          {avatars.map((a, i) => (
            <span key={i} className="kanban-task-card__avatar" style={{ background: a.bg }}>
              {a.initials}
            </span>
          ))}
          {task.extraAvatars > 0 ? (
            <span className="kanban-task-card__avatar kanban-task-card__avatar-more">+{task.extraAvatars}</span>
          ) : null}
        </div>
        <div className="kanban-task-card__meta">
          <span>
            <IconBubbleSmall />
            {commentairesLabel(task.commentsCount)}
          </span>
          <span>
            <IconFile />
            {fichiersLabel(task.filesCount || (task.attachment ? 1 : 0))}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function ProjetTableau() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [sortBy, setSortBy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [colMenuId, setColMenuId] = useState(null);
  const [taskMenuId, setTaskMenuId] = useState(null);
  const { inboxOpen, openInbox, closeInbox, unread: inboxUnread } = useProjectInbox(projectId, {
    getThreads: getInboxThreads,
    markActivityRead: markProjectActivityRead,
  });
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [taskFormInitial, setTaskFormInitial] = useState(null);
  const [taskFormColumn, setTaskFormColumn] = useState("todo");

  const reload = useCallback(() => {
    if (projectId == null || projectId === "") {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    getProjectById(projectId)
      .then((p) => {
        if (!p) {
          setNotFound(true);
          setProject(null);
          return;
        }
        setNotFound(false);
        setProject(p);
        setSelectedTask((prev) => {
          if (!prev) return prev;
          const fresh = (p.tasks || []).find((t) => String(t.id) === String(prev.id));
          return fresh || prev;
        });
      })
      .catch(() => {
        setNotFound(true);
        setProject(null);
      })
      .finally(() => setLoading(false));
  }, [projectId]);

  useEffect(() => {
    reload();
    const onUpd = () => reload();
    window.addEventListener(PROJECTS_UPDATED_EVENT, onUpd);
    return () => window.removeEventListener(PROJECTS_UPDATED_EVENT, onUpd);
  }, [reload]);

  if (loading) {
    return (
      <div className="projet-tableau">
        <div className="projet-tableau__inner">
          <p className="crm-detail-empty">Chargement du tableau…</p>
        </div>
      </div>
    );
  }

  if (notFound || !project) {
    return <Navigate to="/admin/gestion-projets" replace />;
  }

  const board = buildKanbanBoard(project, { sortBy });
  const { backgroundImageUrl, columns } = board;
  const locked = Boolean(project.locked);

  const openTask = (task) => {
    setSelectedTask(task);
    setTaskDetailOpen(true);
  };

  const handleMoveTask = async (task) => {
    try {
      await updateTask(project.id, task.id, {
        ...task,
        columnKey: nextColumn(task.columnKey),
      });
      reload();
    } catch (e) {
      window.alert(e?.message || "Impossible de déplacer la tâche.");
    }
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Supprimer la tâche « ${task.title} » ?`)) return;
    try {
      await deleteTask(project.id, task.id);
      setTaskDetailOpen(false);
      reload();
    } catch (e) {
      window.alert(e?.message || "Impossible de supprimer la tâche.");
    }
  };

  const handleColumnAction = async (key, col) => {
    setColMenuId(null);
    if (locked && key !== "sort") {
      window.alert("Projet verrouillé.");
      return;
    }
    if (key === "rename") {
      const next = window.prompt("Nouveau nom de la colonne :", col.title);
      if (next == null || !String(next).trim()) return;
      try {
        await updateProject(project.id, {
          ...project,
          columnTitles: {
            ...(project.columnTitles || {}),
            [col.id]: String(next).trim(),
          },
        });
        reload();
      } catch (e) {
        window.alert(e?.message || "Impossible de renommer.");
      }
      return;
    }
    if (key === "sort") {
      setSortBy((prev) => (prev === "priority" ? "title" : prev === "title" ? null : "priority"));
      return;
    }
    if (key === "archive") {
      if (!window.confirm(`Archiver la colonne « ${col.title} » ? (masquée du tableau)`)) return;
      try {
        const archived = [...new Set([...(project.archivedColumns || []), col.id])];
        await updateProject(project.id, { ...project, archivedColumns: archived });
        reload();
      } catch (e) {
        window.alert(e?.message || "Impossible d'archiver.");
      }
    }
  };

  const handleSaveTaskForm = async (payload) => {
    if (taskFormInitial?.id) {
      await updateTask(project.id, taskFormInitial.id, {
        ...taskFormInitial,
        ...payload,
      });
    } else {
      await createTask(project.id, payload);
    }
    reload();
  };

  const handleTaskDetailSave = async (patch) => {
    if (!selectedTask) return;
    const updated = await updateTask(project.id, selectedTask.id, {
      ...selectedTask,
      ...patch,
    });
    setSelectedTask(updated);
    reload();
  };

  return (
    <div className="projet-tableau">
      <div className="projet-tableau__inner">
        <nav className="projet-tableau__crumb" aria-label="Fil d’Ariane">
          <Link to="/admin/gestion-projets">Gestion projets</Link>
          <span className="projet-tableau__crumb-sep">/</span>
          <Link to="/admin/gestion-projets">Listes des projets</Link>
          <span className="projet-tableau__crumb-sep">/</span>
          <span className="projet-tableau__crumb-current">{project.name}</span>
        </nav>

        <div className="projet-tableau__stage">
          <div className="projet-tableau__stage-bg" style={{ backgroundImage: `url(${backgroundImageUrl})` }} aria-hidden />
          <div className="projet-tableau__stage-shade" aria-hidden />
          <header className="projet-tableau__cover">
            <div className="projet-tableau__toolbar-row">
              <div className="projet-tableau__toolbar-left">
                <button type="button" className="projet-tableau__back" onClick={() => navigate("/admin/gestion-projets")} aria-label="Retour">
                  <IconBackArrow />
                </button>
                <div className="projet-tableau__toolbar-title">
                  <span className="projet-tableau__toolbar-tableau">Tableau</span>
                  <h2 className="projet-tableau__cover-name">{project.name}</h2>
                  <span className="projet-tableau__cover-meta">
                    {project.status || "Actif"}
                    {locked ? " · Verrouillé" : ""}
                    {project.nextSessionAt ? ` · Séance : ${project.nextSessionAt}` : ""}
                  </span>
                </div>
              </div>
              <div className="projet-tableau__toolbar-actions">
                <button
                  type="button"
                  className="projet-tableau__inbox"
                  onClick={async () => {
                    try {
                      await updateProject(project.id, { locked: !locked });
                      reload();
                    } catch (e) {
                      window.alert(e?.message || "Verrouillage impossible.");
                    }
                  }}
                >
                  {locked ? "Déverrouiller" : "Verrouiller"}
                </button>
                <InboxButton unread={inboxUnread} onClick={openInbox} />
              </div>
            </div>
          </header>

          {sortBy ? (
            <p className="projet-tableau__sort-note">
              Tri local : {sortBy === "priority" ? "priorité" : "titre"} (recliquer « Trier » pour changer)
            </p>
          ) : null}

          <div className="projet-tableau__board">
            {columns.map((col) => (
              <section key={col.id} className="projet-tableau__column" aria-labelledby={`col-${col.id}`}>
                <div className="projet-tableau__column-head">
                  <div className="projet-tableau__column-title" id={`col-${col.id}`}>
                    {col.title}
                    <span className="projet-tableau__column-count">{col.count}</span>
                  </div>
                  <div className="projet-tableau__column-menu" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <RowActionsMenu
                      open={colMenuId === col.id}
                      onOpenChange={(v) => setColMenuId(v ? col.id : null)}
                      panelClassName="gestion-projets-actions-panel"
                      items={[
                        { key: "rename", label: "Renommer la colonne", icon: "edit" },
                        { key: "sort", label: "Trier les cartes", icon: "refresh" },
                        { key: "archive", label: "Archiver la colonne", icon: "trash", danger: true },
                      ]}
                      onAction={(key) => handleColumnAction(key, col)}
                    />
                  </div>
                </div>

                <div className="projet-tableau__cards">
                  {col.showAddSlot ? (
                    <button
                      type="button"
                      className="projet-tableau__add-slot"
                      aria-label="Ajouter une tâche"
                      onClick={() => {
                        if (locked) {
                          window.alert("Projet verrouillé.");
                          return;
                        }
                        setTaskFormInitial(null);
                        setTaskFormColumn(col.id);
                        setTaskFormOpen(true);
                      }}
                    >
                      <span aria-hidden>+</span>
                    </button>
                  ) : null}
                  {col.tasks.map((task) => (
                    <KanbanTaskCard
                      key={task.id}
                      task={task}
                      menuOpenId={taskMenuId}
                      setMenuOpenId={setTaskMenuId}
                      locked={locked}
                      onOpen={openTask}
                      onEdit={(t) => {
                        setTaskFormInitial(t);
                        setTaskFormColumn(t.columnKey);
                        setTaskFormOpen(true);
                      }}
                      onMove={handleMoveTask}
                      onDelete={handleDeleteTask}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>

      <BoiteReceptionModal
        open={inboxOpen}
        onClose={closeInbox}
        projectId={project?.id ?? null}
      />
      <TaskFormModal
        open={taskFormOpen}
        onClose={() => setTaskFormOpen(false)}
        initial={taskFormInitial}
        defaultColumn={taskFormColumn}
        onSave={handleSaveTaskForm}
      />
      <TaskDetailModal
        open={taskDetailOpen}
        onClose={() => setTaskDetailOpen(false)}
        detail={selectedTask ? buildTaskDetail(selectedTask, project) : null}
        onSave={handleTaskDetailSave}
        onDelete={() => selectedTask && handleDeleteTask(selectedTask)}
      />
    </div>
  );
}
