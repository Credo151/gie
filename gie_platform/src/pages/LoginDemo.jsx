/**
 * Connexion démo / présentations internes.
 * Route volontairement obscure : /connexxionn
 * Ne pas exposer dans la navigation publique.
 */
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../services/dataConfig";
import authService from "../services/authService";
import { getHomeRouteForUser } from "../utils/authRedirect";
import LoginEntryShell from "../components/auth/LoginEntryShell";
import { setDocumentTitle } from "../utils/documentTitle";

const LOCAL_API = /localhost|127\.0\.0\.1/.test(API_BASE_URL);

/** Comptes du seed SQLite en local ; comptes K-POLYGONE sur la démo en ligne. */
const QUICK_ACCOUNTS = LOCAL_API
  ? [
      {
        id: "entreprise",
        label: "Entreprise",
        email: "admin@gie-platform.com",
        password: "admin123",
      },
      {
        id: "employe",
        label: "Employé",
        email: "jeanne@gmail.com",
        password: "employe123",
      },
    ]
  : [
      {
        id: "entreprise",
        label: "Entreprise",
        email: "groupadmin@kpolygone.com",
        password: "FFTEPYixcBEr0@",
      },
      {
        id: "employe",
        label: "Employé",
        email: "employe.amelie@kpolygone.com",
        password: "Employe@123!",
      },
    ];

export default function LoginDemo() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => authService.consumeLoginNotice());
  const passwordRef = useRef(null);

  useEffect(() => {
    setDocumentTitle("Connexion");
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setError("Veuillez entrer votre adresse e-mail");
      return;
    }

    if (!password.trim()) {
      setError("Veuillez entrer votre mot de passe");
      return;
    }

    setLoading(true);

    try {
      const response = await authService.login(trimmed, password);
      authService.setLoginSource("demo");
      navigate(getHomeRouteForUser(response.user));
    } catch (err) {
      setError(err.message || "E-mail ou mot de passe incorrect");
    } finally {
      setLoading(false);
    }
  };

  const fillAccount = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setError("");
    if (!account.password) {
      window.requestAnimationFrame(() => passwordRef.current?.focus());
    }
  };

  return (
    <LoginEntryShell
      idPrefix="demo-login"
      email={email}
      onEmailChange={setEmail}
      password={password}
      onPasswordChange={setPassword}
      passwordRef={passwordRef}
      showPassword={showPassword}
      onTogglePassword={() => setShowPassword((v) => !v)}
      loading={loading}
      error={error}
      onSubmit={handleSubmit}
      banner="Accès démo / présentation interne — comptes de test."
      quickAccounts={QUICK_ACCOUNTS}
      quickAccountsTitle="Comptes de démonstration"
      quickAccountsAriaLabel="Comptes de démonstration"
      onSelectQuickAccount={fillAccount}
    />
  );
}
