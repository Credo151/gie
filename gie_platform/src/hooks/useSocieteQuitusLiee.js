import { useCallback, useEffect, useState } from "react";
import { listQuitusSocietes } from "../services/quitusService";
import { SUBSIDIARY_CONTEXT_EVENT } from "../services/subsidiaryContext";

/**
 * Société Quitus de l'entreprise choisie dans le bandeau.
 * Vue groupe : entreprise connectée. Mère ou filiale : son propre dossier.
 */
export default function useSocieteQuitusLiee() {
  const [societe, setSociete] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [jeton, setJeton] = useState(0);

  useEffect(() => {
    const rechargerScope = () => setJeton((n) => n + 1);
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, rechargerScope);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, rechargerScope);
  }, []);

  useEffect(() => {
    let annule = false;
    setChargement(true);
    setErreur("");
    setSociete(null);
    listQuitusSocietes()
      .then((liste) => {
        if (annule) return;
        const premiere = Array.isArray(liste) ? liste[0] : null;
        setSociete(premiere?.id ? premiere : null);
      })
      .catch((err) => {
        if (annule) return;
        setSociete(null);
        setErreur(err.message || "Erreur au chargement du dossier Quitus");
      })
      .finally(() => {
        if (!annule) setChargement(false);
      });
    return () => {
      annule = true;
    };
  }, [jeton]);

  const recharger = useCallback(() => setJeton((n) => n + 1), []);

  return { societe, chargement, erreur, recharger };
}

export const MESSAGE_SANS_DOSSIER =
  "Aucun dossier Quitus n’est relié à l’entreprise sélectionnée. Il le sera automatiquement après validation de la demande Quitus.";
