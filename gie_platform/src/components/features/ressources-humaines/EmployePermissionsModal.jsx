import React, { useEffect, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import LoadingState from "../../ui/LoadingState";
import {
  ACCESS_NONE,
  COMPANY_ACTION_LABELS,
  COMPANY_PERMISSION_LABELS,
} from "../../../constants/platformRoles";
import { NIVEAUX } from "../../../pages/Organisation/groupRoles";
import {
  getEmployePermissions,
  saveEmployePermissions,
} from "../../../services/employesService";
import "../../../styles/organisation.css";
import "../../../styles/parametres-entreprise.css";
import "../../../styles/rh-nouvel-employe.css";

function emptyDraft() {
  return {
    permissions: Object.fromEntries(
      Object.keys(COMPANY_PERMISSION_LABELS).map((key) => [key, ACCESS_NONE]),
    ),
    actions: Object.fromEntries(
      Object.keys(COMPANY_ACTION_LABELS).map((key) => [key, false]),
    ),
  };
}

export default function EmployePermissionsModal({ employe, onClose }) {
  const [draft, setDraft] = useState(emptyDraft);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!employe) return undefined;
    let cancelled = false;
    setLoading(true);
    setLoaded(false);
    setError("");
    getEmployePermissions(employe.id)
      .then((data) => {
        if (cancelled) return;
        setDraft({
          permissions: { ...emptyDraft().permissions, ...(data.permissions || {}) },
          actions: { ...emptyDraft().actions, ...(data.actions || {}) },
        });
        setLoaded(true);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Impossible de charger les autorisations.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [employe]);

  if (!employe) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await saveEmployePermissions(employe.id, draft);
      onClose(true);
    } catch (err) {
      setError(err.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceModal
      open
      onClose={() => onClose(false)}
      className="products-modal--center pe-edit-modal pe-edit-modal--wide org-nomination-modal employe-permissions-modal"
      ariaLabel={`Permissions de ${employe.fullName}`}
    >
      <h3 className="pe-edit-modal__title">Permissions</h3>
      <p className="org-section-intro">
        {employe.fullName} reste dans Mon espace. Ces droits ouvrent des modules
        d&apos;administration et certaines actions.
      </p>
      {loading ? (
        <LoadingState label="Chargement des autorisations…" />
      ) : !loaded ? (
        <>
          {error ? <p className="pe-form-error">{error}</p> : null}
          <div className="pe-edit-form__actions">
            <button type="button" className="pe-btn pe-btn--ghost" onClick={() => onClose(false)}>
              Fermer
            </button>
          </div>
        </>
      ) : (
        <form className="pe-edit-form" onSubmit={handleSubmit}>
          <div className="org-perm-block">
            <h4>Modules</h4>
            <table className="org-perm-table">
              <thead>
                <tr>
                  <th>Module</th>
                  {NIVEAUX.map((niveau) => (
                    <th key={niveau.value}>{niveau.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.keys(COMPANY_PERMISSION_LABELS).map((key) => (
                  <tr key={key}>
                    <td>{COMPANY_PERMISSION_LABELS[key]}</td>
                    {NIVEAUX.map((niveau) => (
                      <td key={niveau.value}>
                        <input
                          type="radio"
                          name={`employe-perm-${key}`}
                          checked={(draft.permissions[key] || ACCESS_NONE) === niveau.value}
                          onChange={() =>
                            setDraft((prev) => ({
                              ...prev,
                              permissions: { ...prev.permissions, [key]: niveau.value },
                            }))
                          }
                          aria-label={`${COMPANY_PERMISSION_LABELS[key]} : ${niveau.label}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="org-perm-block">
            <h4>Actions RH</h4>
            <div className="org-action-list">
              {Object.keys(COMPANY_ACTION_LABELS).map((key) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.actions[key])}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        actions: { ...prev.actions, [key]: e.target.checked },
                      }))
                    }
                  />
                  <span>{COMPANY_ACTION_LABELS[key]}</span>
                </label>
              ))}
            </div>
          </div>
          {error ? <p className="pe-form-error">{error}</p> : null}
          <div className="pe-edit-form__actions">
            <button type="button" className="pe-btn pe-btn--ghost" onClick={() => onClose(false)}>
              Annuler
            </button>
            <button type="submit" className="pe-btn pe-btn--primary" disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      )}
    </SurfaceModal>
  );
}
