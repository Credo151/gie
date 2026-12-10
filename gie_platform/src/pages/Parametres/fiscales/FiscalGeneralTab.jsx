import React, { useEffect, useMemo, useState } from "react";
import ListPageHeader from "../../../components/ui/ListPageHeader";
import {
  COUNTRY_CURRENCY_OPTIONS,
  getDeviseForPays,
} from "../../../constants/countriesCurrencies";
import { ARRONDIS_NET } from "../../../utils/payroll";
import {
  BULLETIN_TEMPLATE_OPTIONS,
  getDefaultBulletinTemplateIdForPays,
  getBulletinTemplateById,
} from "../../../payroll/bulletinTemplates";

const ARRONDI_OPTIONS = [
  { value: "entier", label: "Entier (sans décimale)" },
  { value: "2decimales", label: "2 décimales" },
];

export default function FiscalGeneralTab({ value, onChange }) {
  const [draft, setDraft] = useState(value);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const setField = (key, next) => {
    setDraft((prev) => ({ ...prev, [key]: next }));
    setSaved(false);
  };

  const defaultTemplateId = useMemo(
    () => getDefaultBulletinTemplateIdForPays(draft.pays),
    [draft.pays],
  );
  const defaultTemplate = getBulletinTemplateById(defaultTemplateId);
  const effectiveTemplateId = draft.bulletinTemplateId || defaultTemplateId;
  const effectiveTemplate = getBulletinTemplateById(effectiveTemplateId);

  const handlePaysChange = (pays) => {
    const devise = getDeviseForPays(pays);
    setDraft((prev) => ({
      ...prev,
      pays,
      devise: devise || prev.devise,
      // Changer de pays : on revient à l'héritage (plus d'override forcé).
      bulletinTemplateId: "",
    }));
    setSaved(false);
  };

  const handleSave = () => {
    onChange(draft);
    setSaved(true);
  };

  const paysInList = COUNTRY_CURRENCY_OPTIONS.some((c) => c.pays === draft.pays);

  return (
    <>
      <ListPageHeader
        className="pp-section-header"
        actions={
          <button type="button" className="btn-primary" onClick={handleSave}>
            Enregistrer
          </button>
        }
      />

      <form
        className="pf-form"
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
      >
        <div className="pf-form-grid">
          <label className="pf-field">
            <span>Pays</span>
            <select
              className="crm-select"
              value={draft.pays || ""}
              onChange={(e) => handlePaysChange(e.target.value)}
              required
            >
              <option value="" disabled>
                Sélectionner un pays
              </option>
              {!paysInList && draft.pays ? (
                <option value={draft.pays}>{draft.pays}</option>
              ) : null}
              {COUNTRY_CURRENCY_OPTIONS.map((c) => (
                <option key={c.pays} value={c.pays}>
                  {c.pays}
                </option>
              ))}
            </select>
          </label>
          <label className="pf-field">
            <span>Devise</span>
            <input
              value={draft.devise || ""}
              readOnly
              tabIndex={-1}
              aria-readonly="true"
              placeholder="Selon le pays"
              title="Remplie automatiquement selon le pays"
            />
          </label>
          <label className="pf-field">
            <span>Arrondi des montants</span>
            <select
              className="crm-select"
              value={draft.arrondi || "entier"}
              onChange={(e) => setField("arrondi", e.target.value)}
            >
              {ARRONDI_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <label className="pf-field">
            <span>Arrondi du net à payer (bulletins)</span>
            <select
              className="crm-select"
              value={String(draft.arrondiNet ?? 0)}
              onChange={(e) => setField("arrondiNet", Number(e.target.value))}
            >
              {ARRONDIS_NET.map((step) => (
                <option key={step} value={step}>
                  {step ? `Au multiple de ${step} le plus proche` : "Aucun"}
                </option>
              ))}
            </select>
          </label>
          <label className="pf-field">
            <span>N° fiscal / identification</span>
            <input
              value={draft.numeroFiscal || ""}
              onChange={(e) => setField("numeroFiscal", e.target.value)}
              placeholder="IFU, NIF, SIRET…"
            />
          </label>
          <label className="pf-field">
            <span>Code NAF / APE</span>
            <input
              value={draft.codeNaf || ""}
              onChange={(e) => setField("codeNaf", e.target.value)}
              placeholder="Ex. 6202A"
            />
          </label>
          <label className="pf-field">
            <span>N° URSSAF / MSA</span>
            <input
              value={draft.urssaf || ""}
              onChange={(e) => setField("urssaf", e.target.value)}
              placeholder="Identifiant cotisant"
            />
          </label>
          <label className="pf-field pf-field--full">
            <span>Modèle de fiche de paie</span>
            <select
              className="crm-select"
              value={draft.bulletinTemplateId || ""}
              onChange={(e) => setField("bulletinTemplateId", e.target.value)}
            >
              <option value="">
                Hériter du pays
                {draft.pays
                  ? ` (${defaultTemplate.label})`
                  : " (OHADA générique)"}
              </option>
              {BULLETIN_TEMPLATE_OPTIONS.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.label}
                </option>
              ))}
            </select>
            <small className="pf-field-hint">
              Par défaut : template du pays. Vous pouvez forcer un autre modèle
              pour cette filiale.
              {effectiveTemplate ? (
                <>
                  {" "}
                  Actuel : <strong>{effectiveTemplate.label}</strong>
                  {effectiveTemplate.description
                    ? ` — ${effectiveTemplate.description}`
                    : null}
                </>
              ) : null}
            </small>
          </label>
        </div>
      </form>
      {saved ? (
        <p className="admin-feedback">Paramètres généraux enregistrés.</p>
      ) : null}
    </>
  );
}
