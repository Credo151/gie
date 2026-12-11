import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link2, Link2Off, RefreshCw } from "lucide-react";
import {
  clearLienQuitus,
  fetchLienQuitus,
  getLienQuitus,
  listSocietesQuitusPourLien,
  saveLienQuitus,
} from "../../../services/quitusLinkService";

/**
 * Association dossier Quitus pour une filiale (siège via x-company-id).
 */
export default function SubsidiaryQuitusLinkPanel({
  filiale,
  holdingWithQuitus = false,
  onSaved,
}) {
  const companyId = filiale?.id != null ? String(filiale.id) : "";
  const withQuitus = Boolean(
    filiale?.withQuitus || holdingWithQuitus,
  );

  const [societes, setSocietes] = useState([]);
  const [lien, setLien] = useState(() =>
    companyId ? getLienQuitus(companyId) : null,
  );
  const [choixId, setChoixId] = useState(
    () => (companyId ? getLienQuitus(companyId)?.societeId : "") || "",
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const charger = useCallback(() => {
    if (!companyId) return Promise.resolve();
    setLoading(true);
    setError("");
    return Promise.all([
      listSocietesQuitusPourLien().catch(() => []),
      fetchLienQuitus(companyId).catch(() => getLienQuitus(companyId)),
    ])
      .then(([liste, actuel]) => {
        setSocietes(Array.isArray(liste) ? liste : []);
        setLien(actuel);
        if (actuel?.societeId) setChoixId(actuel.societeId);
      })
      .catch((err) => {
        setError(err.message || "Impossible de charger le lien Quitus.");
        setSocietes([]);
      })
      .finally(() => setLoading(false));
  }, [companyId]);

  useEffect(() => {
    charger();
  }, [charger]);

  const groupes = useMemo(() => {
    const map = new Map();
    for (const s of societes) {
      const gid = s.groupeId || "autres";
      if (!map.has(gid)) {
        map.set(gid, {
          id: gid,
          libelle: s.groupeLibelle || "Autres",
        });
      }
    }
    return [...map.values()];
  }, [societes]);

  const societeChoisie = useMemo(
    () => societes.find((s) => String(s.id) === String(choixId)) || null,
    [societes, choixId],
  );

  const memeChoix =
    Boolean(lien?.societeId) &&
    String(lien.societeId) === String(choixId || "");

  const handleAssocier = async (e) => {
    e.preventDefault();
    if (!companyId || !societeChoisie || saving || memeChoix) return;
    setSaving(true);
    setError("");
    setOk("");
    try {
      const next = await saveLienQuitus(societeChoisie, companyId);
      setLien(next);
      setChoixId(next?.societeId || choixId);
      setOk("Dossier Quitus associé à la filiale.");
      onSaved?.(next);
    } catch (err) {
      setError(err.message || "Association impossible.");
    } finally {
      setSaving(false);
    }
  };

  const handleDissocier = async () => {
    if (!companyId || saving) return;
    setSaving(true);
    setError("");
    setOk("");
    try {
      await clearLienQuitus(companyId);
      setLien(null);
      setChoixId("");
      setOk("Lien Quitus dissocié.");
      onSaved?.(null);
    } catch (err) {
      setError(err.message || "Dissociation impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="rh-group-detail-card"
      aria-labelledby="filiale-quitus-link"
    >
      <div className="rh-group-modules__head">
        <h2 id="filiale-quitus-link" className="rh-group-detail-card__title">
          Dossier Quitus
        </h2>
        <button
          type="button"
          className="btn-outline"
          onClick={charger}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden />
          Actualiser
        </button>
      </div>

      <p className="rh-group-modules__hint">
        Lien optionnel société Quitus pour cette filiale (compta). L&apos;offre
        GIE + Quitus est pilotée au niveau du siège
        {withQuitus ? " (active)." : " (inactive — activez-la sur le siège)."}
      </p>

      {!withQuitus ? (
        <p className="rh-group-detail__hint">
          Offre Quitus inactive : Factures / Produits / Finance restent
          indisponibles pour cette filiale.
        </p>
      ) : null}

      {error ? <p className="rh-group-error">{error}</p> : null}
      {ok ? <p className="rh-group-modules__ok">{ok}</p> : null}

      {loading ? (
        <p className="rh-group-loading">Chargement du lien Quitus…</p>
      ) : (
        <>
          {lien?.societeId ? (
            <div className="rh-group-quitus-linked">
              <p className="rh-group-quitus-linked__label">
                <Link2 size={14} aria-hidden />
                Lié : {lien.legalName || lien.societeId}
                {lien.filialeNom ? ` · ${lien.filialeNom}` : ""}
              </p>
              <button
                type="button"
                className="btn-outline btn-outline--danger"
                disabled={saving}
                onClick={handleDissocier}
              >
                <Link2Off size={14} aria-hidden />
                Dissocier
              </button>
            </div>
          ) : null}

          <form className="rh-group-quitus-form" onSubmit={handleAssocier}>
            {societes.length === 0 ? (
              <p className="rh-group-detail__hint">
                Aucun dossier Quitus disponible pour cette entreprise. Créez ou
                activez le dossier côté Quitus, puis actualisez.
              </p>
            ) : (
              <label className="rh-group-quitus-form__label">
                Société Quitus
                <select
                  className="rh-group-quitus-form__select"
                  value={choixId}
                  onChange={(e) => {
                    setChoixId(e.target.value);
                    setOk("");
                    setError("");
                  }}
                  disabled={!withQuitus}
                >
                  <option value="">— Choisir une société —</option>
                  {groupes.map((groupe) => (
                    <optgroup key={groupe.id} label={groupe.libelle}>
                      {societes
                        .filter((s) => s.groupeId === groupe.id)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.filialeNom || s.filialeCode} · {s.legalName}
                            {s.currencyCode ? ` (${s.currencyCode})` : ""}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            )}

            <div className="rh-group-quitus-form__actions">
              <button
                type="submit"
                className="btn-primary"
                disabled={
                  saving ||
                  !withQuitus ||
                  !choixId ||
                  memeChoix ||
                  societes.length === 0
                }
              >
                <Link2 size={14} aria-hidden />
                {saving
                  ? "Association…"
                  : memeChoix
                    ? "Déjà associée"
                    : "Associer"}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
