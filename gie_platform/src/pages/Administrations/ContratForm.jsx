import React, { useEffect, useMemo, useState } from "react";
import { COUNTRIES_FOR_SELECT } from "../../utils/countryIso";
import { countryDisplayLabel } from "../../utils/countryFlag";
import { MAX_DOCUMENT_MB } from "../../utils/documentUpload";
import { applyContratParty, loadContratParties } from "./contratParties";

export const DEVISES = ["FCFA", "EUR", "USD", "GHS", "ZMW", "KES", "CDF", "CAD", "INR"];

export const EMPTY_DETAILS = {
  nature: "CDI",
  fonction: "",
  lieu: "",
  tempsTravail: "",
  periodicite: "Mensuelle",
  essai: "",
  immatriculation: "",
  formeJuridique: "",
  adresse: "",
  objet: "",
  livraison: "",
  paiement: "",
  garanties: "",
  perimetre: "",
  tarification: "Forfait",
  delaiReglement: "",
  propriete: "",
};

export const EMPTY_CONTRAT_FORM = {
  reference: "",
  type: "Client",
  societe: "",
  montant: "",
  devise: "FCFA",
  signeLe: "",
  expireLe: "",
  responsable: "",
  statut: "Actif",
  notes: "",
  pays: "",
  fichierId: null,
  fichierNom: "",
  nouveauFichier: null,
  retirerFichier: false,
  details: { ...EMPTY_DETAILS },
};

const PARTY_LABEL = {
  Employé: "Employé",
  Fournisseur: "Raison sociale",
  Client: "Client",
};

const AMOUNT_LABEL = {
  Employé: "Salaire de base",
  Fournisseur: "Montant",
  Client: "Montant",
};

const START_LABEL = {
  Employé: "Prise de poste",
  Fournisseur: "Signé le",
  Client: "Signé le",
};

