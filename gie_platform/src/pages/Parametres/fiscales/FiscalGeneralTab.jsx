import React, { useEffect, useState } from "react";
import ListPageHeader from "../../../components/ui/ListPageHeader";
import {
  COUNTRY_CURRENCY_OPTIONS,
  getDeviseForPays,
} from "../../../constants/countriesCurrencies";
import { ARRONDIS_NET } from "../../../utils/payroll";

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

  const handlePaysChange = (pays) => {
    const devise = getDeviseForPays(pays);
    setDraft((prev) => ({
      ...prev,
      pays,
      devise: devise || prev.devise,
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
        </div>
      </form>
      {saved ? (
        <p className="admin-feedback">Paramètres généraux enregistrés.</p>
      ) : null}
    </>
  );
}
