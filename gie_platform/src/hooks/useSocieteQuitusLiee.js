import { useCallback, useEffect, useState } from "react";
import { listQuitusSocietes } from "../services/quitusService";

/**
 * Société Quitus liée à l'entreprise connectée : zéro ou une, jamais une autre.
 * L'API GIE ne renvoie que ce dossier.
 */
export default function useSocieteQuitusLiee() {
  const [societe, setSociete] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [jeton, setJeton] = useState(0);

  useEffect(() => {
    let annule = false;
    setChargement(true);
    setErreur("");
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
  "Aucun dossier Quitus n’est relié à cette entreprise. Il le sera automatiquement après validation de la demande Quitus.";
