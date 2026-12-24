import { useCallback, useEffect, useState } from "react";
import { listQuitusExercices } from "../services/quitusService";

const CLE_SESSION = "gie.quitus.exercice.";

function lireChoix(societeId) {
  try {
    return sessionStorage.getItem(CLE_SESSION + societeId) || "";
  } catch {
    return "";
  }
}

/**
 * Exercices du dossier Quitus lié + exercice choisi.
 * `exerciceId` vide = Quitus prend l'exercice en cours. Le choix suit l'utilisateur
 * entre Tableau de bord, Clients et Fournisseurs le temps de la session.
 */
export default function useExercicesQuitus(societeId) {
  const [exercices, setExercices] = useState([]);
  const [exerciceId, setExerciceIdState] = useState("");
  const [pret, setPret] = useState(false);

  useEffect(() => {
    let annule = false;
    setPret(false);
    setExercices([]);
    if (!societeId) {
      setExerciceIdState("");
      setPret(true);
      return undefined;
    }
    listQuitusExercices(societeId)
      .then((liste) => {
        if (annule) return;
        setExercices(liste);
        const memorise = lireChoix(societeId);
        setExerciceIdState(liste.some((e) => String(e.id) === memorise) ? memorise : "");
      })
      .catch(() => {
        if (annule) return;
        setExercices([]);
        setExerciceIdState("");
      })
      .finally(() => {
        if (!annule) setPret(true);
      });
    return () => {
      annule = true;
    };
  }, [societeId]);

  const setExerciceId = useCallback(
    (id) => {
      const valeur = id ? String(id) : "";
      setExerciceIdState(valeur);
      try {
        if (valeur) sessionStorage.setItem(CLE_SESSION + societeId, valeur);
        else sessionStorage.removeItem(CLE_SESSION + societeId);
      } catch {
        /* stockage indisponible : le choix reste valable sur la page */
      }
    },
    [societeId],
  );

  return { exercices, exerciceId, setExerciceId, pret };
}
