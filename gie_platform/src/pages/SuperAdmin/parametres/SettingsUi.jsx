import React, { useEffect, useState } from "react";

export function SettingsPanel({ title, description, aside, children }) {
  return (
    <section className="admin-form-card admin-settings-panel">
      <header className="admin-settings-panel__head">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function SettingsGroup({ title, children }) {
  return (
    <div className="admin-settings-group">
      {title ? <h3 className="admin-settings-group__title">{title}</h3> : null}
      {children}
    </div>
  );
}

export function SettingsToggle({ checked, onChange, label, hint, disabled }) {
  return (
    <label className={`admin-param-toggle${checked ? " is-on" : ""}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
      />
      <span>
        <strong>{label}</strong>
        {hint ? <em>{hint}</em> : null}
      </span>
    </label>
  );
}

export function SettingsField({ label, help, full, children }) {
  return (
    <label className={`admin-field${full ? " admin-field--full" : ""}`}>
      <span>{label}</span>
      {children}
      {help ? <small className="admin-settings-help">{help}</small> : null}
    </label>
  );
}

export function SettingsNumber({ value, onChange, min, max, step = 1, fallback, disabled }) {
  const [draft, setDraft] = useState(String(value ?? ""));

  useEffect(() => {
    setDraft(String(value ?? ""));
  }, [value]);

  const commit = () => {
    const n = Math.round(Number(draft));
    const next = Number.isFinite(n) && draft !== "" ? Math.min(max, Math.max(min, n)) : fallback;
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      className="crm-input"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
      disabled={disabled}
    />
  );
}

export function SettingsSelect({ value, onChange, options, disabled }) {
  return (
    <select
      className="crm-select"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    >
      {options.map((opt) => {
        const o = typeof opt === "string" ? { value: opt, label: opt } : opt;
        return (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        );
      })}
    </select>
  );
}

export function StatusPill({ on, onLabel = "Activé", offLabel = "Désactivé", tone }) {
  const cls = tone || (on ? "on" : "off");
  return (
    <span className={`admin-settings-pill admin-settings-pill--${cls}`}>
      {on ? onLabel : offLabel}
    </span>
  );
}

export function SaveBar({ dirty, saving, status, onSave, onReset, canManage, meta, label = "Enregistrer", disabled }) {
  if (!canManage) {
    return (
      <div className="admin-settings-savebar">
        <p className="admin-empty-inline">Lecture seule : seul un super-admin peut modifier ces paramètres.</p>
      </div>
    );
  }
  return (
    <div className={`admin-settings-savebar${dirty ? " is-dirty" : ""}`}>
      <div className="admin-settings-savebar__info">
        {status ? (
          <p className={status.type === "error" ? "admin-error" : "admin-feedback"}>{status.text}</p>
        ) : dirty ? (
          <p className="admin-settings-savebar__dirty">Modifications non enregistrées</p>
        ) : (
          <p className="admin-form-meta">{meta || "Aucune modification en cours"}</p>
        )}
      </div>
      <div className="admin-settings-savebar__actions">
        {dirty ? (
          <button type="button" className="btn-secondary" onClick={onReset} disabled={saving}>
            Annuler
          </button>
        ) : null}
        <button
          type="button"
          className="btn-primary"
          onClick={onSave}
          disabled={!dirty || saving || disabled}
        >
          {saving ? "Enregistrement…" : label}
        </button>
      </div>
    </div>
  );
}
