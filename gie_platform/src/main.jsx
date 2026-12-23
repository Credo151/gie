import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { DATA_CONFIG_ERROR } from "./services/dataConfig";
import { installApiFetch } from "./services/apiClient";
import authService from "./services/authService";
import { CHANGE_PASSWORD } from "./constants/routes";
import "./styles/ui-tokens.css";
import "./styles/shadcn.css";
import "./index.css";
import "./styles/form-selects.css";
import "./styles/global-overrides.css";
import "./styles/form-layouts.css";
import { applyBrandFavicon } from "./services/brandFavicon";
import { LanguageProvider } from "./i18n/LanguageContext";

try {
  const storedBrand = localStorage.getItem("gie_brand_palette");
  applyBrandFavicon(storedBrand === "violet" ? "violet" : "blue", {
    force: true,
  });
} catch {
  applyBrandFavicon("blue", { force: true });
}

const root = ReactDOM.createRoot(document.getElementById("root"));

if (DATA_CONFIG_ERROR) {
  console.error(DATA_CONFIG_ERROR);
  root.render(
    <div role="alert" style={{ padding: 32, fontFamily: "sans-serif", color: "var(--Couleurs-Primaire-950, #1E3A8A)" }}>
      <h1 style={{ fontSize: 20, marginBottom: 8 }}>Application indisponible</h1>
      <p>La plateforme est mal configurée. Contactez l&apos;administrateur.</p>
    </div>,
  );
} else {
  installApiFetch({
    onUnauthorized: (body) => {
      if (!authService.getUser()) return;
      if (body?.code === "ACCOUNT_NOT_FOUND" && body?.message) {
        authService.stashLoginNotice(body.message);
      }
      const loginPath = authService.getLoginPath();
      authService.clearLocalSession();
      window.location.assign(loginPath);
    },
    onPasswordChangeRequired: () => {
      authService.markPasswordChangeRequired();
      if (window.location.pathname !== CHANGE_PASSWORD) {
        window.location.assign(CHANGE_PASSWORD);
      }
    },
  });

  authService.refreshSession().finally(() => {
    root.render(
      <React.StrictMode>
        <LanguageProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </LanguageProvider>
      </React.StrictMode>,
    );
  });
}
