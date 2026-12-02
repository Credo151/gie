import React from "react";
import {
  clearSubsidiaryContext,
  getSubsidiaryContext,
} from "../../services/subsidiaryContext";

export default function SubsidiaryContextBanner() {
  const ctx = getSubsidiaryContext();
  if (!ctx?.companyId) return null;

  const handleExit = () => {
    clearSubsidiaryContext();
    window.location.assign("/admin/rh/vue-groupe");
  };

  return (
    <div className="subsidiary-context-banner" role="status">
      <div className="subsidiary-context-banner__inner">
        <p className="subsidiary-context-banner__text">
          Contexte filiale actif — vous pilotez{" "}
          <strong>{ctx.companyName || `Entité #${ctx.companyId}`}</strong>
        </p>
        <button
          type="button"
          className="subsidiary-context-banner__btn"
          onClick={handleExit}
        >
          Revenir au siège
        </button>
      </div>
    </div>
  );
}
