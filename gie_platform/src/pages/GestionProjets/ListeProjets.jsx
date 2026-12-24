import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import PlusIcon from "../../components/icons/PlusIcon";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import TablePagination from "../../components/ui/TablePagination";
import EmptyState, { ListSkeleton } from "../../components/ui/EmptyState";
import {
  COVER_URLS,
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  PROJECTS_UPDATED_EVENT,
  computeProjectStatusFromDates,
  resolveProjectCoverUrl,
} from "../../services/projetService";
import "../../styles/gestion-projets.css";
import NouveauProjetModal from "./NouveauProjetModal";

const FALLBACK_DESC =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam.";

function parseDeadlineToIso(raw) {
  const t = String(raw || "").trim();
  if (!t) return new Date().toISOString().slice(0, 10);
  const d = new Date(t);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return new Date().toISOString().slice(0, 10);
}

function normalizeProjectStatus(raw) {
  const s = String(raw || "").trim();
  if (s === "En attente" || s === "Terminé" || s === "Actif") return s;
  return "Actif";
}

function statusToBadgeKey(status) {
  if (status === "En attente") return "attente";
  if (status === "Terminé") return "termine";
  return "actif";
}
function formatDeadlineUpper(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d
    .toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })
    .toUpperCase();
}

function IconCalendarRow() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden style={{ flexShrink: 0 }}>
      <rect x="3" y="4.5" width="14" height="12" rx="2" stroke="#8e3b12" strokeWidth="1.4" />
      <path d="M3 8h14" stroke="#8e3b12" strokeWidth="1.4" />
      <text x="10" y="15.5" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#8e3b12">
        12
      </text>
    </svg>
  );
}

function IconBubble() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M4 3.5h12a2 2 0 012 2v7a2 2 0 01-2 2H9.2L5.5 17.2V14.5H4a2 2 0 01-2-2v-7a2 2 0 012-2z"
        stroke="currentColor"
        strokeWidth="1.3"
        fill="rgba(184, 115, 10, 0.12)"
      />
    </svg>
  );
}

function IconAddMember() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <rect x="3" y="5" width="10" height="9" rx="1.2" stroke="currentColor" strokeWidth="1.25" />
      <path d="M6 8.5h4M8 6.5v4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path
        d="M14 10.5l3 2.2V7"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

function IconSchedule() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <rect x="3.5" y="4" width="13" height="12" rx="2" stroke="currentColor" strokeWidth="1.3" />
      <path d="M3.5 8h13" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="14" cy="6" r="1.2" fill="currentColor" />
    </svg>
  );
}

function IconLock() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <rect x="5" y="9" width="10" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M7 9V7a3 3 0 016 0v2"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

const AVATAR_PALETTE = ["#E8D4B8", "#C9D8F0", "#D8E8D4", "#E8D0E0", "#D4E4EE", "#F0E0C4"];

