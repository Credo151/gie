// Page de connexion production — sans comptes démo
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Calculator,
  LockKeyhole,
  Mail,
  ReceiptText,
  ShieldCheck,
  Users,
} from "lucide-react";
import { REGISTER } from "../constants/routes";
import { API_BASE_URL } from "../services/dataConfig";
import authService from "../services/authService";
import { getHomeRouteForUser } from "../utils/authRedirect";
import BrandLogo from "../components/navigation/BrandLogo";
import PasswordVisibilityToggle from "../components/auth/PasswordVisibilityToggle";
import { setDocumentTitle } from "../utils/documentTitle";
import "../styles/styles.css";
import "../styles/sidebar.css";
import "../styles/login-entry.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOCAL_API = /localhost|127\.0\.0\.1/.test(API_BASE_URL);

/** Raccourcis visibles uniquement quand l'API est en local. */
const LOCAL_ACCOUNTS = LOCAL_API
  ? [
      {
        id: "entreprise",
        label: "Entreprise",
        email: "kpgroup@kpolygone.com",
        password: "bBWp.MfZ4dSqepf",
      },
      {
        id: "employe",
        label: "Employé",
        email: "jvirchy@gmail.com",
        password: "jE6nB97nuW.WQ5v",
      },
    ]
  : [];

const FEATURES = [
  {
    id: "rh",
    icon: Users,
    title: "Ressources humaines",
    text: "Employés, congés, paie et portail salarié.",
  },
  {
    id: "gestion",
    icon: ReceiptText,
    title: "Clients & facturation",
    text: "CRM, devis, factures et suivi des paiements.",
  },
  {
    id: "compta",
    icon: Calculator,
    title: "Comptabilité",
    text: "Quitus, impôts et charges sociales.",
  },
  {
    id: "securite",
    icon: ShieldCheck,
    title: "Accès sécurisés",
    text: "Chaque rôle ne voit que ce qui le concerne.",
  },
];

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => authService.consumeLoginNotice());

  useEffect(() => {
    setDocumentTitle("Connexion");
  }, []);

  const connect = async (nextEmail, nextPassword) => {
    setError("");

    const trimmed = nextEmail.trim().toLowerCase();
    if (!trimmed) {
      setError("Veuillez entrer votre adresse e-mail");
      return;
    }
    if (!EMAIL_RE.test(trimmed)) {
      setError("Adresse e-mail invalide");
      return;
    }

    if (!nextPassword.trim()) {
      setError("Veuillez entrer votre mot de passe");
      return;
    }

    setLoading(true);

    try {
      const response = await authService.login(trimmed, nextPassword);
      authService.setLoginSource("production");
      navigate(getHomeRouteForUser(response.user));
    } catch (err) {
      setError(err.message || "E-mail ou mot de passe incorrect");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    connect(email, password);
  };

  const connectAccount = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    connect(account.email, account.password);
  };

  return (
    <div className="login-page login-entry">
      <aside className="login-entry__aside" aria-label="Présentation de GIE">
        <BrandLogo />

        <div className="login-entry__pitch">
          <p className="login-entry__eyebrow">Plateforme de gestion d&apos;entreprise</p>
          <h2 className="login-entry__headline">
            Toute votre entreprise, dans un seul espace.
          </h2>
          <p className="login-entry__lead">
            Ressources humaines, clients, facturation et comptabilité réunis sur
            une plateforme unique, pour vos équipes comme pour vos salariés.
          </p>

          <ul className="login-entry__features">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.id} className="login-entry__feature">
                  <span className="login-entry__feature-icon" aria-hidden>
                    <Icon size={18} strokeWidth={2} />
                  </span>
                  <span className="login-entry__feature-text">
                    <strong>{feature.title}</strong>
                    <span>{feature.text}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="login-entry__legal">
          © {new Date().getFullYear()} GIE — Gestion intégrée des entreprises
        </p>
      </aside>

      <main className="login-entry__main">
        <form className="login-form login-entry__form" onSubmit={handleSubmit}>
          <div className="form-body">
            <div className="login-brand login-entry__mobile-brand">
              <BrandLogo />
            </div>

            <div className="login-entry__heading">
              <h1>Connexion</h1>
              <p>Accédez à votre espace avec vos identifiants.</p>
            </div>

            <div className="form-field">
              <label htmlFor="login-email">E-mail</label>
              <div className="input-container">
                <span className="input-icon" aria-hidden>
                  <Mail size={18} strokeWidth={1.75} />
                </span>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@entreprise.com"
                  disabled={loading}
                  autoComplete="email"
                  inputMode="email"
                  required
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="login-password">Mot de passe</label>
              <div className="input-container">
                <span className="input-icon" aria-hidden>
                  <LockKeyhole size={18} strokeWidth={1.75} />
                </span>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Votre mot de passe"
                  disabled={loading}
                  autoComplete="current-password"
                  required
                />
                <PasswordVisibilityToggle
                  visible={showPassword}
                  onToggle={() => setShowPassword((v) => !v)}
                  disabled={loading}
                />
              </div>
            </div>
          </div>

          {error ? <div className="error-message">{error}</div> : null}

          <div className="button-row">
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? "Connexion..." : "Se connecter"}
            </button>
          </div>

          {LOCAL_ACCOUNTS.length ? (
            <div className="login-quick-access" aria-label="Comptes locaux">
              {LOCAL_ACCOUNTS.map((account) => (
                <button
                  key={account.id}
                  type="button"
                  className={`login-quick-btn${email === account.email ? " is-active" : ""}`}
                  onClick={() => connectAccount(account)}
                  disabled={loading}
                >
                  {account.label}
                </button>
              ))}
            </div>
          ) : null}

          <div className="login-entry__register">
            <span>Votre entreprise n&apos;utilise pas encore GIE ?</span>
            <Link to={REGISTER} className="login-entry__register-link">
              Demander un accès
              <ArrowRight size={16} strokeWidth={2} aria-hidden />
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
}
