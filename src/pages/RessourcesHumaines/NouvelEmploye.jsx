import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import RhFileUploadField from "../../components/features/ressources-humaines/RhFileUploadField";
import {
  IconRhWizardCheck,
  IconRhWizardUser,
} from "../../components/features/ressources-humaines/RhWizardIcons";
import {
  appendEmploye,
  employeFromWizardForm,
  getEmployeById,
  updateEmploye,
} from "../../services/employesService";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";

const STEPS = [
  { id: "personnel", label: "Informations personnelles" },
  { id: "professionnel", label: "Informations professionnelles" },
  { id: "financier", label: "Informations financières" },
  { id: "documents", label: "Documents" },
];

const CC_OPTIONS = [
  { value: "+229", label: "🇧🇯 +229" },
  { value: "+33", label: "🇫🇷 +33" },
  { value: "+225", label: "🇨🇮 +225" },
];

const SITUATIONS = ["Célibataire", "Marié(e)", "Divorcé(e)", "Veuf(ve)"];
const SEXES = ["Masculin", "Féminin"];
const DEPARTEMENTS = [
  "Comptabilité",
  "Marketing",
  "Ressources humaines",
  "Informatique",
  "Finance",
  "Direction",
  "Ventes",
  "Exploitation",
  "Juridique",
];
const CONTRATS = ["CDI", "CDD", "Stage", "Intérim"];
const STATUTS = ["Actif", "Inactif", "En congé"];
const MODES_PAIEMENT = [
  "Virement bancaire",
  "Espèces",
  "Chèque",
  "Mobile money",
];
const BANQUES = ["BOA", "Ecobank", "SGBCI", "BICICI", "NSIA Banque", "Autre"];
const DEVISES = ["FCFA", "EUR", "USD"];

const emptyForm = () => ({
  personnel: {
    nom: "",
    prenoms: "",
    situationMatrimoniale: "",
    sexe: "",
    nombreEnfants: "",
    dateNaissance: "",
    phoneCountry: "+229",
    phone: "",
    email: "",
    urgenceNom: "",
    urgencePrenoms: "",
    urgencePhoneCountry: "+229",
    urgencePhone: "",
    urgenceLien: "",
  },
  professionnel: {
    matricule: "",
    poste: "",
    dateEmbauche: "",
    statutInitial: "Actif",
    departement: "",
    typeContrat: "",
    superieur: "",
  },
  financier: {
    salaireBase: "",
    primes: "",
    retenues: "",
    modePaiement: "",
    banque: "",
    numeroCompte: "",
    devise: "FCFA",
  },
  documents: {
    contrat: null,
    identite: null,
    diplomes: null,
    certificatMedical: null,
    commentaireRh: "",
  },
});

function Field({ id, label, children, className = "" }) {
  return (
    <div className={`rh-field ${className}`.trim()}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      {children}
    </div>
  );
}

