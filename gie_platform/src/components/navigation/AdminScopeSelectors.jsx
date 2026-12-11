import React from "react";
import { cn } from "@/lib/utils";
import {
  setAdminFiliale,
  setAdminScope,
} from "../../services/adminScopeContext";
import useAdminScopeCatalogue from "../../hooks/useAdminScopeCatalogue";
import useAdminScopeSocietes from "../../hooks/useAdminScopeSocietes";
import ScopeDropdown from "./ScopeDropdown";
import "../../styles/scope-dropdown.css";

/** Groupes Quitus — à gauche de la topbar (le premier est choisi par défaut). */
export function AdminGroupSelect({ className }) {
  const { scope, groupes, chargement } = useAdminScopeCatalogue();

  const handleChange = (id) => {
    const groupe = groupes.find((g) => g.id === id);
    if (groupe) setAdminScope(groupe, groupe.filiales[0] || null);
  };

  return (
    <ScopeDropdown
      tone="groupe"
      aria-label="Groupe"
      value={scope.groupId}
      onChange={handleChange}
      disabled={groupes.length === 0 || chargement}
      placeholder={chargement ? "Chargement…" : "Aucun groupe"}
      options={groupes.map((g) => ({ id: g.id, value: g.id, label: g.name }))}
      className={className}
    />
  );
}

/** Filiales du groupe choisi — près des icônes de la topbar. */
export function AdminFilialeSelect({ className }) {
  const { scope, filiales, chargement } = useAdminScopeCatalogue();

  const handleChange = (code) => {
    const filiale = filiales.find((f) => f.code === code);
    if (filiale) setAdminFiliale(filiale);
  };

  return (
    <ScopeDropdown
      tone="filiale"
      aria-label="Filiale"
      value={scope.filialeCode}
      onChange={handleChange}
      disabled={filiales.length === 0 || chargement}
      placeholder={chargement ? "Chargement…" : "Aucune filiale"}
      options={filiales.map((f) => ({
        id: f.code,
        value: f.code,
        label: f.name,
      }))}
      hiddenClassName="hidden sm:inline-flex"
      className={className}
    />
  );
}

/**
 * Milieu de la topbar : nom de la société Quitus qui tient la comptabilité
 * de la filiale choisie (groupe + filiale).
 */
export function AdminScopeSociete({ className }) {
  const { scope } = useAdminScopeCatalogue();
  const { societes: correspondantes, chargement } =
    useAdminScopeSocietes(scope);

  if (chargement || !scope.filialeCode) return null;

  const principale = correspondantes[0];
  const autres = correspondantes.length - 1;
  const titre = principale
    ? `Société : ${correspondantes.map((s) => s.legalName).join(", ")}`
    : "Aucune société Quitus pour cette filiale";

  return (
    <div
      className={cn(
        "topbar-quitus flex min-w-0 flex-1 items-center",
        className,
      )}
      aria-label="Société comptable"
    >
      <span
        className={cn(
          "inline-flex h-9 min-w-[6.5rem] max-w-full items-center gap-1.5 overflow-hidden rounded-md border px-3 text-[13px] font-semibold leading-none",
          principale
            ? "border-emerald-300 bg-emerald-50 text-emerald-900"
            : "border-slate-200 bg-white text-slate-500",
        )}
        title={titre}
      >
        <em className="hidden shrink-0 not-italic font-medium text-slate-600 xl:inline">
          Société
        </em>
        <strong className="min-w-0 truncate font-bold tracking-tight">
          {principale ? principale.legalName : "Aucune société"}
        </strong>
        {autres > 0 ? (
          <span className="shrink-0 rounded bg-emerald-200/70 px-1.5 py-0.5 text-[11px] font-bold">
            +{autres}
          </span>
        ) : null}
      </span>
    </div>
  );
}
