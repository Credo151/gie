import React from "react";
import {
  PERMISSION_ACTION_LABELS,
  grantKey,
  toggleCatalogAction,
  toggleGrant,
} from "../../../constants/permissionCatalog";

export default function PermissionCards({
  catalog,
  grants,
  customPermissions = [],
  custom = {},
  readOnly = false,
  reference = false,
  dictionary = false,
  selection = {},
  onGrantsChange,
  onCustomChange,
  onSelectionChange,
}) {
  return (
    <div className="perm-grid">
      {catalog.map((card) => (
        <section key={card.key} className="perm-card">
          <header className="perm-card__head">
            <div>
              <h3>{card.label}</h3>
              <p>{card.description}</p>
            </div>
            <span>
              {card.submodules.length} sous-module{card.submodules.length > 1 ? "s" : ""}
            </span>
          </header>
          <div className="perm-card__body">
            {card.submodules.map((submodule) => {
              const key = grantKey(card.accessKey, submodule.key);
              const selected = new Set(
                dictionary ? selection?.[key] || [] : grants?.[key] || [],
              );
              const showChecks = dictionary || !readOnly;
              return (
                <div key={submodule.key} className="perm-sub">
                  <h4>{submodule.label}</h4>
                  {showChecks ? (
                    <div className="perm-checks">
                      {submodule.actions.map((action) => (
                        <label key={action}>
                          <input
                            type="checkbox"
                            checked={selected.has(action)}
                            disabled={readOnly}
                            onChange={(event) => {
                              if (readOnly) return;
                              if (dictionary) {
                                onSelectionChange?.(
                                  toggleCatalogAction(
                                    selection,
                                    card.accessKey,
                                    submodule,
                                    action,
                                    event.target.checked,
                                  ),
                                );
                                return;
                              }
                              onGrantsChange?.(
                                toggleGrant(
                                  grants,
                                  card.accessKey,
                                  submodule,
                                  action,
                                  event.target.checked,
                                ),
                              );
                            }}
                          />
                          {PERMISSION_ACTION_LABELS[action]}
                        </label>
                      ))}
                    </div>
                  ) : reference ? (
                    <ul className="perm-chips">
                      {submodule.actions.map((action) => (
                        <li key={action} className="is-ref">
                          {PERMISSION_ACTION_LABELS[action]}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <ul className="perm-chips">
                      {submodule.actions.map((action) => (
                        <li
                          key={action}
                          className={selected.has(action) ? "is-on" : "is-off"}
                        >
                          {PERMISSION_ACTION_LABELS[action]}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {customPermissions.length ? (
        <section className="perm-card">
          <header className="perm-card__head">
            <div>
              <h3>Permissions personnalisées</h3>
              <p>
                Repères propres à l&apos;entreprise. Elles n&apos;ouvrent pas encore d&apos;écran
                tant qu&apos;elles ne sont pas branchées.
              </p>
            </div>
          </header>
          <div className="perm-card__body">
            {customPermissions.map((perm) => (
              <div key={perm.id} className="perm-sub">
                <h4>{perm.label}</h4>
                {perm.description ? <p className="perm-sub__hint">{perm.description}</p> : null}
                {readOnly ? (
                  <ul className="perm-chips">
                    <li className={custom[perm.id] ? "is-on" : "is-off"}>Attribuée</li>
                  </ul>
                ) : (
                  <label className="perm-custom-check">
                    <input
                      type="checkbox"
                      checked={Boolean(custom[perm.id])}
                      onChange={(event) =>
                        onCustomChange?.({
                          ...custom,
                          [perm.id]: event.target.checked,
                        })
                      }
                    />
                    Accorder cette permission
                  </label>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
