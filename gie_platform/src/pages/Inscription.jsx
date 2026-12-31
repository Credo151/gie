import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, FileText, Layers, UserRound } from "lucide-react";
import BrandLogo from "../components/navigation/BrandLogo";
import LanguageSwitcher from "../components/ui/LanguageSwitcher";
import { useLanguage } from "../i18n/LanguageContext";
import { countryDisplayLabel } from "../utils/countryFlag";
import {
  LOGIN_ENTRY,
  MODULE_LABELS,
  MODULES_SANS_QUITUS,
  QUITUS_DEPENDENT_MODULES,
  QUITUS_PRESENTATION,
} from "../constants/routes";
import {
  COMPANY_TYPE_DESCRIPTIONS,
  COMPANY_TYPE_LABELS,
  HOLDING,
  STANDALONE,
} from "../constants/companyTypes";
import { submitCompanyApplication } from "../services/applicationsService";
import { serializeKycDocuments } from "../utils/companyKycFiles";
import CompanyKycDocumentsField from "../components/features/entreprise/CompanyKycDocumentsField";
import { EFFECTIF_LABELS, formatEffectif } from "../constants/companyEffectifs";
import "../styles/accueil.css";
import "../styles/company-kyc.css";

const EMPTY = {
  companyName: "",
  companyType: STANDALONE,
  country: "",
  city: "",
  address: "",
  companyPhone: "",
  website: "",
  employeeCount: "",
  taxId: "",
  withQuitus: false,
  requestedModules: ["rh"],
  contactName: "",
  contactRole: "Direction",
  contactEmail: "",
  contactPhone: "",
  message: "",
  documents: {},
};

const PUBLIC_TYPES = [STANDALONE, HOLDING];

const ETAPES = [
  { titre: "Dossier", texte: "Identité de la société et personne de contact." },
  {
    titre: "Examen",
    texte: "L'administration vérifie les informations transmises.",
  },
  {
    titre: "Accès",
    texte: "Votre espace entreprise est créé après validation.",
  },
];

/** Onglets du formulaire (switcher). */
const ONGLETS = [
  { id: "entreprise", label: "Info entreprise", Icone: Building2 },
  { id: "offre", label: "Offre", Icone: Layers },
  { id: "contact", label: "Personne à contacter", Icone: UserRound },
  { id: "documents", label: "Documents KYC", Icone: FileText },
];
const DERNIERE_ETAPE = ONGLETS.length - 1;

/*
 * Textes en noir par défaut. Le suffixe « ! » est nécessaire là où les règles
 * globales non « layered » de index.css / styles.css l'emportent sur Tailwind.
 */
const TEXTE = "text-black";

const CHAMP =
  "min-h-11 w-full rounded-[10px] border border-slate-300 bg-white px-3 py-2.5 text-[15px] font-normal text-black " +
  "placeholder:text-[#64757f]! placeholder:text-[15px]! transition hover:border-slate-400 " +
  "focus:border-[#557C91] focus:ring-4! focus:ring-[#557C91]/25!";

const CARTE_CHOIX =
  "relative flex cursor-pointer gap-1 rounded-xl border transition " +
  "has-[:focus-visible]:ring-4! has-[:focus-visible]:ring-[#557C91]/25!";
const CARTE_ACTIVE = "border-[#557C91] bg-[#EEF4F7]";
const CARTE_INACTIVE = "border-slate-300 bg-white hover:border-slate-400";

const BOUTON_SECONDAIRE =
  "accueil-btn accueil-btn--outline w-auto shrink-0 whitespace-nowrap";
const BOUTON_PRINCIPAL =
  "accueil-btn accueil-btn--primary w-auto shrink-0 whitespace-nowrap";

