import React from "react";
import {
  ACCESS_LEVEL_HINT,
  ACCESS_LEVEL_OPTIONS,
  ACCESS_WRITE,
  PLATFORM_ADMIN_MODULES,
  PLATFORM_FULL_ACCESS_ROLES,
} from "../../../constants/platformRoles";

/** Matrice d'accès modules portail admin (accès total / partiel / aucun). */
export default function GieUserModulePermissionsField({
  permissions,
  onChange,
  role,
  disabled = false,
}) {
  const isFullAccess = PLATFORM_FULL_ACCESS_ROLES.includes(role);

  return (
    <fieldset className="admin-permissions-fieldset">
      <legend>Accès aux modules</legend>
      <p className="admin-permissions-hint">
        {isFullAccess
          ? "Ce rôle dispose automatiquement d'un accès total à toutes les sections du portail."
          : ACCESS_LEVEL_HINT}
      </p>
      <div className="admin-permissions-table" role="table">
        <div className="admin-permissions-table__head" role="row">
          <span role="columnheader">Module</span>
          <span role="columnheader">Niveau d&apos;accès</span>
        </div>
        {PLATFORM_ADMIN_MODULES.map((mod) => {
          const value = isFullAccess
            ? ACCESS_WRITE
            : permissions?.[mod.key] || "none";

          return (
            <div
              key={mod.key}
              className="admin-permissions-table__row"
              role="row"
            >
              <span className="admin-permissions-table__label" role="cell">
                {mod.label}
              </span>
              <div className="admin-permissions-table__select" role="cell">
                {isFullAccess ? (
                  <span className="admin-permissions-badge">Accès total</span>
                ) : (
                  <select
                    className="crm-select"
                    value={value}
                    disabled={disabled}
                    aria-label={`Accès ${mod.label}`}
                    onChange={(e) =>
                      onChange?.({
                        ...permissions,
                        [mod.key]: e.target.value,
                      })
                    }
                  >
                    {ACCESS_LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
