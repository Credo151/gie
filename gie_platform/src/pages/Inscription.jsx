import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import BrandLogo from "../components/navigation/BrandLogo";
import {
  ACCUEIL,
  ALL_MODULE_KEYS,
  LOGIN_ENTRY,
  MODULE_LABELS,
} from "../constants/routes";
import {
  COMPANY_TYPE_DESCRIPTIONS,
  COMPANY_TYPE_LABELS,
  HOLDING,
  STANDALONE,
} from "../constants/companyTypes";
import SurfaceModal from "../components/ui/SurfaceModal";
import { submitCompanyApplication } from "../services/applicationsService";
import "../styles/accueil.css";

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
  requestedModules: ["rh"],
  contactName: "",
  contactRole: "Direction",
  contactEmail: "",
  contactPhone: "",
  message: "",
};

const PUBLIC_TYPES = [STANDALONE, HOLDING];

export default function Inscription() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const previous = document.title;
    document.title = "S'enregistrer — GIE";
    document.documentElement.lang = "fr";
    return () => {
      document.title = previous;
    };
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const toggleModule = (key) => {
    setForm((current) => {
      const next = current.requestedModules.includes(key)
        ? current.requestedModules.filter((item) => item !== key)
        : [...current.requestedModules, key];
      return {
        ...current,
        requestedModules: next.length ? next : ["rh"],
      };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await submitCompanyApplication({
        ...form,
        source: "registration",
      });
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
    setError("");
  };

  return (
    <div className="accueil-page inscription-page">
      <header className="accueil-header">
        <div className="accueil-shell accueil-header__inner">
          <Link to={ACCUEIL} className="accueil-header__brand">
            <BrandLogo />
          </Link>
          <nav className="accueil-nav" aria-label="Navigation">
            <Link to={ACCUEIL}>Retour à l'accueil</Link>
            <Link to={LOGIN_ENTRY} className="accueil-btn accueil-btn--ghost">
              Se connecter
            </Link>
          </nav>
        </div>
      </header>

      <main id="contenu" className="inscription-main">
        <div className="accueil-shell inscription-layout">
          <aside className="inscription-intro">
            <p className="accueil-kicker">Ouverture de compte</p>
            <h1>Enregistrez votre entreprise</h1>
            <ol className="inscription-steps">
              <li>
                <strong>1. Dossier</strong>
                <span>Identité de la société et personne de contact.</span>
              </li>
              <li>
                <strong>2. Examen</strong>
                <span>L'administration vérifie les informations transmises.</span>
              </li>
              <li>
                <strong>3. Accès</strong>
                <span>Votre espace entreprise est créé après validation.</span>
              </li>
            </ol>
          </aside>

          <SurfaceModal
            open={done}
            onClose={handleNewSubmission}
            className="products-modal--center inscription-success-modal"
            ariaLabel="Dossier soumis avec succès"
          >
            <div className="product-success-icon" aria-hidden>
              <span className="inscription-success-check">✓</span>
            </div>
            <h3 className="product-success-title">Dossier soumis avec succès</h3>
            <p className="inscription-success-text">
              Merci. Votre demande est en cours d'examen. Nous vous recontactons
              à l'adresse indiquée dès qu'une décision est prise.
            </p>
            <div className="inscription-success-actions">
              <button
                type="button"
                className="accueil-btn accueil-btn--outline"
                onClick={() => navigate(ACCUEIL)}
              >
                Accueil
              </button>
              <button
                type="button"
                className="accueil-btn accueil-btn--primary"
                onClick={handleNewSubmission}
              >
                Nouvelle soumission
              </button>
            </div>
          </SurfaceModal>

          <form className="accueil-form inscription-form" onSubmit={handleSubmit}>
              <h2>Entreprise</h2>

              <label className="accueil-form__full">
                Nom de l'entreprise
                <input
                  name="companyName"
                  value={form.companyName}
                  onChange={handleChange}
                  required
                  autoComplete="organization"
                />
              </label>

              <fieldset className="accueil-form__full inscription-types">
                <legend>Type d'organisation</legend>
                <div className="inscription-type-grid">
                  {PUBLIC_TYPES.map((type) => (
                    <label
                      key={type}
                      className={`inscription-type${form.companyType === type ? " is-active" : ""}`}
                    >
                      <input
                        type="radio"
                        name="companyType"
                        value={type}
                        checked={form.companyType === type}
                        onChange={() =>
                          setForm((current) => ({ ...current, companyType: type }))
                        }
                      />
                      <strong>{COMPANY_TYPE_LABELS[type]}</strong>
                      <span>{COMPANY_TYPE_DESCRIPTIONS[type]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <label>
                Pays
                <input
                  name="country"
                  value={form.country}
                  onChange={handleChange}
                  required
                  placeholder="ex. Bénin"
                  autoComplete="country-name"
                />
              </label>
              <label>
                Ville
                <input
                  name="city"
                  value={form.city}
                  onChange={handleChange}
                  placeholder="ex. Cotonou"
                  autoComplete="address-level2"
                />
              </label>
              <label className="accueil-form__full">
                Adresse
                <input
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  autoComplete="street-address"
                />
              </label>
              <label>
                Téléphone de l'entreprise
                <input
                  name="companyPhone"
                  value={form.companyPhone}
                  onChange={handleChange}
                  autoComplete="tel"
                />
              </label>
              <label>
                Site web
                <input
                  name="website"
                  value={form.website}
                  onChange={handleChange}
                  placeholder="https://"
                  autoComplete="url"
                />
              </label>
              <label>
                Effectif approximatif
                <select
                  name="employeeCount"
                  value={form.employeeCount}
                  onChange={handleChange}
                >
                  <option value="">À préciser</option>
                  <option value="1-10">1 à 10</option>
                  <option value="11-50">11 à 50</option>
                  <option value="51-200">51 à 200</option>
                  <option value="200+">Plus de 200</option>
                </select>
              </label>
              <label>
                NIF / IFU (facultatif)
                <input
                  name="taxId"
                  value={form.taxId}
                  onChange={handleChange}
                />
              </label>

              <fieldset className="accueil-form__full inscription-modules">
                <legend>Modules souhaités</legend>
                <p>
                  Le RH est disponible dès l'ouverture. Les autres modules se
                  déploient progressivement.
                </p>
                <div className="inscription-modules-grid">
                  {ALL_MODULE_KEYS.map((key) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={form.requestedModules.includes(key)}
                        onChange={() => toggleModule(key)}
                      />
                      <span>
                        {MODULE_LABELS[key]}
                        {key === "rh" ? " (recommandé)" : ""}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <h2>Personne de contact</h2>
              <label>
                Nom complet
                <input
                  name="contactName"
                  value={form.contactName}
                  onChange={handleChange}
                  required
                  autoComplete="name"
                />
              </label>
              <label>
                Fonction
                <select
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
              </label>
              <label>
                Email
                <input
                  type="email"
                  name="contactEmail"
                  value={form.contactEmail}
                  onChange={handleChange}
                  required
                  autoComplete="email"
                />
              </label>
              <label>
                Téléphone
                <input
                  name="contactPhone"
                  value={form.contactPhone}
                  onChange={handleChange}
                  autoComplete="tel"
                />
              </label>
              <label className="accueil-form__full">
                Présentez votre besoin
                <textarea
                  name="message"
                  rows="4"
                  value={form.message}
                  onChange={handleChange}
                  placeholder="Organisation, filiales, modules prioritaires…"
                />
              </label>

              {error ? <p className="inscription-error">{error}</p> : null}

              <p className="inscription-legal accueil-form__full">
                En envoyant ce dossier, vous acceptez d'être recontacté par
                l'équipe GIE pour l'examen de votre demande.
              </p>

              <div className="inscription-actions accueil-form__full">
                <button
                  type="button"
                  className="accueil-btn accueil-btn--outline"
                  onClick={() => navigate(ACCUEIL)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="accueil-btn accueil-btn--primary"
                  disabled={loading || done}
                >
                  {loading ? "Envoi…" : "Soumettre le dossier"}
                </button>
              </div>
            </form>
        </div>
      </main>
    </div>
  );
}