function PhoneRow({ idPrefix, country, phone, onCountry, onPhone }) {
  return (
    <div className="crm-phone-row">
      <select
        id={`${idPrefix}-cc`}
        aria-label="Indicatif pays"
        className="crm-select"
        value={country}
        onChange={(e) => onCountry(e.target.value)}
      >
        {CC_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <input
        id={`${idPrefix}-phone`}
        type="tel"
        placeholder="Numéro de téléphone"
        value={phone}
        onChange={(e) => onPhone(e.target.value)}
      />
    </div>
  );
}

export default function NouvelEmploye() {
  const navigate = useNavigate();
  const { employeId } = useParams();
  const isEdit = Boolean(employeId);
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(isEdit);
  const [successOpen, setSuccessOpen] = useState(false);
  const [nextPath, setNextPath] = useState("/ressources-humaines/employes");
  const [successTitle, setSuccessTitle] = useState("");

  const isFirst = step === 0;
  const isLast = step === STEPS.length - 1;

  const patch = (section, patchObj) => {
    setForm((f) => ({ ...f, [section]: { ...f[section], ...patchObj } }));
  };

  const goNext = () => {
    if (isLast) {
      const payload = employeFromWizardForm(form);
      if (isEdit) {
        // ensure id stays consistent
        payload.id = isNaN(Number(employeId)) ? employeId : Number(employeId);
        updateEmploye(employeId, payload);
        setSuccessTitle("Modification enregistrée");
        setNextPath(`/ressources-humaines/employes/${employeId}`);
        setSuccessOpen(true);
        return;
      }
      appendEmploye(payload);
      setSuccessTitle("Employé créé");
      setNextPath("/ressources-humaines/employes");
      setSuccessOpen(true);
      return;
    }
    const next = step + 1;
    setStep(next);
    setMaxStep((m) => Math.max(m, next));
  };

  const goPrev = () => setStep((s) => Math.max(0, s - 1));

  const p = form.personnel;
  const pro = form.professionnel;
  const fin = form.financier;
  const doc = form.documents;

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    getEmployeById(employeId)
      .then((e) => {
        if (!e) {
          navigate("/ressources-humaines/employes", { replace: true });
          return;
        }
        setForm(e.formData || emptyForm());
      })
      .finally(() => setLoading(false));
  }, [employeId, isEdit, navigate]);

  if (loading) {
    return (
      <div className="rh-nouvel-employe rh-nouvel-employe--loading">
        Chargement…
      </div>
    );
  }

  return (
    <div className="rh-nouvel-employe">
      <header className="rh-nouvel-employe__head">
        <button
          type="button"
          className="rh-nouvel-employe__back"
          onClick={() => navigate("/ressources-humaines/employes")}
          aria-label="Retour à la liste"
        >
          <IconBackArrow />
        </button>
        <h1 className="rh-nouvel-employe__title">
          {isEdit ? "Modifier un employé" : "Ajouter un employé"}
        </h1>
      </header>

      <div className="rh-nouvel-employe__card">
        <div
          className="rh-wizard-tabs"
          role="tablist"
          aria-label="Étapes fiche employé"
        >
          {STEPS.map((t, i) => {
            const isActive = step === i;
            const isDone = i < step;
            const canOpen = i <= maxStep;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                disabled={!canOpen}
                className={`rh-wizard-tab${isActive ? " rh-wizard-tab--active" : ""}${isDone ? " rh-wizard-tab--done" : ""}`}
                onClick={() => canOpen && setStep(i)}
              >
                <span className="rh-wizard-tab__icon">
                  <IconRhWizardUser />
                </span>
                <span className="rh-wizard-tab__label">{t.label}</span>
                {isDone ? <IconRhWizardCheck /> : null}
              </button>
            );
          })}
        </div>

        {step === 0 && (
          <div className="rh-form-grid" role="tabpanel">
            <Field id="rh-nom" label="Nom">
              <input
                id="rh-nom"
                placeholder="Nom"
                value={p.nom}
                onChange={(e) => patch("personnel", { nom: e.target.value })}
              />
            </Field>
            <Field id="rh-prenoms" label="Prénoms">
              <input
                id="rh-prenoms"
                placeholder="Prénoms"
                value={p.prenoms}
                onChange={(e) =>
                  patch("personnel", { prenoms: e.target.value })
                }
              />
            </Field>
            <Field id="rh-situation" label="Situation matrimoniale">
              <select
                id="rh-situation"
                className="crm-select"
                value={p.situationMatrimoniale}
                onChange={(e) =>
                  patch("personnel", { situationMatrimoniale: e.target.value })
                }
              >
                <option value="">Sélectionner</option>
                {SITUATIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="rh-sexe" label="Sexe">
              <select
                id="rh-sexe"
                className="crm-select"
                value={p.sexe}
                onChange={(e) => patch("personnel", { sexe: e.target.value })}
              >
                <option value="">Sélectionner</option>
                {SEXES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="rh-enfants" label="Nombre d'enfants">
              <input
                id="rh-enfants"
                type="number"
                min="0"
                placeholder="0"
                value={p.nombreEnfants}
                onChange={(e) =>
                  patch("personnel", { nombreEnfants: e.target.value })
                }
              />
            </Field>
            <Field id="rh-naissance" label="Date de naissance">
              <input
                id="rh-naissance"
                type="date"
                className="rh-input-date"
                value={p.dateNaissance}
                onChange={(e) =>
                  patch("personnel", { dateNaissance: e.target.value })
                }
              />
            </Field>
            <Field id="rh-tel" label="Numéro de téléphone">
              <PhoneRow
                idPrefix="rh-tel"
                country={p.phoneCountry}
                phone={p.phone}
                onCountry={(v) => patch("personnel", { phoneCountry: v })}
                onPhone={(v) => patch("personnel", { phone: v })}
              />
            </Field>
            <Field id="rh-email" label="Adresse mail">
              <input
                id="rh-email"
                type="email"
                placeholder="Adresse mail"
                value={p.email}
                onChange={(e) => patch("personnel", { email: e.target.value })}
              />
            </Field>

            <div className="rh-form-divider rh-form-divider--full">
              <span>Personne à contacter ( en cas d&apos;urgence )</span>
            </div>

            <Field id="rh-urg-nom" label="Nom">
              <input
                id="rh-urg-nom"
                placeholder="Nom"
                value={p.urgenceNom}
                onChange={(e) =>
                  patch("personnel", { urgenceNom: e.target.value })
                }
              />
            </Field>
            <Field id="rh-urg-prenoms" label="Prénoms">
              <input
                id="rh-urg-prenoms"
                placeholder="Prénoms"
                value={p.urgencePrenoms}
                onChange={(e) =>
                  patch("personnel", { urgencePrenoms: e.target.value })
                }
              />
            </Field>
            <Field id="rh-urg-tel" label="Numéro de téléphone">
              <PhoneRow
                idPrefix="rh-urg-tel"
                country={p.urgencePhoneCountry}
                phone={p.urgencePhone}
                onCountry={(v) =>
                  patch("personnel", { urgencePhoneCountry: v })
                }
                onPhone={(v) => patch("personnel", { urgencePhone: v })}
              />
            </Field>
            <Field id="rh-urg-lien" label="Lien de parenté">
              <input
                id="rh-urg-lien"
                placeholder="Lien de parenté"
                value={p.urgenceLien}
                onChange={(e) =>
                  patch("personnel", { urgenceLien: e.target.value })
                }
              />
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="rh-form-grid" role="tabpanel">
            <Field id="rh-matricule" label="Matricule">
              <input
                id="rh-matricule"
                placeholder="EMP-001"
                value={pro.matricule}
                onChange={(e) =>
                  patch("professionnel", { matricule: e.target.value })
                }
              />
            </Field>
            <Field id="rh-dept" label="Département">
              <select
                id="rh-dept"
                className="crm-select"
                value={pro.departement}
                onChange={(e) =>
                  patch("professionnel", { departement: e.target.value })
                }
              >
                <option value="">Sélectionner</option>
                {DEPARTEMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="rh-poste" label="Poste occupé">
              <input
                id="rh-poste"
                placeholder="Poste occupé"
                value={pro.poste}
                onChange={(e) =>
                  patch("professionnel", { poste: e.target.value })
                }
              />
            </Field>
            <Field id="rh-contrat" label="Type de contrat">
              <select
                id="rh-contrat"
                className="crm-select"
                value={pro.typeContrat}
                onChange={(e) =>
                  patch("professionnel", { typeContrat: e.target.value })
                }
              >
                <option value="">Sélectionner</option>
                {CONTRATS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="rh-embauche" label="Date d'embauche">
              <input
                id="rh-embauche"
                type="date"
                className="rh-input-date"
                value={pro.dateEmbauche}
                onChange={(e) =>
                  patch("professionnel", { dateEmbauche: e.target.value })
                }
              />
            </Field>
            <Field id="rh-superieur" label="Supérieur hiérarchique">
              <input
                id="rh-superieur"
                placeholder="Supérieur hiérarchique"
                value={pro.superieur}
                onChange={(e) =>
                  patch("professionnel", { superieur: e.target.value })
                }
              />
            </Field>
            <Field id="rh-statut" label="Statut initial">
              <select
                id="rh-statut"
                className="crm-select"
                value={pro.statutInitial}
                onChange={(e) =>
                  patch("professionnel", { statutInitial: e.target.value })
                }
              >
                {STATUTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="rh-form-grid" role="tabpanel">
            <Field id="rh-salaire" label="Salaire de base">
              <input
                id="rh-salaire"
                placeholder="Salaire de base"
                value={fin.salaireBase}
                onChange={(e) =>
                  patch("financier", { salaireBase: e.target.value })
                }
              />
            </Field>
            <Field
              id="rh-primes"
              label="Primes / Indemnités (logement, transport, etc.)"
            >
              <input
                id="rh-primes"
                placeholder="Primes / Indemnités"
                value={fin.primes}
                onChange={(e) => patch("financier", { primes: e.target.value })}
              />
            </Field>
            <Field id="rh-retenues" label="Retenues">
              <input
                id="rh-retenues"
                placeholder="Retenues"
                value={fin.retenues}
                onChange={(e) =>
                  patch("financier", { retenues: e.target.value })
                }
              />
            </Field>
            <Field id="rh-mode" label="Mode de paiement">
              <select
                id="rh-mode"
                className="crm-select"
                value={fin.modePaiement}
                onChange={(e) =>
                  patch("financier", { modePaiement: e.target.value })
                }
              >
                <option value="">Sélectionner</option>
                {MODES_PAIEMENT.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="rh-banque" label="Banque">
              <select
                id="rh-banque"
                className="crm-select"
                value={fin.banque}
                onChange={(e) => patch("financier", { banque: e.target.value })}
              >
                <option value="">Banque</option>
                {BANQUES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="rh-compte" label="Numéro de compte / RIB / IBAN">
              <input
                id="rh-compte"
                placeholder="Numéro de compte / RIB / IBAN"
                value={fin.numeroCompte}
                onChange={(e) =>
                  patch("financier", { numeroCompte: e.target.value })
                }
              />
            </Field>
            <Field id="rh-devise" label="Devise principale (FCFA, EUR, USD)">
              <select
                id="rh-devise"
                className="crm-select"
                value={fin.devise}
                onChange={(e) => patch("financier", { devise: e.target.value })}
              >
                {DEVISES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {step === 3 && (
          <div className="rh-form-grid rh-form-grid--docs" role="tabpanel">
            <RhFileUploadField
              id="rh-doc-contrat"
              label="Contrat de travail (télécharger PDF)"
              hint="Fichier Pdf taille moins de 2 Mo"
              accept=".pdf,application/pdf"
              value={doc.contrat}
              onChange={(f) => patch("documents", { contrat: f })}
            />
            <RhFileUploadField
              id="rh-doc-id"
              label="Photocopie de la carte d'identité/passeport"
              hint="Fichier Pdf, jpg taille moins de 2 Mo"
              accept=".pdf,.jpg,.jpeg,image/*,application/pdf"
              value={doc.identite}
              onChange={(f) => patch("documents", { identite: f })}
            />
            <RhFileUploadField
              id="rh-doc-diplomes"
              label="Diplômes / Certificats"
              hint="Fichier Pdf taille moins de 2 Mo"
              accept=".pdf,application/pdf"
              value={doc.diplomes}
              onChange={(f) => patch("documents", { diplomes: f })}
            />
            <RhFileUploadField
              id="rh-doc-medical"
              label="Certificat médical (optionnel)"
              hint="Fichier Pdf, jpg taille moins de 2 Mo"
              accept=".pdf,.jpg,.jpeg,image/*,application/pdf"
              value={doc.certificatMedical}
              onChange={(f) => patch("documents", { certificatMedical: f })}
            />
            <Field
              id="rh-commentaire"
              label="Commentaire RH"
              className="rh-field--full"
            >
              <textarea
                id="rh-commentaire"
                className="rh-textarea"
                rows={5}
                placeholder="Commentaire RH"
                value={doc.commentaireRh}
                onChange={(e) =>
                  patch("documents", { commentaireRh: e.target.value })
                }
              />
            </Field>
          </div>
        )}

        <div className="crm-form-footer rh-nouvel-employe__footer">
          <button
            type="button"
            className="crm-btn-ghost"
            disabled={isFirst}
            onClick={goPrev}
          >
            Précédent
          </button>
          <button type="button" className="crm-btn-next" onClick={goNext}>
            {isLast ? "Enregistrer l'employé" : "Suivant"}
          </button>
        </div>
      </div>
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => {
          setSuccessOpen(false);
          navigate(nextPath, { state: { reload: true } });
        }}
        title={successTitle}
        ariaLabel="Opération réussie"
      />
    </div>
  );
}
