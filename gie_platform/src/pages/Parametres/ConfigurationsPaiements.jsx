import React, { useCallback, useEffect, useState } from "react";
import {
  getPaiementConfig,
  loadPaiementConfig,
  updatePaiementSection,
} from "../../services/paiementConfigService";
import PaiementTableTab from "./paiements/PaiementTableTab";
import PaiementPasserellesTab from "./paiements/PaiementPasserellesTab";
import PaiementSecuriteTab from "./paiements/PaiementSecuriteTab";
import CompteBancaireModal from "./paiements/CompteBancaireModal";
import { compteReference, resolvePaysCode } from "../../constants/comptesBancaires";
import {
  IconModes,
  IconPasserelles,
  IconComptes,
  IconConditions,
  IconSecurite,
} from "./paiements/paiementIcons";
import "../../styles/produits.css";
import "../../styles/parametres-entreprise.css";
import "../../styles/parametres-paiements.css";

const TABS = [
  { id: "modes", label: "Modes", Icon: IconModes },
  { id: "passerelles", label: "Passerelles", Icon: IconPasserelles },
  { id: "comptes", label: "Comptes bancaires", Icon: IconComptes },
  { id: "conditions", label: "Conditions", Icon: IconConditions },
  { id: "securite", label: "Sécurité", Icon: IconSecurite },
];

const MODE_FIELDS = [
  { key: "nom", label: "Nom du mode", required: true, placeholder: "Ex. Espèces" },
  {
    key: "categorie",
    label: "Catégorie",
    type: "select",
    options: ["Espèces", "Bancaire", "Chèque", "Mobile Money", "Carte"],
    required: true,
  },
  {
    key: "type",
    label: "Type",
    type: "select",
    options: ["Physique", "Électronique", "Bancaire"],
    required: true,
  },
  {
    key: "operateur",
    label: "Opérateur",
    type: "select",
    options: ["MTN", "Moov", "Orange", "Wave"],
    showWhen: (draft) => draft.categorie === "Mobile Money",
  },
  {
    key: "numero",
    label: "N° Mobile Money",
    placeholder: "07 00 00 00 00",
    showWhen: (draft) => draft.categorie === "Mobile Money",
  },
  {
    key: "ordre",
    label: "À l'ordre de",
    placeholder: "Raison sociale du bénéficiaire",
    showWhen: (draft) => draft.categorie === "Chèque",
  },
  {
    key: "adresseCheque",
    label: "Adresse du chèque",
    full: true,
    placeholder: "Ville, pays",
    showWhen: (draft) => draft.categorie === "Chèque",
  },
  { key: "devises", label: "Devise supportée", placeholder: "XOF, EUR, USD" },
  { key: "statut", label: "Statut", type: "select", options: ["Actif", "Inactif"] },
];

const COMPTE_EXPORT_FIELDS = [
  "banque",
  "agence",
  "titulaire",
  "pays",
  "codeBanque",
  "codeGuichet",
  "numero",
  "cle",
  "iban",
  "swift",
  "adresse",
  "devise",
  "statut",
];

const CONDITION_FIELDS = [
  { key: "nom", label: "Nom", required: true, placeholder: "Ex. Net 30" },
  { key: "delai", label: "Délai", placeholder: "30 jours" },
  { key: "description", label: "Description", full: true },
  { key: "statut", label: "Statut", type: "select", options: ["Actif", "Inactif"] },
];

