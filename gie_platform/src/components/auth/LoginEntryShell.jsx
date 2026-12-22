import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  CalendarDays,
  Calculator,
  Loader2,
  LockKeyhole,
  Mail,
  ReceiptText,
  ShieldCheck,
  Users,
} from "lucide-react";
import { QUITUS_PRESENTATION, REGISTER } from "../../constants/routes";
import BrandLogo from "../navigation/BrandLogo";
import PasswordVisibilityToggle from "./PasswordVisibilityToggle";
import "../../styles/styles.css";
import "../../styles/sidebar.css";
import "../../styles/login-entry.css";

const FEATURES = [
  {
    id: "rh",
    icon: Users,
    title: "Ressources humaines",
    text: "Employés, congés, paie.",
  },
  {
    id: "gestion",
    icon: ReceiptText,
    title: "Clients & ventes",
    text: "CRM, devis, factures.",
  },
  {
    id: "compta",
    icon: Calculator,
    title: "Comptabilité",
    text: "Impôts, charges sociales.",
  },
  {
    id: "securite",
    icon: ShieldCheck,
    title: "Accès sécurisés",
    text: "Droits par rôle.",
  },
];

const PREVIEW_KPIS = [
  { id: "employes", icon: Users, label: "Employés", width: "62%" },
  { id: "conges", icon: CalendarDays, label: "Congés", width: "40%" },
  { id: "factures", icon: ReceiptText, label: "Factures", width: "78%" },
];

const PREVIEW_BARS = [38, 54, 46, 70, 58, 82, 66, 92];

