/**
 * Connexion démo / présentations internes.
 * Route volontairement obscure : /connexxionn
 * Ne pas exposer dans la navigation publique.
 */
import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { REGISTER } from "../constants/routes";
import authService from "../services/authService";
import { getHomeRouteForUser } from "../utils/authRedirect";
import BrandLogo from "../components/navigation/BrandLogo";
import PasswordVisibilityToggle from "../components/auth/PasswordVisibilityToggle";
import { setDocumentTitle } from "../utils/documentTitle";
import "../styles/styles.css";
import "../styles/sidebar.css";

const QUICK_ACCOUNTS = [
  { id: "entreprise", label: "Entreprise", username: "admin", password: "admin123" },
  { id: "employe", label: "Employé", username: "employe", password: "employe123" },
  {
    id: "super-admin",
    label: "Super-admin",
    username: "admin.gie@k-polygone.fr",
    // Démo uniquement : VITE_DEMO_SUPER_ADMIN_PASSWORD dans gie_platform/.env (ignoré par git).
    // Visible dans le bundle du navigateur : à supprimer avant toute mise en production.
    password: import.meta.env.VITE_DEMO_SUPER_ADMIN_PASSWORD || "",
  },
];

export default function LoginDemo() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const passwordRef = useRef(null);

  useEffect(() => {
    setDocumentTitle("Connexion");
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!username.trim()) {
      setError("Veuillez entrer votre nom d'utilisateur");
      return;
    }

    if (!password.trim()) {
      setError("Veuillez entrer votre mot de passe");
      return;
    }

    setLoading(true);

    try {
      const response = await authService.login(username.trim(), password);
      authService.setLoginSource("demo");
      navigate(getHomeRouteForUser(response.user));
    } catch (err) {
      setError(err.message || "Nom d'utilisateur ou mot de passe incorrect");
    } finally {
      setLoading(false);
    }
  };

  const fillAccount = (account) => {
    setUsername(account.username);
    setPassword(account.password);
    setError("");
    if (!account.password) {
      window.requestAnimationFrame(() => passwordRef.current?.focus());
    }
  };

  return (
    <div className="login-page">
      <form className="login-form" onSubmit={handleSubmit}>
        <div className="form-body">
          <div className="login-brand">
            <BrandLogo />
          </div>
          <h1>Connexion</h1>
          <p className="login-demo-banner" role="note">
            Accès démo / présentation interne - comptes de test.
          </p>

          <div className="form-field">
            <label>Nom d&apos;utilisateur</label>
            <div className="input-container">
              <span className="input-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M21.6488 19.8751C20.2209 17.4067 18.0206 15.6367 15.4528 14.7976C16.723 14.0415 17.7098 12.8893 18.2618 11.518C18.8137 10.1468 18.9003 8.63224 18.5082 7.20701C18.1161 5.78178 17.267 4.52467 16.0912 3.62873C14.9155 2.73279 13.4782 2.24756 12 2.24756C10.5218 2.24756 9.08451 2.73279 7.90878 3.62873C6.73306 4.52467 5.88394 5.78178 5.49183 7.20701C5.09971 8.63224 5.18629 10.1468 5.73825 11.518C6.29021 12.8893 7.27704 14.0415 8.5472 14.7976C5.97938 15.6357 3.77907 17.4057 2.35126 19.8751C2.2989 19.9605 2.26417 20.0555 2.24912 20.1545C2.23407 20.2535 2.239 20.3545 2.26363 20.4516C2.28825 20.5487 2.33207 20.6399 2.3925 20.7197C2.45293 20.7996 2.52874 20.8666 2.61547 20.9167C2.7022 20.9667 2.79808 20.999 2.89745 21.0114C2.99683 21.0238 3.0977 21.0163 3.19409 20.9891C3.29049 20.9619 3.38047 20.9157 3.45872 20.8532C3.53697 20.7907 3.6019 20.7131 3.6497 20.6251C5.41595 17.5726 8.53782 15.7501 12 15.7501C15.4622 15.7501 18.5841 17.5726 20.3503 20.6251C20.3981 20.7131 20.4631 20.7907 20.5413 20.8532C20.6196 20.9157 20.7095 20.9619 20.8059 20.9891C20.9023 21.0163 21.0032 21.0238 21.1026 21.0114C21.2019 20.999 21.2978 20.9667 21.3845 20.9167C21.4713 20.8666 21.5471 20.7996 21.6075 20.7197C21.6679 20.6399 21.7118 20.5487 21.7364 20.4516C21.761 20.3545 21.766 20.2535 21.7509 20.1545C21.7358 20.0555 21.7011 19.9605 21.6488 19.8751ZM6.75001 9.00011C6.75001 7.96176 7.05792 6.94672 7.63479 6.08337C8.21167 5.22001 9.03161 4.5471 9.99092 4.14974C10.9502 3.75238 12.0058 3.64841 13.0242 3.85099C14.0426 4.05356 14.9781 4.55357 15.7123 5.2878C16.4465 6.02202 16.9466 6.95748 17.1491 7.97589C17.3517 8.99429 17.2477 10.0499 16.8504 11.0092C16.453 11.9685 15.7801 12.7884 14.9168 13.3653C14.0534 13.9422 13.0384 14.2501 12 14.2501C10.6081 14.2486 9.27359 13.695 8.28934 12.7108C7.3051 11.7265 6.7515 10.392 6.75001 9.00011Z" fill="#C6C6C6"/>
                </svg>
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nom"
                disabled={loading}
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label>Mot de passe</label>
            <div className="input-container">
              <span className="input-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="15" viewBox="0 0 20 15" fill="none" aria-hidden>
                  <path d="M1.5 0.75V14.25C1.5 14.4489 1.42098 14.6397 1.28033 14.7803C1.13968 14.921 0.948912 15 0.75 15C0.551088 15 0.360322 14.921 0.21967 14.7803C0.0790178 14.6397 0 14.4489 0 14.25V0.75C0 0.551088 0.0790178 0.360322 0.21967 0.21967C0.360322 0.0790178 0.551088 0 0.75 0C0.948912 0 1.13968 0.0790178 1.28033 0.21967C1.42098 0.360322 1.5 0.551088 1.5 0.75ZM9.375 5.85938L7.5 6.46875V4.5C7.5 4.30109 7.42098 4.11032 7.28033 3.96967C7.13968 3.82902 6.94891 3.75 6.75 3.75C6.55109 3.75 6.36032 3.82902 6.21967 3.96967C6.07902 4.11032 6 4.30109 6 4.5V6.46875L4.125 5.85938C3.93578 5.79721 3.72963 5.81277 3.55188 5.90261C3.37413 5.99245 3.23935 6.14922 3.17719 6.33844C3.11503 6.52765 3.13058 6.73381 3.22042 6.91156C3.31026 7.08931 3.46703 7.22409 3.65625 7.28625L5.53125 7.89469L4.37438 9.48844C4.31324 9.56787 4.26864 9.65876 4.24323 9.75573C4.21782 9.85269 4.2121 9.95377 4.22642 10.053C4.24073 10.1522 4.27479 10.2475 4.32658 10.3334C4.37837 10.4192 4.44683 10.4938 4.52793 10.5527C4.60903 10.6116 4.70112 10.6536 4.79875 10.6764C4.89638 10.6991 4.99758 10.702 5.09636 10.6849C5.19514 10.6679 5.28949 10.6312 5.37385 10.577C5.45821 10.5229 5.53086 10.4524 5.5875 10.3697L6.74438 8.77594L7.90125 10.3697C7.95789 10.4524 8.03054 10.5229 8.1149 10.577C8.19926 10.6312 8.29361 10.6679 8.39239 10.6849C8.49117 10.702 8.59237 10.6991 8.69 10.6764C8.78763 10.6536 8.87972 10.6116 8.96082 10.5527C9.04192 10.4938 9.11038 10.4192 9.16217 10.3334C9.21396 10.2475 9.24802 10.1522 9.26233 10.053C9.27665 9.95377 9.27093 9.85269 9.24552 9.75573C9.22011 9.65876 9.17551 9.56787 9.11438 9.48844L7.9575 7.89469L9.8325 7.28625C10.0134 7.21898 10.1613 7.08459 10.2456 6.91102C10.33 6.73745 10.3441 6.53806 10.2852 6.35431C10.2263 6.17056 10.0988 6.01659 9.92931 5.92441C9.75979 5.83223 9.56126 5.80894 9.375 5.85938ZM19.3125 6.34125C19.251 6.15376 19.1182 5.99804 18.9427 5.90784C18.7672 5.81764 18.5632 5.80023 18.375 5.85938L16.5 6.46875V4.5C16.5 4.30109 16.421 4.11032 16.2803 3.96967C16.1397 3.82902 15.9489 3.75 15.75 3.75C15.5511 3.75 15.3603 3.82902 15.2197 3.96967C15.079 4.11032 15 4.30109 15 4.5V6.46875L13.125 5.86031C13.0313 5.82984 12.9325 5.81812 12.8343 5.82583C12.7361 5.83353 12.6404 5.8605 12.5526 5.9052C12.4648 5.94991 12.3866 6.01146 12.3226 6.08636C12.2586 6.16126 12.21 6.24803 12.1795 6.34172C12.1491 6.43541 12.1373 6.53418 12.145 6.6324C12.1527 6.73062 12.1797 6.82636 12.2244 6.91416C12.2691 7.00195 12.3307 7.08008 12.4056 7.14409C12.4805 7.20809 12.5672 7.25672 12.6609 7.28719L14.5359 7.89563L13.3791 9.48938C13.3179 9.56881 13.2733 9.6597 13.2479 9.75666C13.2225 9.85363 13.2168 9.9547 13.2311 10.0539C13.2454 10.1531 13.2795 10.2485 13.3313 10.3343C13.3831 10.4201 13.4515 10.4947 13.5326 10.5536C13.6137 10.6125 13.7058 10.6546 13.8034 10.6773C13.9011 10.7 14.0023 10.7029 14.101 10.6859C14.1998 10.6688 14.2942 10.6321 14.3785 10.578C14.4629 10.5238 14.5355 10.4533 14.5922 10.3706L15.7491 8.77687L16.9059 10.3706C16.9626 10.4533 17.0352 10.5238 17.1196 10.578C17.2039 10.6321 17.2983 10.6688 17.3971 10.6859C17.4959 10.7029 17.5971 10.7 17.6947 10.6773C17.7923 10.6546 17.8844 10.6125 17.9655 10.5536C18.0466 10.4947 18.1151 10.4201 18.1669 10.3343C18.2186 10.2485 18.2527 10.1531 18.267 10.0539C18.2813 9.9547 18.2756 9.85363 18.2502 9.75666C18.2248 9.6597 18.1802 9.56881 18.1191 9.48938L16.9622 7.89563L18.8372 7.28719C19.0254 7.22446 19.1811 7.08969 19.2702 6.91239C19.3593 6.7351 19.3745 6.52973 19.3125 6.34125Z" fill="#C6C6C6"/>
                </svg>
              </span>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                ref={passwordRef}
                placeholder="Mot de passe"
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
            {loading ? "Connexion..." : "Je me connecte"}
          </button>
        </div>

        <div className="login-quick-access" aria-label="Comptes de démonstration">
          {QUICK_ACCOUNTS.map((account) => (
            <button
              key={account.id}
              type="button"
              className={`login-quick-btn${username === account.username ? " is-active" : ""}`}
              onClick={() => fillAccount(account)}
              disabled={loading}
            >
              {account.label}
            </button>
          ))}
        </div>

        <p className="login-register-hint">
          Pas de compte ? <Link to={REGISTER}>Inscrivez-vous</Link>
        </p>
      </form>
    </div>
  );
}
