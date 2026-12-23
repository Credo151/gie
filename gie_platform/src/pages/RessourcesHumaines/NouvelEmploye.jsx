import React, { useState, useEffect, useMemo } from "react";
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
  getEmployeQuota,
  updateEmploye,
} from "../../services/employesService";
import EmployeeQuotaBanner from "../../components/features/ressources-humaines/EmployeeQuotaBanner";
import { getEntrepriseSettings } from "../../services/entrepriseService";
import {
  getDepartements,
  getResponsableNameByDepartementNom,
} from "../../services/departementsService";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import EmployeAccountCreatedModal from "../../components/features/ressources-humaines/EmployeAccountCreatedModal";
import RemunerationElementsField from "../../components/features/ressources-humaines/RemunerationElementsField";
import { normalizeElementsRemuneration } from "../../constants/remunerationElements";
import { canCompanyAction } from "../../constants/platformRoles";
import authService from "../../services/authService";
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_FORMATS_LABEL,
  MAX_DOCUMENT_MB,
} from "../../utils/documentUpload";

const DOCUMENT_HINT = `Fichier ${DOCUMENT_FORMATS_LABEL}, ${MAX_DOCUMENT_MB} Mo maximum`;

const STEPS = [
  { id: "personnel", label: "Informations personnelles" },
  { id: "academique", label: "Parcours académique" },
  { id: "professionnel", label: "Informations professionnelles" },
  { id: "financier", label: "Informations financières" },
  { id: "documents", label: "Documents" },
];
const FINANCIER_STEP = STEPS.findIndex((s) => s.id === "financier");

const CC_OPTIONS = [
  { value: "+229", label: "🇧🇯 +229" },
  { value: "+33", label: "🇫🇷 +33" },
  { value: "+225", label: "🇨🇮 +225" },
];

const SITUATIONS = ["Célibataire", "Marié(e)", "Divorcé(e)", "Veuf(ve)"];
const SEXES = ["Masculin", "Féminin"];
const CONTRATS = ["CDI", "CDD", "Stage", "Intérim"];
const EDIT_STATUTS = ["Actif", "Inactif"];
const MODES_PAIEMENT = [
  "Virement bancaire",
  "Espèces",
  "Chèque",
  "Mobile money",
];
const BANQUES = ["BOA", "Ecobank", "SGBCI", "BICICI", "NSIA Banque", "Autre"];
const DEVISES = ["FCFA", "EUR", "USD"];
const NIVEAUX_ETUDES = [
  "CEP / CEPE",
  "BEPC",
  "CAP / BEP",
  "Baccalauréat",
  "BTS / DUT / DTS",
  "Licence (Bac+3)",
  "Master (Bac+5)",
  "Doctorat",
  "Autre",
];

