import { useEffect, useRef, useState } from "react";

function reduireMouvement() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Fait « rouler » un nombre vers sa valeur cible (sans animation si l'utilisateur
 * a demandé de réduire les mouvements). Repart de la valeur affichée si la cible change.
 */
export default function useCountUp(cible, duree = 1000) {
  const [valeur, setValeur] = useState(0);
  const depart = useRef(0);

  useEffect(() => {
    if (!Number.isFinite(cible)) return undefined;
    const de = depart.current;
    const debut = performance.now();
    const instantane = reduireMouvement();
    let frame = 0;

    const pas = (maintenant) => {
      const p = instantane ? 1 : Math.min(1, (maintenant - debut) / duree);
      const eased = 1 - (1 - p) ** 3;
      const v = de + (cible - de) * eased;
      depart.current = v;
      setValeur(v);
      if (p < 1) frame = requestAnimationFrame(pas);
    };
    frame = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(frame);
  }, [cible, duree]);

  return valeur;
}
