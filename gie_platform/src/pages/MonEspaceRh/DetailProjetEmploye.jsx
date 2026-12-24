import React, { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { BoiteReceptionModal } from "../../components/features/projects/boite-reception";
import useProjectInbox from "../../components/features/projects/boite-reception/useProjectInbox";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import { TaskDetailModal } from "../../components/features/projects/task-detail";
import {
  getMyProject,
  markMyProjectActivityRead,
  myProjectChatApi,
  updateMyProjectTask,
} from "../../services/employeePortalService";
import { buildKanbanBoard, buildTaskDetail, normalizeProject, normalizeTask } from "../../services/projetService";
import { InboxButton, KanbanTaskCard, nextColumn } from "../GestionProjets/ProjetTableau";
import "../../styles/projet-tableau.css";

const MEMBER_TASK_MENU = [{ key: "move", label: "Déplacer", icon: "refresh" }];
const BOARD_REFRESH_MS = 30000;

/** Premier élément de check-list dont l'état « fait » a changé. */
function toggledChecklistIndex(before = [], after = []) {
  return after.findIndex((item, i) => Boolean(item?.done) !== Boolean(before[i]?.done));
}

export default function DetailProjetEmploye() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [myRole, setMyRole] = useState("membre");
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [taskMenuId, setTaskMenuId] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const { inboxOpen, openInbox, closeInbox, unread } = useProjectInbox(projectId, {
    getThreads: myProjectChatApi.getThreads,
    markActivityRead: markMyProjectActivityRead,
  });

  const reload = useCallback(async () => {
    try {
      const raw = await getMyProject(projectId);
      const p = normalizeProject(raw);
      setProject(p);
      setMyRole(raw.myRole || "membre");
      setNotFound(false);
      setSelectedTask((prev) =>
        prev ? p.tasks.find((t) => String(t.id) === String(prev.id)) || null : prev,
      );
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    reload();
    const timer = window.setInterval(reload, BOARD_REFRESH_MS);
    return () => window.clearInterval(timer);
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

  if (notFound || !project) return <Navigate to="/mon-espace/projets" replace />;

  const readOnly = project.locked || project.status === "Terminé";
  const { backgroundImageUrl, columns } = buildKanbanBoard(project);

  const applyTask = (raw) => {
    const updated = normalizeTask(raw);
    setProject((p) => ({
      ...p,
      tasks: p.tasks.map((t) => (String(t.id) === String(updated.id) ? updated : t)),
    }));
    setSelectedTask((prev) => (prev && String(prev.id) === String(updated.id) ? updated : prev));
  };

  const guardReadOnly = () => {
    if (!readOnly) return false;
    window.alert(project.locked ? "Projet verrouillé." : "Projet terminé : les tâches sont en lecture seule.");
    return true;
  };

  const handleMove = async (task) => {
    if (guardReadOnly()) return;
    try {
      applyTask(await updateMyProjectTask(project.id, task.id, { columnKey: nextColumn(task.columnKey) }));
    } catch (e) {
      window.alert(e?.message || "Impossible de déplacer la tâche.");
      reload();
    }
  };

  const handleDetailSave = async (patch) => {
    if (!selectedTask || guardReadOnly()) return;
    if (!Array.isArray(patch.checklist)) {
      window.alert("Seul un gestionnaire du projet peut modifier ces informations.");
      return;
    }
    const index = toggledChecklistIndex(selectedTask.checklist, patch.checklist);
    if (index < 0 || index >= selectedTask.checklist.length) {
      window.alert("Seul un gestionnaire du projet peut ajouter des éléments à la check-list.");
      return;
    }
    try {
      applyTask(
        await updateMyProjectTask(project.id, selectedTask.id, {
          checklistIndex: index,
          done: Boolean(patch.checklist[index]?.done),
        }),
      );
    } catch (e) {
      window.alert(e?.message || "Mise à jour impossible.");
      reload();
    }
  };

  return (
    <div className="projet-tableau">
      <div className="projet-tableau__inner">
        <nav className="projet-tableau__crumb" aria-label="Fil d’Ariane">
          <Link to="/mon-espace/projets">Mes projets</Link>
          <span className="projet-tableau__crumb-sep">/</span>
          <span className="projet-tableau__crumb-current">{project.name}</span>
        </nav>

        <div className="projet-tableau__stage">
          <div className="projet-tableau__stage-bg" style={{ backgroundImage: `url(${backgroundImageUrl})` }} aria-hidden />
          <div className="projet-tableau__stage-shade" aria-hidden />
          <header className="projet-tableau__cover">
            <div className="projet-tableau__toolbar-row">
              <div className="projet-tableau__toolbar-left">
                <button
                  type="button"
                  className="projet-tableau__back"
                  onClick={() => navigate("/mon-espace/projets")}
                  aria-label="Retour"
                >
                  <IconBackArrow />
                </button>
                <div className="projet-tableau__toolbar-title">
                  <span className="projet-tableau__toolbar-tableau">Tableau</span>
                  <h2 className="projet-tableau__cover-name">{project.name}</h2>
                  <span className="projet-tableau__cover-meta">
                    {project.status || "Actif"}
                    {project.locked ? " · Verrouillé" : ""}
                    {myRole === "chef" ? " · Chef de projet" : " · Membre"}
                    {project.nextSessionAt ? ` · Séance : ${project.nextSessionAt}` : ""}
                  </span>
                </div>
              </div>
              <div className="projet-tableau__toolbar-actions">
                <InboxButton unread={unread} onClick={openInbox} />
              </div>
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
                </div>
                <div className="projet-tableau__cards">
                  {col.tasks.map((task) => (
                    <KanbanTaskCard
                      key={task.id}
                      task={task}
                      menuOpenId={taskMenuId}
                      setMenuOpenId={setTaskMenuId}
                      locked={readOnly}
                      menuItems={MEMBER_TASK_MENU}
                      onOpen={setSelectedTask}
                      onMove={handleMove}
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
        projectId={project.id}
        api={myProjectChatApi}
      />
      <TaskDetailModal
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        detail={selectedTask ? { ...buildTaskDetail(selectedTask, project), locked: readOnly } : null}
        onSave={handleDetailSave}
      />
    </div>
  );
}
