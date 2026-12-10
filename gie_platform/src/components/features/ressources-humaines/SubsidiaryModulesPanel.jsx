import React, { useEffect, useMemo, useState } from "react";
import {
 ALL_MODULE_KEYS,
 MODULE_LABELS,
 QUITUS_DEPENDENT_MODULES,
} from "../../../constants/routes";
import { updateSubsidiaryModules } from "../../../services/groupService";

/**
 * Pilotage des modules d'une filiale par le siège (plafond = modules du holding).
 */
export default function SubsidiaryModulesPanel({
 filiale,
 holdingModules = [],
 holdingWithQuitus = false,
 onSaved,
}) {
 const plafond = useMemo(() => {
 const fromHolding = (holdingModules || [])
 .filter((m) => m && m.enabled !== false)
 .map((m) => m.moduleKey || m.key || m)
 .filter(Boolean);
 return fromHolding.length ? fromHolding : [...ALL_MODULE_KEYS];
 }, [holdingModules]);

 const initial = useMemo(() => {
 return (filiale?.modules || [])
 .filter((m) => m.enabled)
 .map((m) => m.moduleKey);
 }, [filiale]);

 const [selected, setSelected] = useState(initial);
 const [saving, setSaving] = useState(false);
 const [error, setError] = useState("");
 const [ok, setOk] = useState("");

 useEffect(() => {
 setSelected(initial);
 setError("");
 setOk("");
 }, [initial]);

 const withQuitus = Boolean(filiale?.withQuitus || holdingWithQuitus);

 const toggle = (key) => {
 if (!plafond.includes(key)) return;
 if (QUITUS_DEPENDENT_MODULES.includes(key) && !withQuitus) return;
 setSelected((prev) =>
 prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
 );
 setOk("");
 setError("");
 };

 const save = async () => {
 if (!filiale?.id || saving) return;
 setSaving(true);
 setError("");
 setOk("");
 try {
 const updated = await updateSubsidiaryModules(filiale.id, selected);
 setOk("Modules enregistrés.");
 onSaved?.(updated);
 } catch (err) {
 setError(err.message || "Impossible d'enregistrer les modules");
 } finally {
 setSaving(false);
 }
 };

 return (
 <section className="rh-group-detail-card" aria-labelledby="filiale-modules">
 <div className="rh-group-modules__head">
 <h2 id="filiale-modules" className="rh-group-detail-card__title">
 Modules de la filiale
 </h2>
 <button
 type="button"
 className="btn-primary"
 disabled={saving}
 onClick={save}
 >
 {saving ? "Enregistrement…" : "Enregistrer"}
 </button>
 </div>
 <p className="rh-group-modules__hint">
 Le siège active ou suspend les modules pour cette filiale. Les modules
 Factures, Produits et Finance nécessitent l&apos;offre Quitus du groupe.
 {withQuitus
 ? " Offre Quitus active (héritée du siège)."
 : " Offre Quitus inactive sur le siège."}
 </p>
 {error ? <p className="rh-group-error">{error}</p> : null}
 {ok ? <p className="rh-group-modules__ok">{ok}</p> : null}
 <div className="rh-group-modules__grid">
 {ALL_MODULE_KEYS.map((key) => {
 const inPlafond = plafond.includes(key);
 const quitusOnly = QUITUS_DEPENDENT_MODULES.includes(key);
 const locked = !inPlafond || (quitusOnly && !withQuitus);
 const on = selected.includes(key);
 return (
 <button
 key={key}
 type="button"
 aria-pressed={on}
 disabled={locked}
 onClick={() => toggle(key)}
 className={`rh-group-modules__chip${on ? " is-on" : ""}${
 locked ? " is-locked" : ""
 }`}
 >
 <span className="rh-group-modules__check" aria-hidden>
 {on ? "✓" : ""}
 </span>
 <span>{MODULE_LABELS[key] || key}</span>
 {quitusOnly ? (
 <span className="rh-group-modules__badge">Quitus</span>
 ) : null}
 </button>
 );
 })}
 </div>
 </section>
 );
}
