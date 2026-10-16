import React, { useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { BoiteReceptionModal } from "../../components/features/projects/boite-reception";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import { TaskDetailModal } from "../../components/features/projects/task-detail";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { getKanbanBoard } from "../../mocks/gestionProjetsSample";
import { getTaskDetailFromKanban } from "../../mocks/projetTaskDetailSample";
import "../../styles/projet-tableau.css";

const AVATAR_PALETTE = ["#E8D4B8", "#C9D8F0", "#D8E8D4", "#E8D0E0", "#D4E4EE", "#F0E0C4"];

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

function IconInbox() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden className="projet-tableau__inbox-icon">
      <path
        d="M16.25 2.5H3.75C3.41848 2.5 3.10054 2.6317 2.86612 2.86612C2.6317 3.10054 2.5 3.41848 2.5 3.75V16.25C2.5 16.5815 2.6317 16.8995 2.86612 17.1339C3.10054 17.3683 3.41848 17.5 3.75 17.5H16.25C16.5815 17.5 16.8995 17.3683 17.1339 17.1339C17.3683 16.8995 17.5 16.5815 17.5 16.25V3.75C17.5 3.41848 17.3683 3.10054 17.1339 2.86612C16.8995 2.6317 16.5815 2.5 16.25 2.5ZM16.25 3.75V11.875H14.0078C13.8437 11.8746 13.6812 11.9068 13.5297 11.9696C13.3781 12.0325 13.2406 12.1249 13.125 12.2414L11.6164 13.75H8.38359L6.875 12.2414C6.75935 12.1248 6.62168 12.0324 6.46999 11.9695C6.3183 11.9066 6.15562 11.8745 5.99141 11.875H3.75V3.75H16.25ZM16.25 16.25H3.75V13.125H5.99141L7.5 14.6336C7.61565 14.7502 7.75332 14.8426 7.90501 14.9055C8.0567 14.9684 8.21938 15.0005 8.38359 15H11.6164C11.7806 15.0005 11.9433 14.9684 12.095 14.9055C12.2467 14.8426 12.3843 14.7502 12.5 14.6336L14.0086 13.125H16.25V16.25Z"
        fill="#431805"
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

function KanbanTaskCard({ task, menuOpenId, setMenuOpenId }) {
  const avatars = makeAvatars(task.title.length + task.id.length, task.visibleAvatars);

  return (
    <div className="kanban-task-card">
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
            items={[
              { key: "edit", label: "Modifier la tâche", icon: "edit" },
              { key: "move", label: "Déplacer", icon: "refresh" },
              { key: "delete", label: "Supprimer", icon: "trash", danger: true },
            ]}
            onAction={(key) => {
              if (key === "edit") window.alert(`Modifier (démo) : ${task.title}`);
              else if (key === "move") window.alert(`Déplacer (démo) : ${task.title}`);
              else if (key === "delete") window.alert(`Supprimer (démo) : ${task.title}`);
            }}
          />
        </div>
      </div>
      <h3 className="kanban-task-card__title">{task.title}</h3>
      <p className="kanban-task-card__desc">{task.description}</p>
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
            {fichiersLabel(task.filesCount)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function ProjetTableau() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const board = useMemo(() => getKanbanBoard(projectId), [projectId]);
  const [colMenuId, setColMenuId] = useState(null);
  const [taskMenuId, setTaskMenuId] = useState(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);

  if (!board) {
    return <Navigate to="/gestion-projets" replace />;
  }

  const { project, backgroundImageUrl, columns } = board;
  const crumbProject = `Projets ${project.name}`;

  return (
    <div className="projet-tableau">
      <div className="projet-tableau__bg" style={{ backgroundImage: `url(${backgroundImageUrl})` }} aria-hidden />
      <div className="projet-tableau__bg-dim" aria-hidden />

      <div className="projet-tableau__inner">
        <nav className="projet-tableau__crumb" aria-label="Fil d’Ariane">
          <Link to="/gestion-projets">Gestion projets</Link>
          <span className="projet-tableau__crumb-sep">/</span>
          <Link to="/gestion-projets">Listes des projets</Link>
          <span className="projet-tableau__crumb-sep">/</span>
          <span className="projet-tableau__crumb-current">{crumbProject}</span>
        </nav>

        <header className="projet-tableau__toolbar">
          <div className="projet-tableau__toolbar-row">
            <div className="projet-tableau__toolbar-left">
              <button type="button" className="projet-tableau__back" onClick={() => navigate("/gestion-projets")} aria-label="Retour">
                <IconBackArrow />
              </button>
              <div className="projet-tableau__toolbar-title">
                <span className="projet-tableau__toolbar-tableau">Tableau</span>
                <span className="projet-tableau__toolbar-pill">{project.name}</span>
              </div>
            </div>
            <button type="button" className="projet-tableau__inbox" onClick={() => setInboxOpen(true)}>
              <IconInbox />
              Boîte de réception
            </button>
          </div>
        </header>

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
                    onAction={(key) => window.alert(`${key} (démo) — ${col.title}`)}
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
                      const firstTask = col.tasks[0];
                      setSelectedTask(firstTask || null);
                      setTaskDetailOpen(true);
                    }}
                  >
                    <span aria-hidden>+</span>
                  </button>
                ) : null}
                {col.tasks.map((task) => (
                  <KanbanTaskCard key={task.id} task={task} menuOpenId={taskMenuId} setMenuOpenId={setTaskMenuId} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      <BoiteReceptionModal open={inboxOpen} onClose={() => setInboxOpen(false)} />
      <TaskDetailModal
        open={taskDetailOpen}
        onClose={() => setTaskDetailOpen(false)}
        detail={selectedTask ? getTaskDetailFromKanban(selectedTask, project.name) : null}
      />
    </div>
  );
}
