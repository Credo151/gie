import { useEffect, useState } from "react";
import {
  APPEARANCE_EVENT,
  applyAppearance,
  getAppliedAppearance,
  getSavedAppearance,
  resetAppliedAppearance,
  syncAppearance,
} from "../services/appearanceService";
import { SUBSIDIARY_CONTEXT_EVENT } from "../services/subsidiaryContext";

/** Couleurs de l'entreprise affichée, tant que le layout est monté. */
export function useCompanyAppearance() {
  useEffect(() => {
    const sync = () => syncAppearance().catch(() => {});
    applyAppearance(getSavedAppearance());
    sync();
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, sync);
    return () => {
      window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, sync);
      resetAppliedAppearance();
    };
  }, []);
}

/** Couleurs appliquées en ce moment (aperçu compris). */
export function useAppliedAppearance() {
  const [appearance, setAppearance] = useState(getAppliedAppearance);
  useEffect(() => {
    const update = () => setAppearance(getAppliedAppearance());
    update();
    window.addEventListener(APPEARANCE_EVENT, update);
    return () => window.removeEventListener(APPEARANCE_EVENT, update);
  }, []);
  return appearance;
}
