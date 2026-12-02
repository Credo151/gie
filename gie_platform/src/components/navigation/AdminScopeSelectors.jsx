import React from "react";
import { cn } from "@/lib/utils";
import {
  setAdminFiliale,
  setAdminScope,
} from "../../services/adminScopeContext";
import useAdminScopeCatalogue from "../../hooks/useAdminScopeCatalogue";
import useAdminScopeSocietes from "../../hooks/useAdminScopeSocietes";

/** Liste déroulante compacte avec libellé : même gabarit que les pastilles de contexte. */
function ScopeSelect({
  label,
  value,
  onChange,
  disabled,
  tone,
  placeholder,
  options,
  className,
}) {
  return (
    <label
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-semibold leading-none transition-colors",
        tone === "groupe" &&
          "border-blue-300 bg-blue-50 text-[var(--Couleurs-Primaire-950,#1E3A8A)]",
        tone === "filiale" && "border-sky-300 bg-sky-50 text-sky-950",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:brightness-95",
        className,
      )}
    >
      <span className="shrink-0 font-medium text-slate-600">{label}</span>
      <select
        className={cn(
          "w-auto max-w-[14rem] shrink-0 truncate border-0 bg-transparent py-0 pr-1 text-[13px] font-bold text-inherit outline-none focus-visible:underline",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
        )}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.length === 0 ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Groupes Quitus — à gauche de la topbar (le premier est choisi par défaut). */
export function AdminGroupSelect({ className }) {
  const { scope, groupes, chargement } = useAdminScopeCatalogue();

  const handleChange = (id) => {
    const groupe = groupes.find((g) => g.id === id);
    if (groupe) setAdminScope(groupe, groupe.filiales[0] || null);
  };

  return (
    <ScopeSelect
      label="Groupe"
      tone="groupe"
      value={scope.groupId}
      onChange={handleChange}
      disabled={groupes.length === 0}
      placeholder={chargement ? "Chargement…" : "Aucun groupe"}
      options={groupes.map((g) => ({ id: g.id, name: g.name }))}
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
    <ScopeSelect
      label="Filiale"
      tone="filiale"
      value={scope.filialeCode}
      onChange={handleChange}
      disabled={filiales.length === 0}
      placeholder={chargement ? "Chargement…" : "Aucune filiale"}
      options={filiales.map((f) => ({ id: f.code, name: f.name }))}
      className={cn("hidden sm:inline-flex", className)}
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

