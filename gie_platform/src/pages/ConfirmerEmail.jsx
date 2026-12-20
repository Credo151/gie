import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import BrandLogo from "../components/navigation/BrandLogo";
import authService from "../services/authService";
import { LOGIN_ENTRY } from "../constants/routes";
import { setDocumentTitle } from "../utils/documentTitle";
import "../styles/styles.css";
import "../styles/account-security.css";

/** Confirmation du changement d'e-mail depuis le lien reçu sur la nouvelle adresse. */
export default function ConfirmerEmail() {
  const [searchParams] = useSearchParams();
  const token = String(searchParams.get("token") || "").trim();

  const [status, setStatus] = useState(token ? "loading" : "invalid");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  // Le jeton est à usage unique : une seule requête, même en double rendu (StrictMode).
  const started = useRef(false);

  useEffect(() => {
    setDocumentTitle("Confirmer mon adresse e-mail");
  }, []);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    authService
      .confirmEmailChange(token)
      .then((data) => {
        setEmail(data?.email || "");
        setStatus("done");
      })
      .catch((err) => {
        setError(err.message || "Impossible de confirmer l'adresse e-mail");
        setStatus("error");
      });
  }, [token]);

  return (
    <div className="login-page pwd-page">
      <div className="login-form pwd-form">
        <div className="form-body">
          <div className="login-brand">
            <BrandLogo />
          </div>
          <h1>Confirmer mon adresse e-mail</h1>

          {status === "loading" ? (
            <p className="pwd-page__intro">Vérification du lien en cours…</p>
          ) : null}

          {status === "done" ? (
            <>
              <p className="pwd-page__intro">
                Votre nouvelle adresse{email ? <> <strong>{email}</strong></> : null} est
                confirmée. Pour votre sécurité, vos sessions ont été fermées :
                reconnectez-vous avec cette adresse et votre mot de passe actuel.
              </p>
              <div className="button-row">
                <Link to={LOGIN_ENTRY} className="btn-primary">
                  Se connecter
                </Link>
              </div>
            </>
          ) : null}

          {status === "invalid" ? (
            <div className="error-message" role="alert">
              Lien incomplet ou invalide. Rouvrez le bouton « Confirmer mon adresse
              e-mail » depuis votre e-mail, ou <Link to={LOGIN_ENTRY}>connectez-vous</Link>.
            </div>
          ) : null}

          {status === "error" ? (
            <>
              <div className="error-message" role="alert">
                {error}
              </div>
              <p className="login-register-hint">
                <Link to={LOGIN_ENTRY}>Se connecter</Link> puis refaire la demande
                depuis le menu « Changer mon e-mail ».
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