function Champ({ label, children, wide = false }) {
  return (
    <label className={wide ? "administrations-contrat-field administrations-contrat-form__wide" : "administrations-contrat-field"}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function Titre({ children }) {
  return <p className="administrations-contrat-section">{children}</p>;
}

export default function ContratForm({ form, onChange, keepPartieId = "" }) {
  const details = form.details || EMPTY_DETAILS;
  const type = form.type || "Client";
  const [parties, setParties] = useState([]);
  const [partiesEmpty, setPartiesEmpty] = useState("");
  const [partiesError, setPartiesError] = useState("");
  const [partyOpen, setPartyOpen] = useState(false);
  const [fileError, setFileError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setPartiesError("");
    loadContratParties(type, { keepPartieId })
      .then(({ rows, emptyMessage }) => {
        if (!cancelled) {
          setParties(rows);
          setPartiesEmpty(emptyMessage || "");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setParties([]);
          setPartiesError(
            type === "Employé"
              ? "Impossible de charger les employés."
              : type === "Fournisseur"
                ? "Impossible de charger les fournisseurs."
                : "Impossible de charger les clients.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [type, keepPartieId]);

  const partyQuery = String(form.societe || "").trim().toLowerCase();
  const partyMatches = useMemo(() => {
    const pool = partyQuery
      ? parties.filter((party) => `${party.nom} ${party.hint}`.toLowerCase().includes(partyQuery))
      : parties;
    return pool.slice(0, 8);
  }, [parties, partyQuery]);

  function set(key, value) {
    if (key === "type" && value !== type) {
      onChange({
        ...form,
        type: value,
        societe: "",
        details: {
          ...details,
          immatriculation: "",
          adresse: "",
          fonction: "",
          lieu: "",
          nature: "CDI",
          partieId: "",
          partieSource: "",
        },
      });
      return;
    }
    onChange({ ...form, [key]: value });
  }

  function onPartyName(value) {
    onChange({
      ...form,
      societe: value,
      details: { ...details, partieId: "", partieSource: "" },
    });
    setPartyOpen(true);
  }

  function chooseParty(party) {
    onChange(applyContratParty(form, party));
    setPartyOpen(false);
  }

  function setDetail(key, value) {
    onChange({ ...form, details: { ...details, [key]: value } });
  }

  function onPdf(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setFileError("");
    if (!file) return;
    const ext = String(file.name || "").toLowerCase().split(".").pop();
    if (file.type !== "application/pdf" && ext !== "pdf") {
      setFileError("Le fichier doit être un PDF.");
      return;
    }
    if (file.size > MAX_DOCUMENT_MB * 1024 * 1024) {
      setFileError(`Le PDF dépasse ${MAX_DOCUMENT_MB} Mo.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const fichier = {
        nom: file.name,
        mimeType: "application/pdf",
        dataUrl: String(reader.result || ""),
      };
      onChange((current) => ({
        ...current,
        nouveauFichier: fichier,
        retirerFichier: false,
      }));
    };
    reader.onerror = () => setFileError("Lecture du fichier impossible.");
    reader.readAsDataURL(file);
  }

  function clearPdf() {
    setFileError("");
    onChange({
      ...form,
      nouveauFichier: null,
      fichierNom: "",
      retirerFichier: true,
    });
  }

  const fichierAffiche = form.nouveauFichier?.nom
    || (form.retirerFichier ? "" : form.fichierNom || "");

  return (
    <div className="administrations-contrat-form">
      <p className="administrations-contrat-note">
        Le formulaire enregistre les faits de l’accord. Les mentions obligatoires
        (droit du travail, fiscalité, droit commercial) dépendent du pays choisi :
        elles se notent dans « Mentions locales », puis se font valider sur place
        avant signature.
      </p>

      <Titre>Cadre</Titre>
      <Champ label="Type">
        <select className="crm-select" value={type} onChange={(e) => set("type", e.target.value)}>
          <option value="Employé">Employé</option>
          <option value="Fournisseur">Fournisseur</option>
          <option value="Client">Client</option>
        </select>
      </Champ>
      <Champ label="Pays applicable">
        <select className="crm-select" required value={form.pays} onChange={(e) => set("pays", e.target.value)}>
          <option value="">Choisir le pays</option>
          {COUNTRIES_FOR_SELECT.map((country) => (
            <option key={country.iso2} value={country.nameFr}>
              {countryDisplayLabel(country.nameFr)}
            </option>
          ))}
        </select>
      </Champ>
      <Champ label="Référence">
        <input
          className="crm-input"
          value={form.reference}
          onChange={(e) => set("reference", e.target.value)}
          placeholder="Générée si vide"
        />
      </Champ>
      <Champ label="Statut">
        <select className="crm-select" value={form.statut} onChange={(e) => set("statut", e.target.value)}>
          <option value="Actif">Actif</option>
          <option value="Inactif">Inactif</option>
          <option value="Expiré">Expiré</option>
          <option value="Résilié">Résilié</option>
        </select>
      </Champ>

      <Titre>Parties</Titre>
      <div className="administrations-contrat-field">
        <span>{PARTY_LABEL[type] || "Partie"}</span>
        <div className="administrations-contrat-party">
          <input
            className="crm-input"
            required
            value={form.societe}
            placeholder={
              type === "Employé"
                ? "Taper le nom ou le matricule"
                : "Taper le nom pour choisir"
            }
            onChange={(e) => onPartyName(e.target.value)}
            onFocus={() => setPartyOpen(true)}
            onBlur={() => setTimeout(() => setPartyOpen(false), 150)}
            aria-autocomplete="list"
            aria-expanded={partyOpen}
          />
          {partyOpen ? (
            <ul className="administrations-contrat-party__list" role="listbox">
              {partyMatches.length ? (
                partyMatches.map((party) => (
                  <li key={`${party.source}-${party.id}`}>
                    <button
                      type="button"
                      className="administrations-contrat-party__option"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => chooseParty(party)}
                    >
                      <span className="administrations-contrat-party__name">{party.nom}</span>
                      {party.hint ? (
                        <span className="administrations-contrat-party__hint">{party.hint}</span>
                      ) : null}
                    </button>
                  </li>
                ))
              ) : (
                <li className="administrations-contrat-party__empty">
                  {partiesError
                    || (parties.length
                      ? "Aucun nom correspondant."
                      : partiesEmpty
                        || (type === "Employé"
                          ? "Aucun employé enregistré."
                          : type === "Fournisseur"
                            ? "Aucun fournisseur connu. Saisissez le nom."
                            : "Aucun client enregistré."))}
                </li>
              )}
            </ul>
          ) : null}
        </div>
      </div>
      <Champ label={type === "Employé" ? "N° d’immatriculation" : "Immatriculation"}>
        <input
          className="crm-input"
          value={details.immatriculation || ""}
          onChange={(e) => setDetail("immatriculation", e.target.value)}
          placeholder="Registre local, fiscal ou social"
        />
      </Champ>
      {type === "Fournisseur" ? (
        <Champ label="Forme juridique">
          <input
            className="crm-input"
            value={details.formeJuridique || ""}
            onChange={(e) => setDetail("formeJuridique", e.target.value)}
            placeholder="SARL, SA, SAS…"
          />
        </Champ>
      ) : null}
      <Champ label="Adresse" wide>
        <input
          className="crm-input"
          value={details.adresse || ""}
          onChange={(e) => setDetail("adresse", e.target.value)}
        />
      </Champ>

      <Titre>{type === "Employé" ? "Poste et conditions" : "Objet et conditions"}</Titre>
      {type === "Employé" ? (
        <>
          <Champ label="Nature">
            <select className="crm-select" value={details.nature || "CDI"} onChange={(e) => setDetail("nature", e.target.value)}>
              <option value="CDI">CDI</option>
              <option value="CDD">CDD</option>
            </select>
          </Champ>
          <Champ label="Fonction">
            <input className="crm-input" value={details.fonction || ""} onChange={(e) => setDetail("fonction", e.target.value)} />
          </Champ>
          <Champ label="Lieu de travail">
            <input className="crm-input" value={details.lieu || ""} onChange={(e) => setDetail("lieu", e.target.value)} />
          </Champ>
          <Champ label="Temps de travail">
            <input
              className="crm-input"
              value={details.tempsTravail || ""}
              onChange={(e) => setDetail("tempsTravail", e.target.value)}
              placeholder="Ex. 40 h / semaine"
            />
          </Champ>
        </>
      ) : null}
      {type === "Fournisseur" ? (
        <Champ label="Objet" wide>
          <input
            className="crm-input"
            value={details.objet || ""}
            onChange={(e) => setDetail("objet", e.target.value)}
            placeholder="Produits ou services, volumes, niveau de qualité"
          />
        </Champ>
      ) : null}
      {type === "Client" ? (
        <>
          <Champ label="Périmètre" wide>
            <input
              className="crm-input"
              value={details.perimetre || ""}
              onChange={(e) => setDetail("perimetre", e.target.value)}
              placeholder="Livrables, jalons, et ce qui n’est pas inclus"
            />
          </Champ>
          <Champ label="Tarification">
            <select className="crm-select" value={details.tarification || "Forfait"} onChange={(e) => setDetail("tarification", e.target.value)}>
              <option value="Forfait">Forfait</option>
              <option value="Régie">Régie</option>
            </select>
          </Champ>
        </>
      ) : null}

      <Champ label={AMOUNT_LABEL[type] || "Montant"}>
        <input
          className="crm-input"
          inputMode="decimal"
          value={form.montant}
          onChange={(e) => set("montant", e.target.value)}
        />
      </Champ>
      <Champ label="Devise">
        <select className="crm-select" value={form.devise || "FCFA"} onChange={(e) => set("devise", e.target.value)}>
          {DEVISES.map((code) => (
            <option key={code} value={code}>{code}</option>
          ))}
        </select>
      </Champ>

      {type === "Employé" ? (
        <Champ label="Périodicité de paie">
          <select className="crm-select" value={details.periodicite || "Mensuelle"} onChange={(e) => setDetail("periodicite", e.target.value)}>
            <option value="Mensuelle">Mensuelle</option>
            <option value="Hebdomadaire">Hebdomadaire</option>
            <option value="Autre">Autre</option>
          </select>
        </Champ>
      ) : null}
      {type === "Fournisseur" ? (
        <>
          <Champ label="Livraison">
            <input
              className="crm-input"
              value={details.livraison || ""}
              onChange={(e) => setDetail("livraison", e.target.value)}
              placeholder="Délai, lieu, transport, transfert des risques"
            />
          </Champ>
          <Champ label="Paiement">
            <input
              className="crm-input"
              value={details.paiement || ""}
              onChange={(e) => setDetail("paiement", e.target.value)}
              placeholder="Échéances, acomptes, révision de prix"
            />
          </Champ>
          <Champ label="Garanties et pénalités" wide>
            <input
              className="crm-input"
              value={details.garanties || ""}
              onChange={(e) => setDetail("garanties", e.target.value)}
            />
          </Champ>
        </>
      ) : null}
      {type === "Client" ? (
        <>
          <Champ label="Délai de règlement">
            <input
              className="crm-input"
              value={details.delaiReglement || ""}
              onChange={(e) => setDetail("delaiReglement", e.target.value)}
              placeholder="Acompte, délai, pénalités de retard"
            />
          </Champ>
          <Champ label="Propriété intellectuelle">
            <input
              className="crm-input"
              value={details.propriete || ""}
              onChange={(e) => setDetail("propriete", e.target.value)}
              placeholder="Cession ou licence, après paiement si besoin"
            />
          </Champ>
        </>
      ) : null}

      <Champ label={START_LABEL[type] || "Signé le"}>
        <input className="crm-input" type="date" value={form.signeLe} onChange={(e) => set("signeLe", e.target.value)} />
      </Champ>
      {type !== "Employé" || details.nature === "CDD" ? (
        <Champ label={type === "Employé" ? "Fin du CDD" : "Échéance"}>
          <input
            className="crm-input"
            type="date"
            required={type === "Employé" && details.nature === "CDD"}
            value={form.expireLe}
            onChange={(e) => set("expireLe", e.target.value)}
          />
        </Champ>
      ) : null}
      {type === "Employé" ? (
        <Champ label="Période d’essai">
          <input
            className="crm-input"
            value={details.essai || ""}
            onChange={(e) => setDetail("essai", e.target.value)}
            placeholder="Durée, renouvellement, rupture"
          />
        </Champ>
      ) : null}
      <Champ label="Responsable interne">
        <input className="crm-input" value={form.responsable} onChange={(e) => set("responsable", e.target.value)} />
      </Champ>
      <Titre>Document</Titre>
      <div className="administrations-contrat-field administrations-contrat-form__wide">
        <span>Version PDF du contrat</span>
        <div className="administrations-contrat-file">
          <input
            className="crm-input"
            type="file"
            accept="application/pdf,.pdf"
            onChange={onPdf}
          />
          {fichierAffiche ? (
            <>
              <span className="administrations-contrat-file__name">{fichierAffiche}</span>
              <button type="button" className="btn-outline" onClick={clearPdf}>
                Retirer
              </button>
            </>
          ) : (
            <span className="administrations-contrat-file__hint">Aucun fichier</span>
          )}
        </div>
        <span className="administrations-contrat-file__hint">
          PDF, {MAX_DOCUMENT_MB} Mo maximum. Le fichier est classé dans Documents internes, dossier Contrats.
          Il passe dans Archives à la clôture ou à la suppression du contrat. Retirer enlève seulement le lien.
        </span>
        {fileError ? <span className="administrations-contrat-file__error">{fileError}</span> : null}
      </div>
      <Champ label="Mentions locales" wide>
        <textarea
          className="crm-input"
          rows={3}
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Préavis, congés, TVA, juridiction, confidentialité… selon le pays"
        />
      </Champ>
    </div>
  );
}
