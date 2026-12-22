// Page de connexion production — sans comptes démo
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../services/dataConfig";
import authService from "../services/authService";
import { getHomeRouteForUser } from "../utils/authRedirect";
import LoginEntryShell from "../components/auth/LoginEntryShell";
import { setDocumentTitle } from "../utils/documentTitle";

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
    <LoginEntryShell
      idPrefix="login"
      email={email}
      onEmailChange={setEmail}
      password={password}
      onPasswordChange={setPassword}
      showPassword={showPassword}
      onTogglePassword={() => setShowPassword((v) => !v)}
      loading={loading}
      error={error}
      onSubmit={handleSubmit}
      quickAccounts={LOCAL_ACCOUNTS}
      quickAccountsTitle="Accès rapide (local)"
      quickAccountsAriaLabel="Comptes locaux"
      onSelectQuickAccount={connectAccount}
    />
  );
}
