import React, { useEffect, useState } from "react";
import ListPageHeader from "../../../components/ui/ListPageHeader";

const RULES = [
  {
    key: "confirmationPin",
    title: "Confirmation par PIN",
    text: "Exiger un code avant de valider un paiement depuis l’espace entreprise.",
  },
  {
    key: "doubleValidationVirement",
    title: "Double validation des virements",
    text: "Un second utilisateur doit confirmer les virements bancaires.",
  },
  {
    key: "masquerIban",
    title: "Masquer l’IBAN complet",
    text: "N’afficher que les derniers caractères des comptes bancaires.",
  },
  {
    key: "journalTentatives",
    title: "Journal des tentatives",
    text: "Conserver l’historique des paiements aboutis et échoués.",
  },
];

export default function PaiementSecuriteTab({ value, onChange }) {
  const [draft, setDraft] = useState(value);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const toggle = (key) => {
    setDraft((prev) => ({ ...prev, [key]: !prev[key] }));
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

      <div className="pp-security-list">
        {RULES.map((rule) => (
          <label key={rule.key} className="pp-security-row">
            <div>
              <strong>{rule.title}</strong>
              <p>{rule.text}</p>
            </div>
            <button
              type="button"
              className={`product-edit-toggle${draft[rule.key] ? " is-on" : ""}`}
              onClick={() => toggle(rule.key)}
              aria-pressed={Boolean(draft[rule.key])}
              aria-label={rule.title}
            >
              <span className="product-edit-toggle-knob" aria-hidden />
            </button>
          </label>
        ))}
      </div>
      {saved ? (
        <p className="admin-feedback">Paramètres de sécurité enregistrés.</p>
      ) : null}
    </>
  );
}