export default function LoginEntryShell({
  idPrefix = "login",
  email,
  onEmailChange,
  password,
  onPasswordChange,
  passwordRef,
  showPassword,
  onTogglePassword,
  loading,
  error,
  onSubmit,
  banner,
  quickAccounts = [],
  quickAccountsTitle = "Accès rapide",
  quickAccountsAriaLabel = "Comptes rapides",
  onSelectQuickAccount,
}) {
  const emailId = `${idPrefix}-email`;
  const passwordId = `${idPrefix}-password`;

  return (
    <div className="login-page login-entry">
      <aside className="login-entry__aside" aria-label="Présentation de GIE">
        <div className="login-entry__rise" style={{ "--rise-delay": "0ms" }}>
          <BrandLogo />
        </div>

        <div className="login-entry__pitch">
          <p className="login-entry__badge login-entry__rise" style={{ "--rise-delay": "60ms" }}>
            <span className="login-entry__badge-dot" aria-hidden />
            Plateforme de gestion d&apos;entreprise
          </p>
          <h2 className="login-entry__headline login-entry__rise" style={{ "--rise-delay": "120ms" }}>
            Toute votre entreprise,{" "}
            <span className="login-entry__highlight">dans un seul espace.</span>
          </h2>
          <p className="login-entry__lead login-entry__rise" style={{ "--rise-delay": "180ms" }}>
            Ressources humaines, clients, facturation et comptabilité réunis sur
            une plateforme unique, pour vos équipes comme pour vos salariés.
          </p>

          <div className="login-entry__preview login-entry__rise" style={{ "--rise-delay": "240ms" }} aria-hidden>
            <div className="login-entry__preview-bar">
              <span />
              <span />
              <span />
              <em>Tableau de bord</em>
            </div>
            <div className="login-entry__preview-body">
              <div className="login-entry__preview-kpis">
                {PREVIEW_KPIS.map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div key={kpi.id} className="login-entry__preview-kpi">
                      <Icon size={14} strokeWidth={2} />
                      <span>{kpi.label}</span>
                      <i style={{ width: kpi.width }} />
                    </div>
                  );
                })}
              </div>
              <div className="login-entry__preview-chart">
                {PREVIEW_BARS.map((height, index) => (
                  <span
                    key={index}
                    style={{ "--bar-h": `${height}%`, "--bar-delay": `${400 + index * 60}ms` }}
                  />
                ))}
              </div>
            </div>
          </div>

          <ul className="login-entry__features login-entry__rise" style={{ "--rise-delay": "300ms" }}>
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.id} className="login-entry__feature">
                  <span className="login-entry__feature-icon" aria-hidden>
                    <Icon size={16} strokeWidth={2} />
                  </span>
                  <span className="login-entry__feature-text">
                    <strong>{feature.title}</strong>
                    <span>{feature.text}</span>
                  </span>
                </li>
              );
            })}
          </ul>

          <a
            href={QUITUS_PRESENTATION}
            target="_blank"
            rel="noopener noreferrer"
            className="login-entry__quitus login-entry__rise"
            style={{ "--rise-delay": "360ms" }}
          >
            <span className="login-entry__feature-icon" aria-hidden>
              <BookOpenCheck size={16} strokeWidth={2} />
            </span>
            <span className="login-entry__feature-text">
              <strong>GIE + Quitus</strong>
              <span>
                Ajoutez le logiciel comptable Quitus : facturation, produits et
                finances synchronisés avec GIE.
              </span>
            </span>
            <ArrowUpRight className="login-entry__quitus-arrow" size={16} strokeWidth={2} aria-hidden />
          </a>
        </div>

        <p className="login-entry__legal">
          © {new Date().getFullYear()} GIE — Gestion intégrée des entreprises
        </p>
      </aside>

      <main className="login-entry__main">
        <form
          className="login-form login-entry__form login-entry__rise"
          style={{ "--rise-delay": "80ms" }}
          onSubmit={onSubmit}
          noValidate
        >
          <div className="form-body">
            <div className="login-brand login-entry__mobile-brand">
              <BrandLogo />
            </div>

            <div className="login-entry__heading">
              <p className="login-entry__heading-eyebrow">Espace sécurisé</p>
              <h1>Connectez-vous</h1>
              <p className="login-entry__heading-lead">
                Accédez à votre espace GIE avec vos identifiants.
              </p>
            </div>

            {banner ? (
              <p className="login-demo-banner" role="note">
                {banner}
              </p>
            ) : null}

            <div className="form-field">
              <label htmlFor={emailId}>Adresse e-mail</label>
              <div className="input-container">
                <span className="input-icon" aria-hidden>
                  <Mail size={18} strokeWidth={1.75} />
                </span>
                <input
                  id={emailId}
                  type="email"
                  value={email}
                  onChange={(e) => onEmailChange(e.target.value)}
                  placeholder="vous@entreprise.com"
                  disabled={loading}
                  autoComplete="email"
                  inputMode="email"
                  autoFocus
                  required
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor={passwordId}>Mot de passe</label>
              <div className="input-container">
                <span className="input-icon" aria-hidden>
                  <LockKeyhole size={18} strokeWidth={1.75} />
                </span>
                <input
                  id={passwordId}
                  ref={passwordRef}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  placeholder="Votre mot de passe"
                  disabled={loading}
                  autoComplete="current-password"
                  required
                />
                <PasswordVisibilityToggle
                  visible={showPassword}
                  onToggle={onTogglePassword}
                  disabled={loading}
                />
              </div>
              <p className="login-entry__hint">
                Mot de passe oublié ? Contactez l&apos;administrateur de votre entreprise.
              </p>
            </div>
          </div>

          {error ? (
            <div className="error-message" role="alert">
              {error}
            </div>
          ) : null}

          <div className="button-row">
            <button type="submit" className="btn-primary login-entry__submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="login-entry__spinner" size={18} strokeWidth={2} aria-hidden />
                  Connexion…
                </>
              ) : (
                <>
                  Se connecter
                  <ArrowRight className="login-entry__submit-arrow" size={18} strokeWidth={2} aria-hidden />
                </>
              )}
            </button>
          </div>

          {quickAccounts.length ? (
            <>
              <div className="login-entry__divider">
                <span>{quickAccountsTitle}</span>
              </div>
              <div className="login-quick-access" aria-label={quickAccountsAriaLabel}>
                {quickAccounts.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    className={`login-quick-btn${email === account.email ? " is-active" : ""}`}
                    onClick={() => onSelectQuickAccount?.(account)}
                    disabled={loading}
                  >
                    {account.label}
                  </button>
                ))}
              </div>
            </>
          ) : null}

          <div className="login-entry__register">
            <span>Votre entreprise n&apos;utilise pas encore GIE ?</span>
            <Link to={REGISTER} className="login-entry__register-link">
              Inscrivez-vous !
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
}
