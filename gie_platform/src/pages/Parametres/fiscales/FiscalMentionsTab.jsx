import React, { useEffect, useState } from "react";
import ListPageHeader from "../../../components/ui/ListPageHeader";

export default function FiscalMentionsTab({ value, onChange }) {
  const [draft, setDraft] = useState(value);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const setField = (key, next) => {
    setDraft((prev) => ({ ...prev, [key]: next }));
    setSaved(false);
  };

  const handleSave = () => {
    onChange(draft);
    setSaved(true);
  };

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
        <label className="pf-field pf-field--full">
          <span>Mentions légales — factures</span>
          <textarea
            rows={5}
            value={draft.facture || ""}
            onChange={(e) => setField("facture", e.target.value)}
            placeholder="Texte affiché en bas des factures (mentions obligatoires, conditions…)"
          />
        </label>
        <label className="pf-field pf-field--full">
          <span>Mentions légales — bulletins de paie</span>
          <textarea
            rows={5}
            value={draft.bulletin || ""}
            onChange={(e) => setField("bulletin", e.target.value)}
            placeholder="Texte affiché en bas des fiches de paie"
          />
        </label>
      </form>
      {saved ? (
        <p className="admin-feedback">Mentions enregistrées.</p>
      ) : null}
    </>
  );
}
