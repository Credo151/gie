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
import { FORGOT_PASSWORD, QUITUS_PRESENTATION } from "../../constants/routes";
import BrandLogo from "../navigation/BrandLogo";
import LanguageSwitcher from "../ui/LanguageSwitcher";
import { useLanguage } from "../../i18n/LanguageContext";
import PasswordVisibilityToggle from "./PasswordVisibilityToggle";
import "../../styles/styles.css";
import "../../styles/sidebar.css";
import "../../styles/login-entry.css";

const FEATURES = [
  {
    id: "rh",
    icon: Users,
    titleKey: "login.feature.rh.title",
    textKey: "login.feature.rh.text",
  },
  {
    id: "gestion",
    icon: ReceiptText,
    titleKey: "login.feature.sales.title",
    textKey: "login.feature.sales.text",
  },
  {
    id: "compta",
    icon: Calculator,
    titleKey: "login.feature.accounting.title",
    textKey: "login.feature.accounting.text",
  },
  {
    id: "securite",
    icon: ShieldCheck,
    titleKey: "login.feature.security.title",
    textKey: "login.feature.security.text",
  },
];

const PREVIEW_KPIS = [
  { id: "employes", icon: Users, labelKey: "login.preview.employees", width: "62%" },
  { id: "conges", icon: CalendarDays, labelKey: "login.preview.leaves", width: "40%" },
  { id: "factures", icon: ReceiptText, labelKey: "login.preview.invoices", width: "78%" },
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
  notice,
  quickAccounts = [],
  quickAccountsTitle,
  quickAccountsAriaLabel,
  onSelectQuickAccount,
  children,
}) {
  const { t } = useLanguage();
  const emailId = `${idPrefix}-email`;
  const passwordId = `${idPrefix}-password`;

  return (
    <div className="login-page login-entry">
      <aside className="login-entry__aside" aria-label={t("login.asideLabel")}>
        <div className="login-entry__rise" style={{ "--rise-delay": "0ms" }}>
          <BrandLogo />
        </div>

        <div className="login-entry__pitch">
          <p className="login-entry__badge login-entry__rise" style={{ "--rise-delay": "60ms" }}>
            <span className="login-entry__badge-dot" aria-hidden />
            {t("login.badge")}
          </p>
          <h2
            className="login-entry__headline login-entry__rise"
            style={{ "--rise-delay": "120ms" }}
          >
            {t("login.headline")}{" "}
            <span className="login-entry__highlight">{t("login.headlineHighlight")}</span>
          </h2>
          <p className="login-entry__lead login-entry__rise" style={{ "--rise-delay": "180ms" }}>
            {t("login.pitch")}
          </p>

          <div
            className="login-entry__preview login-entry__rise"
            style={{ "--rise-delay": "240ms" }}
            aria-hidden
          >
            <div className="login-entry__preview-bar">
              <span />
              <span />
              <span />
              <em>{t("login.preview.dashboard")}</em>
            </div>
            <div className="login-entry__preview-body">
              <div className="login-entry__preview-kpis">
                {PREVIEW_KPIS.map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div key={kpi.id} className="login-entry__preview-kpi">
                      <Icon size={14} strokeWidth={2} />
                      <span>{t(kpi.labelKey)}</span>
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

          <ul
            className="login-entry__features login-entry__rise"
            style={{ "--rise-delay": "300ms" }}
          >
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.id} className="login-entry__feature">
                  <span className="login-entry__feature-icon" aria-hidden>
                    <Icon size={16} strokeWidth={2} />
                  </span>
                  <span className="login-entry__feature-text">
                    <strong>{t(feature.titleKey)}</strong>
                    <span>{t(feature.textKey)}</span>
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
              <span>{t("login.quitus")}</span>
            </span>
            <ArrowUpRight
              className="login-entry__quitus-arrow"
              size={16}
              strokeWidth={2}
              aria-hidden
            />
          </a>
        </div>

        <p className="login-entry__legal">
          © {new Date().getFullYear()} GIE — {t("login.legal")}
        </p>
      </aside>

      <main className="login-entry__main">
        <LanguageSwitcher className="login-entry__lang" />
        {children ?? (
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
                <p className="login-entry__heading-eyebrow">{t("login.eyebrow")}</p>
                <h1>{t("login.title")}</h1>
                <p className="login-entry__heading-lead">{t("login.lead")}</p>
              </div>

              {banner ? (
                <p className="login-demo-banner" role="note">
                  {banner}
                </p>
              ) : null}

              {notice ? (
                <p className="login-entry__notice" role="status">
                  {notice}
                </p>
              ) : null}

              <div className="form-field">
                <label htmlFor={emailId}>{t("login.email")}</label>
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
                <label htmlFor={passwordId}>{t("login.password")}</label>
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
                    placeholder={t("login.passwordPlaceholder")}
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
                <p className="login-entry__hint login-entry__hint--center">
                  <Link to={FORGOT_PASSWORD} className="login-entry__forgot-link">
                    {t("login.forgot")}
                  </Link>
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
                    <Loader2
                      className="login-entry__spinner"
                      size={18}
                      strokeWidth={2}
                      aria-hidden
                    />
                    {t("login.loading")}
                  </>
                ) : (
                  <>
                    {t("login.submit")}
                    <ArrowRight
                      className="login-entry__submit-arrow"
                      size={18}
                      strokeWidth={2}
                      aria-hidden
                    />
                  </>
                )}
              </button>
            </div>

            {quickAccounts.length ? (
              <>
                <div className="login-entry__divider">
                  <span>{quickAccountsTitle ?? t("login.quickAccess")}</span>
                </div>
                <div
                  className="login-quick-access"
                  aria-label={quickAccountsAriaLabel ?? t("login.quickAccounts")}
                >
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
          </form>
        )}
      </main>
    </div>
  );
}