function Champ({ label, pleine = false, requis = false, children }) {
  return (
    <label
      className={`flex flex-col gap-1.5 text-sm font-semibold ${TEXTE} ${
        pleine ? "sm:col-span-2" : ""
      }`}
    >
      <span>
        {label}
        {requis ? (
          <span className="ml-0.5 text-red-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </span>
      {children}
    </label>
  );
}

function Rubrique({ children, espace = false }) {
  return (
    <h2
      className={`border-b border-[#E5EAE9] pb-2.5 text-[17px] font-bold sm:col-span-2 ${TEXTE} ${
        espace ? "mt-4" : ""
      }`}
    >
      {children}
    </h2>
  );
}

/** Switcher d'étapes style « pill » (onglets côte à côte). */
function SwitchEtapes({ etape, onChange }) {
  return (
    <div
      role="tablist"
      aria-label="Étapes du dossier"
      className="flex w-full min-w-0 gap-1 overflow-x-auto rounded-full bg-[#EEF1F2] p-1 sm:col-span-2"
    >
      {ONGLETS.map((onglet, index) => {
        const actif = etape === index;
        const { Icone } = onglet;
        return (
          <button
            key={onglet.id}
            type="button"
            role="tab"
            id={`inscription-tab-${onglet.id}`}
            aria-selected={actif}
            aria-controls={`inscription-panel-${onglet.id}`}
            tabIndex={actif ? 0 : -1}
            className={`flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border px-2 py-2 text-[12px] font-semibold transition sm:gap-2 sm:px-3 sm:text-[13px] ${
              actif
                ? "border-[#557C91]! bg-[#557C91]! text-white! shadow-[0_1px_3px_rgba(85,124,145,0.35)]"
                : "border-transparent! bg-transparent! text-[#5B6B75]! hover:bg-white/70! hover:text-black!"
            }`}
            style={
              actif
                ? { backgroundColor: "#557C91", color: "#fff", borderColor: "#557C91" }
                : { backgroundColor: "transparent", color: "#5B6B75", borderColor: "transparent" }
            }
            onClick={() => onChange(index)}
          >
            <Icone
              size={15}
              aria-hidden
              className="shrink-0"
              strokeWidth={2.25}
              color={actif ? "#ffffff" : "#5B6B75"}
            />
            <span className="whitespace-nowrap">{onglet.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Fenêtre modale locale, stylée en Tailwind (remplace SurfaceModal ici). */
function Modale({ ouverte, titre, onFermer, large = false, children }) {
  useEffect(() => {
    if (!ouverte) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onFermer();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [ouverte, onFermer]);

  if (!ouverte) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-2 backdrop-blur-sm sm:items-center"
      onClick={onFermer}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        className={`my-auto w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-5 ${
          large ? "max-w-[960px]" : "max-w-[520px]"
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

/** Bloc du récapitulatif : titre + grille compacte de cellules libellé / valeur. */
function Resume({ titre, lignes, className = "" }) {
  return (
    <section className={className}>
      <h3 className={`mb-1 text-xs font-bold uppercase tracking-[0.06em] ${TEXTE}`}>
        {titre}
      </h3>
      <dl className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
        {lignes.map(([libelle, valeur, span]) => (
          <div
            key={libelle}
            className={`min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 ${
              span || ""
            }`}
          >
            <dt className={`text-xs ${TEXTE}`}>{libelle}</dt>
            <dd className={`break-words text-sm font-semibold leading-snug ${TEXTE}`}>
              {valeur || "—"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function Inscription() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [form, setForm] = useState(EMPTY);
  const [etape, setEtape] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(false);
  const [done, setDone] = useState(false);
  const panneauRef = useRef(null);

  useEffect(() => {
    document.title = "S'enregistrer — GIE";
    document.documentElement.lang = "fr";
  }, []);

  const fermerConfirmation = useCallback(() => {
    if (!loading) setConfirmation(false);
  }, [loading]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const toggleModule = (key) => {
    setForm((current) => {
      if (!current.withQuitus && QUITUS_DEPENDENT_MODULES.includes(key)) {
        return current;
      }
      const next = current.requestedModules.includes(key)
        ? current.requestedModules.filter((item) => item !== key)
        : [...current.requestedModules, key];
      return {
        ...current,
        requestedModules: next.length ? next : ["rh"],
      };
    });
  };

  const setOffer = (withQuitus) => {
    setForm((current) => {
      const modules = withQuitus
        ? [
            ...current.requestedModules,
            ...QUITUS_DEPENDENT_MODULES.filter(
              (key) => !current.requestedModules.includes(key),
            ),
          ]
        : current.requestedModules.filter(
            (key) => !QUITUS_DEPENDENT_MODULES.includes(key),
          );
      return {
        ...current,
        withQuitus,
        requestedModules: modules.length ? modules : ["rh"],
      };
    });
  };

  /** Valide les champs requis de l'étape visible (HTML5). Les KYC sont facultatifs. */
  const etapeValide = () => {
    if (ONGLETS[etape]?.id === "documents") {
      return true;
    }
    const panneau = panneauRef.current;
    if (!panneau) return true;
    const invalide = panneau.querySelector(":invalid");
    if (invalide) {
      invalide.reportValidity();
      invalide.focus?.();
      return false;
    }
    return true;
  };

  const allerEtape = (index) => {
    setError("");
    setEtape(Math.max(0, Math.min(DERNIERE_ETAPE, index)));
  };

  const etapeSuivante = () => {
    if (!etapeValide()) return;
    setError("");
    setEtape((actuelle) => Math.min(DERNIERE_ETAPE, actuelle + 1));
  };

  const etapePrecedente = () => {
    setError("");
    setEtape((actuelle) => Math.max(0, actuelle - 1));
  };

  // Le navigateur valide les champs « required » de l'étape contact avant d'arriver ici.
  // On n'envoie rien : on ouvre d'abord le récapitulatif.
  const handleSubmit = (event) => {
    event.preventDefault();
    if (etape !== DERNIERE_ETAPE) {
      etapeSuivante();
      return;
    }
    if (!etapeValide()) return;
    setError("");
    setConfirmation(true);
  };

  const confirmerEnvoi = async () => {
    setError("");
    setLoading(true);
    try {
      await submitCompanyApplication({
        ...form,
        documents: serializeKycDocuments(form.documents),
        source: "registration",
      });
      setConfirmation(false);
      setDone(true);
    } catch (err) {
      setError(err.message || "Impossible d'envoyer le dossier");
    } finally {
      setLoading(false);
    }
  };

  const handleNewSubmission = () => {
    setDone(false);
    setForm(EMPTY);
    setEtape(0);
    setError("");
  };

  const modulesChoix = form.withQuitus
    ? [...MODULES_SANS_QUITUS, ...QUITUS_DEPENDENT_MODULES]
    : MODULES_SANS_QUITUS;
  const modules = form.requestedModules
    .map((key) => MODULE_LABELS[key] || key)
    .join(", ");
  const offreLabel = form.withQuitus ? "GIE + Quitus" : "GIE uniquement";

  return (
    <div className="accueil-page">
      <header className="accueil-header">
        <div className="accueil-shell accueil-header__inner">
          <Link to={LOGIN_ENTRY} className="accueil-header__brand">
            <BrandLogo />
          </Link>
          <nav className="flex items-center gap-3 sm:gap-5" aria-label="Navigation">
            <LanguageSwitcher />
            <Link to={LOGIN_ENTRY} className="accueil-btn accueil-btn--ghost">
              {t("common.login")}
            </Link>
          </nav>
        </div>
      </header>

      <main id="contenu" className="py-8 pb-20 sm:py-12">
        <div className="mx-auto grid w-full max-w-[1360px] items-start gap-8 px-5 lg:grid-cols-[minmax(220px,300px)_minmax(0,1fr)] lg:gap-10 xl:gap-12">
          <aside className="min-w-0 lg:sticky lg:top-28">
            <p className={`mb-2.5 text-xs font-bold uppercase tracking-[0.08em] ${TEXTE}`}>
              Ouverture de compte
            </p>
            <h1
              className={`m-0 text-[clamp(30px,3.6vw,40px)]! font-bold leading-[1.15]! tracking-tight ${TEXTE}`}
            >
              Enregistrez votre entreprise
            </h1>
            <p className={`mt-4 max-w-[30rem] text-base leading-relaxed ${TEXTE}`}>
              Remplissez le dossier en quelques minutes. Notre équipe l'examine
              puis crée votre espace entreprise.
            </p>
            <ol className="m-0 mt-7 flex list-none flex-col gap-2.5 p-0">
              {ETAPES.map((etape, index) => (
                <li
                  key={etape.titre}
                  className="flex items-start gap-3.5 rounded-2xl border border-[#E5EAE9] bg-white p-4"
                >
                  <span
                    aria-hidden
                    className={`grid size-7 shrink-0 place-items-center rounded-full bg-[#DCE8ED] text-[13px] font-bold ${TEXTE}`}
                  >
                    {index + 1}
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <strong className={`text-[15px] font-bold ${TEXTE}`}>
                      {etape.titre}
                    </strong>
                    <span className={`text-sm leading-normal ${TEXTE}`}>
                      {etape.texte}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </aside>

          <form
            className="grid w-full min-w-0 max-w-full grid-cols-1 gap-4 rounded-2xl border border-[#E5EAE9] bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-7"
            onSubmit={handleSubmit}
            noValidate={etape !== DERNIERE_ETAPE}
          >
            <SwitchEtapes etape={etape} onChange={allerEtape} />

            <p className={`m-0 text-sm sm:col-span-2 ${TEXTE}`}>
              <span className="font-bold text-red-600" aria-hidden="true">
                *
              </span>{" "}
              Champs obligatoires - étape {etape + 1} sur {ONGLETS.length}
            </p>

            {etape === 0 ? (
              <div
                ref={panneauRef}
                role="tabpanel"
                id="inscription-panel-entreprise"
                aria-labelledby="inscription-tab-entreprise"
                className="contents"
              >
                <Rubrique>Info entreprise</Rubrique>

                <Champ label="Nom de l'entreprise" pleine requis>
                  <input
                    className={CHAMP}
                    name="companyName"
                    value={form.companyName}
                    onChange={handleChange}
                    required
                    autoComplete="organization"
                  />
                </Champ>

                <fieldset className="m-0 min-w-0 border-0 p-0 sm:col-span-2">
                  <legend className={`mb-2 p-0 text-sm font-semibold ${TEXTE}`}>
                    Type d&apos;organisation
                  </legend>
                  <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
                    {PUBLIC_TYPES.map((type) => {
                      const actif = form.companyType === type;
                      return (
                        <label
                          key={type}
                          className={`${CARTE_CHOIX} flex-col py-3.5 pl-12 pr-4 ${
                            actif ? CARTE_ACTIVE : CARTE_INACTIVE
                          }`}
                        >
                          <input
                            className="sr-only"
                            type="radio"
                            name="companyType"
                            value={type}
                            checked={actif}
                            onChange={() =>
                              setForm((current) => ({
                                ...current,
                                companyType: type,
                              }))
                            }
                          />
                          <span
                            aria-hidden
                            className={`absolute left-4 top-4 grid size-[18px] place-items-center rounded-full border-2 bg-white ${
                              actif ? "border-[#557C91]" : "border-slate-400"
                            }`}
                          >
                            {actif ? (
                              <span className="size-2 rounded-full bg-[#557C91]" />
                            ) : null}
                          </span>
                          <strong className={`text-[15px] font-bold ${TEXTE}`}>
                            {COMPANY_TYPE_LABELS[type]}
                          </strong>
                          <span
                            className={`text-[13px] font-normal leading-snug ${TEXTE}`}
                          >
                            {COMPANY_TYPE_DESCRIPTIONS[type]}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <Champ label="Pays" requis>
                  <input
                    className={CHAMP}
                    name="country"
                    value={form.country}
                    onChange={handleChange}
                    required
                    placeholder="ex. Bénin"
                    autoComplete="country-name"
                  />
                </Champ>
                <Champ label="Ville">
                  <input
                    className={CHAMP}
                    name="city"
                    value={form.city}
                    onChange={handleChange}
                    placeholder="ex. Cotonou"
                    autoComplete="address-level2"
                  />
                </Champ>
                <Champ label="Adresse" pleine>
                  <input
                    className={CHAMP}
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    autoComplete="street-address"
                  />
                </Champ>
                <Champ label="Téléphone de l'entreprise" requis>
                  <input
                    className={CHAMP}
                    name="companyPhone"
                    value={form.companyPhone}
                    onChange={handleChange}
                    required
                    autoComplete="tel"
                  />
                </Champ>
                <Champ label="Site web">
                  <input
                    className={CHAMP}
                    name="website"
                    value={form.website}
                    onChange={handleChange}
                    placeholder="https://"
                    autoComplete="url"
                  />
                </Champ>
                <Champ label="Effectif approximatif" requis>
                  <select
                    className={`${CHAMP} app-native-select`}
                    name="employeeCount"
                    value={form.employeeCount}
                    onChange={handleChange}
                    required
                  >
                    <option value="" disabled>
                      Sélectionnez une tranche
                    </option>
                    {Object.entries(EFFECTIF_LABELS).map(([valeur, libelle]) => (
                      <option key={valeur} value={valeur}>
                        {libelle}
                      </option>
                    ))}
                  </select>
                </Champ>
                <Champ
                  label={
                    form.withQuitus
                      ? "NIF / IFU (recommandé pour le lien Quitus)"
                      : "NIF / IFU (facultatif)"
                  }
                >
                  <input
                    className={CHAMP}
                    name="taxId"
                    value={form.taxId}
                    onChange={handleChange}
                  />
                </Champ>
              </div>
            ) : null}

            {etape === 1 ? (
              <div
                ref={panneauRef}
                role="tabpanel"
                id="inscription-panel-offre"
                aria-labelledby="inscription-tab-offre"
                className="contents"
              >
                <Rubrique>Offre</Rubrique>

                <fieldset className="m-0 min-w-0 border-0 p-0 sm:col-span-2">
                  <legend className={`mb-1.5 p-0 text-sm font-semibold ${TEXTE}`}>
                    Votre offre
                  </legend>
                  <div className="grid grid-cols-1 gap-2.5 min-[520px]:grid-cols-2">
                    <label
                      className={`${CARTE_CHOIX} flex-col p-3.5 ${
                        !form.withQuitus ? CARTE_ACTIVE : CARTE_INACTIVE
                      }`}
                    >
                      <span className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="offer"
                          className="mt-0.5 size-4 shrink-0 accent-[#557C91]"
                          checked={!form.withQuitus}
                          onChange={() => setOffer(false)}
                        />
                        <span className="flex flex-col gap-0.5">
                          <span className={`text-sm font-semibold ${TEXTE}`}>
                            GIE uniquement
                          </span>
                          <span
                            className={`text-[13px] font-normal leading-snug ${TEXTE}`}
                          >
                            Gestion d&apos;entreprise sans comptabilité Quitus.
                            Vous pourrez ajouter Quitus plus tard.
                          </span>
                        </span>
                      </span>
                    </label>
                    <label
                      className={`${CARTE_CHOIX} flex-col p-3.5 ${
                        form.withQuitus ? CARTE_ACTIVE : CARTE_INACTIVE
                      }`}
                    >
                      <span className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="offer"
                          className="mt-0.5 size-4 shrink-0 accent-[#557C91]"
                          checked={form.withQuitus}
                          onChange={() => setOffer(true)}
                        />
                        <span className="flex flex-col gap-0.5">
                          <span
                            className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${TEXTE}`}
                          >
                            GIE + Quitus
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                              Synchronisé
                            </span>
                          </span>
                          <span
                            className={`text-[13px] font-normal leading-snug ${TEXTE}`}
                          >
                            Active la synchro comptable et débloque Factures,
                            Produits et Finance.
                          </span>
                        </span>
                      </span>
                    </label>
                  </div>
                  <a
                    href={QUITUS_PRESENTATION}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block text-[13px] font-semibold text-black! underline! underline-offset-2 hover:no-underline!"
                  >
                    Découvrir Quitus avant de choisir
                    <span aria-hidden> →</span>
                    <span className="sr-only">
                      {" "}
                      (s&apos;ouvre dans un nouvel onglet)
                    </span>
                  </a>
                </fieldset>

                <fieldset className="m-0 min-w-0 border-0 p-0 sm:col-span-2">
                  <legend className={`mb-1.5 p-0 text-sm font-semibold ${TEXTE}`}>
                    Modules souhaités
                  </legend>
                  <p className={`mb-3 text-sm ${TEXTE}`}>
                    Le RH est recommandé dès l&apos;ouverture.
                    {form.withQuitus
                      ? " Factures, Produits et Finance sont disponibles avec Quitus."
                      : " Factures, Produits et Finance apparaissent si vous choisissez GIE + Quitus."}
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 min-[520px]:grid-cols-2">
                    {modulesChoix.map((key) => {
                      const actif = form.requestedModules.includes(key);
                      const quitusOnly = QUITUS_DEPENDENT_MODULES.includes(key);
                      return (
                        <label
                          key={key}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-sm font-medium transition ${TEXTE} ${
                            actif ? CARTE_ACTIVE : CARTE_INACTIVE
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="size-4 shrink-0 accent-[#557C91]"
                            checked={actif}
                            onChange={() => toggleModule(key)}
                          />
                          <span>
                            {MODULE_LABELS[key]}
                            {key === "rh" ? " (recommandé)" : ""}
                            {quitusOnly ? " · Quitus" : ""}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            ) : null}

            {etape === 2 ? (
              <div
                ref={panneauRef}
                role="tabpanel"
                id="inscription-panel-contact"
                aria-labelledby="inscription-tab-contact"
                className="contents"
              >
                <Rubrique>Personne à contacter</Rubrique>

                <Champ label="Nom complet" requis>
                  <input
                    className={CHAMP}
                    name="contactName"
                    value={form.contactName}
                    onChange={handleChange}
                    required
                    autoComplete="name"
                  />
                </Champ>
                <Champ label="Fonction">
                  <select
                    className={`${CHAMP} app-native-select`}
                    name="contactRole"
                    value={form.contactRole}
                    onChange={handleChange}
                  >
                    <option>Direction</option>
                    <option>RH</option>
                    <option>Finance</option>
                    <option>IT</option>
                    <option>Autre</option>
                  </select>
                </Champ>
                <Champ label="Email" requis>
                  <input
                    className={CHAMP}
                    type="email"
                    name="contactEmail"
                    value={form.contactEmail}
                    onChange={handleChange}
                    required
                    autoComplete="email"
                  />
                </Champ>
                <Champ label="Téléphone">
                  <input
                    className={CHAMP}
                    name="contactPhone"
                    value={form.contactPhone}
                    onChange={handleChange}
                    autoComplete="tel"
                  />
                </Champ>
                <Champ label="Présentez votre besoin" pleine>
                  <textarea
                    className={`${CHAMP} min-h-28 resize-y`}
                    name="message"
                    rows="4"
                    value={form.message}
                    onChange={handleChange}
                    placeholder="Organisation, filiales, modules prioritaires…"
                  />
                </Champ>

                <p className={`text-[13px] leading-normal sm:col-span-2 ${TEXTE}`}>
                  En envoyant ce dossier, vous acceptez d&apos;être recontacté par
                  l&apos;équipe GIE pour l&apos;examen de votre demande.
                </p>
              </div>
            ) : null}

            {etape === 3 ? (
              <div
                ref={panneauRef}
                role="tabpanel"
                id="inscription-panel-documents"
                aria-labelledby="inscription-tab-documents"
                className="contents"
              >
                <Rubrique>Documents administratifs (KYC)</Rubrique>
                <div className="min-w-0 sm:col-span-2">
                  <CompanyKycDocumentsField
                    value={form.documents}
                    onChange={(documents) =>
                      setForm((current) => ({ ...current, documents }))
                    }
                  />
                </div>
              </div>
            ) : null}

            {error ? (
              <p className="rounded-[10px] border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 sm:col-span-2">
                {error}
              </p>
            ) : null}

            <div className="flex w-full min-w-0 flex-row flex-wrap items-center justify-between gap-2.5 border-t border-[#E5EAE9] pt-4 sm:col-span-2">
              <button
                type="button"
                className={BOUTON_SECONDAIRE}
                onClick={() => navigate(LOGIN_ENTRY)}
              >
                Annuler
              </button>
              <div className="flex flex-row flex-wrap items-center justify-end gap-2.5">
                {etape > 0 ? (
                  <button
                    type="button"
                    className={BOUTON_SECONDAIRE}
                    onClick={etapePrecedente}
                  >
                    Précédent
                  </button>
                ) : null}
                {etape < DERNIERE_ETAPE ? (
                  <button
                    key="suivant"
                    type="button"
                    className={BOUTON_PRINCIPAL}
                    onClick={etapeSuivante}
                  >
                    Suivant
                  </button>
                ) : (
                  <button key="verifier" type="submit" className={BOUTON_PRINCIPAL}>
                    Vérifier le dossier
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </main>

      <Modale
        ouverte={confirmation}
        titre="Vérifiez votre dossier"
        onFermer={fermerConfirmation}
        large
      >
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h2 className={`m-0 text-lg font-bold ${TEXTE}`}>
            Vérifiez votre dossier
          </h2>
          <p className={`m-0 text-sm ${TEXTE}`}>
            Relisez les informations avant l'envoi.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <Resume
            titre="Entreprise"
            lignes={[
              ["Nom", form.companyName],
              ["Type", COMPANY_TYPE_LABELS[form.companyType]],
              ["Pays", countryDisplayLabel(form.country) || form.country],
              ["Ville", form.city],
              ["Adresse", form.address],
              ["Téléphone", form.companyPhone],
              ["Site web", form.website],
              ["Effectif", formatEffectif(form.employeeCount)],
              ["NIF / IFU", form.taxId],
              ["Offre", offreLabel],
            ]}
          />
          <Resume
            titre="Contact et besoin"
            lignes={[
              ["Nom complet", form.contactName],
              ["Fonction", form.contactRole],
              ["Email", form.contactEmail],
              ["Téléphone", form.contactPhone],
              [
                "Modules souhaités",
                modules,
                form.message
                  ? "col-span-full lg:col-span-2"
                  : "col-span-full",
              ],
              ...(form.message
                ? [["Message", form.message, "col-span-full lg:col-span-3"]]
                : []),
            ]}
          />
          <Resume
            titre="Documents KYC"
            lignes={
              Object.values(form.documents || {}).filter((doc) => doc?.fileName)
                .length
                ? Object.values(form.documents || {})
                    .filter((doc) => doc?.fileName)
                    .map((doc) => [doc.label || doc.key, doc.fileName])
                : [["Pièces jointes", "Aucune"]]
            }
          />
        </div>

        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {error ? (
            <p
              role="alert"
              className="m-0 flex-1 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
            >
              {error}
            </p>
          ) : (
            <span />
          )}
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
            <button
              type="button"
              className={BOUTON_SECONDAIRE}
              onClick={fermerConfirmation}
              disabled={loading}
            >
              Modifier
            </button>
            <button
              type="button"
              className={BOUTON_PRINCIPAL}
              onClick={confirmerEnvoi}
              disabled={loading}
            >
              {loading ? "Envoi…" : "Confirmer et envoyer"}
            </button>
          </div>
        </div>
      </Modale>

      <Modale
        ouverte={done}
        titre="Dossier envoyé"
        onFermer={handleNewSubmission}
      >
        <div className="flex flex-col items-center text-center">
          <span className="grid size-16 place-items-center rounded-full bg-[#557C91] text-3xl font-bold text-white">
            ✓
          </span>
          <h2 className={`mb-2 mt-5 text-xl font-bold ${TEXTE}`}>
            Dossier envoyé
          </h2>
          <p className={`mb-6 text-sm leading-relaxed ${TEXTE}`}>
            Merci. Votre demande est en cours d'examen. Nous vous recontactons
            à l'adresse indiquée dès qu'une décision est prise.
          </p>
          <div className="flex w-full flex-col-reverse gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              className="accueil-btn accueil-btn--outline w-full min-w-40 sm:w-auto"
              onClick={() => navigate(LOGIN_ENTRY)}
            >
              Se connecter
            </button>
            <button
              type="button"
              className="accueil-btn accueil-btn--primary w-full min-w-40 sm:w-auto"
              onClick={handleNewSubmission}
            >
              Nouvelle soumission
            </button>
          </div>
        </div>
      </Modale>
    </div>
  );
}
