import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, KeyRound, Loader2, LockKeyhole, Mail } from "lucide-react";
import LoginEntryShell from "../components/auth/LoginEntryShell";
import PasswordVisibilityToggle from "../components/auth/PasswordVisibilityToggle";
import authService from "../services/authService";
import { LOGIN_ENTRY } from "../constants/routes";
import { evaluatePassword, passwordProblem } from "../utils/passwordPolicy";
import { setDocumentTitle } from "../utils/documentTitle";
import { useLanguage } from "../i18n/LanguageContext";
import "../styles/account-security.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_LENGTH = 4;
const RESEND_DELAY_S = 60;
const STEPS = ["email", "code", "password"];

/** Mot de passe oublié : e-mail → code à 4 chiffres (ou lien reçu) → nouveau mot de passe. */
export default function MotDePasseOublie() {
  const { t, tr } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const linkToken = String(searchParams.get("token") || "").trim();

  const [step, setStep] = useState(linkToken ? "checking" : "email");
  const [email, setEmail] = useState(() =>
    String(searchParams.get("email") || "")
      .trim()
      .toLowerCase(),
  );
  const [digits, setDigits] = useState(() => Array(CODE_LENGTH).fill(""));
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const codeRefs = useRef([]);

  const rules = useMemo(() => evaluatePassword(newPassword), [newPassword]);
  const confirmTouched = confirmPassword.length > 0;
  const confirmMatches = confirmTouched && confirmPassword === newPassword;

  useEffect(() => {
    setDocumentTitle("Mot de passe oublié");
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!linkToken) return undefined;
    let cancelled = false;
    authService
      .checkPasswordResetToken(linkToken)
      .then((data) => {
        if (cancelled) return;
        if (data?.email) setEmail(data.email);
        setResetToken(linkToken);
        setStep("password");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(tr(err.message));
        setStep("email");
      });
    return () => {
      cancelled = true;
    };
  }, [linkToken, tr]);

  useEffect(() => {
    if (step === "code") codeRefs.current[0]?.focus();
  }, [step]);

  const sendCode = async ({ resend = false } = {}) => {
    setError("");
    setNotice("");
    const trimmed = email.trim().toLowerCase();
    if (!EMAIL_RE.test(trimmed)) {
      setError(t("forgot.invalidEmail"));
      return;
    }
    setLoading(true);
    try {
      await authService.requestPasswordReset(trimmed);
      setEmail(trimmed);
      setDigits(Array(CODE_LENGTH).fill(""));
      setCooldown(RESEND_DELAY_S);
      setNotice(resend ? t("forgot.resent") : t("forgot.sentNotice"));
      setStep("code");
    } catch (err) {
      setError(tr(err.message));
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (code) => {
    setError("");
    setNotice("");
    if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) {
      setError(t("forgot.invalidCode"));
      return;
    }
    setLoading(true);
    try {
      const data = await authService.verifyPasswordResetCode(email, code);
      setResetToken(data.resetToken);
      setStep("password");
    } catch (err) {
      setError(tr(err.message));
      setDigits(Array(CODE_LENGTH).fill(""));
      codeRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const savePassword = async () => {
    setError("");
    const problem = passwordProblem(newPassword, { email });
    if (problem) {
      setError(tr(problem));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("forgot.noMatch"));
      return;
    }
    setLoading(true);
    try {
      await authService.resetPassword({ token: resetToken, newPassword, confirmPassword });
      navigate(LOGIN_ENTRY, {
        replace: true,
        state: { resetNotice: t("forgot.success"), email },
      });
    } catch (err) {
      setError(tr(err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    if (step === "email") sendCode();
    else if (step === "code") verifyCode(digits.join(""));
    else if (step === "password") savePassword();
  };

  const setDigit = (index, raw) => {
    const value = String(raw || "").replace(/\D/g, "");
    if (value.length > 1) {
      fillCode(value);
      return;
    }
    const next = [...digits];
    next[index] = value;
    setDigits(next);
    if (value && index < CODE_LENGTH - 1) codeRefs.current[index + 1]?.focus();
    if (value && next.every(Boolean)) verifyCode(next.join(""));
  };

  const fillCode = (raw) => {
    const value = String(raw || "")
      .replace(/\D/g, "")
      .slice(0, CODE_LENGTH);
    if (!value) return;
    const next = Array.from({ length: CODE_LENGTH }, (_, i) => value[i] || "");
    setDigits(next);
    codeRefs.current[Math.min(value.length, CODE_LENGTH - 1)]?.focus();
    if (value.length === CODE_LENGTH) verifyCode(value);
  };

  const handleCodeKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  };

  const currentIndex = STEPS.indexOf(step);
  const leads = {
    email: t("forgot.leadEmail"),
    code: (
      <>
        {t("forgot.leadCode")} <strong>{email}</strong>.
      </>
    ),
    password: t("forgot.leadPassword"),
    checking: t("forgot.leadPassword"),
  };

  return (
    <LoginEntryShell>
      <form
        className="login-form login-entry__form login-entry__rise"
        style={{ "--rise-delay": "80ms" }}
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="form-body">
          <div className="login-entry__heading">
            <p className="login-entry__heading-eyebrow">{t("login.eyebrow")}</p>
            <h1>{t("forgot.title")}</h1>
            <p className="login-entry__heading-lead">{leads[step]}</p>
          </div>

          {step !== "checking" ? (
            <ol className="login-entry__steps" aria-label={t("forgot.title")}>
              {STEPS.map((id, index) => (
                <li
                  key={id}
                  className={
                    index < currentIndex
                      ? "is-done"
                      : index === currentIndex
                        ? "is-current"
                        : undefined
                  }
                  aria-current={index === currentIndex ? "step" : undefined}
                >
                  {t(`forgot.step${id[0].toUpperCase()}${id.slice(1)}`)}
                </li>
              ))}
            </ol>
          ) : (
            <p className="login-entry__hint">
              <Loader2 className="login-entry__spinner" size={16} aria-hidden />{" "}
              {t("forgot.checkingLink")}
            </p>
          )}

          {notice ? (
            <p className="login-entry__notice" role="status">
              {notice}
            </p>
          ) : null}

          {step === "email" ? (
            <div className="form-field">
              <label htmlFor="forgot-email">{t("forgot.email")}</label>
              <div className="input-container">
                <span className="input-icon" aria-hidden>
                  <Mail size={18} strokeWidth={1.75} />
                </span>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@entreprise.com"
                  disabled={loading}
                  autoComplete="email"
                  inputMode="email"
                  autoFocus
                  required
                />
              </div>
            </div>
          ) : null}

          {step === "code" ? (
            <>
              <div className="form-field">
                <label htmlFor="forgot-code-0" style={{ textAlign: "center" }}>
                  {t("forgot.code")}
                </label>
                <div className="login-entry__code">
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      id={`forgot-code-${index}`}
                      ref={(el) => {
                        codeRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? "one-time-code" : "off"}
                      maxLength={CODE_LENGTH}
                      value={digit}
                      onChange={(e) => setDigit(index, e.target.value)}
                      onKeyDown={(e) => handleCodeKeyDown(index, e)}
                      onPaste={(e) => {
                        e.preventDefault();
                        fillCode(e.clipboardData.getData("text"));
                      }}
                      disabled={loading}
                      aria-label={`${t("forgot.code")} ${index + 1}`}
                    />
                  ))}
                </div>
              </div>
              <div className="login-entry__links">
                <button
                  type="button"
                  className="login-entry__text-btn"
                  onClick={() => {
                    setStep("email");
                    setError("");
                    setNotice("");
                  }}
                  disabled={loading}
                >
                  {t("forgot.changeEmail")}
                </button>
                <button
                  type="button"
                  className="login-entry__text-btn"
                  onClick={() => sendCode({ resend: true })}
                  disabled={loading || cooldown > 0}
                >
                  {cooldown > 0 ? `${t("forgot.resendIn")} ${cooldown} s` : t("forgot.resend")}
                </button>
              </div>
            </>
          ) : null}

          {step === "password" ? (
            <>
              <div className="form-field">
                <label htmlFor="forgot-new">{t("forgot.newPassword")}</label>
                <div className="input-container">
                  <span className="input-icon" aria-hidden>
                    <LockKeyhole size={18} strokeWidth={1.75} />
                  </span>
                  <input
                    id="forgot-new"
                    type={showNew ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    disabled={loading}
                    autoFocus
                    required
                  />
                  <PasswordVisibilityToggle
                    visible={showNew}
                    onToggle={() => setShowNew((v) => !v)}
                    disabled={loading}
                  />
                </div>
              </div>

              <ul className="pwd-form__rules">
                {rules.map((rule) => (
                  <li key={rule.id} className={rule.ok ? "is-ok" : undefined}>
                    <span aria-hidden>{rule.ok ? "✓" : "•"}</span> {tr(rule.label)}
                  </li>
                ))}
              </ul>

              <div className="form-field">
                <label htmlFor="forgot-confirm">{t("forgot.confirmPassword")}</label>
                <div className="input-container">
                  <span className="input-icon" aria-hidden>
                    <KeyRound size={18} strokeWidth={1.75} />
                  </span>
                  <input
                    id="forgot-confirm"
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    disabled={loading}
                    required
                  />
                  <PasswordVisibilityToggle
                    visible={showConfirm}
                    onToggle={() => setShowConfirm((v) => !v)}
                    disabled={loading}
                  />
                </div>
              </div>

              {confirmTouched ? (
                <p className={`pwd-form__match${confirmMatches ? " is-ok" : " is-ko"}`}>
                  {confirmMatches ? t("forgot.match") : t("forgot.noMatch")}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        {error ? (
          <div className="error-message" role="alert">
            {error}
          </div>
        ) : null}

        {step !== "checking" ? (
          <div className="button-row">
            <button type="submit" className="btn-primary login-entry__submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="login-entry__spinner" size={18} strokeWidth={2} aria-hidden />
                  {step === "email"
                    ? t("forgot.sending")
                    : step === "code"
                      ? t("forgot.verifying")
                      : t("forgot.saving")}
                </>
              ) : (
                <>
                  {step === "email"
                    ? t("forgot.sendCode")
                    : step === "code"
                      ? t("forgot.verify")
                      : t("forgot.save")}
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
        ) : null}

        <Link to={LOGIN_ENTRY} className="login-entry__back">
          <ArrowLeft size={16} strokeWidth={2} aria-hidden />
          {t("forgot.back")}
        </Link>
      </form>
    </LoginEntryShell>
  );
}
