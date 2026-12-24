import React, { useEffect, useMemo, useState } from "react";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import {
  COMPTE_DEVISES,
  COMPTE_PAYS,
  DEFAULT_PAYS_CODE,
  RIB_LENGTHS,
  findPays,
  formatIban,
  ibanFromRib,
  isValidIban,
  isValidSwift,
  normalizeIban,
  paysUsesRib,
} from "../../../constants/comptesBancaires";

function buildInitialDraft(initial) {
  const base = initial || {};
  const pays = base.pays || DEFAULT_PAYS_CODE;
  return {
    statut: "Actif",
    ...base,
    pays,
    devise: base.devise || findPays(pays)?.devise || "XOF",
  };
}

function Field({ label, required, full, children }) {
  return (
    <label className={`product-edit-field${full ? " product-edit-field--full" : ""}`}>
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      {children}
    </label>
  );
}

export default function CompteBancaireModal({ open, title, initial, onClose, onSave }) {
  const [draft, setDraft] = useState(() => buildInitialDraft(initial));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setDraft(buildInitialDraft(initial));
    setError("");
  }, [open, initial]);

  const useRib = paysUsesRib(draft.pays);
  const devises = useMemo(() => {
    const list = new Set(COMPTE_DEVISES);
    if (draft.devise) list.add(draft.devise);
    return [...list];
  }, [draft.devise]);

  const computedIban = useMemo(
    () => (useRib ? ibanFromRib(draft.pays, draft) : ""),
    [useRib, draft],
  );

  if (!open) return null;

  const setField = (key) => (e) => {
    const { value } = e.target;
    setDraft((prev) => ({ ...prev, [key]: value }));
    setError("");
  };

  const handlePaysChange = (e) => {
    const next = findPays(e.target.value);
    setDraft((prev) => {
      const previousDefault = findPays(prev.pays)?.devise;
      const keepDevise = prev.devise && prev.devise !== previousDefault;
      return {
        ...prev,
        pays: e.target.value,
        devise: keepDevise ? prev.devise : next?.devise || prev.devise,
      };
    });
    setError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = (value) => String(value || "").trim();
    const payload = {
      ...draft,
      pays: clean(draft.pays),
      banque: clean(draft.banque),
      agence: clean(draft.agence),
      titulaire: clean(draft.titulaire),
      numero: clean(draft.numero),
      codeBanque: useRib ? clean(draft.codeBanque).toUpperCase() : "",
      codeGuichet: useRib ? clean(draft.codeGuichet).toUpperCase() : "",
      cle: useRib ? clean(draft.cle) : "",
      iban: formatIban(draft.iban),
      swift: clean(draft.swift).replace(/\s+/g, "").toUpperCase(),
      adresse: clean(draft.adresse),
      devise: clean(draft.devise),
      statut: draft.statut === "Inactif" ? "Inactif" : "Actif",
    };

    if (!payload.pays || !payload.banque || !payload.titulaire || !payload.numero || !payload.devise) {
      setError("Renseignez le pays, la banque, le titulaire, le n° de compte et la devise.");
      return;
    }
    if (useRib && (!payload.codeBanque || !payload.codeGuichet || !payload.cle)) {
      setError("Pour ce pays, le code banque, le code guichet et la clé RIB sont requis.");
      return;
    }
    if (!isValidIban(payload.iban)) {
      setError("L'IBAN saisi n'est pas valide (format ou clé de contrôle).");
      return;
    }
    if (!isValidSwift(payload.swift)) {
      setError("Le code SWIFT / BIC doit comporter 8 ou 11 caractères.");
      return;
    }
    onSave(payload);
  };

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel={title}>
      <div className="products-modal-header">
        <h3 className="products-modal-title">{title}</h3>
        <button
          type="button"
          className="products-modal-close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      <form className="product-edit-form pp-compte-form" onSubmit={handleSubmit}>
        {error ? (
          <p className="pe-form-error" role="alert">
            {error}
          </p>
        ) : null}

        <section className="pp-compte-section">
          <h4 className="pp-compte-section__title">Identification</h4>
          <div className="product-edit-fields">
            <Field label="Pays" required>
              <select className="crm-select" value={draft.pays || ""} onChange={handlePaysChange}>
                {COMPTE_PAYS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.nom}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nom de la banque" required>
              <input
                value={draft.banque || ""}
                onChange={setField("banque")}
                placeholder="Ex. Société Générale"
              />
            </Field>
            <Field label="Agence / Branche">
              <input
                value={draft.agence || ""}
                onChange={setField("agence")}
                placeholder="Ex. Abidjan Plateau"
              />
            </Field>
            <Field label="Titulaire du compte" required>
              <input
                value={draft.titulaire || ""}
                onChange={setField("titulaire")}
                placeholder="Nom du titulaire"
              />
            </Field>
          </div>
        </section>

        <section className="pp-compte-section">
          <h4 className="pp-compte-section__title">
            {useRib ? "Coordonnées bancaires (RIB)" : "Coordonnées bancaires"}
          </h4>
          {useRib ? (
            <div className="pp-compte-rib">
              <Field label="Code banque" required>
                <input
                  value={draft.codeBanque || ""}
                  onChange={setField("codeBanque")}
                  maxLength={RIB_LENGTHS.codeBanque}
                  placeholder="5 car."
                  autoComplete="off"
                />
              </Field>
              <Field label="Code guichet" required>
                <input
                  value={draft.codeGuichet || ""}
                  onChange={setField("codeGuichet")}
                  maxLength={RIB_LENGTHS.codeGuichet}
                  placeholder="5 car."
                  autoComplete="off"
                />
              </Field>
              <Field label="N° de compte" required>
                <input
                  value={draft.numero || ""}
                  onChange={setField("numero")}
                  maxLength={RIB_LENGTHS.numero}
                  placeholder="12 car."
                  autoComplete="off"
                />
              </Field>
              <Field label="Clé RIB" required>
                <input
                  value={draft.cle || ""}
                  onChange={setField("cle")}
                  maxLength={RIB_LENGTHS.cle}
                  placeholder="2 car."
                  autoComplete="off"
                />
              </Field>
            </div>
          ) : (
            <div className="product-edit-fields">
              <Field label="N° de compte" required full>
                <input
                  value={draft.numero || ""}
                  onChange={setField("numero")}
                  placeholder="Numéro de compte"
                  autoComplete="off"
                />
              </Field>
            </div>
          )}
        </section>

        <section className="pp-compte-section">
          <h4 className="pp-compte-section__title">Coordonnées internationales</h4>
          <div className="product-edit-fields">
            <Field label="IBAN" full>
              <input
                value={draft.iban || ""}
                onChange={setField("iban")}
                placeholder="Ex. CI93 CI00 8012 3456 7890 1234 5678"
                autoComplete="off"
              />
              {computedIban && normalizeIban(draft.iban) !== computedIban ? (
                <button
                  type="button"
                  className="pp-compte-hint"
                  onClick={() => setDraft((prev) => ({ ...prev, iban: formatIban(computedIban) }))}
                >
                  Calculer l'IBAN depuis le RIB : {formatIban(computedIban)}
                </button>
              ) : null}
            </Field>
            <Field label="SWIFT / BIC">
              <input
                value={draft.swift || ""}
                onChange={setField("swift")}
                maxLength={11}
                placeholder="Ex. SGCICIAB"
                autoComplete="off"
              />
            </Field>
          </div>
        </section>

        <section className="pp-compte-section">
          <h4 className="pp-compte-section__title">Paramètres</h4>
          <div className="product-edit-fields">
            <Field label="Devise" required>
              <select className="crm-select" value={draft.devise || ""} onChange={setField("devise")}>
                {devises.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Statut">
              <select className="crm-select" value={draft.statut || "Actif"} onChange={setField("statut")}>
                <option value="Actif">Actif</option>
                <option value="Inactif">Inactif</option>
              </select>
            </Field>
            <Field label="Adresse de l'agence" full>
              <input
                value={draft.adresse || ""}
                onChange={setField("adresse")}
                placeholder="Optionnel"
              />
            </Field>
          </div>
        </section>

        <div className="product-edit-actions">
          <button type="button" className="btn-outline" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn-primary">
            Enregistrer
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