function makeMembers(seed, count) {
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

const STATUS_CYCLE = ["Actif", "En attente", "Terminé"];

function nextStatus(current) {
  const i = STATUS_CYCLE.indexOf(current);
  return STATUS_CYCLE[(i + 1) % STATUS_CYCLE.length];
}

export default function ListeProjets() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [nouveauProjetOpen, setNouveauProjetOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const perPage = 6;

  const reload = useCallback(() => {
    setLoading(true);
    listProjects()
      .then(setProjects)
      .catch(() => setProjects([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
    const onUpd = () => reload();
    window.addEventListener(PROJECTS_UPDATED_EVENT, onUpd);
    return () => window.removeEventListener(PROJECTS_UPDATED_EVENT, onUpd);
  }, [reload]);

  const pageCount = Math.max(1, Math.ceil(projects.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return projects.slice(start, start + perPage);
  }, [projects, page]);

  const handleMenuAction = async (key, project) => {
    setMenuOpenId(null);
    if (key === "edit" || key === "member") {
      if (project.locked && key === "edit") {
        window.alert("Projet verrouillé. Déverrouillez-le avant de le modifier.");
        return;
      }
      setEditingProject(project);
      return;
    }
    if (key === "status") {
      try {
        await updateProject(project.id, {
          ...project,
          status: nextStatus(project.status),
        });
        reload();
      } catch (e) {
        window.alert(e?.message || "Impossible de changer le statut.");
      }
      return;
    }
    if (key === "session") {
      const current = project.nextSessionAt || "";
      const value = window.prompt(
        "Date / heure de la prochaine séance (ex. 2026-10-20 14:00) :",
        current,
      );
      if (value == null) return;
      try {
        await updateProject(project.id, {
          ...project,
          nextSessionAt: String(value).trim(),
        });
        reload();
      } catch (e) {
        window.alert(e?.message || "Impossible d'enregistrer la séance.");
      }
      return;
    }
    if (key === "lock") {
      try {
        await updateProject(project.id, { locked: !project.locked });
        reload();
      } catch (e) {
        window.alert(e?.message || "Impossible de changer le verrouillage.");
      }
      return;
    }
    if (key === "delete") {
      if (project.locked) {
        window.alert("Projet verrouillé. Déverrouillez-le avant de le supprimer.");
        return;
      }
      if (!window.confirm(`Supprimer le projet « ${project.name} » ?`)) return;
      try {
        await deleteProject(project.id);
        reload();
      } catch (e) {
        window.alert(e?.message || "Impossible de supprimer le projet.");
      }
    }
  };

  const payloadFromDraft = (draft, existing = null) => {
    const members = draft.members || [];
    const visibleMembers = Math.min(members.length, 4);
    const extraMembers = Math.max(0, members.length - visibleMembers);
    const startDate = String(draft.startDate || "").trim();
    const deadline = draft.deadline
      ? parseDeadlineToIso(draft.deadline)
      : "";
    const status = normalizeProjectStatus(
      draft.status ||
        draft.userStatus ||
        computeProjectStatusFromDates(startDate, deadline),
    );
    const coverUrl = String(draft.coverUrl || existing?.coverUrl || "").trim();
    return {
      name: draft.name,
      status,
      startDate,
      deadline,
      cover: existing?.cover ?? Math.floor(Math.random() * COVER_URLS.length),
      coverUrl,
      comments: existing?.comments ?? 0,
      members,
      visibleMembers,
      extraMembers,
      desc: draft.description.trim() || existing?.desc || FALLBACK_DESC,
      locked: existing?.locked ?? false,
      columnTitles: existing?.columnTitles || {},
      archivedColumns: existing?.archivedColumns || [],
      nextSessionAt: existing?.nextSessionAt || "",
    };
  };

  const handleSaveNouveauProjet = async (draft) => {
    const created = await createProject(payloadFromDraft(draft));
    setNouveauProjetOpen(false);
    setPage(1);
    reload();
    if (created?.id != null) navigate(`/admin/gestion-projets/${created.id}`);
  };

  const handleSaveEditProjet = async (draft) => {
    if (!editingProject) return;
    await updateProject(editingProject.id, payloadFromDraft(draft, editingProject));
    setEditingProject(null);
    reload();
  };

  return (
    <div className="gestion-projets-page">
      <NouveauProjetModal
        open={nouveauProjetOpen}
        onClose={() => setNouveauProjetOpen(false)}
        onSave={handleSaveNouveauProjet}
      />
      <NouveauProjetModal
        open={!!editingProject}
        initial={editingProject}
        title={
          editingProject
            ? `Modifier — ${editingProject.name}`
            : "Modifier le projet"
        }
        onClose={() => setEditingProject(null)}
        onSave={handleSaveEditProjet}
      />

      <header className="gestion-projets-page__head">
        <h1 className="gestion-projets-page__title">Liste des projets</h1>
        <button
          type="button"
          className="gestion-projets-page__btn-new"
          onClick={() => setNouveauProjetOpen(true)}
        >
          <PlusIcon />
          <span>Nouveau projet</span>
        </button>
      </header>

      {loading ? <ListSkeleton label="Chargement des projets…" /> : null}

      {!loading && !paginated.length ? (
        <EmptyState
          icon="project"
          title="Aucun projet"
          hint="Créez un projet pour planifier les tâches, suivre l'avancement sur un tableau et collaborer avec votre équipe."
          actions={
            <button type="button" className="btn-primary" onClick={() => setNouveauProjetOpen(true)}>
              <PlusIcon />
              <span>Nouveau projet</span>
            </button>
          }
        />
      ) : null}

      <div className="projects-grid">
        {paginated.map((project) => {
          const coverUrl = resolveProjectCoverUrl(project);
          const realMembers = Array.isArray(project.members) ? project.members : [];
          const members =
            realMembers.length > 0
              ? realMembers.slice(0, project.visibleMembers || 4).map((m, i) => ({
                  initials: String(m.name || "?")
                    .split(/\s+/)
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase(),
                  bg: AVATAR_PALETTE[i % AVATAR_PALETTE.length],
                  photo: m.photo,
                  role: m.role,
                }))
              : makeMembers(project.name.length, project.visibleMembers);
          return (
            <article
              key={project.id}
              className={`project-card project-card--clickable${project.locked ? " project-card--locked" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/admin/gestion-projets/${project.id}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate(`/admin/gestion-projets/${project.id}`);
                }
              }}
            >
              <div
                className="project-card__header"
                style={{ backgroundImage: `url(${coverUrl})` }}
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
                        items={[
                          { key: "edit", label: "Éditer le projet", icon: "edit" },
                          { key: "status", label: "Changer le statut", icon: "refresh" },
                          { key: "member", label: "Gérer les membres", icon: <IconAddMember /> },
                          {
                            key: "session",
                            label: project.nextSessionAt
                              ? `Séance : ${project.nextSessionAt}`
                              : "Programmer une séance",
                            icon: <IconSchedule />,
                          },
                          {
                            key: "lock",
                            label: project.locked ? "Déverrouiller" : "Verrouiller",
                            icon: <IconLock />,
                          },
                          { key: "delete", label: "Supprimer le projet", icon: "trash", danger: true },
                        ]}
                        onAction={(k) => handleMenuAction(k, project)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="project-card__body">
                <p className="project-card__desc">{project.desc}</p>
                <div className="project-card__deadline">
                  <IconCalendarRow />
                  <span className="project-card__deadline-label">
                    {project.startDate ? "Période" : "Date fin"}
                  </span>
                  <span className="project-card__deadline-date">
                    {project.startDate
                      ? `${formatDeadlineUpper(project.startDate)} → ${
                          project.deadline
                            ? formatDeadlineUpper(project.deadline)
                            : "—"
                        }`
                      : formatDeadlineUpper(project.deadline)}
                  </span>
                </div>
              </div>

              <footer className="project-card__footer">
                <div className="project-card__team-pill">
                  <div className="project-card__avatars" aria-label="Membres de l’équipe">
                    {members.map((m, i) => (
                      <span
                        key={`${project.id}-m-${i}`}
                        className="project-card__avatar"
                        style={{ background: m.bg }}
                        title={m.initials}
                      >
                        {m.initials}
                      </span>
                    ))}
                    {project.extraMembers > 0 ? (
                      <span className="project-card__avatar project-card__avatar-more">+{project.extraMembers}</span>
                    ) : null}
                  </div>
                </div>
                <div className="project-card__comments-pill" title="Commentaires">
                  <IconBubble />
                  <span>+{project.comments}</span>
                </div>
              </footer>
            </article>
          );
        })}
      </div>

      {projects.length ? (
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={projects.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} projets`}
        />
      ) : null}
    </div>
  );
}
