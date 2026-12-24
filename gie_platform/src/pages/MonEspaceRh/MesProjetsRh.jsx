import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, FolderOpen } from "lucide-react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { getMyProjects } from "../../services/employeePortalService";
import { PROJECT_ACTIVITY_EVENT } from "../../services/projectMessagesService";
import { resolveProjectCoverUrl } from "../../services/projetService";
import { formatProjectDate } from "./projetEmployeUtils";
import ProjetDetailsModal from "./ProjetDetailsModal";
import "../../styles/gestion-projets.css";

const AVATAR_PALETTE = ["#E8D4B8", "#C9D8F0", "#D8E8D4", "#E8D0E0", "#D4E4EE", "#F0E0C4"];
const VISIBLE_MEMBERS = 4;

function statusToBadgeKey(status) {
  if (status === "En attente") return "attente";
  if (status === "Terminé") return "termine";
  return "actif";
}

function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const MENU_ITEMS = [
  { key: "open", label: "Ouvrir le projet", icon: <FolderOpen className="size-4" aria-hidden /> },
  { key: "details", label: "Détails", icon: "eye" },
];

export default function MesProjetsRh() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [detailsProject, setDetailsProject] = useState(null);

  const reload = useCallback(async () => {
    try {
      setProjects(await getMyProjects());
      setError("");
    } catch (err) {
      setError(err.message || "Impossible de charger vos projets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    window.addEventListener(PROJECT_ACTIVITY_EVENT, reload);
    return () => window.removeEventListener(PROJECT_ACTIVITY_EVENT, reload);
  }, [reload]);

  const openBoard = (project) => navigate(`/mon-espace/projets/${project.id}`);

  const handleMenuAction = (key, project) => {
    setMenuOpenId(null);
    if (key === "open") openBoard(project);
    else if (key === "details") setDetailsProject(project);
  };

  return (
    <div className="employee-page employee-page--admin">
      <header className="employee-page__head">
        <h1>Mes projets</h1>
        <p className="employee-page__intro">
          Les projets auxquels vous êtes assigné : suivez les tâches, faites-les avancer et
          échangez avec l&apos;équipe.
        </p>
      </header>

      {loading ? (
        <p className="employee-page-loading">Chargement…</p>
      ) : error ? (
        <div className="employee-empty">
          <p>{error}</p>
        </div>
      ) : projects.length === 0 ? (
        <div className="employee-empty">
          <p>Vous n&apos;êtes membre d&apos;aucun projet pour le moment.</p>
        </div>
      ) : (
        <div className="projects-grid">
          {projects.map((project) => {
            const members = project.members || [];
            const extra = Math.max(0, members.length - VISIBLE_MEMBERS);
            return (
              <article
                key={project.id}
                className={`project-card project-card--clickable${project.locked ? " project-card--locked" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => openBoard(project)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openBoard(project);
                  }
                }}
              >
                <div
                  className="project-card__header"
                  style={{ backgroundImage: `url(${resolveProjectCoverUrl(project)})` }}
                >
                  <div className="project-card__header-top">
                    <h2 className="project-card__title">
                      {project.name}
                      {project.locked ? " 🔒" : ""}
                    </h2>
                    <div className="project-card__header-right">
                      <span className="project-card__badge" data-status={statusToBadgeKey(project.status)}>
                        {project.status}
                      </span>
                      <div
                        className="project-card__menu-wrap"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <RowActionsMenu
                          open={menuOpenId === project.id}
                          onOpenChange={(v) => setMenuOpenId(v ? project.id : null)}
                          triggerClassName="project-card__actions-trigger products-actions-trigger"
                          panelClassName="gestion-projets-actions-panel"
                          items={MENU_ITEMS}
                          onAction={(k) => handleMenuAction(k, project)}
                        />
                      </div>
                    </div>
                  </div>
                  {project.unread > 0 ? (
                    <span className="mt-2 inline-flex w-fit rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white shadow">
                      {project.unread > 99 ? "99+" : project.unread} nouveauté{project.unread > 1 ? "s" : ""}
                    </span>
                  ) : null}
                </div>

                <div className="project-card__body">
                  <p className="project-card__desc">{project.desc}</p>
                  <div className="project-card__deadline">
                    <CalendarDays className="size-5 shrink-0 text-[#8e3b12]" aria-hidden />
                    <span className="project-card__deadline-label">Période</span>
                    <span className="project-card__deadline-date">
                      {formatProjectDate(project.startDate)} → {formatProjectDate(project.deadline)}
                    </span>
                  </div>
                </div>

                <footer className="project-card__footer">
                  <div className="project-card__team-pill">
                    <div className="project-card__avatars" aria-label="Membres de l’équipe">
                      {members.slice(0, VISIBLE_MEMBERS).map((m, i) => (
                        <span
                          key={`${project.id}-m-${i}`}
                          className="project-card__avatar"
                          style={{ background: AVATAR_PALETTE[i % AVATAR_PALETTE.length] }}
                          title={m.name}
                        >
                          {initials(m.name)}
                        </span>
                      ))}
                      {extra > 0 ? (
                        <span className="project-card__avatar project-card__avatar-more">+{extra}</span>
                      ) : null}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-600">
                    {project.myRole === "chef" ? "Chef de projet" : "Membre"} · {project.tasksDone}/
                    {project.tasksTotal} tâches
                  </span>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      <ProjetDetailsModal
        project={detailsProject}
        onClose={() => setDetailsProject(null)}
        onOpenBoard={() => detailsProject && openBoard(detailsProject)}
      />
    </div>
  );
}