const emptyForm = () => ({
  personnel: {
    nom: "",
    prenoms: "",
    situationMatrimoniale: "",
    sexe: "",
    nombreEnfants: "",
    dateNaissance: "",
    paysNaissance: "",
    villeResidence: "",
    nationalite: "",
    adresse: "",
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
  academique: {
    niveauEtudes: "",
    diplomeObtenu: "",
    dateObtention: "",
    ecoleUniversite: "",
  },
  financier: {
    devise: "FCFA",
    salaireBase: "",
    elementsRemuneration: [],
    modePaiement: "",
    banque: "",
    numeroCompte: "",
  },
  documents: {
    contrat: null,
    identite: null,
    diplomes: null,
    certificatMedical: null,
    commentaireRh: "",
  },
});

function Field({ id, label, labelAside = null, children, className = "" }) {
  return (
    <div className={`rh-field ${className}`.trim()}>
      {label ? (
        <div className="rh-field__label-row">
          <label htmlFor={id}>{label}</label>
          {labelAside}
        </div>
      ) : null}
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
  const voitSalaires = canCompanyAction(authService.getUser(), "salaires_voir");
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(isEdit);
  const [successOpen, setSuccessOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [createdAccount, setCreatedAccount] = useState(null);
  const [createdEmployeName, setCreatedEmployeName] = useState("");
  const [nextMatriculePreview, setNextMatriculePreview] = useState("");
  const [departements, setDepartements] = useState([]);
  const [nextPath, setNextPath] = useState("/admin/rh/employes");
  const [successTitle, setSuccessTitle] = useState("");
  const [quotaWarning, setQuotaWarning] = useState("");

  const isFirst = step === 0;
  const isLast = step === STEPS.length - 1;

  const patch = (section, patchObj) => {
    setForm((f) => ({ ...f, [section]: { ...f[section], ...patchObj } }));
  };

  const departmentOptions = useMemo(() => {
    return departements
      .filter((d) => d.statut !== "Inactif")
      .map((d) => d.nom)
      .filter(Boolean);
  }, [departements]);

  const handleDepartementChange = (departementNom) => {
    const superieur = getResponsableNameByDepartementNom(
      departementNom,
      departements,
    );
    patch("professionnel", {
      departement: departementNom,
      superieur,
    });
  };

  const goNext = async () => {
    if (isLast) {
      const payload = await employeFromWizardForm(form, { isCreate: !isEdit });
      if (isEdit) {
        payload.id = isNaN(Number(employeId)) ? employeId : Number(employeId);
        try {
          await updateEmploye(employeId, payload);
          setSuccessTitle("Modification enregistrée");
          setNextPath(`/admin/rh/employes/${employeId}`);
          setSuccessOpen(true);
        } catch (err) {
          window.alert(err.message || "Impossible de modifier l'employé.");
        }
        return;
      }
      try {
        const result = await appendEmploye(payload);
        setQuotaWarning(
          result.quota?.status === "tolerance" ? result.quota.message || "" : "",
        );
        if (result.account) {
          setCreatedAccount(result.account);
          setCreatedEmployeName(payload.fullName || "");
          setNextPath("/admin/rh/employes");
          setAccountModalOpen(true);
        } else {
          setSuccessTitle("Employé créé");
          setNextPath("/admin/rh/employes");
          setSuccessOpen(true);
        }
      } catch (err) {
        window.alert(err.message || "Impossible de créer l'employé.");
      }
      return;
    }
    const next = step + 1;
    setStep(!voitSalaires && next === FINANCIER_STEP ? next + 1 : next);
  };

  const goPrev = () =>
    setStep((s) => {
      const prev = Math.max(0, s - 1);
      return !voitSalaires && prev === FINANCIER_STEP ? prev - 1 : prev;
    });

  const p = form.personnel;
  const aca = form.academique || {};
  const pro = form.professionnel;
  const fin = form.financier;
  const doc = form.documents;

  const [quotaUsage, setQuotaUsage] = useState(null);

  useEffect(() => {
    if (isEdit) return;
    getEmployeQuota()
      .then(setQuotaUsage)
      .catch(() => setQuotaUsage(null));
  }, [isEdit]);

  useEffect(() => {
    if (isEdit) return;
    getEntrepriseSettings()
      .then((settings) => setNextMatriculePreview(settings.nextMatriculePreview || ""))
      .catch(() => setNextMatriculePreview(""));
  }, [isEdit]);

  useEffect(() => {
    getDepartements()
      .then(setDepartements)
      .catch(() => setDepartements([]));
  }, []);

  useEffect(() => {
    const departementNom = form.professionnel?.departement;
    if (!departementNom || !departements.length) return;
    const responsable = getResponsableNameByDepartementNom(
      departementNom,
      departements,
    );
    if (!responsable || form.professionnel?.superieur === responsable) return;
    patch("professionnel", { superieur: responsable });
  }, [departements, form.professionnel?.departement]);

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    getEmployeById(employeId)
      .then((e) => {
        if (!e) {
          navigate("/admin/rh/employes", { replace: true });
          return;
        }
        const base = emptyForm();
        const fd = e.formData
          ? {
              ...base,
              ...e.formData,
              personnel: {
                ...base.personnel,
                ...(e.formData.personnel || {}),
              },
              professionnel: {
                ...base.professionnel,
                ...(e.formData.professionnel || {}),
              },
              academique: {
                ...base.academique,
                ...(e.formData.academique || {}),
              },
              financier: {
                ...base.financier,
                ...(e.formData.financier || {}),
              },
              documents: {
                ...base.documents,
                ...(e.formData.documents || {}),
              },
            }
          : base;
        if (fd.professionnel && e.statut) {
          fd.professionnel = {
            ...fd.professionnel,
            statutInitial: e.statut,
          };
        }
        if (fd.financier) {
          fd.financier = {
            ...fd.financier,
            elementsRemuneration: normalizeElementsRemuneration(fd.financier),
          };
        }
        setForm(fd);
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
          onClick={() => navigate("/admin/rh/employes")}
          aria-label="Retour à la liste"
        >
          <IconBackArrow />
        </button>
        <h1 className="rh-nouvel-employe__title">
          {isEdit ? "Modifier un employé" : "Ajouter un employé"}
        </h1>
      </header>

      {isEdit ? null : <EmployeeQuotaBanner usage={quotaUsage} className="mb-3" />}

      <div className="rh-nouvel-employe__card">
        <div
          className="rh-wizard-tabs"
          role="tablist"
          aria-label="Étapes fiche employé"
        >
          {STEPS.map((t, i) => {
            if (!voitSalaires && i === FINANCIER_STEP) return null;
            const isActive = step === i;
            const isDone = i < step;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`rh-wizard-tab${isActive ? " rh-wizard-tab--active" : ""}${isDone ? " rh-wizard-tab--done" : ""}`}
                onClick={() => setStep(i)}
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
            <Field id="rh-pays-naissance" label="Pays de naissance">
              <input
                id="rh-pays-naissance"
                placeholder="Pays de naissance"
                value={p.paysNaissance}
                onChange={(e) =>
                  patch("personnel", { paysNaissance: e.target.value })
                }
              />
            </Field>
            <Field id="rh-ville-residence" label="Ville de résidence">
              <input
                id="rh-ville-residence"
                placeholder="Ville de résidence"
                value={p.villeResidence}
                onChange={(e) =>
                  patch("personnel", { villeResidence: e.target.value })
                }
              />
            </Field>
            <Field id="rh-nationalite" label="Nationalité">
              <input
                id="rh-nationalite"
                placeholder="Nationalité"
                value={p.nationalite}
                onChange={(e) =>
                  patch("personnel", { nationalite: e.target.value })
                }
              />
            </Field>
            <Field id="rh-adresse" label="Adresse" className="rh-field--full">
              <input
                id="rh-adresse"
                placeholder="Adresse"
                value={p.adresse}
                onChange={(e) =>
                  patch("personnel", { adresse: e.target.value })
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
            <Field id="rh-niveau-etudes" label="Niveau d'études">
              <select
                id="rh-niveau-etudes"
                className="crm-select"
                value={aca.niveauEtudes}
                onChange={(e) =>
                  patch("academique", { niveauEtudes: e.target.value })
                }
              >
                <option value="">Sélectionner</option>
                {NIVEAUX_ETUDES.map((niveau) => (
                  <option key={niveau} value={niveau}>
                    {niveau}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="rh-diplome" label="Diplôme obtenu">
              <input
                id="rh-diplome"
                placeholder="Ex. Licence en informatique"
                value={aca.diplomeObtenu}
                onChange={(e) =>
                  patch("academique", { diplomeObtenu: e.target.value })
                }
              />
            </Field>
            <Field id="rh-date-obtention" label="Date d'obtention">
              <input
                id="rh-date-obtention"
                type="date"
                className="rh-input-date"
                value={aca.dateObtention}
                onChange={(e) =>
                  patch("academique", { dateObtention: e.target.value })
                }
              />
            </Field>
            <Field id="rh-ecole" label="École / Université">
              <input
                id="rh-ecole"
                placeholder="Nom de l'établissement"
                value={aca.ecoleUniversite}
                onChange={(e) =>
                  patch("academique", { ecoleUniversite: e.target.value })
                }
              />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="rh-form-grid" role="tabpanel">
            <Field
              id="rh-matricule"
              label="Matricule"
              labelAside={
                <button
                  type="button"
                  className="rh-field-help"
                  onClick={() => navigate("/admin/parametres/entreprise")}
                >
                  Help
                </button>
              }
            >
              <input
                id="rh-matricule"
                className="rh-input--readonly"
                readOnly
                disabled
                value={
                  isEdit
                    ? pro.matricule || ""
                    : nextMatriculePreview || "Généré automatiquement"
                }
                aria-describedby="rh-matricule-hint"
              />
              <p id="rh-matricule-hint" className="rh-field-hint">
                {isEdit
                  ? "Le matricule est définitif et ne peut pas être modifié."
                  : "Attribué automatiquement selon la configuration entreprise (Paramètres → Entreprise)."}
              </p>
            </Field>
            <Field id="rh-dept" label="Département">
              <select
                id="rh-dept"
                className="crm-select"
                value={pro.departement}
                onChange={(e) => handleDepartementChange(e.target.value)}
                disabled={!departmentOptions.length}
              >
                <option value="">
                  {departmentOptions.length
                    ? "Sélectionner"
                    : "Aucun département créé"}
                </option>
                {departmentOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              {!departmentOptions.length ? (
                <p className="rh-field-hint">
                  Créez d’abord un département dans Ressources humaines →
                  Départements.
                </p>
              ) : null}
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
                className="rh-input--readonly"
                readOnly
                disabled
                value={pro.superieur}
                placeholder={
                  pro.departement
                    ? "Responsable du département"
                    : "Sélectionnez d'abord un département"
                }
                aria-describedby="rh-superieur-hint"
              />
              <p id="rh-superieur-hint" className="rh-field-hint">
                Rempli automatiquement avec le responsable du département sélectionné.
              </p>
            </Field>
            {isEdit ? (
              pro.statutInitial === "En congé" ? (
                <Field id="rh-statut" label="Statut">
                  <input
                    id="rh-statut"
                    className="rh-input--readonly"
                    readOnly
                    value="En congé"
                    aria-readonly="true"
                  />
                  <p className="rh-field-hint">
                    Statut mis à jour automatiquement pendant un congé validé en cours.
                  </p>
                </Field>
              ) : (
                <Field id="rh-statut" label="Statut">
                  <select
                    id="rh-statut"
                    className="crm-select"
                    value={pro.statutInitial || "Actif"}
                    onChange={(e) =>
                      patch("professionnel", { statutInitial: e.target.value })
                    }
                  >
                    {EDIT_STATUTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </Field>
              )
            ) : null}
          </div>
        )}

        {step === 3 && (
          <div className="rh-form-grid" role="tabpanel">
            <div className="rh-form-grid__full rh-finance-top-row">
              <Field id="rh-devise" label="Devise principale">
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
              <Field id="rh-salaire" label="Salaire de base">
                <input
                  id="rh-salaire"
                  placeholder="Ex. 500000"
                  inputMode="numeric"
                  value={fin.salaireBase}
                  onChange={(e) =>
                    patch("financier", { salaireBase: e.target.value })
                  }
                />
              </Field>
            </div>
            <RemunerationElementsField
              value={fin.elementsRemuneration || []}
              onChange={(elementsRemuneration) =>
                patch("financier", { elementsRemuneration })
              }
            />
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
                <option value="">Sélectionner</option>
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
          </div>
        )}

        {step === 4 && (
          <div className="rh-form-grid rh-form-grid--docs" role="tabpanel">
            <RhFileUploadField
              id="rh-doc-contrat"
              label="Contrat de travail (télécharger PDF)"
              hint={DOCUMENT_HINT}
              accept={DOCUMENT_ACCEPT}
              value={doc.contrat}
              onChange={(f) => patch("documents", { contrat: f })}
            />
            <RhFileUploadField
              id="rh-doc-id"
              label="Photocopie de la carte d'identité/passeport"
              hint={DOCUMENT_HINT}
              accept={DOCUMENT_ACCEPT}
              value={doc.identite}
              onChange={(f) => patch("documents", { identite: f })}
            />
            <RhFileUploadField
              id="rh-doc-diplomes"
              label="Diplômes / Certificats"
              hint={DOCUMENT_HINT}
              accept={DOCUMENT_ACCEPT}
              value={doc.diplomes}
              onChange={(f) => patch("documents", { diplomes: f })}
            />
            <RhFileUploadField
              id="rh-doc-medical"
              label="Certificat médical (optionnel)"
              hint={DOCUMENT_HINT}
              accept={DOCUMENT_ACCEPT}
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
      <EmployeAccountCreatedModal
        open={accountModalOpen}
        onClose={() => {
          setAccountModalOpen(false);
          setCreatedAccount(null);
          navigate(nextPath, { state: { reload: true } });
        }}
        account={createdAccount}
        employeName={createdEmployeName}
        warning={quotaWarning}
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => {
          setSuccessOpen(false);
          navigate(nextPath, { state: { reload: true } });
        }}
        title={successTitle}
        warning={quotaWarning}
        ariaLabel="Opération réussie"
      />
    </div>
  );
}
