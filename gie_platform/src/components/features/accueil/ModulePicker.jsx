import React, { useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  ChartColumn,
  Check,
  FileText,
  FolderKanban,
  Package,
  Plus,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";

const MODULES = [
  {
    key: "rh",
    title: "Ressources humaines",
    text: "Employés, organigramme, congés, paie, présences, recrutement et documents.",
    Icon: Users,
  },
  { key: "crm", title: "CRM", text: "Clients, opportunités et tickets d’assistance.", Icon: BriefcaseBusiness },
  { key: "factures", title: "Facturation", text: "Factures, avoirs, promotions et abonnements.", Icon: Receipt },
  { key: "produits", title: "Produits & stocks", text: "Catalogue, entrepôts, fournisseurs et commandes.", Icon: Package },
  { key: "projets", title: "Projets", text: "Suivi, tâches et collaboration d’équipe.", Icon: FolderKanban },
  { key: "finances", title: "Gestion financière", text: "Comptabilité, trésorerie et flux financiers.", Icon: Wallet },
  { key: "statistiques", title: "Statistiques", text: "Indicateurs et tableaux de bord de performance.", Icon: ChartColumn },
  { key: "administrations", title: "Administrations", text: "Contrats, agendas et documents internes.", Icon: FileText },
];

export default function ModulePicker({ onRequestDemo }) {
  const [selected, setSelected] = useState(() => new Set(["rh"]));

  const toggle = (key) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const chosen = MODULES.filter((module) => selected.has(module.key));
  const allSelected = chosen.length === MODULES.length;

  return (
    <div className="lp-picker">
      <div className="lp-picker__grid">
        {MODULES.map((module) => {
          const isOn = selected.has(module.key);
          return (
            <button
              key={module.key}
              type="button"
              aria-pressed={isOn}
              className={`lp-picker__item${isOn ? " is-on" : ""}`}
              onClick={() => toggle(module.key)}
            >
              <span className="lp-picker__top">
                <span className="lp-icon">
                  <module.Icon size={20} strokeWidth={1.8} />
                </span>
                <span className="lp-picker__check" aria-hidden="true">
                  {isOn ? <Check size={15} strokeWidth={3} /> : <Plus size={15} strokeWidth={2.5} />}
                </span>
              </span>
              <b>{module.title}</b>
              <span className="lp-picker__text">{module.text}</span>
              <span className="lp-tag">Disponible</span>
            </button>
          );
        })}
      </div>

      <aside className="lp-picker__summary" aria-live="polite">
        <p className="lp-picker__label">Votre configuration</p>
        <p className="lp-picker__count">
          <strong>{chosen.length}</strong>
          <span>{chosen.length > 1 ? "modules sélectionnés" : "module sélectionné"}</span>
        </p>
        {chosen.length ? (
          <ul className="lp-picker__chosen">
            {chosen.map((module) => (
              <li key={module.key}>
                <Check size={14} strokeWidth={2.6} />
                {module.title}
              </li>
            ))}
          </ul>
        ) : (
          <p className="lp-picker__empty">Cliquez sur les modules qui vous intéressent.</p>
        )}
        <button
          type="button"
          className="lp-picker__all"
          onClick={() =>
            setSelected(allSelected ? new Set() : new Set(MODULES.map((module) => module.key)))
          }
        >
          {allSelected ? "Tout désélectionner" : "Tout sélectionner"}
        </button>
        <button
          type="button"
          className="accueil-btn accueil-btn--primary accueil-btn--lg lp-picker__cta"
          disabled={!chosen.length}
          onClick={() => onRequestDemo(chosen.map((module) => module.title))}
        >
          Demander une démo
          <ArrowRight size={18} />
        </button>
      </aside>
    </div>
  );
}