export default function ConfigurationsPaiements() {
  const [activeTab, setActiveTab] = useState("modes");
  const [config, setConfig] = useState(() => getPaiementConfig());
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    loadPaiementConfig()
      .then((next) => {
        if (!cancelled) setConfig(next);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateSection = useCallback((section, value) => {
    setConfig((prev) => ({ ...prev, [section]: value }));
    setError(null);
    updatePaiementSection(section, value)
      .then(setConfig)
      .catch((err) => {
        setError(err.message);
        setConfig(getPaiementConfig());
      });
  }, []);

  return (
    <div className="pp-page">
      {error ? (
        <p className="pe-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <nav className="pp-tabs" aria-label="Configurations de paiement">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`pp-tab${isActive ? " is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
            >
              <tab.Icon className="pp-tab__icon" />
              <span className="pp-tab__label">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="pp-tab-panel">
        {activeTab === "modes" ? (
          <PaiementTableTab
            title="Mode"
            newLabel="Nouveau mode de paiement"
            exportFilename="modes-paiement.csv"
            exportFields={[
              "nom",
              "categorie",
              "type",
              "operateur",
              "numero",
              "ordre",
              "devises",
              "statut",
            ]}
            rows={config.modes}
            onChange={(rows) => updateSection("modes", rows)}
            nameKey="nom"
            idPrefix="mode"
            emptyLabel="Aucun mode de paiement configuré."
            fields={MODE_FIELDS}
            mapImported={(row) => ({
              nom: row.nom || row["Nom du mode"],
              categorie: row.categorie || row.Catégorie || "",
              type: row.type || row.Type || "Électronique",
              operateur: row.operateur || row.Opérateur || "",
              numero: row.numero || row.Numéro || "",
              ordre: row.ordre || row.Ordre || "",
              adresseCheque: row.adresseCheque || "",
              devises: row.devises || row["Devise supportée"] || "XOF",
              statut: row.statut || row.Statut || "Actif",
            })}
            columns={[
              { key: "nom", header: "Nom du mode", render: (row) => row.nom },
              {
                key: "categorie",
                header: "Catégorie",
                render: (row) => row.categorie || row.type || "—",
              },
              {
                key: "details",
                header: "Détails",
                render: (row) =>
                  row.categorie === "Mobile Money"
                    ? [row.operateur, row.numero].filter(Boolean).join(" · ") || "—"
                    : row.categorie === "Chèque"
                      ? row.ordre || "—"
                      : row.devises || "—",
              },
            ]}
          />
        ) : null}

        {activeTab === "passerelles" ? <PaiementPasserellesTab /> : null}

        {activeTab === "comptes" ? (
          <PaiementTableTab
            title="Compte bancaire"
            newLabel="Nouveau compte bancaire"
            exportFilename="comptes-bancaires.csv"
            exportFields={COMPTE_EXPORT_FIELDS}
            rows={config.comptes}
            onChange={(rows) => updateSection("comptes", rows)}
            nameKey="banque"
            idPrefix="bank"
            emptyLabel="Aucun compte bancaire enregistré."
            tableWrapClassName="pp-comptes-table"
            ItemModal={CompteBancaireModal}
            fields={[]}
            mapImported={(row) => ({
              banque: row.banque || row.Banque || row["Nom de la banque"],
              agence: row.agence || row.Agence || row.Branche || "",
              titulaire:
                row.titulaire || row.Titulaire || row["Nom client"] || "",
              pays: resolvePaysCode(row.pays || row.Pays),
              codeBanque: row.codeBanque || row["Code banque"] || "",
              codeGuichet: row.codeGuichet || row["Code guichet"] || "",
              numero:
                row.numero || row["N° de compte"] || row["Num de compte"] || row["N°"] || "",
              cle: row.cle || row["Clé"] || row["Clé RIB"] || "",
              iban: row.iban || row.IBAN || "",
              swift: row.swift || row.SWIFT || row["SWIFT/BIC"] || row.BIC || "",
              adresse: row.adresse || row.Adresse || "",
              devise: row.devise || row.Devise || "XOF",
              statut: row.statut || row.Statut || "Actif",
            })}
            columns={[
              { key: "banque", header: "Banque", render: (row) => row.banque },
              {
                key: "titulaire",
                header: "Titulaire",
                render: (row) => row.titulaire || "—",
              },
              {
                key: "numero",
                header: "IBAN / N°",
                headerClassName: "pp-col-iban",
                cellClassName: "pp-col-iban",
                render: (row) => compteReference(row) || "—",
              },
              {
                key: "devise",
                header: "Devise",
                headerClassName: "pp-col-devise",
                cellClassName: "pp-col-devise",
                render: (row) => row.devise || "—",
              },
            ]}
          />
        ) : null}

        {activeTab === "conditions" ? (
          <PaiementTableTab
            title="Condition"
            newLabel="Nouvelle condition"
            exportFilename="conditions-paiement.csv"
            exportFields={["nom", "delai", "description", "statut"]}
            rows={config.conditions}
            onChange={(rows) => updateSection("conditions", rows)}
            nameKey="nom"
            idPrefix="cond"
            emptyLabel="Aucune condition de paiement définie."
            fields={CONDITION_FIELDS}
            mapImported={(row) => ({
              nom: row.nom || row.Nom,
              delai: row.delai || row["Délai"] || "",
              description: row.description || row.Description || "",
              statut: row.statut || row.Statut || "Actif",
            })}
            columns={[
              { key: "nom", header: "Nom", render: (row) => row.nom },
              { key: "delai", header: "Délai", render: (row) => row.delai || "—" },
              {
                key: "description",
                header: "Description",
                render: (row) => row.description || "—",
              },
            ]}
          />
        ) : null}

        {activeTab === "securite" ? (
          <PaiementSecuriteTab
            value={config.securite}
            onChange={(value) => updateSection("securite", value)}
          />
        ) : null}
      </div>
    </div>
  );
}
