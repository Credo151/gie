import React from "react";
import { Link } from "react-router-dom";

/**
 * Fil d'Ariane réutilisable.
 * @param {{ label: string, to?: string, current?: boolean }[]} items
 * @param {Function} onLinkClick - Callback optionnelle quand on clique sur un lien
 */
export default function BreadcrumbTrail({ items = [], onLinkClick }) {
  return (
    <nav className="breadcrumb-trail" aria-label="Fil d'Ariane">
      {items.map((it, i) => (
        <span key={`${it.label}-${i}`} className="breadcrumb-trail__segment">
          {i > 0 && <span className="breadcrumb-trail__sep"> / </span>}
          {it.to ? (
            <Link 
              className="breadcrumb-trail__link" 
              to={it.to}
              onClick={() => onLinkClick && onLinkClick()}
            >
              {it.label}
            </Link>
          ) : (
            <span className={it.current ? "breadcrumb-trail__current" : undefined}>{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
