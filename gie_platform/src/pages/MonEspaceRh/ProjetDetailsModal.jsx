import React from "react";
import { CalendarDays, Clock, Lock, X } from "lucide-react";
import SurfaceModal from "../../components/ui/SurfaceModal";
import { resolveProjectCoverUrl } from "../../services/projetService";
import { formatProjectDate, PROJECT_STATUS_CLASS } from "./projetEmployeUtils";

function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <div className="text-sm text-slate-800">{children}</div>
    </div>
  );
}

/** Fiche d'un projet pour un membre : consultation sans ouvrir le tableau. */
export default function ProjetDetailsModal({ project, onClose, onOpenBoard }) {
  if (!project) return null;
  const progress = project.tasksTotal ? Math.round((project.tasksDone / project.tasksTotal) * 100) : 0;
  const members = Array.isArray(project.members) ? project.members : [];

  return (
    <SurfaceModal open onClose={onClose} ariaLabel={`Détails du projet ${project.name}`} className="!w-[min(640px,100%)] !overflow-hidden !p-0">
      <div
        className="relative h-32 w-full bg-slate-200 bg-cover bg-center"
        style={{ backgroundImage: `url(${resolveProjectCoverUrl(project)})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-full border-0 bg-white/90 text-slate-700"
        >
          <X className="size-4" aria-hidden />
        </button>
        <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center gap-2">
          <h2 className="m-0 text-lg font-bold text-white">{project.name}</h2>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              PROJECT_STATUS_CLASS[project.status] || PROJECT_STATUS_CLASS.Actif
            }`}
          >
            {project.status}
          </span>
          {project.locked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
              <Lock className="size-3" aria-hidden />
              Verrouillé
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-5 p-5 text-left">
        <Field label="Description">
          <p className="m-0 whitespace-pre-line text-slate-700">{project.desc || "—"}</p>
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Période">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 text-slate-400" aria-hidden />
              {formatProjectDate(project.startDate)} → {formatProjectDate(project.deadline)}
            </span>
          </Field>
          <Field label="Prochaine séance">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4 text-slate-400" aria-hidden />
              {project.nextSessionAt || "Aucune"}
            </span>
          </Field>
          <Field label="Mon rôle">{project.myRole === "chef" ? "Chef de projet" : "Membre"}</Field>
        </div>

        <Field label="Avancement">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-slate-500">
              {project.tasksDone}/{project.tasksTotal} tâche{project.tasksTotal > 1 ? "s" : ""} terminée
              {project.tasksDone > 1 ? "s" : ""} ({progress} %)
            </span>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[var(--brand-primary,#2563EB)]"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </Field>

        <Field label={`Équipe (${members.length})`}>
          {members.length === 0 ? (
            "—"
          ) : (
            <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
              {members.map((m, i) => (
                <li key={`${m.id || m.name}-${i}`} className="flex items-center gap-2">
                  {m.photo ? (
                    <img src={m.photo} alt="" className="size-8 rounded-full object-cover" />
                  ) : (
                    <span className="inline-flex size-8 items-center justify-center rounded-full bg-[var(--brand-select,#DBEAFE)] text-xs font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
                      {initials(m.name)}
                    </span>
                  )}
                  <span className="text-sm text-slate-800">{m.name}</span>
                  {m.role === "chef" ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Chef
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Field>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Fermer
          </button>
          <button type="button" className="btn-primary" onClick={onOpenBoard}>
            Ouvrir le projet
          </button>
        </div>
      </div>
    </SurfaceModal>
  );
}
